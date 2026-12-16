import { createHash, randomUUID } from "node:crypto";
import { AGENT_REGISTRY } from "./registry.js";

/**
 * Schema initialization, migrations, secret-redacting audit log helpers,
 * and relational persistence accessors for DocuMentor AI multi-agent system.
 */

const SENSITIVE_KEY_RE = /(password|token|secret|api_?key|authorization|hash|cookie|private)/i;

export function utcNow() {
  return new Date().toISOString();
}

export function sha256Hex(value) {
  return createHash("sha256").update(String(value ?? "")).digest("hex");
}

export function redactSecrets(input, depth = 0) {
  if (depth > 4) return "[truncated]";
  if (input === null || input === undefined) return input;
  if (typeof input === "string") {
    return input.replace(/(Bearer\s+)[A-Za-z0-9._~+/-]{12,}/gi, "$1[REDACTED]").slice(0, 2000);
  }
  if (Array.isArray(input)) {
    return input.slice(0, 40).map((item) => redactSecrets(item, depth + 1));
  }
  if (typeof input === "object") {
    const out = {};
    for (const [key, val] of Object.entries(input).slice(0, 40)) {
      out[key] = SENSITIVE_KEY_RE.test(key) ? "[REDACTED]" : redactSecrets(val, depth + 1);
    }
    return out;
  }
  return input;
}

