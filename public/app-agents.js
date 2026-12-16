(() => {
  "use strict";

  const AUTH_TOKEN_KEY = "documentor-auth-token-v1";
  const $ = (s, r = document) => r.querySelector(s);

  let es = null;
  let lastSeq = 0;
  let reconnectTimer = null;
  let reconnectTries = 0;
  let lastSyncIso = null;
  let mState = {
    isAdmin: false,
    metrics: null,
    agents: [],
    approvals: [],
    tasks: [],
    notifications: [],
    caps: null,
    subs: null,
    schedules: []
  };

  function getToken() {
    try { return localStorage.getItem(AUTH_TOKEN_KEY) || ""; } catch { return ""; }
  }

  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function fmtTime(iso, tz = "Asia/Almaty") {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("ru-RU", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
    } catch {
      return String(iso).slice(11, 16);
    }
  }

  async function api(url, opts = {}) {
    const token = getToken();
    const headers = new Headers(opts.headers || {});
    if (opts.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
    return data;
  }

  function setConnStatus(kind) {
    const el = $("#mAgentsConnPill");
    if (!el) return;
    const tz = mState.metrics?.timezone || "Asia/Almaty";
    const t = lastSyncIso ? fmtTime(lastSyncIso, tz) : "—";
    if (kind === "live") {
      el.className = "m-conn-pill is-live";
      el.textContent = `Live · ${t}`;
    } else if (kind === "offline") {
      el.className = "m-conn-pill is-off";
      el.textContent = `Офлайн · посл. ${t}`;
    } else {
      el.className = "m-conn-pill";
      el.textContent = `Подключение… ${t}`;
    }
  }

  function urlBase64ToUint8Array(base64String) {
    const pad = "=".repeat((4 - (base64String.length % 4)) % 4);
    const b64 = (base64String + pad).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(b64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  function renderMobileOffice() {
    const hasToken = Boolean(getToken());
    const guestBox = $("#mAgentsGuestBox");
    const bodyBox = $("#mAgentsBody");
    const notifGuest = $("#mNotifGuestBox");
    const notifBody = $("#mNotifBody");

    if (!hasToken) {
      if (guestBox) guestBox.hidden = false;
      if (bodyBox) bodyBox.hidden = true;
      if (notifGuest) notifGuest.hidden = false;
      if (notifBody) notifBody.hidden = true;
      return;
    }
    if (guestBox) guestBox.hidden = true;
    if (bodyBox) bodyBox.hidden = false;
    if (notifGuest) notifGuest.hidden = true;
    if (notifBody) notifBody.hidden = false;

    const m = mState.metrics;
    const tz = m?.timezone || "Asia/Almaty";
    const c = m?.counters || {};

    if ($("#mKpiDone")) $("#mKpiDone").textContent = String(c.completed_today ?? 0);
    if ($("#mKpiRun")) $("#mKpiRun").textContent = String(c.in_progress ?? 0);
    if ($("#mKpiWait")) $("#mKpiWait").textContent = String(c.waiting_decision ?? 0);

    const activeBadge = $("#mAgentsBadge");
    const pendingSum = (c.in_progress || 0) + (c.waiting_decision || 0);
    if (activeBadge) {
      activeBadge.textContent = String(pendingSum);
      activeBadge.hidden = pendingSum <= 0;
    }
    const unread = (mState.notifications || []).filter((n) => !n.read_at).length;
    const notifBadge = $("#mNotifBadge");
    if (notifBadge) {
      notifBadge.textContent = String(unread);
      notifBadge.hidden = unread <= 0;
    }

    const homeStrip = $("#mHomeAgentsStrip");
    if (homeStrip) {
      const la = m?.live_activity;
      homeStrip.hidden = false;
      homeStrip.innerHTML = la
        ? `<div class="m-home-live-top"><span class="m-live-dot"></span><strong>ИИ-офис: ${esc(la.agent_id)}</strong><small>${esc(fmtTime(la.updated_at, tz))}</small></div>
           <p style="margin:4px 0 6px;font-size:12px;color:var(--muted)">${esc(la.stage)} · Выполнено: ${c.completed_today ?? 0} · Ждут: ${c.waiting_decision ?? 0}</p>
           <div class="m-prog-track"><span style="width:${typeof la.progress === "number" ? la.progress : 45}%"></span></div>`
        : `<div class="m-home-live-top"><span class="m-live-dot is-idle"></span><strong>ИИ-офис готов</strong><small>Выполнено: ${c.completed_today ?? 0} · Ждут: ${c.waiting_decision ?? 0}</small></div>`;
    }

    const modeBadge = $("#mAgentsModePill");
    if (modeBadge) {
      modeBadge.textContent = (m?.mode === "demo") ? "DEMO" : "PRODUCTION";
    }
    const modeSel = $("#mOfficeModeSelect");
    if (modeSel && modeSel.dataset.dirty !== "1") modeSel.value = m?.mode || "production";

    const approvalsEl = $("#mApprovalsList");
    const pendingApps = (mState.approvals || []).filter((a) => a.status === "PENDING");
    if (approvalsEl) {
      approvalsEl.innerHTML = pendingApps.length
        ? pendingApps.map((ap) => `
            <article class="glass-card m-ap-card">
              <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px">
                <strong style="color:var(--gold)">${esc(ap.agent_name)}</strong>
                <span style="color:var(--muted)">Ждёт решения</span>
              </div>
              <strong style="display:block;margin:4px 0;font-size:13.5px">${esc(ap.title)}</strong>
              <p style="margin:0 0 8px;font-size:12px;color:var(--muted)">${esc(ap.reason)}</p>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <button type="button" class="btn-gradient" style="min-height:36px;font-size:12px" data-m-approve="${esc(ap.id)}" data-m-hash="${esc(ap.content_hash)}">Одобрить</button>
                <button type="button" class="pill-btn" style="height:36px;justify-content:center" data-m-reject="${esc(ap.id)}">Отклонить</button>
              </div>
            </article>
          `).join("")
        : `<div class="m-empty-box">Ожидающих решений нет</div>`;
    }

    const agentsEl = $("#mAgentsCardsList");
    if (agentsEl) {
      agentsEl.innerHTML = (mState.agents || []).map((a) => {
        const cur = a.current_task;
        return `
          <article class="glass-card m-agent-item">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div>
                <span style="color:var(--gold);font-size:10px;font-weight:700">${esc(a.code)} · ${esc(a.scope.toUpperCase())}</span>
                <strong style="display:block;font-size:14px">${esc(a.name)}</strong>
              </div>
              <button type="button" class="pill-btn" style="height:32px;padding:0 11px;font-size:11.5px" data-m-run-agent="${esc(a.id)}">Запустить</button>
            </div>
            <p style="margin:6px 0 4px;font-size:12px;color:var(--muted)">${cur ? esc(cur.current_stage || cur.title) : esc(a.specialization)}</p>
            <small style="font-size:11px;color:var(--subtle)">Статус: ${esc(a.status)} · Запусков: ${a.metrics.total_runs}</small>
          </article>
        `;
      }).join("");
    }

    const feedEl = $("#mAgentsFeedList");
    if (feedEl) {
      const feed = m?.recent_events || [];
      feedEl.innerHTML = feed.length
        ? feed.slice(0, 10).map((ev) => `
            <div class="m-feed-row">
              <span>${esc(fmtTime(ev.created_at, tz))}</span>
              <small>${esc(ev.message)}</small>
            </div>
          `).join("")
        : `<div class="m-empty-box">Событий пока нет</div>`;
    }

    const notifList = $("#mNotifList");
    if (notifList) {
      notifList.innerHTML = (mState.notifications || []).length
        ? mState.notifications.map((n) => `
            <article class="glass-card m-notif-item ${n.read_at ? "is-read" : "is-unread"}">
              <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--gold);font-weight:700">
                <span>DOCUMENTOR AI · ${esc(n.agent_id)}</span>
                <span>${esc(fmtTime(n.created_at, tz))}</span>
              </div>
              <strong style="display:block;margin:3px 0;font-size:13.5px">${esc(n.title)}</strong>
              <p style="margin:0 0 8px;font-size:12px;color:var(--muted)">${esc(n.body)}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${n.approval_id ? `<button type="button" class="pill-btn" style="height:30px;padding:0 10px;font-size:11px;color:var(--gold)" data-go-screen="agents">К решению</button>` : ""}
                ${!n.read_at ? `<button type="button" class="pill-btn" style="height:30px;padding:0 10px;font-size:11px" data-m-read-notif="${esc(n.id)}">Прочитано</button>` : `<small style="color:var(--subtle);font-size:11px">Прочитано</small>`}
              </div>
            </article>
          `).join("")
        : `<div class="m-empty-box">Новых уведомлений нет</div>`;
    }

    const pushStatus = $("#mPushStatusText");
    if (pushStatus) {
      pushStatus.textContent = mState.caps?.web_push_configured
        ? `Web Push готов · подписок: ${mState.subs?.web_push_count ?? 0}`
        : "Требуются VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY на сервере.";
    }
    const tgStatus = $("#mTgStatusText");
    if (tgStatus) {
      tgStatus.textContent = mState.subs?.telegram_linked
        ? `Telegram привязан${mState.subs.telegram_username ? ` (@${mState.subs.telegram_username})` : ""}`
        : (mState.caps?.telegram_configured ? "Нажмите «Получить код» и отправьте /start боту." : "На сервере не задан TELEGRAM_BOT_TOKEN.");
    }
  }

  async function refreshMobile() {
    if (!getToken()) {
      renderMobileOffice();
      return;
    }
    try {
      const [m, a, ap, n] = await Promise.all([
        api("/api/metrics"),
        api("/api/agents"),
        api("/api/approvals?status=PENDING"),
        api("/api/notifications?limit=30")
      ]);
      mState.metrics = m;
      mState.isAdmin = Boolean(a.is_admin);
      mState.agents = a.agents || [];
      mState.approvals = ap.approvals || [];
      mState.notifications = n.notifications || [];
      mState.caps = n.capabilities || null;
      mState.subs = n.subscriptions || null;
      if (m.recent_events?.[0]?.seq) lastSeq = Math.max(lastSeq, m.recent_events[0].seq);
      lastSyncIso = new Date().toISOString();
      setConnStatus(es?.readyState === 1 ? "live" : "connecting");
      renderMobileOffice();
    } catch {
      setConnStatus("offline");
      renderMobileOffice();
    }
  }

  function closeSse() {
    clearTimeout(reconnectTimer);
    if (es) { es.close(); es = null; }
  }

  function connectSse() {
    closeSse();
    const token = getToken();
    if (!token) {
      setConnStatus("offline");
      return;
    }
    setConnStatus("connecting");
    const url = `/api/events?token=${encodeURIComponent(token)}${lastSeq ? `&after_seq=${lastSeq}` : ""}`;
    es = new EventSource(url);
    es.addEventListener("connected", () => {
      reconnectTries = 0;
      lastSyncIso = new Date().toISOString();
      setConnStatus("live");
    });
    es.addEventListener("agent_event", (ev) => {
      try {
        const d = JSON.parse(ev.data);
        if (d.seq) lastSeq = Math.max(lastSeq, d.seq);
      } catch {}
      lastSyncIso = new Date().toISOString();
      void refreshMobile();
    });
    es.onerror = () => {
      setConnStatus("offline");
      closeSse();
      const delay = Math.min(20_000, 2000 * (2 ** Math.min(4, reconnectTries)));
      reconnectTries += 1;
      reconnectTimer = setTimeout(connectSse, delay);
    };
  }

  document.getElementById("mRunSupervisorBtn")?.addEventListener("click", async () => {
    const query = $("#mSupQueryInput")?.value.trim() || "Frontend";
    const salary = Number($("#mSupSalaryInput")?.value || 700000) || 0;
    const resumeText = $("#mResume")?.value.trim() || "";
    await api("/api/agents/agent-01-supervisor/run", {
      method: "POST",
      body: JSON.stringify({
        title: `Supervisor: ${query} (от ${salary.toLocaleString("ru-RU")} ₸)`,
        params: { query, min_salary_kzt: salary, city: "Алматы", resume_text: resumeText }
      })
    });
    await refreshMobile();
  });

  document.getElementById("mOfficeModeSelect")?.addEventListener("change", async (ev) => {
    ev.target.dataset.dirty = "1";
    await api("/api/office/settings", { method: "PATCH", body: JSON.stringify({ mode: ev.target.value }) });
    delete ev.target.dataset.dirty;
    await refreshMobile();
  });

  document.getElementById("mEnablePushBtn")?.addEventListener("click", async () => {
    const pub = mState.caps?.vapid_public_key;
    if (!pub || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return;
    const reg = await navigator.serviceWorker.register("/sw.js");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(pub) });
    await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "web_push", subscription: sub.toJSON() }) });
    await refreshMobile();
  });

  document.getElementById("mTgLinkBtn")?.addEventListener("click", async () => {
    const res = await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "telegram_link" }) });
    const out = $("#mTgCodeBox");
    if (out) { out.hidden = false; out.textContent = `Отправьте боту: /start ${res.code}`; }
  });

  document.getElementById("mTgVerifyBtn")?.addEventListener("click", async () => {
    const res = await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "telegram_verify" }) });
    const out = $("#mTgCodeBox");
    if (out) { out.hidden = false; out.textContent = res.linked ? `Привязан chat_id: ${res.chat_id}` : `Ожидается команда /start (${res.reason})`; }
    await refreshMobile();
  });

  document.getElementById("mMarkAllReadBtn")?.addEventListener("click", async () => {
    await api("/api/notifications/read-all", { method: "POST" });
    await refreshMobile();
  });

  document.addEventListener("click", async (ev) => {
    const runBtn = ev.target.closest("[data-m-run-agent]");
    if (runBtn) {
      runBtn.disabled = true;
      try {
        await api(`/api/agents/${encodeURIComponent(runBtn.dataset.mRunAgent)}/run`, {
          method: "POST",
          body: JSON.stringify({ params: { resume_text: $("#mResume")?.value.trim() || "" } })
        });
        await refreshMobile();
      } finally {
        runBtn.disabled = false;
      }
      return;
    }
    const appBtn = ev.target.closest("[data-m-approve]");
    if (appBtn) {
      await api(`/api/approvals/${encodeURIComponent(appBtn.dataset.mApprove)}/approve`, {
        method: "POST",
        body: JSON.stringify({ expected_content_hash: appBtn.dataset.mHash })
      });
      return void refreshMobile();
    }
    const rejBtn = ev.target.closest("[data-m-reject]");
    if (rejBtn) {
      await api(`/api/approvals/${encodeURIComponent(rejBtn.dataset.mReject)}/reject`, { method: "POST", body: "{}" });
      return void refreshMobile();
    }
    const readBtn = ev.target.closest("[data-m-read-notif]");
    if (readBtn) {
      await api(`/api/notifications/${encodeURIComponent(readBtn.dataset.mReadNotif)}/read`, { method: "POST" });
      return void refreshMobile();
    }
  });

  window.addEventListener("dm:mobile-auth-change", () => {
    connectSse();
    void refreshMobile();
  });
  window.addEventListener("online", () => { connectSse(); void refreshMobile(); });
  window.addEventListener("offline", () => { setConnStatus("offline"); });

  connectSse();
  void refreshMobile();
})();
