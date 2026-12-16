(() => {
  "use strict";

  const AUTH_TOKEN_KEY = "documentor-auth-token-v1";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  let eventSource = null;
  let lastEventSeq = 0;
  let reconnectAttempts = 0;
  let reconnectTimer = null;
  let lastSyncIso = null;
  let activeSubTab = "career";
  let stateCache = {
    isAdmin: false,
    agents: [],
    metrics: null,
    approvals: [],
    tasks: [],
    notifications: [],
    notifCaps: null,
    notifSubs: null,
    schedules: [],
    auditLogs: [],
    taskFilterAgent: "",
    taskFilterStatus: "",
    taskSearch: ""
  };

  function getAuthToken() {
    try { return localStorage.getItem(AUTH_TOKEN_KEY) || ""; } catch { return ""; }
  }

  function esc(val) {
    return String(val ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function formatTime(iso, tz = "Asia/Almaty") {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("ru-RU", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      }).format(new Date(iso));
    } catch {
      return String(iso).slice(11, 19);
    }
  }

  function formatDateTime(iso, tz = "Asia/Almaty") {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("ru-RU", {
        timeZone: tz,
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      }).format(new Date(iso));
    } catch {
      return String(iso).slice(0, 16);
    }
  }

  async function api(url, options = {}) {
    const token = getAuthToken();
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function updateConnectionPill(status) {
    const pill = $("#agentsConnPill");
    const navCount = $("#agentsNavCount");
    const metrics = stateCache.metrics;
    const pending = (metrics?.counters?.in_progress || 0) + (metrics?.counters?.waiting_decision || 0);
    if (navCount) navCount.textContent = String(pending);
    if (!pill) return;
    const tz = metrics?.timezone || "Asia/Almaty";
    const timeStr = lastSyncIso ? formatTime(lastSyncIso, tz) : "—";
    if (status === "live") {
      pill.className = "agents-conn-pill is-live";
      pill.textContent = `Live · SSE · обновлено ${timeStr}`;
    } else if (status === "offline") {
      pill.className = "agents-conn-pill is-offline";
      pill.textContent = `Нет связи · послед. обновление ${timeStr}`;
    } else {
      pill.className = "agents-conn-pill is-connecting";
      pill.textContent = `Подключение… · послед. обновление ${timeStr}`;
    }
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
    return output;
  }

  function renderView() {
    const guestGate = $("#agentsGuestGate");
    const workspace = $("#agentsWorkspace");
    const hasToken = Boolean(getAuthToken());
    if (!hasToken) {
      if (guestGate) guestGate.hidden = false;
      if (workspace) workspace.hidden = true;
      return;
    }
    if (guestGate) guestGate.hidden = true;
    if (workspace) workspace.hidden = false;

    const m = stateCache.metrics;
    const tz = m?.timezone || "Asia/Almaty";
    const mode = m?.mode || "production";

    const kpiDone = $("#kpiDoneToday");
    const kpiRun = $("#kpiInProgress");
    const kpiWait = $("#kpiWaitingDecision");
    const kpiErr = $("#kpiErrorsCount");
    const kpiAuto = $("#kpiAutomationsCount");
    const kpiBudget = $("#kpiBudgetText");
    if (kpiDone) kpiDone.textContent = String(m?.counters?.completed_today ?? 0);
    if (kpiRun) kpiRun.textContent = String(m?.counters?.in_progress ?? 0);
    if (kpiWait) kpiWait.textContent = String(m?.counters?.waiting_decision ?? 0);
    if (kpiErr) kpiErr.textContent = String(m?.counters?.errors ?? 0);
    if (kpiAuto) kpiAuto.textContent = String(m?.counters?.active_automations ?? 0);
    if (kpiBudget && m?.budget) {
      kpiBudget.textContent = `${m.budget.today_requests}/${m.budget.daily_budget_requests} запр. · ${m.budget.today_tokens} ток.`;
    }

    const modeBadge = $("#agentsModeBadge");
    if (modeBadge) {
      modeBadge.textContent = mode === "demo" ? "DEMO РЕЖИМ" : "PRODUCTION РЕЖИМ";
      modeBadge.className = `agents-mode-badge ${mode === "demo" ? "is-demo" : "is-prod"}`;
    }

    const roleHeading = $("#agentsViewTitle");
    if (roleHeading) {
      roleHeading.textContent = stateCache.isAdmin ? "AI Command Center · Офис и Операции" : "ИИ-агенты · Карьерный офис";
    }

    const opsTabBtn = $("#agentsSubTabOps");
    if (opsTabBtn) opsTabBtn.hidden = !stateCache.isAdmin;

    const la = m?.live_activity;
    const liveBar = $("#agentsLiveActivityBar");
    if (liveBar) {
      if (la) {
        liveBar.hidden = false;
        const pct = typeof la.progress === "number" ? `${la.progress}%` : "В процессе";
        const pctWidth = typeof la.progress === "number" ? `${Math.max(8, Math.min(100, la.progress))}%` : "42%";
        liveBar.innerHTML = `
          <div class="live-act-head">
            <span class="live-act-dot"></span>
            <strong>DOCUMENTOR AI · ${esc(la.agent_id)}</strong>
            <span class="live-act-time">${esc(formatTime(la.updated_at, tz))}</span>
          </div>
          <p>${esc(la.title)} — ${esc(la.stage)} (${esc(pct)})</p>
          <div class="live-act-track ${typeof la.progress !== "number" ? "is-indeterminate" : ""}"><span style="width:${pctWidth}"></span></div>
        `;
      } else {
        liveBar.hidden = true;
      }
    }

    $$("[data-agents-subtab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.agentsSubtab === activeSubTab);
    });
    $$("[data-agents-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.agentsPanel !== activeSubTab;
    });

    renderApprovals(tz);
    renderAgentCards("career", "#careerAgentsGrid", tz);
    if (stateCache.isAdmin) renderAgentCards("ops", "#opsAgentsGrid", tz);
    renderOpsOverview(tz);
    renderFeedAndHistory(tz);
    renderNotifications(tz);
    renderSettings(tz);
  }

  function statusBadge(status) {
    const map = {
      IDLE: ["Ожидает", "idle"],
      CREATED: ["Создана", "queued"],
      QUEUED: ["В очереди", "queued"],
      RUNNING: ["В работе", "running"],
      WAITING_APPROVAL: ["Ждёт решения", "waiting"],
      RETRYING: ["Повтор", "waiting"],
      PAUSED: ["Пауза", "paused"],
      COMPLETED: ["Выполнено", "done"],
      FAILED: ["Ошибка", "error"],
      CANCELLED: ["Отменена", "paused"]
    };
    const [label, cls] = map[status] || [status, "idle"];
    return `<span class="agent-status-pill is-${cls}">${esc(label)}</span>`;
  }

  function renderAgentCards(scope, selector, tz) {
    const root = $(selector);
    if (!root) return;
    const items = stateCache.agents.filter((a) => a.scope === scope);
    if (!items.length) {
      root.innerHTML = `<p class="empty-note">Агенты для этой области не найдены.</p>`;
      return;
    }
    root.innerHTML = items.map((agent) => {
      const cur = agent.current_task;
      const pct = cur && typeof cur.progress === "number" ? cur.progress : null;
      const progressMarkup = cur?.status === "RUNNING" || cur?.status === "WAITING_APPROVAL"
        ? `<div class="agent-progress ${pct === null ? "is-indeterminate" : ""}"><span style="width:${pct ?? 45}%"></span></div>`
        : "";
      return `
        <article class="panel agent-card ${!agent.enabled ? "is-disabled" : ""}">
          <div class="agent-card-top">
            <span class="agent-code-badge">${esc(agent.code)}</span>
            <div class="agent-card-titles">
              <strong>${esc(agent.name)}</strong>
              <small>${esc(agent.role)}</small>
            </div>
            ${statusBadge(agent.enabled ? agent.status : "PAUSED")}
          </div>
          <p class="agent-spec">${esc(agent.specialization)}</p>
          <div class="agent-cur-box">
            <div class="agent-cur-row">
              <span>${cur ? esc(cur.current_stage || cur.title) : "Готов к запуску по требованию или расписанию"}</span>
              ${cur ? `<time>${esc(formatTime(cur.updated_at, tz))}</time>` : ""}
            </div>
            ${progressMarkup}
            ${cur?.error_message ? `<p class="agent-err-line">${esc(cur.error_message)}</p>` : ""}
          </div>
          <div class="agent-card-foot">
            <span class="agent-stat-line">Запусков: <b>${agent.metrics.total_runs}</b> · Успешно: <b>${agent.metrics.completed}</b></span>
            <div class="agent-card-actions">
              <button type="button" class="secondary-button small-btn" data-inspect-agent="${esc(agent.id)}">Подробнее</button>
              <button type="button" class="primary-button small-btn" data-run-agent="${esc(agent.id)}">Запустить</button>
            </div>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderApprovals(tz) {
    const list = $("#approvalsCenterList");
    const badge = $("#approvalsPendingCount");
    if (!list) return;
    const pending = stateCache.approvals.filter((a) => a.status === "PENDING");
    if (badge) badge.textContent = String(pending.length);
    if (!pending.length) {
      list.innerHTML = `<div class="empty-state-box">Ожидающих решений нет. Все значимые внешние действия и инциденты контролируются здесь.</div>`;
      return;
    }
    list.innerHTML = pending.map((ap) => `
      <article class="panel approval-card">
        <div class="approval-head">
          <span class="approval-agent-tag">${esc(ap.agent_name)}</span>
          <time>До ${esc(formatDateTime(ap.expires_at, tz))}</time>
        </div>
        <h4>${esc(ap.title)}</h4>
        <div class="approval-meta-grid">
          <div><span>Действие:</span> <b>${esc(ap.action_type)}</b></div>
          <div><span>Получатель:</span> <b>${esc(ap.recipient || "—")}</b></div>
          <div><span>Причина:</span> ${esc(ap.reason || "—")}</div>
          <div><span>Ожидаемый результат:</span> ${esc(ap.expected_outcome || "—")}</div>
          <div class="approval-risk"><span>Последствия:</span> ${esc(ap.risk_note || "—")}</div>
        </div>
        <details class="approval-payload-details">
          <summary>Посмотреть передаваемые данные</summary>
          <pre>${esc(JSON.stringify(ap.payload, null, 2))}</pre>
        </details>
        <div class="approval-actions">
          <button type="button" class="primary-button small-btn" data-approve-id="${esc(ap.id)}" data-approve-hash="${esc(ap.content_hash)}">Подтвердить</button>
          <button type="button" class="secondary-button small-btn" data-edit-approve-id="${esc(ap.id)}" data-approve-hash="${esc(ap.content_hash)}">Редактировать</button>
          <button type="button" class="danger-text-button" data-reject-id="${esc(ap.id)}">Отклонить</button>
        </div>
      </article>
    `).join("");
  }

  function renderOpsOverview(tz) {
    const box = $("#opsStatsGrid");
    if (!box || !stateCache.isAdmin) return;
    const ops = stateCache.metrics?.ops;
    const incidents = ops?.incidents || [];
    const logs = stateCache.auditLogs || [];
    box.innerHTML = `
      <div class="ops-stat-row">
        <div class="panel ops-mini"><span>Пользователей в БД</span><strong>${ops?.platform_users ?? 0}</strong></div>
        <div class="panel ops-mini"><span>Задач сегодня</span><strong>${ops?.platform_tasks_today ?? 0}</strong></div>
        <div class="panel ops-mini"><span>Ошибок сегодня</span><strong>${ops?.platform_errors_today ?? 0}</strong></div>
        <div class="panel ops-mini"><span>Открытых инцидентов</span><strong>${ops?.open_incidents ?? 0}</strong></div>
      </div>
      <div class="panel ops-incidents-box">
        <div class="ops-box-head">
          <strong>Системные инциденты (System Monitor)</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="secondary-button small-btn" id="runOwnerReportBtn">Отчёт владельцу</button>
            <button type="button" class="secondary-button small-btn" id="runSimulateIncidentBtn">Симуляция инцидента</button>
          </div>
        </div>
        ${incidents.length ? incidents.map((inc) => `
          <div class="incident-row is-${esc(inc.severity)}">
            <div><strong>${esc(inc.title)}</strong> <small>[${esc(inc.status)}]</small><p>${esc(inc.diagnosis)}</p></div>
            <time>${esc(formatDateTime(inc.created_at, tz))}</time>
          </div>
        `).join("") : `<p class="empty-note">Активных системных инцидентов нет.</p>`}
      </div>
      <div class="panel ops-audit-box">
        <strong>Журнал аудита безопасности (секреты скрыты)</strong>
        <div class="audit-scroll">
          ${logs.slice(0, 12).map((l) => `<div class="audit-line"><span>${esc(formatTime(l.created_at, tz))}</span> <b>${esc(l.action)}</b> · ${esc(l.agent_id || l.target_type)} · role=${esc(l.actor_role)}</div>`).join("") || `<p class="empty-note">Записей пока нет.</p>`}
        </div>
      </div>
    `;
  }

  function renderFeedAndHistory(tz) {
    const feedEl = $("#agentsLiveFeed");
    const feed = stateCache.metrics?.recent_events || [];
    if (feedEl) {
      feedEl.innerHTML = feed.length
        ? feed.slice(0, 20).map((ev) => `
            <div class="feed-item">
              <time>${esc(formatTime(ev.created_at, tz))}</time>
              <span class="feed-msg">${esc(ev.message)}</span>
            </div>
          `).join("")
        : `<p class="empty-note">Лента пуста. Запустите Supervisor или любого агента.</p>`;
    }

    const tasksEl = $("#agentsTaskHistory");
    if (!tasksEl) return;
    const tasks = stateCache.tasks || [];
    tasksEl.innerHTML = tasks.length
      ? tasks.map((t) => `
          <article class="panel task-history-card">
            <div class="task-hist-top">
              <div>
                <strong>${esc(t.title)}</strong>
                <small>${esc(t.agent_id)} · ${esc(formatDateTime(t.created_at, tz))} · ${esc(t.mode?.toUpperCase())} · попыток: ${t.attempts}/${t.max_attempts}</small>
              </div>
              ${statusBadge(t.status)}
            </div>
            <p class="task-hist-stage">${esc(t.current_stage)}${t.error_code ? ` [${esc(t.error_code)}: ${esc(t.error_message)}]` : ""}</p>
            <div class="task-hist-actions">
              <button type="button" class="text-button" data-inspect-task="${esc(t.id)}">Этапы и результат</button>
              ${["QUEUED", "RUNNING", "RETRYING", "PAUSED", "WAITING_APPROVAL"].includes(t.status) ? `<button type="button" class="danger-text-button" data-cancel-task="${esc(t.id)}">Отменить</button>` : ""}
              ${["FAILED", "PAUSED"].includes(t.status) ? `<button type="button" class="secondary-button small-btn" data-retry-task="${esc(t.id)}">Повторить</button>` : ""}
            </div>
          </article>
        `).join("")
      : `<div class="empty-state-box">Задачи по текущим фильтрам не найдены.</div>`;
  }

  function renderNotifications(tz) {
    const root = $("#agentsNotificationsList");
    const badge = $("#notifUnreadCount");
    const list = stateCache.notifications || [];
    const unread = list.filter((n) => !n.read_at).length;
    if (badge) badge.textContent = String(unread);
    if (!root) return;
    if (!list.length) {
      root.innerHTML = `<div class="empty-state-box">Уведомлений пока нет. Когда агенты найдут вакансии, подготовят отклик или зафиксируют инцидент — события появятся здесь.</div>`;
      return;
    }
    root.innerHTML = list.map((n) => `
      <article class="panel notif-card ${n.read_at ? "is-read" : "is-unread"} priority-${esc(n.priority)}">
        <div class="notif-top">
          <span class="notif-kicker">DOCUMENTOR AI · ${esc(n.agent_id)}</span>
          <span class="notif-prio">${esc(n.priority)}</span>
          <time>${esc(formatDateTime(n.created_at, tz))}</time>
        </div>
        <strong>${esc(n.title)}</strong>
        <p>${esc(n.body)}</p>
        <div class="notif-actions">
          ${n.approval_id ? `<button type="button" class="primary-button small-btn" data-jump-approvals>Открыть подтверждение</button>` : ""}
          ${!n.read_at ? `<button type="button" class="text-button" data-mark-read="${esc(n.id)}">Отметить прочитанным</button>` : `<small>Прочитано</small>`}
        </div>
      </article>
    `).join("");
  }

  function renderSettings(tz) {
    const prof = stateCache.metrics?.profile_settings;
    if (prof) {
      const modeSel = $("#officeModeSelect");
      const tzSel = $("#officeTimezoneSelect");
      const reqInp = $("#officeBudgetReqs");
      const usdInp = $("#officeBudgetUsd");
      const qStart = $("#officeQuietStart");
      const qEnd = $("#officeQuietEnd");
      if (modeSel && modeSel.dataset.dirty !== "1") modeSel.value = prof.mode || "production";
      if (tzSel && tzSel.dataset.dirty !== "1") tzSel.value = prof.timezone || "Asia/Almaty";
      if (reqInp && reqInp.dataset.dirty !== "1") reqInp.value = String(prof.daily_budget_requests ?? 60);
      if (usdInp && usdInp.dataset.dirty !== "1") usdInp.value = String(prof.daily_budget_usd ?? 1.5);
      if (qStart && qStart.dataset.dirty !== "1") qStart.value = prof.quiet_hours_start || "23:00";
      if (qEnd && qEnd.dataset.dirty !== "1") qEnd.value = prof.quiet_hours_end || "08:00";
    }

    const caps = stateCache.notifCaps;
    const subs = stateCache.notifSubs;
    const pushStatus = $("#webPushStatusText");
    if (pushStatus) {
      pushStatus.textContent = !caps?.web_push_configured
        ? "На сервере не заданы VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY — Web Push отключён в конфигурации сервера."
        : `VAPID активен · подписок устройства: ${subs?.web_push_count ?? 0}`;
    }
    const tgStatus = $("#telegramStatusText");
    if (tgStatus) {
      tgStatus.textContent = subs?.telegram_linked
        ? `Telegram привязан${subs.telegram_username ? ` (@${subs.telegram_username})` : ""}.`
        : (caps?.telegram_configured ? "Бот настроен на сервере. Получите код и отправьте боту /start." : "На сервере не задан TELEGRAM_BOT_TOKEN — сначала укажите токен бота в переменных окружения.");
    }

    const schedRoot = $("#agentsSchedulesList");
    if (schedRoot) {
      schedRoot.innerHTML = stateCache.schedules.map((s) => `
        <div class="schedule-row">
          <div>
            <strong>${esc(s.title)}</strong>
            <small>${esc(s.agent_id)} · интервал: ${esc(s.interval_minutes)} мин · часовой пояс: ${esc(s.timezone)} · след.: ${esc(formatDateTime(s.next_run_at, tz))}</small>
          </div>
          <label class="switch-label">
            <input type="checkbox" data-toggle-schedule="${esc(s.id)}" ${s.enabled ? "checked" : ""}>
            <span>${s.enabled ? "Вкл" : "Выкл"}</span>
          </label>
        </div>
      `).join("") || `<p class="empty-note">Расписания не найдены.</p>`;
    }
  }

  async function refreshAll() {
    if (!getAuthToken()) {
      renderView();
      return;
    }
    try {
      const taskQuery = new URLSearchParams({ limit: "25" });
      if (stateCache.taskFilterAgent) taskQuery.set("agent_id", stateCache.taskFilterAgent);
      if (stateCache.taskFilterStatus) taskQuery.set("status", stateCache.taskFilterStatus);
      if (stateCache.taskSearch) taskQuery.set("q", stateCache.taskSearch);

      const [agentsRes, metricsRes, approvalsRes, tasksRes, notifRes, schedRes] = await Promise.all([
        api("/api/agents"),
        api("/api/metrics"),
        api("/api/approvals?status=PENDING"),
        api(`/api/tasks?${taskQuery.toString()}`),
        api("/api/notifications?limit=40"),
        api("/api/schedules")
      ]);
      stateCache.isAdmin = Boolean(agentsRes.is_admin);
      stateCache.agents = agentsRes.agents || [];
      stateCache.metrics = metricsRes;
      stateCache.approvals = approvalsRes.approvals || [];
      stateCache.tasks = tasksRes.tasks || [];
      stateCache.notifications = notifRes.notifications || [];
      stateCache.notifCaps = notifRes.capabilities || null;
      stateCache.notifSubs = notifRes.subscriptions || null;
      stateCache.schedules = schedRes.schedules || [];
      if (metricsRes.recent_events?.[0]?.seq) {
        lastEventSeq = Math.max(lastEventSeq, metricsRes.recent_events[0].seq);
      }
      if (stateCache.isAdmin) {
        try {
          const auditRes = await api("/api/admin/audit-logs");
          stateCache.auditLogs = auditRes.audit_logs || [];
        } catch {}
      }
      lastSyncIso = new Date().toISOString();
      updateConnectionPill(eventSource?.readyState === 1 ? "live" : "connecting");
      renderView();
    } catch (err) {
      if (err.status === 401) renderView();
      updateConnectionPill("offline");
    }
  }

  function closeSse() {
    clearTimeout(reconnectTimer);
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  }

  function connectSse() {
    closeSse();
    const token = getAuthToken();
    if (!token) {
      updateConnectionPill("offline");
      return;
    }
    updateConnectionPill("connecting");
    const url = `/api/events?token=${encodeURIComponent(token)}${lastEventSeq ? `&after_seq=${lastEventSeq}` : ""}`;
    eventSource = new EventSource(url);
    eventSource.addEventListener("connected", () => {
      reconnectAttempts = 0;
      lastSyncIso = new Date().toISOString();
      updateConnectionPill("live");
    });
    eventSource.addEventListener("agent_event", (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.seq) lastEventSeq = Math.max(lastEventSeq, data.seq);
      } catch {}
      lastSyncIso = new Date().toISOString();
      void refreshAll();
    });
    eventSource.onerror = () => {
      updateConnectionPill("offline");
      closeSse();
      const delay = Math.min(20_000, 2000 * (2 ** Math.min(4, reconnectAttempts)));
      reconnectAttempts += 1;
      reconnectTimer = setTimeout(connectSse, delay);
    };
  }

  async function inspectAgent(agentId) {
    const dialog = $("#agentDetailDialog");
    const body = $("#agentDetailBody");
    if (!dialog || !body) return;
    body.innerHTML = `<p>Загрузка данных агента…</p>`;
    dialog.showModal();
    try {
      const data = await api(`/api/agents/${encodeURIComponent(agentId)}`);
      const a = data.agent;
      body.innerHTML = `
        <span class="panel-kicker">АГЕНТ ${esc(a.code)} · ${esc(a.scope.toUpperCase())}</span>
        <h2>${esc(a.name)}</h2>
        <p>${esc(a.role)} — ${esc(a.specialization)}</p>
        <div class="detail-grid">
          <div><strong>Системные инструкции:</strong><p>${esc(a.systemInstructions)}</p></div>
          <div><strong>Ограничения полномочий:</strong><p>${esc(a.authorityLimits)}</p></div>
          <div><strong>Разрешённые инструменты:</strong><p><code>${esc((a.allowedTools || []).join(", "))}</code></p></div>
          <div><strong>Требуют подтверждения:</strong><p><code>${esc((a.approvalRequiredTools || []).join(", ") || "нет")}</code></p></div>
          <div><strong>Память агента (${data.memory.length}):</strong><pre>${esc(JSON.stringify(data.memory, null, 2))}</pre></div>
          <div><strong>Последние запуски (${data.runs.length}):</strong><pre>${esc(JSON.stringify(data.runs.slice(0, 6), null, 2))}</pre></div>
        </div>
      `;
    } catch (err) {
      body.innerHTML = `<p class="account-error">${esc(err.message)}</p>`;
    }
  }

  async function inspectTask(taskId) {
    const dialog = $("#agentDetailDialog");
    const body = $("#agentDetailBody");
    if (!dialog || !body) return;
    body.innerHTML = `<p>Загрузка задачи…</p>`;
    dialog.showModal();
    try {
      const data = await api(`/api/tasks/${encodeURIComponent(taskId)}`);
      const t = data.task;
      body.innerHTML = `
        <span class="panel-kicker">ЗАДАЧА · ${esc(t.status)}</span>
        <h2>${esc(t.title)}</h2>
        <p>Агент: <b>${esc(t.agent_id)}</b> · Режим: <b>${esc(t.mode)}</b> · Попыток: ${t.attempts}/${t.max_attempts}</p>
        ${t.error_message ? `<p class="account-error">${esc(t.error_code)}: ${esc(t.error_message)}</p>` : ""}
        <div class="task-steps-list">
          ${(t.steps || []).map((s) => `<div class="task-step-row"><strong>${esc(s.step_order)}. ${esc(s.title)}</strong> <span>[${esc(s.status)}]</span><small>${esc(s.detail)}</small></div>`).join("")}
        </div>
        <details open class="approval-payload-details">
          <summary>Результат выполнения</summary>
          <pre>${esc(JSON.stringify(t.result, null, 2))}</pre>
        </details>
      `;
    } catch (err) {
      body.innerHTML = `<p class="account-error">${esc(err.message)}</p>`;
    }
  }

  async function subscribeWebPush() {
    const status = $("#webPushStatusText");
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      if (status) status.textContent = "Браузер не поддерживает Web Push (на iOS откройте сайт через «На экран Домой»).";
      return;
    }
    const pubKey = stateCache.notifCaps?.vapid_public_key;
    if (!pubKey) {
      if (status) status.textContent = "На сервере не настроены VAPID-ключи (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).";
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      if (status) status.textContent = "Разрешение на уведомления не выдано пользователем.";
      return;
    }
    const reg = await navigator.serviceWorker.register("/sw.js");
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(pubKey)
    });
    await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "web_push", subscription: sub.toJSON() }) });
    await refreshAll();
  }

  function bindUi() {
    $("#agentsGuestSignInBtn")?.addEventListener("click", () => $("#topbarProfileButton")?.click());
    $("#closeAgentDetailBtn")?.addEventListener("click", () => $("#agentDetailDialog")?.close());
    $("#agentDetailDialog")?.addEventListener("click", (ev) => {
      if (ev.target === $("#agentDetailDialog")) $("#agentDetailDialog").close();
    });

    $("#supervisorLaunchForm")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const query = $("#supervisorGoalInput")?.value.trim() || "Frontend";
      const minSalary = Number($("#supervisorSalaryInput")?.value || 700000) || 0;
      const city = $("#supervisorCityInput")?.value.trim() || "Алматы";
      const resumeText = $("#resumeText")?.value.trim() || "";
      await api("/api/agents/agent-01-supervisor/run", {
        method: "POST",
        body: JSON.stringify({
          title: `Supervisor: ${query} (${city}, от ${minSalary.toLocaleString("ru-RU")} ₸)`,
          params: { query, min_salary_kzt: minSalary, city, resume_text: resumeText }
        })
      });
      await refreshAll();
    });

    $("#supervisorPresetBtn")?.addEventListener("click", () => {
      if ($("#supervisorGoalInput")) $("#supervisorGoalInput").value = "Frontend (React / TypeScript)";
      if ($("#supervisorSalaryInput")) $("#supervisorSalaryInput").value = "700000";
      if ($("#supervisorCityInput")) $("#supervisorCityInput").value = "Алматы";
      $("#supervisorLaunchForm")?.requestSubmit();
    });

    $("#agentsView")?.addEventListener("click", async (ev) => {
      const subBtn = ev.target.closest("[data-agents-subtab]");
      if (subBtn) {
        activeSubTab = subBtn.dataset.agentsSubtab;
        renderView();
        return;
      }
      const runBtn = ev.target.closest("[data-run-agent]");
      if (runBtn) {
        runBtn.disabled = true;
        try {
          const id = runBtn.dataset.runAgent;
          await api(`/api/agents/${encodeURIComponent(id)}/run`, {
            method: "POST",
            body: JSON.stringify({ params: { resume_text: $("#resumeText")?.value.trim() || "" } })
          });
          await refreshAll();
        } catch (err) {
          alert(err.message);
        } finally {
          runBtn.disabled = false;
        }
        return;
      }
      const inspectAgentBtn = ev.target.closest("[data-inspect-agent]");
      if (inspectAgentBtn) return void inspectAgent(inspectAgentBtn.dataset.inspectAgent);
      const inspectTaskBtn = ev.target.closest("[data-inspect-task]");
      if (inspectTaskBtn) return void inspectTask(inspectTaskBtn.dataset.inspectTask);
      const cancelBtn = ev.target.closest("[data-cancel-task]");
      if (cancelBtn) {
        await api(`/api/tasks/${encodeURIComponent(cancelBtn.dataset.cancelTask)}/cancel`, { method: "POST" });
        return void refreshAll();
      }
      const retryBtn = ev.target.closest("[data-retry-task]");
      if (retryBtn) {
        await api(`/api/tasks/${encodeURIComponent(retryBtn.dataset.retryTask)}/retry`, { method: "POST" });
        return void refreshAll();
      }
      const appBtn = ev.target.closest("[data-approve-id]");
      if (appBtn) {
        await api(`/api/approvals/${encodeURIComponent(appBtn.dataset.approveId)}/approve`, {
          method: "POST",
          body: JSON.stringify({ expected_content_hash: appBtn.dataset.approveHash })
        });
        return void refreshAll();
      }
      const editAppBtn = ev.target.closest("[data-edit-approve-id]");
      if (editAppBtn) {
        const ap = stateCache.approvals.find((x) => x.id === editAppBtn.dataset.editApproveId);
        if (!ap) return;
        const editedDraft = window.prompt("Отредактируйте текст сопроводительного/сообщения перед подтверждением:", ap.payload?.recruiter_draft || "");
        if (editedDraft === null) return;
        await api(`/api/approvals/${encodeURIComponent(ap.id)}/approve`, {
          method: "POST",
          body: JSON.stringify({
            expected_content_hash: editAppBtn.dataset.approveHash,
            edited_payload: { ...ap.payload, recruiter_draft: editedDraft }
          })
        });
        return void refreshAll();
      }
      const rejBtn = ev.target.closest("[data-reject-id]");
      if (rejBtn) {
        const reason = window.prompt("Причина отклонения (необязательно):", "") || "";
        await api(`/api/approvals/${encodeURIComponent(rejBtn.dataset.rejectId)}/reject`, {
          method: "POST",
          body: JSON.stringify({ decision_note: reason })
        });
        return void refreshAll();
      }
      const readBtn = ev.target.closest("[data-mark-read]");
      if (readBtn) {
        await api(`/api/notifications/${encodeURIComponent(readBtn.dataset.markRead)}/read`, { method: "POST" });
        return void refreshAll();
      }
      if (ev.target.closest("[data-jump-approvals]")) {
        activeSubTab = "career";
        renderView();
        $("#approvalsCenterList")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (ev.target.id === "markAllNotifReadBtn") {
        await api("/api/notifications/read-all", { method: "POST" });
        return void refreshAll();
      }
      if (ev.target.id === "testNotifBtn") {
        await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "test_in_app" }) });
        return void refreshAll();
      }
      if (ev.target.id === "runOwnerReportBtn") {
        await api("/api/agents/agent-09-operations-manager/run", { method: "POST", body: "{}" });
        return void refreshAll();
      }
      if (ev.target.id === "runSimulateIncidentBtn") {
        await api("/api/agents/agent-10-system-monitor/run", { method: "POST", body: JSON.stringify({ params: { simulate_incident: true } }) });
        return void refreshAll();
      }
    });

    $("#agentsView")?.addEventListener("change", async (ev) => {
      const schedToggle = ev.target.closest("[data-toggle-schedule]");
      if (schedToggle) {
        await api(`/api/schedules/${encodeURIComponent(schedToggle.dataset.toggleSchedule)}`, {
          method: "PATCH",
          body: JSON.stringify({ enabled: schedToggle.checked })
        });
        await refreshAll();
      }
    });

    $("#officeSettingsForm")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      await api("/api/office/settings", {
        method: "PATCH",
        body: JSON.stringify({
          mode: $("#officeModeSelect")?.value || "production",
          timezone: $("#officeTimezoneSelect")?.value || "Asia/Almaty",
          daily_budget_requests: Number($("#officeBudgetReqs")?.value || 60),
          daily_budget_usd: Number($("#officeBudgetUsd")?.value || 1.5),
          quiet_hours_start: $("#officeQuietStart")?.value || "23:00",
          quiet_hours_end: $("#officeQuietEnd")?.value || "08:00"
        })
      });
      ["#officeModeSelect", "#officeTimezoneSelect", "#officeBudgetReqs", "#officeBudgetUsd", "#officeQuietStart", "#officeQuietEnd"].forEach((s) => {
        if ($(s)) delete $(s).dataset.dirty;
      });
      await refreshAll();
    });

    ["#officeModeSelect", "#officeTimezoneSelect", "#officeBudgetReqs", "#officeBudgetUsd", "#officeQuietStart", "#officeQuietEnd"].forEach((s) => {
      $(s)?.addEventListener("input", () => { $(s).dataset.dirty = "1"; });
    });

    $("#enableWebPushBtn")?.addEventListener("click", () => { void subscribeWebPush(); });
    $("#telegramGetCodeBtn")?.addEventListener("click", async () => {
      const out = await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "telegram_link" }) });
      const box = $("#telegramCodeResult");
      if (box) {
        box.hidden = false;
        box.textContent = `Отправьте вашему Telegram-боту команду: /start ${out.code}`;
      }
    });
    $("#telegramCheckBtn")?.addEventListener("click", async () => {
      const out = await api("/api/notifications/subscribe", { method: "POST", body: JSON.stringify({ channel: "telegram_verify" }) });
      const box = $("#telegramCodeResult");
      if (box) {
        box.hidden = false;
        box.textContent = out.linked ? `Готово! Привязан chat_id: ${out.chat_id}` : `Привязка ещё не подтверждена (${out.reason}).`;
      }
      await refreshAll();
    });

    $("#migrateLocalToCloudBtn")?.addEventListener("click", async () => {
      const resumeText = $("#resumeText")?.value.trim() || "";
      let apps = [];
      try {
        const rawKey = Object.keys(localStorage).find((k) => k.startsWith("documentor-applications-v1"));
        if (rawKey) apps = JSON.parse(localStorage.getItem(rawKey) || "[]");
      } catch {}
      const out = await api("/api/career-vault/migrate", {
        method: "POST",
        body: JSON.stringify({ consent: true, resume_text: resumeText, applications: Array.isArray(apps) ? apps : [] })
      });
      const st = $("#cloudMigrationStatus");
      if (st) st.textContent = `Перенесено с вашего согласия: версий резюме=${out.migrated_versions}, откликов=${out.migrated_applications}.`;
      await refreshAll();
    });

    $("#deleteCloudVaultBtn")?.addEventListener("click", async () => {
      if (!window.confirm("Удалить перенесённые резюме, вакансии и отклики с сервера?")) return;
      await api("/api/career-vault/data", { method: "DELETE" });
      const st = $("#cloudMigrationStatus");
      if (st) st.textContent = "Облачные карьерные данные удалены.";
      await refreshAll();
    });

    $("#taskFilterAgent")?.addEventListener("change", (ev) => { stateCache.taskFilterAgent = ev.target.value; void refreshAll(); });
    $("#taskFilterStatus")?.addEventListener("change", (ev) => { stateCache.taskFilterStatus = ev.target.value; void refreshAll(); });
    $("#taskSearchInput")?.addEventListener("input", (ev) => { stateCache.taskSearch = ev.target.value.trim(); void refreshAll(); });
  }

  window.addEventListener("online", () => { connectSse(); void refreshAll(); });
  window.addEventListener("offline", () => { updateConnectionPill("offline"); });
  window.addEventListener("dm:auth-change", () => {
    connectSse();
    void refreshAll();
  });
  window.addEventListener("dm:route-change", (ev) => {
    if (ev.detail?.route === "agents") {
      void refreshAll();
      if (!eventSource && getAuthToken()) connectSse();
    }
  });

  bindUi();
  if (getAuthToken()) {
    connectSse();
    void refreshAll();
  }
})();
