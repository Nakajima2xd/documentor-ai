import { randomBytes, randomUUID } from "node:crypto";
import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { safeJsonParse, utcNow, writeAuditLog } from "./db.js";

/**
 * Multi-tier notification delivery:
 * Level 1: In-App Notification Center (SQLite + SSE push)
 * Level 2: Web Push (VAPID via web-push)
 * Level 3: Telegram Bot API (verified chat link)
 * Level 4: Structured Live Activity / Native Notification payloads (for APNs/Android adapters)
 */

function parseHmMinutes(hm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hm || ""));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function isWithinQuietHours(profile, date = new Date()) {
  if (!profile) return false;
  const start = parseHmMinutes(profile.quiet_hours_start || "23:00");
  const end = parseHmMinutes(profile.quiet_hours_end || "08:00");
  if (start === null || end === null || start === end) return false;
  const tz = profile.timezone || "Asia/Almaty";
  let localHm = "";
  try {
    localHm = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
  } catch {
    localHm = `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
  }
  const nowMin = parseHmMinutes(localHm);
  if (nowMin === null) return false;
  if (start < end) return nowMin >= start && nowMin < end;
  return nowMin >= start || nowMin < end;
}

export class NotificationService {
  constructor(db, eventBus) {
    this.db = db;
    this.eventBus = eventBus;
    this.vapidConfigured = false;
    this.vapidPublicKey = "";
    this.vapidSource = "none";
    this.initVapid();
  }

  initVapid() {
    let pub = (process.env.VAPID_PUBLIC_KEY || "").trim();
    let priv = (process.env.VAPID_PRIVATE_KEY || "").trim();
    const subject = (process.env.VAPID_SUBJECT || "mailto:admin@documentor.local").trim();
    let source = "env";
    if (!pub || !priv) {
      try {
        const stored = safeJsonParse(this.db.prepare("SELECT value_json FROM system_settings WHERE key = 'vapid_keys'").get()?.value_json, null);
        if (stored?.publicKey && stored?.privateKey) {
          pub = stored.publicKey;
          priv = stored.privateKey;
          source = "db";
        } else {
          const generated = generateVAPIDKeys();
          pub = generated.publicKey;
          priv = generated.privateKey;
          this.db.prepare("INSERT OR REPLACE INTO system_settings (key, value_json, updated_at) VALUES ('vapid_keys', ?, ?)")
            .run(JSON.stringify({ publicKey: pub, privateKey: priv }), utcNow());
          source = "generated";
        }
      } catch (err) {
        console.error("Failed to bootstrap VAPID keys:", err?.message);
      }
    }
    if (pub && priv) {
      try {
        setVapidDetails(subject, pub, priv);
        this.vapidConfigured = true;
        this.vapidPublicKey = pub;
        this.vapidSource = source;
      } catch (err) {
        console.error("Invalid VAPID keys:", err?.message);
        this.vapidConfigured = false;
        this.vapidPublicKey = "";
        this.vapidSource = "invalid";
      }
    }
  }

  getChannelCapabilities() {
    return {
      in_app: true,
      web_push_configured: this.vapidConfigured,
      vapid_source: this.vapidSource,
      vapid_public_key: this.vapidConfigured ? this.vapidPublicKey : "",
      telegram_configured: Boolean((process.env.TELEGRAM_BOT_TOKEN || "").trim()),
      telegram_bot_username: (process.env.TELEGRAM_BOT_USERNAME || "").trim(),
      native_apns_configured: false // Xcode/APNs requires macOS build + Apple credentials
    };
  }

  async notify({
    ownerId,
    scope = "career",
    priority = "normal",
    category = "task",
    title,
    body,
    agentId,
    taskId = null,
    approvalId = null,
    actions = [],
    dedupeKey = null
  }) {
    if (dedupeKey) {
      const existing = this.db.prepare(
        "SELECT * FROM notifications WHERE owner_id = ? AND dedupe_key = ?"
      ).get(ownerId, dedupeKey);
      if (existing) {
        return { duplicated: true, notification: this.formatNotification(existing) };
      }
    }

    const profile = this.db.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(ownerId);
    const prefs = safeJsonParse(profile?.notification_prefs_json, {
      in_app: true,
      web_push: true,
      telegram: true,
      frequency: "realtime",
      categories: ["task", "approval", "incident", "digest"]
    });

    if (Array.isArray(prefs.categories) && prefs.categories.length && !prefs.categories.includes(category) && priority !== "critical") {
      return { suppressed: true, reason: "category_disabled" };
    }

    const id = randomUUID();
    const now = utcNow();
    const quiet = priority !== "critical" && isWithinQuietHours(profile);
    const channelStatus = {
      in_app: prefs.in_app !== false ? "delivered" : "disabled",
      web_push: quiet ? "deferred_quiet_hours" : "pending",
      telegram: quiet ? "deferred_quiet_hours" : "pending"
    };

    this.db.prepare(`
      INSERT INTO notifications (
        id, owner_id, scope, priority, category, title, body, agent_id,
        task_id, approval_id, actions_json, dedupe_key, channel_status_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, ownerId, scope, priority, category, String(title).slice(0, 180), String(body).slice(0, 1200),
      agentId, taskId, approvalId, JSON.stringify(actions || []), dedupeKey, JSON.stringify(channelStatus), now
    );

    const record = this.formatNotification(this.db.prepare("SELECT * FROM notifications WHERE id = ?").get(id));

    this.eventBus?.publish({
      ownerId,
      scope,
      taskId,
      agentId,
      eventType: "notification_created",
      message: `${title}: ${String(body).slice(0, 140)}`,
      metadata: { notification_id: id, priority, category, approval_id: approvalId }
    });

    if (!quiet) {
      if (prefs.web_push !== false) {
        channelStatus.web_push = await this.deliverWebPush(ownerId, record);
      } else {
        channelStatus.web_push = "disabled_by_user";
      }
      if (prefs.telegram !== false && (priority === "important" || priority === "critical" || category === "approval" || category === "digest" || category === "task")) {
        channelStatus.telegram = await this.deliverTelegram(ownerId, record);
      } else {
        channelStatus.telegram = prefs.telegram === false ? "disabled_by_user" : "skipped_low_priority";
      }
      this.db.prepare("UPDATE notifications SET channel_status_json = ? WHERE id = ?").run(JSON.stringify(channelStatus), id);
      record.channel_status = channelStatus;
    }

    return { duplicated: false, notification: record };
  }

  async deliverWebPush(ownerId, record) {
    if (!this.vapidConfigured) return "not_configured";
    const subs = this.db.prepare(
      "SELECT * FROM notification_subscriptions WHERE owner_id = ? AND channel = 'web_push' AND enabled = 1"
    ).all(ownerId);
    if (!subs.length) return "no_subscription";
    let sent = 0;
    const payload = JSON.stringify({
      title: `DOCUMENTOR AI · ${record.title}`,
      body: record.body,
      tag: record.dedupe_key || record.id,
      url: record.scope === "ops" ? "/agents" : "/app#agents",
      notification_id: record.id,
      approval_id: record.approval_id,
      task_id: record.task_id
    });
    for (const sub of subs) {
      const subscriptionObj = safeJsonParse(sub.subscription_json, null);
      if (!subscriptionObj?.endpoint) continue;
      try {
        await sendNotification(subscriptionObj, payload, { TTL: 3600 });
        sent += 1;
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          this.db.prepare("DELETE FROM notification_subscriptions WHERE id = ?").run(sub.id);
        }
      }
    }
    return sent > 0 ? `sent:${sent}` : "failed";
  }

  async deliverTelegram(ownerId, record) {
    const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    if (!token) return "not_configured";
    const subs = this.db.prepare(
      "SELECT * FROM notification_subscriptions WHERE owner_id = ? AND channel = 'telegram' AND verified = 1 AND enabled = 1"
    ).all(ownerId);
    if (!subs.length) return "not_linked";
    let sent = 0;
    const priorityTag = record.priority === "critical" ? "[CRITICAL]" : record.priority === "important" ? "[IMPORTANT]" : "";
    const text = [
      `DOCUMENTOR AI ${priorityTag}`.trim(),
      record.title,
      record.body
    ].join("\n");
    for (const sub of subs) {
      const chatId = sub.endpoint_or_chat_id;
      if (!chatId) continue;
      try {
        const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: true
          }),
          signal: AbortSignal.timeout(8000)
        });
        if (res.ok) sent += 1;
      } catch {
        // leave status honestly failed below
      }
    }
    return sent > 0 ? `sent:${sent}` : "failed";
  }

  saveWebPushSubscription(ownerId, subscription) {
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      throw new Error("Некорректный формат Web Push подписки.");
    }
    const existing = this.db.prepare(
      "SELECT id FROM notification_subscriptions WHERE owner_id = ? AND channel = 'web_push' AND endpoint_or_chat_id = ?"
    ).get(ownerId, subscription.endpoint);
    const now = utcNow();
    if (existing) {
      this.db.prepare(
        "UPDATE notification_subscriptions SET subscription_json = ?, enabled = 1, verified = 1, updated_at = ? WHERE id = ?"
      ).run(JSON.stringify(subscription), now, existing.id);
      return existing.id;
    }
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO notification_subscriptions (id, owner_id, channel, endpoint_or_chat_id, subscription_json, verified, enabled, created_at, updated_at)
      VALUES (?, ?, 'web_push', ?, ?, 1, 1, ?, ?)
    `).run(id, ownerId, subscription.endpoint, JSON.stringify(subscription), now, now);
    return id;
  }

  createTelegramLinkCode(ownerId) {
    const code = `DM-${randomBytes(3).toString("hex").toUpperCase()}`;
    const now = utcNow();
    this.db.prepare("DELETE FROM notification_subscriptions WHERE owner_id = ? AND channel = 'telegram' AND verified = 0").run(ownerId);
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO notification_subscriptions (id, owner_id, channel, endpoint_or_chat_id, subscription_json, link_token, verified, enabled, created_at, updated_at)
      VALUES (?, ?, 'telegram', '', '{}', ?, 0, 1, ?, ?)
    `).run(id, ownerId, code, now, now);
    return {
      code,
      bot_username: (process.env.TELEGRAM_BOT_USERNAME || "").trim(),
      telegram_configured: Boolean((process.env.TELEGRAM_BOT_TOKEN || "").trim())
    };
  }

  completeTelegramLinkByCode(code, chatId, username = "") {
    const cleanCode = String(code || "").trim().toUpperCase();
    const row = this.db.prepare(
      "SELECT * FROM notification_subscriptions WHERE channel = 'telegram' AND link_token = ? AND verified = 0"
    ).get(cleanCode);
    if (!row) return null;
    const now = utcNow();
    this.db.prepare(`
      UPDATE notification_subscriptions
      SET endpoint_or_chat_id = ?, subscription_json = ?, link_token = NULL, verified = 1, enabled = 1, updated_at = ?
      WHERE id = ?
    `).run(String(chatId), JSON.stringify({ username: String(username || ""), linked_at: now }), now, row.id);
    writeAuditLog(this.db, {
      actorId: row.owner_id,
      actorRole: "user",
      scope: "career",
      action: "telegram_linked",
      targetType: "notification_subscription",
      targetId: row.id
    });
    return row.owner_id;
  }

  async pollTelegramLinkUpdate(ownerId) {
    const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    if (!token) return { linked: false, reason: "not_configured" };
    const pending = this.db.prepare(
      "SELECT * FROM notification_subscriptions WHERE owner_id = ? AND channel = 'telegram' AND verified = 0 ORDER BY created_at DESC LIMIT 1"
    ).get(ownerId);
    if (!pending?.link_token) return { linked: false, reason: "no_pending_code" };
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=40`, {
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return { linked: false, reason: `http_${res.status}` };
    const payload = await res.json().catch(() => ({}));
    const updates = Array.isArray(payload.result) ? payload.result : [];
    for (const upd of updates.reverse()) {
      const msg = upd.message || upd.edited_message;
      const text = String(msg?.text || "");
      const chatId = msg?.chat?.id;
      if (chatId && text.toUpperCase().includes(pending.link_token)) {
        this.completeTelegramLinkByCode(pending.link_token, chatId, msg?.from?.username || "");
        return { linked: true, chat_id: String(chatId) };
      }
    }
    return { linked: false, reason: "code_not_found_yet" };
  }

  listForUser({ ownerId, includeOps = false, unreadOnly = false, limit = 50 }) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const whereScope = includeOps ? "(owner_id = ? OR scope = 'ops')" : "owner_id = ? AND scope = 'career'";
    const whereUnread = unreadOnly ? " AND read_at IS NULL" : "";
    const rows = this.db.prepare(`
      SELECT * FROM notifications
      WHERE ${whereScope}${whereUnread}
      ORDER BY created_at DESC
      LIMIT ?
    `).all(ownerId, safeLimit);
    return rows.map((row) => this.formatNotification(row));
  }

  markRead(ownerId, notificationId, includeOps = false) {
    const now = utcNow();
    const res = includeOps
      ? this.db.prepare("UPDATE notifications SET read_at = ? WHERE id = ? AND (owner_id = ? OR scope = 'ops')").run(now, notificationId, ownerId)
      : this.db.prepare("UPDATE notifications SET read_at = ? WHERE id = ? AND owner_id = ? AND scope = 'career'").run(now, notificationId, ownerId);
    return res.changes > 0;
  }

  markAllRead(ownerId, includeOps = false) {
    const now = utcNow();
    if (includeOps) {
      return this.db.prepare("UPDATE notifications SET read_at = ? WHERE read_at IS NULL AND (owner_id = ? OR scope = 'ops')").run(now, ownerId).changes;
    }
    return this.db.prepare("UPDATE notifications SET read_at = ? WHERE read_at IS NULL AND owner_id = ? AND scope = 'career'").run(now, ownerId).changes;
  }

  buildLiveActivityPayload(task) {
    if (!task) return null;
    return {
      product: "DocuMentor AI",
      agent_id: task.agent_id,
      task_id: task.id,
      title: task.title,
      stage: task.current_stage || task.status,
      status: task.status,
      progress: typeof task.progress === "number" ? task.progress : null,
      updated_at: task.updated_at
    };
  }

  formatNotification(row) {
    if (!row) return null;
    return {
      id: row.id,
      owner_id: row.owner_id,
      scope: row.scope,
      priority: row.priority,
      category: row.category,
      title: row.title,
      body: row.body,
      agent_id: row.agent_id,
      task_id: row.task_id,
      approval_id: row.approval_id,
      actions: safeJsonParse(row.actions_json, []),
      channel_status: safeJsonParse(row.channel_status_json, {}),
      read_at: row.read_at,
      created_at: row.created_at
    };
  }
}
