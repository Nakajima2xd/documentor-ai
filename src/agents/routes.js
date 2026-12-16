import { randomUUID } from "node:crypto";
import express from "express";
import { APPLICATION_STAGES, getAgentDefinition, listAgentsForRole, TASK_STATES } from "./registry.js";
import { ensureUserAgentDefaults, redactSecrets, safeJsonParse, utcNow, writeAuditLog } from "./db.js";

/**
 * REST + SSE API Router for DocuMentor AI Multi-Agent Ecosystem.
 */

export function createAgentRouter({ db, tools, eventBus, notifications, orchestrator, scheduler, authenticateToken }) {
  const router = express.Router();

  const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  async function resolveUser(req, allowQueryToken = false) {
    const authHdr = req.get("authorization") || "";
    const match = /^Bearer\s+([A-Za-z0-9_-]{32,})$/i.exec(authHdr);
    const token = match?.[1] || (allowQueryToken ? String(req.query?.token || "") : "");
    if (!token) return null;
    return await authenticateToken(token);
  }

  function requireUser(allowQueryToken = false) {
    return asyncHandler(async (req, res, next) => {
      const account = await resolveUser(req, allowQueryToken);
      if (!account) return res.status(401).json({ error: "Войдите в аккаунт для доступа к ИИ-офису." });
      ensureUserAgentDefaults(db, account);
      req.account = account;
      next();
    });
  }

  // Deep technical health check (Section 12)
  router.get("/health", (_req, res) => {
    let sqliteOk = false;
    try {
      sqliteOk = db.prepare("PRAGMA quick_check").get()?.quick_check === "ok";
    } catch {
      sqliteOk = false;
    }
    const queueDepth = sqliteOk
      ? db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE status IN ('QUEUED','RETRYING')").get().cnt
      : 0;
    const groqConfigured = Boolean((process.env.GROQ_API_KEY || "").trim() && process.env.GROQ_API_KEY !== "your_key");
    const geminiConfigured = Boolean((process.env.GEMINI_API_KEY || "").trim() && process.env.GEMINI_API_KEY !== "your_key");
    res.status(sqliteOk ? 200 : 503).json({
      status: sqliteOk ? "ok" : "degraded",
      sqlite_ok: sqliteOk,
      queue_depth: queueDepth,
      active_workers: orchestrator.getActiveCount(),
      ai_provider_configured: groqConfigured || geminiConfigured,
      uptime_seconds: Math.round(process.uptime()),
      timestamp_utc: utcNow(),
      hosting_note: process.env.RENDER ? "Render Web Service (на тарифе Free возможны сон после ~15 мин простоя и сброс локального диска при деплое)." : "Standalone Node.js server."
    });
  });

  // List available agents cleanly isolated by user role (career 01-08 vs all 01-13 for admin)
  router.get("/api/agents", requireUser(), (req, res) => {
    const role = req.account.role || "user";
    const isAdmin = role === "admin";
    const agents = listAgentsForRole(role);
    const configs = new Map(
      db.prepare("SELECT * FROM agent_configurations WHERE user_id = ?").all(req.account.id).map((r) => [r.agent_id, r])
    );

    const items = agents.map((agent) => {
      const cfg = configs.get(agent.id);
      const latestTask = agent.scope === "ops" && isAdmin
        ? db.prepare("SELECT * FROM tasks WHERE agent_id = ? AND scope = 'ops' ORDER BY updated_at DESC LIMIT 1").get(agent.id)
        : db.prepare("SELECT * FROM tasks WHERE owner_id = ? AND agent_id = ? ORDER BY updated_at DESC LIMIT 1").get(req.account.id, agent.id);
      const stats = agent.scope === "ops" && isAdmin
        ? db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='COMPLETED' THEN 1 ELSE 0 END) AS completed, SUM(CASE WHEN status='FAILED' THEN 1 ELSE 0 END) AS failed FROM tasks WHERE agent_id = ? AND scope = 'ops'").get(agent.id)
        : db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='COMPLETED' THEN 1 ELSE 0 END) AS completed, SUM(CASE WHEN status='FAILED' THEN 1 ELSE 0 END) AS failed FROM tasks WHERE owner_id = ? AND agent_id = ?").get(req.account.id, agent.id);

      return {
        id: agent.id,
        code: agent.code,
        scope: agent.scope,
        name: agent.name,
        role: agent.role,
        specialization: agent.specialization,
        icon: agent.icon,
        enabled: cfg ? Boolean(cfg.enabled) : true,
        schedule_interval_minutes: cfg ? cfg.schedule_interval_minutes : agent.defaultScheduleMinutes,
        status: latestTask?.status || "IDLE",
        current_task: latestTask ? {
          id: latestTask.id,
          title: latestTask.title,
          status: latestTask.status,
          current_stage: latestTask.current_stage,
          progress: latestTask.progress,
          updated_at: latestTask.updated_at,
          result: safeJsonParse(latestTask.result_json, null),
          error_message: latestTask.error_message || null
        } : null,
        metrics: {
          total_runs: stats?.total || 0,
          completed: stats?.completed || 0,
          failed: stats?.failed || 0
        }
      };
    });

    res.json({
      role,
      is_admin: isAdmin,
      agents: items
    });
  });

  // Agent details (passport + allowed tools + memory + recent runs)
  router.get("/api/agents/:id", requireUser(), (req, res) => {
    const agent = getAgentDefinition(req.params.id);
    if (!agent) return res.status(404).json({ error: "Агент не найден." });
    if (agent.scope === "ops" && req.account.role !== "admin") {
      return res.status(403).json({ error: "Доступ к административным агентам разрешён только владельцу платформы." });
    }
    const cfg = db.prepare("SELECT * FROM agent_configurations WHERE user_id = ? AND agent_id = ?").get(req.account.id, agent.id);
    const memory = db.prepare("SELECT memory_key, memory_value_json, updated_at FROM agent_memory WHERE owner_id = ? AND agent_id = ?")
      .all(req.account.id, agent.id)
      .map((m) => ({ key: m.memory_key, value: safeJsonParse(m.memory_value_json, null), updated_at: m.updated_at }));
    const runs = db.prepare("SELECT * FROM agent_runs WHERE owner_id = ? AND agent_id = ? ORDER BY started_at DESC LIMIT 20").all(req.account.id, agent.id);
    const tasks = db.prepare("SELECT id, title, status, current_stage, progress, created_at, completed_at, error_code, error_message FROM tasks WHERE owner_id = ? AND agent_id = ? ORDER BY created_at DESC LIMIT 15")
      .all(req.account.id, agent.id);

    res.json({
      agent: {
        ...agent,
        enabled: cfg ? Boolean(cfg.enabled) : true,
        schedule_interval_minutes: cfg ? cfg.schedule_interval_minutes : agent.defaultScheduleMinutes,
        config: safeJsonParse(cfg?.config_json, {})
      },
      memory,
      runs,
      tasks
    });
  });

  // Trigger manual run asynchronously (returns task_id immediately)
  router.post("/api/agents/:id/run", requireUser(), (req, res) => {
    const agent = getAgentDefinition(req.params.id);
    if (!agent) return res.status(404).json({ error: "Агент не найден." });
    if (agent.scope === "ops" && req.account.role !== "admin") {
      return res.status(403).json({ error: "Запуск операционных агентов доступен только администратору." });
    }
    const cfg = db.prepare("SELECT enabled FROM agent_configurations WHERE user_id = ? AND agent_id = ?").get(req.account.id, agent.id);
    if (cfg && cfg.enabled === 0 && !req.body?.force) {
      return res.status(409).json({ error: `Агент «${agent.name}» отключён в настройках автоматизации.` });
    }
    const title = typeof req.body?.title === "string" && req.body.title.trim() ? req.body.title.trim() : `${agent.name} · запуск`;
    const params = req.body?.params && typeof req.body.params === "object" && !Array.isArray(req.body.params) ? req.body.params : {};
    const idempotencyKey = typeof req.body?.idempotency_key === "string" && req.body.idempotency_key.trim() ? req.body.idempotency_key.trim().slice(0, 120) : null;
    const mode = req.body?.mode === "demo" || req.body?.mode === "production" ? req.body.mode : null;

    const out = orchestrator.enqueueTask({
      ownerId: req.account.id,
      scope: agent.scope,
      agentId: agent.id,
      title,
      taskType: typeof req.body?.task_type === "string" ? req.body.task_type : "manual",
      params,
      priority: Number(req.body?.priority) || 5,
      triggerSource: "manual",
      idempotencyKey,
      mode
    });
    return res.status(out.deduplicated ? 200 : 202).json({
      task_id: out.task.id,
      deduplicated: out.deduplicated,
      task: out.task
    });
  });

  // Update per-agent configuration or user profile office settings
  router.patch("/api/agents/:id/config", requireUser(), (req, res) => {
    const agent = getAgentDefinition(req.params.id);
    if (!agent) return res.status(404).json({ error: "Агент не найден." });
    if (agent.scope === "ops" && req.account.role !== "admin") {
      return res.status(403).json({ error: "Настройка административных агентов запрещена." });
    }
    const now = utcNow();
    const existing = db.prepare("SELECT * FROM agent_configurations WHERE user_id = ? AND agent_id = ?").get(req.account.id, agent.id);
    const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : (existing?.enabled ?? 1);
    const interval = req.body?.schedule_interval_minutes !== undefined
      ? Math.max(0, Math.min(10080, Number(req.body.schedule_interval_minutes) || 0))
      : (existing?.schedule_interval_minutes ?? agent.defaultScheduleMinutes);
    const configObj = req.body?.config && typeof req.body.config === "object"
      ? req.body.config
      : safeJsonParse(existing?.config_json, {});

    db.prepare(`
      INSERT INTO agent_configurations (user_id, agent_id, enabled, mode, schedule_interval_minutes, config_json, updated_at)
      VALUES (?, ?, ?, 'inherit', ?, ?, ?)
      ON CONFLICT(user_id, agent_id) DO UPDATE SET
        enabled = excluded.enabled,
        schedule_interval_minutes = excluded.schedule_interval_minutes,
        config_json = excluded.config_json,
        updated_at = excluded.updated_at
    `).run(req.account.id, agent.id, enabled, interval, JSON.stringify(configObj), now);

    if (interval > 0) {
      db.prepare("UPDATE schedules SET interval_minutes = ?, enabled = ?, updated_at = ? WHERE owner_id = ? AND agent_id = ?")
        .run(interval, enabled, now, req.account.id, agent.id);
    } else if (req.body?.enabled !== undefined) {
      db.prepare("UPDATE schedules SET enabled = ?, updated_at = ? WHERE owner_id = ? AND agent_id = ?")
        .run(enabled, now, req.account.id, agent.id);
    }

    writeAuditLog(db, {
      actorId: req.account.id,
      actorRole: req.account.role || "user",
      scope: agent.scope,
      agentId: agent.id,
      action: "agent_config_updated",
      targetType: "agent_configuration",
      targetId: agent.id,
      metadata: { enabled: Boolean(enabled), interval }
    });

    res.json({
      ok: true,
      agent_id: agent.id,
      enabled: Boolean(enabled),
      schedule_interval_minutes: interval,
      config: configObj
    });
  });

  // Office-wide user settings (Demo/Production, timezone Asia/Almaty, budgets, DND quiet hours)
  router.patch("/api/office/settings", requireUser(), (req, res) => {
    const profile = db.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(req.account.id);
    const mode = req.body?.mode === "demo" || req.body?.mode === "production" ? req.body.mode : profile.mode;
    let timezone = profile.timezone || "Asia/Almaty";
    if (typeof req.body?.timezone === "string" && req.body.timezone.trim()) {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: req.body.timezone.trim() });
        timezone = req.body.timezone.trim();
      } catch {
        return res.status(400).json({ error: "Некорректный часовой пояс IANA (пример: Asia/Almaty)." });
      }
    }
    const dailyReqs = req.body?.daily_budget_requests !== undefined
      ? Math.max(1, Math.min(2000, Number(req.body.daily_budget_requests) || 60))
      : profile.daily_budget_requests;
    const dailyUsd = req.body?.daily_budget_usd !== undefined
      ? Math.max(0.05, Math.min(100, Number(req.body.daily_budget_usd) || 1.5))
      : profile.daily_budget_usd;
    const monthlyUsd = req.body?.monthly_budget_usd !== undefined
      ? Math.max(0.1, Math.min(2000, Number(req.body.monthly_budget_usd) || 25))
      : profile.monthly_budget_usd;
    const quietStart = /^\d{2}:\d{2}$/.test(String(req.body?.quiet_hours_start || "")) ? req.body.quiet_hours_start : profile.quiet_hours_start;
    const quietEnd = /^\d{2}:\d{2}$/.test(String(req.body?.quiet_hours_end || "")) ? req.body.quiet_hours_end : profile.quiet_hours_end;
    const prefs = req.body?.notification_prefs && typeof req.body.notification_prefs === "object"
      ? JSON.stringify(req.body.notification_prefs)
      : profile.notification_prefs_json;
    const resumeSummary = typeof req.body?.resume_summary === "string"
      ? req.body.resume_summary.slice(0, 20_000)
      : profile.resume_summary;

    const now = utcNow();
    db.prepare(`
      UPDATE user_profiles SET
        mode = ?, timezone = ?, daily_budget_requests = ?, daily_budget_usd = ?,
        monthly_budget_usd = ?, quiet_hours_start = ?, quiet_hours_end = ?,
        notification_prefs_json = ?, resume_summary = ?, updated_at = ?
      WHERE user_id = ?
    `).run(mode, timezone, dailyReqs, dailyUsd, monthlyUsd, quietStart, quietEnd, prefs, resumeSummary, now, req.account.id);

    db.prepare("UPDATE schedules SET timezone = ?, updated_at = ? WHERE owner_id = ?").run(timezone, now, req.account.id);

    res.json({ ok: true, profile: db.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(req.account.id) });
  });

  // Tasks list with filtering, search & pagination
  router.get("/api/tasks", requireUser(), (req, res) => {
    const isAdmin = req.account.role === "admin";
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const clauses = [];
    const args = [];

    if (isAdmin && req.query.scope === "ops") {
      clauses.push("scope = 'ops'");
    } else {
      clauses.push("owner_id = ?");
      args.push(req.account.id);
      if (!isAdmin) clauses.push("scope = 'career'");
    }

    if (typeof req.query.agent_id === "string" && req.query.agent_id.trim()) {
      clauses.push("agent_id = ?");
      args.push(req.query.agent_id.trim());
    }
    if (typeof req.query.status === "string" && TASK_STATES[req.query.status.toUpperCase()]) {
      clauses.push("status = ?");
      args.push(req.query.status.toUpperCase());
    }
    if (typeof req.query.q === "string" && req.query.q.trim()) {
      clauses.push("(title LIKE ? OR current_stage LIKE ? OR agent_id LIKE ?)");
      const pattern = `%${req.query.q.trim().slice(0, 80)}%`;
      args.push(pattern, pattern, pattern);
    }
    if (typeof req.query.from === "string" && req.query.from.trim()) {
      clauses.push("created_at >= ?");
      args.push(req.query.from.trim());
    }
    if (typeof req.query.to === "string" && req.query.to.trim()) {
      clauses.push("created_at <= ?");
      args.push(req.query.to.trim());
    }

    const whereSql = clauses.join(" AND ");
    const total = db.prepare(`SELECT COUNT(*) AS cnt FROM tasks WHERE ${whereSql}`).get(...args).cnt;
    const rows = db.prepare(`SELECT * FROM tasks WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...args, limit, offset);
    res.json({
      total,
      limit,
      offset,
      tasks: rows.map((r) => orchestrator.formatTask(r))
    });
  });

  // Task details
  router.get("/api/tasks/:id", requireUser(), (req, res) => {
    const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ error: "Задача не найдена." });
    const isAdmin = req.account.role === "admin";
    if (row.owner_id !== req.account.id && !(isAdmin && row.scope === "ops")) {
      return res.status(403).json({ error: "Доступ к чужой задаче запрещён." });
    }
    const events = db.prepare("SELECT seq, id, agent_id, event_type, message, metadata_json, created_at FROM task_events WHERE task_id = ? ORDER BY seq ASC LIMIT 100")
      .all(row.id)
      .map((e) => ({ ...e, metadata: safeJsonParse(e.metadata_json, {}) }));
    res.json({ task: orchestrator.formatTask(row), events });
  });

  router.post("/api/tasks/:id/cancel", requireUser(), (req, res) => {
    const out = orchestrator.cancelTask(req.account.id, req.params.id, req.account.role === "admin");
    if (out.error) return res.status(out.status || 400).json({ error: out.error });
    res.json(out);
  });

  router.post("/api/tasks/:id/retry", requireUser(), (req, res) => {
    const out = orchestrator.retryTask(req.account.id, req.params.id, req.account.role === "admin");
    if (out.error) return res.status(out.status || 400).json({ error: out.error });
    res.json(out);
  });

  // Approvals (Human-in-the-Loop)
  router.get("/api/approvals", requireUser(), (req, res) => {
    const isAdmin = req.account.role === "admin";
    const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "PENDING";
    const whereOwner = isAdmin && req.query.scope === "ops" ? "scope = 'ops'" : "owner_id = ?";
    const args = isAdmin && req.query.scope === "ops" ? [] : [req.account.id];
    const whereStatus = status && status !== "ALL" ? " AND status = ?" : "";
    if (whereStatus) args.push(status);

    const rows = db.prepare(`SELECT * FROM approvals WHERE ${whereOwner}${whereStatus} ORDER BY created_at DESC LIMIT 80`).all(...args);
    res.json({
      approvals: rows.map((row) => ({
        ...row,
        payload: safeJsonParse(row.payload_json, {}),
        edited_payload: safeJsonParse(row.edited_payload_json, null),
        agent_name: getAgentDefinition(row.agent_id)?.name || row.agent_id
      }))
    });
  });

  router.post("/api/approvals/:id/approve", requireUser(), asyncHandler(async (req, res) => {
    const out = await orchestrator.decideApproval({
      ownerId: req.account.id,
      approvalId: req.params.id,
      decision: "approve",
      expectedContentHash: req.body?.expected_content_hash || null,
      editedPayload: req.body?.edited_payload || null,
      decisionNote: req.body?.decision_note || "",
      decidedBy: req.account.id,
      isAdmin: req.account.role === "admin"
    });
    if (out.error) return res.status(out.status || 400).json({ error: out.error });
    res.json(out);
  }));

  router.post("/api/approvals/:id/reject", requireUser(), asyncHandler(async (req, res) => {
    const out = await orchestrator.decideApproval({
      ownerId: req.account.id,
      approvalId: req.params.id,
      decision: "reject",
      decisionNote: req.body?.decision_note || "",
      decidedBy: req.account.id,
      isAdmin: req.account.role === "admin"
    });
    if (out.error) return res.status(out.status || 400).json({ error: out.error });
    res.json(out);
  }));

  // Notifications & Multi-channel Subscriptions (In-App + Web Push + Telegram)
  router.get("/api/notifications", requireUser(), (req, res) => {
    const includeOps = req.account.role === "admin";
    const items = notifications.listForUser({
      ownerId: req.account.id,
      includeOps,
      unreadOnly: req.query.unread === "1",
      limit: Number(req.query.limit) || 50
    });
    const unreadCount = items.filter((n) => !n.read_at).length;
    const telegramSub = db.prepare(
      "SELECT endpoint_or_chat_id, verified, subscription_json FROM notification_subscriptions WHERE owner_id = ? AND channel = 'telegram' ORDER BY verified DESC, created_at DESC LIMIT 1"
    ).get(req.account.id);
    const pushCount = db.prepare(
      "SELECT COUNT(*) AS cnt FROM notification_subscriptions WHERE owner_id = ? AND channel = 'web_push' AND enabled = 1"
    ).get(req.account.id).cnt;

    res.json({
      unread_count: unreadCount,
      notifications: items,
      capabilities: notifications.getChannelCapabilities(),
      subscriptions: {
        web_push_count: pushCount,
        telegram_linked: Boolean(telegramSub?.verified),
        telegram_username: safeJsonParse(telegramSub?.subscription_json, {})?.username || ""
      }
    });
  });

  router.post("/api/notifications/subscribe", requireUser(), asyncHandler(async (req, res) => {
    const channel = String(req.body?.channel || "web_push");
    if (channel === "telegram_link") {
      const codeInfo = notifications.createTelegramLinkCode(req.account.id);
      return res.json({ ok: true, ...codeInfo });
    }
    if (channel === "telegram_verify") {
      const result = await notifications.pollTelegramLinkUpdate(req.account.id);
      return res.json(result);
    }
    if (channel === "web_push") {
      const subId = notifications.saveWebPushSubscription(req.account.id, req.body?.subscription);
      return res.json({ ok: true, subscription_id: subId });
    }
    if (channel === "test_in_app") {
      const resNotif = await notifications.notify({
        ownerId: req.account.id,
        scope: "career",
        priority: "info",
        category: "task",
        title: "Тест уведомлений",
        body: "Многоуровневый центр уведомлений DocuMentor AI работает корректно.",
        agentId: "agent-01-supervisor"
      });
      return res.json({ ok: true, notification: resNotif.notification });
    }
    return res.status(400).json({ error: "Неподдерживаемый канал подписки." });
  }));

  router.post("/api/notifications/:id/read", requireUser(), (req, res) => {
    const updated = notifications.markRead(req.account.id, req.params.id, req.account.role === "admin");
    res.json({ ok: updated });
  });

  router.post("/api/notifications/read-all", requireUser(), (req, res) => {
    const count = notifications.markAllRead(req.account.id, req.account.role === "admin");
    res.json({ ok: true, marked: count });
  });

  // Telegram Bot Webhook (for linking chat via `/start DM-XXXXXX`)
  router.post("/api/telegram/webhook", (req, res) => {
    const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
    if (expectedSecret && req.get("x-telegram-bot-api-secret-token") !== expectedSecret) {
      return res.status(403).json({ ok: false });
    }
    const msg = req.body?.message || req.body?.edited_message;
    const text = String(msg?.text || "");
    const chatId = msg?.chat?.id;
    const codeMatch = /\bDM-[A-F0-9]{6}\b/i.exec(text);
    if (chatId && codeMatch) {
      const ownerId = notifications.completeTelegramLinkByCode(codeMatch[0], chatId, msg?.from?.username || "");
      if (ownerId && (process.env.TELEGRAM_BOT_TOKEN || "").trim()) {
        fetch(`https://api.telegram.org/bot${encodeURIComponent(process.env.TELEGRAM_BOT_TOKEN.trim())}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: "DOCUMENTOR AI: Ваш Telegram успешно привязан! Важные уведомления агентов будут приходить сюда."
          })
        }).catch(() => {});
      }
    }
    return res.json({ ok: true });
  });

  // Metrics & CORIOLIS counters (real SQL counts only!)
  router.get("/api/metrics", requireUser(), (req, res) => {
    const isAdmin = req.account.role === "admin";
    const ownerId = req.account.id;
    const today = utcNow().slice(0, 10);
    const profile = db.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(ownerId);

    const completedToday = db.prepare(
      "SELECT COUNT(*) AS cnt FROM tasks WHERE owner_id = ? AND status = 'COMPLETED' AND substr(completed_at, 1, 10) = ?"
    ).get(ownerId, today).cnt;
    const inProgress = db.prepare(
      "SELECT COUNT(*) AS cnt FROM tasks WHERE owner_id = ? AND status IN ('CREATED','QUEUED','RUNNING','RETRYING')"
    ).get(ownerId).cnt;
    const waitingDecision = db.prepare(
      "SELECT COUNT(*) AS cnt FROM approvals WHERE owner_id = ? AND status = 'PENDING'"
    ).get(ownerId).cnt;
    const failedCount = db.prepare(
      "SELECT COUNT(*) AS cnt FROM tasks WHERE owner_id = ? AND status = 'FAILED'"
    ).get(ownerId).cnt;
    const activeAutomations = db.prepare(
      "SELECT COUNT(*) AS cnt FROM schedules WHERE owner_id = ? AND enabled = 1"
    ).get(ownerId).cnt;

    const todayBudget = db.prepare(
      "SELECT COALESCE(SUM(requests_count),0) AS reqs, COALESCE(SUM(prompt_tokens + completion_tokens),0) AS tokens, COALESCE(SUM(estimated_cost_usd),0) AS usd FROM usage_metrics WHERE owner_id = ? AND date_utc = ?"
    ).get(ownerId, today);

    const feed = eventBus.recentFeed({ ownerId, includeOps: isAdmin, limit: 25 });
    const latestActiveTask = db.prepare(
      "SELECT * FROM tasks WHERE owner_id = ? AND status IN ('RUNNING','WAITING_APPROVAL','QUEUED') ORDER BY updated_at DESC LIMIT 1"
    ).get(ownerId);

    let opsMetrics = null;
    if (isAdmin) {
      opsMetrics = {
        platform_users: db.prepare("SELECT COUNT(*) AS cnt FROM users").get().cnt,
        platform_tasks_today: db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE substr(created_at,1,10)=?").get(today).cnt,
        platform_errors_today: db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE status='FAILED' AND substr(updated_at,1,10)=?").get(today).cnt,
        open_incidents: db.prepare("SELECT COUNT(*) AS cnt FROM system_incidents WHERE status != 'RESOLVED'").get().cnt,
        incidents: db.prepare("SELECT * FROM system_incidents ORDER BY created_at DESC LIMIT 10").all(),
        ai_requests_today: db.prepare("SELECT COALESCE(SUM(requests_count),0) AS cnt FROM usage_metrics WHERE date_utc=?").get(today).cnt
      };
    }

    res.json({
      server_time_utc: utcNow(),
      mode: profile?.mode || "production",
      timezone: profile?.timezone || "Asia/Almaty",
      counters: {
        completed_today: completedToday,
        in_progress: inProgress,
        waiting_decision: waitingDecision,
        errors: failedCount,
        active_automations: activeAutomations
      },
      budget: {
        today_requests: todayBudget.reqs,
        daily_budget_requests: profile?.daily_budget_requests ?? 60,
        today_tokens: todayBudget.tokens,
        today_usd: Number(todayBudget.usd.toFixed(4)),
        daily_budget_usd: profile?.daily_budget_usd ?? 1.5
      },
      live_activity: notifications.buildLiveActivityPayload(latestActiveTask),
      recent_events: feed,
      ops: opsMetrics,
      profile_settings: {
        mode: profile?.mode || "production",
        timezone: profile?.timezone || "Asia/Almaty",
        quiet_hours_start: profile?.quiet_hours_start || "23:00",
        quiet_hours_end: profile?.quiet_hours_end || "08:00",
        daily_budget_requests: profile?.daily_budget_requests ?? 60,
        daily_budget_usd: profile?.daily_budget_usd ?? 1.5,
        monthly_budget_usd: profile?.monthly_budget_usd ?? 25.0,
        resume_summary_length: (profile?.resume_summary || "").length,
        cloud_migrated_at: profile?.cloud_migrated_at || null
      }
    });
  });

  // Real-time SSE stream with Last-Event-ID replay (Section 14)
  router.get("/api/events", requireUser(true), (req, res) => {
    const ownerId = req.account.id;
    const isAdmin = req.account.role === "admin";

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const lastIdHeader = Number(req.get("last-event-id") || req.query.after_seq || 0);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, owner_id: ownerId, server_time_utc: utcNow() })}\n\n`);

    if (lastIdHeader > 0) {
      const missed = eventBus.listSince({ ownerId, includeOps: isAdmin, afterSeq: lastIdHeader, limit: 80 });
      for (const ev of missed) {
        res.write(`id: ${ev.seq}\nevent: agent_event\ndata: ${JSON.stringify(ev)}\n\n`);
      }
    }

    const onEvent = (ev) => {
      if (ev.owner_id !== ownerId && !(isAdmin && ev.scope === "ops")) return;
      try {
        res.write(`id: ${ev.seq}\nevent: agent_event\ndata: ${JSON.stringify(ev)}\n\n`);
      } catch {}
    };
    eventBus.on("agent_event", onEvent);

    const ping = setInterval(() => {
      try { res.write(`: ping ${utcNow()}\n\n`); } catch {}
    }, 20_000);
    ping.unref?.();

    req.on("close", () => {
      clearInterval(ping);
      eventBus.off("agent_event", onEvent);
    });
  });

  // Schedules CRUD
  router.get("/api/schedules", requireUser(), (req, res) => {
    const isAdmin = req.account.role === "admin";
    const rows = isAdmin && req.query.scope === "ops"
      ? db.prepare("SELECT * FROM schedules WHERE scope = 'ops' ORDER BY created_at ASC").all()
      : db.prepare("SELECT * FROM schedules WHERE owner_id = ? AND scope = 'career' ORDER BY created_at ASC").all(req.account.id);
    res.json({
      schedules: rows.map((r) => ({ ...r, enabled: Boolean(r.enabled), payload: safeJsonParse(r.payload_json, {}) }))
    });
  });

  router.patch("/api/schedules/:id", requireUser(), (req, res) => {
    const row = db.prepare("SELECT * FROM schedules WHERE id = ?").get(req.params.id);
    if (!row) return res.status(404).json({ error: "Расписание не найдено." });
    if (row.owner_id !== req.account.id && !(req.account.role === "admin" && row.scope === "ops")) {
      return res.status(403).json({ error: "Доступ запрещён." });
    }
    const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : row.enabled;
    const interval = req.body?.interval_minutes !== undefined
      ? Math.max(5, Math.min(10080, Number(req.body.interval_minutes) || 360))
      : row.interval_minutes;
    const dailyAt = /^\d{2}:\d{2}$/.test(String(req.body?.daily_at_local || "")) ? req.body.daily_at_local : row.daily_at_local;
    const now = utcNow();
    const nextRun = enabled ? new Date(Date.now() + interval * 60_000).toISOString() : row.next_run_at;
    db.prepare("UPDATE schedules SET enabled = ?, interval_minutes = ?, daily_at_local = ?, next_run_at = ?, updated_at = ? WHERE id = ?")
      .run(enabled, interval, dailyAt, nextRun, now, row.id);
    res.json({ ok: true, schedule: db.prepare("SELECT * FROM schedules WHERE id = ?").get(row.id) });
  });

  // Explicit opt-in Career Vault (Vacancies, Resume Versions, Applications, localStorage migration)
  router.get("/api/career-vault", requireUser(), (req, res) => {
    const ownerId = req.account.id;
    const vacancies = db.prepare("SELECT * FROM vacancies WHERE owner_id = ? ORDER BY fetched_at DESC LIMIT 40").all(ownerId)
      .map((v) => ({ ...v, skills: safeJsonParse(v.skills_json, []) }));
    const resumeVersions = db.prepare("SELECT * FROM resume_versions WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20").all(ownerId)
      .map((r) => ({ ...r, unverified_notes: safeJsonParse(r.unverified_notes_json, []) }));
    const applications = db.prepare("SELECT * FROM applications WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 50").all(ownerId)
      .map((a) => ({ ...a, history: safeJsonParse(a.history_json, []) }));
    res.json({ vacancies, resume_versions: resumeVersions, applications });
  });

  router.post("/api/vacancies", requireUser(), (req, res) => {
    const title = String(req.body?.title || "").trim().slice(0, 180);
    const company = String(req.body?.company || "Работодатель").trim().slice(0, 160);
    const city = String(req.body?.city || "Алматы").trim().slice(0, 100);
    const description = String(req.body?.description || "").trim().slice(0, 15_000);
    if (!title) return res.status(400).json({ error: "Укажите название вакансии." });
    const id = randomUUID();
    const now = utcNow();
    db.prepare(`
      INSERT INTO vacancies (id, owner_id, external_id, source, title, company, city, salary_from, salary_to, currency, url, description, skills_json, status, fetched_at)
      VALUES (?, ?, ?, 'manual', ?, ?, ?, ?, ?, 'KZT', ?, ?, '[]', 'new', ?)
    `).run(
      id, req.account.id, `manual-${id}`, title, company, city,
      Number(req.body?.salary_from) || null,
      Number(req.body?.salary_to) || null,
      String(req.body?.url || "").slice(0, 400),
      description,
      now
    );
    if (req.body?.trigger_agent !== false) {
      scheduler?.triggerEvent({ ownerId: req.account.id, eventName: "vacancy_created", payload: { vacancy_id: id, job_text: `${title}\n${company}\n${description}` }, idempotencySuffix: id });
    }
    res.status(201).json({ id, title, company, city, source: "manual" });
  });

  router.patch("/api/applications/:id", requireUser(), (req, res) => {
    const row = db.prepare("SELECT * FROM applications WHERE id = ? AND owner_id = ?").get(req.params.id, req.account.id);
    if (!row) return res.status(404).json({ error: "Отклик не найден." });
    const stage = typeof req.body?.stage === "string" ? req.body.stage : row.stage;
    if (!APPLICATION_STAGES.includes(stage)) return res.status(400).json({ error: "Некорректный этап отклика." });
    if (stage === "applied" && row.stage !== "applied" && !req.body?.confirmed_manual_send) {
      return res.status(409).json({ error: "Статус «Отклик отправлен» требует подтверждения через Центр решений или подтверждения ручной отправки." });
    }
    const now = utcNow();
    const hist = safeJsonParse(row.history_json, []);
    if (stage !== row.stage) hist.push({ stage, at: now, by: req.account.id });
    db.prepare("UPDATE applications SET stage = ?, notes = COALESCE(?, notes), history_json = ?, updated_at = ? WHERE id = ?")
      .run(stage, typeof req.body?.notes === "string" ? req.body.notes.slice(0, 2000) : null, JSON.stringify(hist), now, row.id);
    if (stage === "interview") {
      scheduler?.triggerEvent({ ownerId: req.account.id, eventName: "before_interview", payload: { role: row.role_title, company: row.company }, idempotencySuffix: `${row.id}-int` });
    }
    res.json({ ok: true, application: db.prepare("SELECT * FROM applications WHERE id = ?").get(row.id) });
  });

  router.post("/api/career-vault/migrate", requireUser(), (req, res) => {
    if (req.body?.consent !== true) {
      return res.status(400).json({ error: "Перенос личных документов в облачную БД возможен только при явном согласии пользователя (consent: true)." });
    }
    const now = utcNow();
    const ownerId = req.account.id;
    const resumeText = typeof req.body?.resume_text === "string" ? req.body.resume_text.trim().slice(0, 25_000) : "";
    let migratedVersions = 0;
    let migratedApps = 0;

    if (resumeText) {
      db.prepare("UPDATE user_profiles SET resume_summary = ?, cloud_migrated_at = ?, updated_at = ? WHERE user_id = ?")
        .run(resumeText, now, now, ownerId);
      const existingBase = db.prepare("SELECT id FROM resume_versions WHERE owner_id = ? AND is_base = 1 LIMIT 1").get(ownerId);
      if (!existingBase) {
        db.prepare(`
          INSERT INTO resume_versions (id, owner_id, title, resume_text, diff_summary, is_base, created_by_agent, created_at)
          VALUES (?, ?, 'Базовое резюме (перенесено пользователем)', ?, 'Исходная версия', 1, 'user_migration', ?)
        `).run(randomUUID(), ownerId, resumeText, now);
        migratedVersions += 1;
      }
    } else {
      db.prepare("UPDATE user_profiles SET cloud_migrated_at = ?, updated_at = ? WHERE user_id = ?").run(now, now, ownerId);
    }

    const apps = Array.isArray(req.body?.applications) ? req.body.applications.slice(0, 40) : [];
    const insertApp = db.prepare(`
      INSERT INTO applications (id, owner_id, company, role_title, url, salary_text, stage, notes, history_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const app of apps) {
      const company = String(app?.company || "").trim().slice(0, 140);
      const roleTitle = String(app?.role || app?.role_title || "").trim().slice(0, 160);
      if (!company && !roleTitle) continue;
      const mappedStage = APPLICATION_STAGES.includes(app?.stage) ? app.stage : "saved";
      insertApp.run(
        randomUUID(), ownerId, company || "Компания", roleTitle || "Позиция",
        String(app?.url || "").slice(0, 400), String(app?.salary || "").slice(0, 80),
        mappedStage, String(app?.notes || "").slice(0, 1000),
        JSON.stringify([{ stage: mappedStage, at: now, by: "user_migration" }]), now, now
      );
      migratedApps += 1;
    }

    writeAuditLog(db, {
      actorId: ownerId,
      actorRole: req.account.role || "user",
      scope: "career",
      action: "career_vault_opt_in_migrated",
      targetType: "user_profile",
      targetId: ownerId,
      metadata: { migrated_versions: migratedVersions, migrated_applications: migratedApps }
    });

    res.json({ ok: true, migrated_versions: migratedVersions, migrated_applications: migratedApps, cloud_migrated_at: now });
  });

  router.delete("/api/career-vault/data", requireUser(), (req, res) => {
    const ownerId = req.account.id;
    db.prepare("DELETE FROM applications WHERE owner_id = ?").run(ownerId);
    db.prepare("DELETE FROM resume_versions WHERE owner_id = ?").run(ownerId);
    db.prepare("DELETE FROM vacancies WHERE owner_id = ?").run(ownerId);
    db.prepare("DELETE FROM agent_memory WHERE owner_id = ?").run(ownerId);
    db.prepare("UPDATE user_profiles SET resume_summary = '', cloud_migrated_at = NULL, updated_at = ? WHERE user_id = ?").run(utcNow(), ownerId);
    writeAuditLog(db, {
      actorId: ownerId,
      actorRole: req.account.role || "user",
      scope: "career",
      action: "career_vault_deleted",
      targetType: "user_profile",
      targetId: ownerId
    });
    res.json({ ok: true });
  });

  // Safe audit log viewer for admin (secrets always redacted)
  router.get("/api/admin/audit-logs", requireUser(), (req, res) => {
    if (req.account.role !== "admin") {
      return res.status(403).json({ error: "Доступ к журналу аудита разрешён только администратору." });
    }
    const rows = db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 80").all()
      .map((r) => ({ ...r, metadata: redactSecrets(safeJsonParse(r.metadata_json, {})) }));
    res.json({ audit_logs: rows });
  });

  return router;
}