export function safeJsonParse(raw, fallback = null) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function initAgentSchema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL DEFAULT '',
      target_role TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT 'Алматы',
      work_mode TEXT NOT NULL DEFAULT '',
      employment_type TEXT NOT NULL DEFAULT '',
      desired_level TEXT NOT NULL DEFAULT '',
      salary_expectation_kzt INTEGER,
      resume_summary TEXT NOT NULL DEFAULT '',
      skills_json TEXT NOT NULL DEFAULT '[]',
      mode TEXT NOT NULL DEFAULT 'production' CHECK(mode IN ('demo','production')),
      timezone TEXT NOT NULL DEFAULT 'Asia/Almaty',
      daily_budget_requests INTEGER NOT NULL DEFAULT 60,
      daily_budget_usd REAL NOT NULL DEFAULT 1.5,
      monthly_budget_usd REAL NOT NULL DEFAULT 25.0,
      quiet_hours_start TEXT NOT NULL DEFAULT '23:00',
      quiet_hours_end TEXT NOT NULL DEFAULT '08:00',
      notification_prefs_json TEXT NOT NULL DEFAULT '{"in_app":true,"web_push":true,"telegram":true,"frequency":"realtime","categories":["task","approval","incident","digest"]}',
      cloud_migrated_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      specialization TEXT NOT NULL,
      system_instructions TEXT NOT NULL,
      authority_limits TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'bot',
      version TEXT NOT NULL DEFAULT '1.0',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_configurations (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'inherit',
      schedule_interval_minutes INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, agent_id)
    );

    CREATE TABLE IF NOT EXISTS agent_permissions (
      agent_id TEXT PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      allowed_tools_json TEXT NOT NULL DEFAULT '[]',
      approval_required_tools_json TEXT NOT NULL DEFAULT '[]',
      max_steps INTEGER NOT NULL DEFAULT 6,
      timeout_ms INTEGER NOT NULL DEFAULT 45000
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      agent_id TEXT NOT NULL REFERENCES agents(id),
      parent_task_id TEXT,
      root_task_id TEXT,
      depth INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      task_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('CREATED','QUEUED','RUNNING','WAITING_APPROVAL','RETRYING','PAUSED','COMPLETED','FAILED','CANCELLED')),
      priority INTEGER NOT NULL DEFAULT 5,
      trigger_source TEXT NOT NULL DEFAULT 'manual',
      idempotency_key TEXT,
      params_json TEXT NOT NULL DEFAULT '{}',
      mode TEXT NOT NULL DEFAULT 'production' CHECK(mode IN ('demo','production')),
      current_stage TEXT NOT NULL DEFAULT '',
      progress INTEGER,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      next_retry_at TEXT,
      heartbeat_at TEXT,
      locked_by TEXT,
      timeout_ms INTEGER NOT NULL DEFAULT 60000,
      result_json TEXT,
      error_code TEXT,
      error_message TEXT,
      depends_on_json TEXT NOT NULL DEFAULT '[]',
      requires_approval INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      started_at TEXT,
      completed_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_idempotency
      ON tasks(owner_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tasks_owner_status ON tasks(owner_id, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tasks_queue ON tasks(status, next_retry_at, priority DESC, created_at ASC);

    CREATE TABLE IF NOT EXISTS task_steps (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      step_order INTEGER NOT NULL,
      step_key TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING','RUNNING','WAITING_APPROVAL','COMPLETED','FAILED','SKIPPED','CANCELLED')),
      detail TEXT NOT NULL DEFAULT '',
      started_at TEXT,
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_task_steps_task ON task_steps(task_id, step_order);

    CREATE TABLE IF NOT EXISTS task_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      agent_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_task_events_owner_seq ON task_events(owner_id, seq DESC);

    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      agent_id TEXT NOT NULL REFERENCES agents(id),
      attempt INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT '',
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      tokens_measured INTEGER NOT NULL DEFAULT 0,
      cost_usd REAL NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error_code TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_agent_runs_owner ON agent_runs(owner_id, started_at DESC);

    CREATE TABLE IF NOT EXISTS agent_memory (
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      memory_key TEXT NOT NULL,
      memory_value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (owner_id, agent_id, memory_key)
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      task_type TEXT NOT NULL,
      title TEXT NOT NULL,
      trigger_type TEXT NOT NULL DEFAULT 'interval' CHECK(trigger_type IN ('interval','daily','event')),
      event_name TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      interval_minutes INTEGER NOT NULL DEFAULT 360,
      daily_at_local TEXT NOT NULL DEFAULT '09:00',
      timezone TEXT NOT NULL DEFAULT 'Asia/Almaty',
      payload_json TEXT NOT NULL DEFAULT '{}',
      last_run_at TEXT,
      next_run_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_schedules_due ON schedules(enabled, trigger_type, next_run_at);

    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL REFERENCES agents(id),
      action_type TEXT NOT NULL,
      title TEXT NOT NULL,
      recipient TEXT NOT NULL DEFAULT '',
      payload_json TEXT NOT NULL DEFAULT '{}',
      content_hash TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      expected_outcome TEXT NOT NULL DEFAULT '',
      risk_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','EXPIRED','USED')),
      expires_at TEXT NOT NULL,
      decided_at TEXT,
      decided_by TEXT,
      edited_payload_json TEXT,
      decision_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_approvals_owner_status ON approvals(owner_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('info','normal','important','critical')),
      category TEXT NOT NULL DEFAULT 'task',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      approval_id TEXT REFERENCES approvals(id) ON DELETE SET NULL,
      actions_json TEXT NOT NULL DEFAULT '[]',
      dedupe_key TEXT,
      channel_status_json TEXT NOT NULL DEFAULT '{}',
      read_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe
      ON notifications(owner_id, dedupe_key)
      WHERE dedupe_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_notifications_owner ON notifications(owner_id, read_at, created_at DESC);

    CREATE TABLE IF NOT EXISTS notification_subscriptions (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel TEXT NOT NULL CHECK(channel IN ('web_push','telegram')),
      endpoint_or_chat_id TEXT NOT NULL DEFAULT '',
      subscription_json TEXT NOT NULL DEFAULT '{}',
      link_token TEXT,
      verified INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notif_subs_owner ON notification_subscriptions(owner_id, channel, enabled);

    CREATE TABLE IF NOT EXISTS usage_metrics (
      date_utc TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scope TEXT NOT NULL CHECK(scope IN ('career','ops')),
      agent_id TEXT NOT NULL REFERENCES agents(id),
      model TEXT NOT NULL,
      requests_count INTEGER NOT NULL DEFAULT 0,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_usd REAL NOT NULL DEFAULT 0,
      fallback_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (date_utc, owner_id, agent_id, model)
    );

    CREATE TABLE IF NOT EXISTS system_incidents (
      id TEXT PRIMARY KEY,
      severity TEXT NOT NULL CHECK(severity IN ('info','warning','critical')),
      component TEXT NOT NULL,
      title TEXT NOT NULL,
      diagnosis TEXT NOT NULL,
      recommended_action TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','WAITING_APPROVAL','RESOLVED')),
      approval_id TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      scope TEXT NOT NULL,
      agent_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS vacancies (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      external_id TEXT,
      source TEXT NOT NULL CHECK(source IN ('hh_api','manual','demo')),
      title TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      salary_from INTEGER,
      salary_to INTEGER,
      currency TEXT NOT NULL DEFAULT 'KZT',
      url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      skills_json TEXT NOT NULL DEFAULT '[]',
      match_score INTEGER,
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','matched','drafted','archived')),
      fetched_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_vacancies_owner_ext
      ON vacancies(owner_id, external_id)
      WHERE external_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS resume_versions (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vacancy_id TEXT REFERENCES vacancies(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      resume_text TEXT NOT NULL,
      cover_letter TEXT NOT NULL DEFAULT '',
      diff_summary TEXT NOT NULL DEFAULT '',
      is_base INTEGER NOT NULL DEFAULT 0,
      needs_fact_confirmation INTEGER NOT NULL DEFAULT 0,
      unverified_notes_json TEXT NOT NULL DEFAULT '[]',
      match_score INTEGER,
      created_by_agent TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vacancy_id TEXT REFERENCES vacancies(id) ON DELETE SET NULL,
      resume_version_id TEXT REFERENCES resume_versions(id) ON DELETE SET NULL,
      company TEXT NOT NULL,
      role_title TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      salary_text TEXT NOT NULL DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'saved' CHECK(stage IN ('saved','preparing','waiting_approval','applied','screening','interview','offer','rejected','archived')),
      deadline_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      recruiter_draft TEXT NOT NULL DEFAULT '',
      history_json TEXT NOT NULL DEFAULT '[]',
      approval_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_applications_owner ON applications(owner_id, stage, updated_at DESC);

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe idempotent column upgrades on existing `users` table
  const userCols = new Set(db.prepare("PRAGMA table_info(users)").all().map((c) => c.name));
  if (!userCols.has("role")) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
  if (!userCols.has("timezone")) db.exec("ALTER TABLE users ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Almaty'");

  // Seed canonical agent registry + tool permissions
  const now = utcNow();
  const upsertAgent = db.prepare(`
    INSERT INTO agents (id, code, scope, name, role, specialization, system_instructions, authority_limits, icon, version, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '1.0', ?)
    ON CONFLICT(id) DO UPDATE SET
      code=excluded.code,
      scope=excluded.scope,
      name=excluded.name,
      role=excluded.role,
      specialization=excluded.specialization,
      system_instructions=excluded.system_instructions,
      authority_limits=excluded.authority_limits,
      icon=excluded.icon,
      updated_at=excluded.updated_at
  `);
  const upsertPerms = db.prepare(`
    INSERT INTO agent_permissions (agent_id, scope, allowed_tools_json, approval_required_tools_json, max_steps, timeout_ms)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(agent_id) DO UPDATE SET
      scope=excluded.scope,
      allowed_tools_json=excluded.allowed_tools_json,
      approval_required_tools_json=excluded.approval_required_tools_json,
      max_steps=excluded.max_steps,
      timeout_ms=excluded.timeout_ms
  `);
  db.prepare("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)").run("001_multi_agent_core", now);

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const agent of AGENT_REGISTRY) {
      upsertAgent.run(
        agent.id,
        agent.code,
        agent.scope,
        agent.name,
        agent.role,
        agent.specialization,
        agent.systemInstructions,
        agent.authorityLimits,
        agent.icon,
        now
      );
      upsertPerms.run(
        agent.id,
        agent.scope,
        JSON.stringify(agent.allowedTools),
        JSON.stringify(agent.approvalRequiredTools),
        agent.maxSteps,
        agent.timeoutMs
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function ensureUserProfile(db, user) {
  const now = utcNow();
  const existing = db.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(user.id);
  if (!existing) {
    db.prepare(`
      INSERT INTO user_profiles (
        user_id, full_name, target_role, location, work_mode, employment_type,
        desired_level, salary_expectation_kzt, mode, timezone, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'production', 'Asia/Almaty', ?)
    `).run(
      user.id,
      user.name || "",
      user.target_role || "",
      user.location || "Алматы",
      user.work_mode || "",
      user.employment_type || "",
      user.desired_level || "",
      Number.isFinite(Number(user.salary_expectation_kzt)) && Number(user.salary_expectation_kzt) > 0 ? Number(user.salary_expectation_kzt) : null,
      now
    );
  }
  return db.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(user.id);
}

export function ensureUserAgentDefaults(db, user) {
  const now = utcNow();
  ensureUserProfile(db, user);
  const existingCfgCount = db.prepare("SELECT COUNT(*) AS cnt FROM agent_configurations WHERE user_id = ?").get(user.id).cnt;
  if (existingCfgCount === 0) {
    const insertCfg = db.prepare(`
      INSERT OR IGNORE INTO agent_configurations (user_id, agent_id, enabled, mode, schedule_interval_minutes, config_json, updated_at)
      VALUES (?, ?, ?, 'inherit', ?, '{}', ?)
    `);
    const role = user.role || "user";
    for (const agent of AGENT_REGISTRY) {
      if (agent.scope === "ops" && role !== "admin") continue;
      insertCfg.run(user.id, agent.id, 1, agent.defaultScheduleMinutes, now);
    }
  }
  const existingSchedCount = db.prepare("SELECT COUNT(*) AS cnt FROM schedules WHERE owner_id = ?").get(user.id).cnt;
  if (existingSchedCount === 0) {
    const insertSched = db.prepare(`
      INSERT INTO schedules (id, owner_id, scope, agent_id, task_type, title, trigger_type, event_name, enabled, interval_minutes, daily_at_local, timezone, payload_json, next_run_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Asia/Almaty', ?, ?, ?, ?)
    `);
    // Default user automation schedules disabled by default until user activates or configures, except lightweight daily check or event-driven rules
    insertSched.run(
      randomUUID(), user.id, "career", "agent-02-job-hunter", "hunt_vacancies",
      "Автопоиск подходящих вакансий (Казахстан)", "interval", "", 0, 360, "09:00",
      JSON.stringify({ city: user.location || "Алматы", min_match_score: 55, max_results: 8 }),
      new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(), now, now
    );
    insertSched.run(
      randomUUID(), user.id, "career", "agent-06-application-manager", "check_stale_applications",
      "Контроль сроков откликов и этапов воронки", "interval", "", 1, 720, "10:00",
      JSON.stringify({ stale_days: 3 }),
      new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(), now, now
    );
    if (user.role === "admin") {
      insertSched.run(
        randomUUID(), user.id, "ops", "agent-10-system-monitor", "system_health_check",
        "Автодиагностика API, БД и очередей", "interval", "", 1, 15, "00:00",
        "{}", new Date(Date.now() + 15 * 60 * 1000).toISOString(), now, now
      );
      insertSched.run(
        randomUUID(), user.id, "ops", "agent-09-operations-manager", "daily_owner_report",
        "Ежедневный операционный отчёт владельцу", "daily", "", 1, 1440, "09:00",
        "{}", new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), now, now
      );
    }
  }
}

export function writeAuditLog(db, { actorId, actorRole = "user", scope = "career", agentId = null, action, targetType, targetId = null, metadata = {} }) {
  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_role, scope, agent_id, action, target_type, target_id, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(),
    String(actorId || "system"),
    String(actorRole || "system"),
    String(scope || "career"),
    agentId,
    String(action),
    String(targetType),
    targetId,
    JSON.stringify(redactSecrets(metadata)),
    utcNow()
  );
}
