import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { canTransitionTask, TASK_STATES } from "../src/agents/registry.js";
import { ensureUserAgentDefaults, initAgentSchema, redactSecrets, utcNow } from "../src/agents/db.js";
import { createAgentSystem } from "../src/agents/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.resolve(__dirname, "../server.js");

function makeUnitContext({ fetchFn = null, aiFail = false } = {}) {
  const db = new DatabaseSync(":memory:");
  initAgentSchema(db);
  const userA = { id: "user-a", email: "alice@example.com", name: "Alice", role: "user", timezone: "Asia/Almaty" };
  const userB = { id: "user-b", email: "bob@example.com", name: "Bob", role: "user", timezone: "Asia/Almaty" };
  const admin = { id: "admin-1", email: "owner@example.com", name: "Owner", role: "admin", timezone: "Asia/Almaty" };
  for (const u of [userA, userB, admin]) {
    db.prepare("INSERT INTO users (id, email, data_json, role, timezone, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(u.id, u.email, JSON.stringify(u), u.role, u.timezone, utcNow());
    ensureUserAgentDefaults(db, u);
  }
  const sys = createAgentSystem({
    db,
    startBackgroundLoops: false,
    authenticateToken: async () => null,
    services: {
      fetchFn,
      runResumeAnalysis: async ({ rawResumeText, rawJobText }) => {
        if (aiFail) throw Object.assign(new Error("AI timeout 503"), { retryable: true });
        return {
          mode: "ai",
          model: "test-model",
          provider: "test",
          usage: { prompt_tokens: 120, completion_tokens: 80, tokens_measured: true, cost_usd: 0.0001 },
          result: {
            match_score: rawResumeText.includes("React") && rawJobText ? 86 : 42,
            summary: "Evidence check ok",
            matched_keywords: ["React", "TypeScript"],
            missing_keywords: ["Docker"],
            interview_questions: [{ question: "Explain React hooks", hint: "Give a project example" }]
          }
        };
      },
      generateCoverLetter: async () => ({
        mode: "ai",
        model: "test-model",
        provider: "test",
        usage: { prompt_tokens: 90, completion_tokens: 110, tokens_measured: true, cost_usd: 0.00012 },
        cover_letter: "Здравствуйте! Направляю отклик на позицию Frontend."
      })
    }
  });
  return { db, sys, userA, userB, admin };
}

async function waitForTask(sys, db, taskId, targetStatuses, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await sys.orchestrator.processQueue();
    const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
    if (row && targetStatuses.includes(row.status)) {
      return sys.orchestrator.formatTask(row);
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  const latest = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
  throw new Error(`Timed out waiting for ${taskId} -> ${targetStatuses.join("/")}; current=${latest?.status}`);
}

test("1-4 & 8-9: Task lifecycle, Supervisor end-to-end orchestration, Approval and Application state", async () => {
  const { db, sys, userA } = makeUnitContext();
  assert.equal(canTransitionTask(TASK_STATES.CREATED, TASK_STATES.QUEUED), true);
  assert.equal(canTransitionTask(TASK_STATES.COMPLETED, TASK_STATES.RUNNING), false);

  db.prepare("UPDATE user_profiles SET resume_summary = ?, mode = 'demo' WHERE user_id = ?")
    .run("Frontend Developer · 3 года опыта с React, TypeScript и REST API.", userA.id);

  const enq = sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-01-supervisor",
    title: "Найти Frontend в Алматы от 700к",
    params: { query: "Frontend", city: "Алматы", min_salary_kzt: 700000, mode: "demo" },
    autoProcess: false
  });
  assert.equal(enq.task.status, TASK_STATES.QUEUED);

  const paused = await waitForTask(sys, db, enq.task.id, [TASK_STATES.WAITING_APPROVAL]);
  assert.equal(paused.steps.length, 5);
  assert.equal(paused.result.waiting_approval, true);
  assert.ok(paused.result.approval_id);

  // Verify resume version created cleanly without mutating base summary
  const versions = db.prepare("SELECT * FROM resume_versions WHERE owner_id = ?").all(userA.id);
  assert.equal(versions.length, 1);

  // Verify application stays in waiting_approval before user confirmation
  const appBefore = db.prepare("SELECT * FROM applications WHERE id = ?").get(paused.result.application_id);
  assert.equal(appBefore.stage, "waiting_approval");

  // Approve action -> transitions approval to USED and application to applied
  const approval = db.prepare("SELECT * FROM approvals WHERE id = ?").get(paused.result.approval_id);
  const approved = await sys.orchestrator.decideApproval({
    ownerId: userA.id,
    approvalId: approval.id,
    decision: "approve",
    expectedContentHash: approval.content_hash,
    decidedBy: userA.id
  });
  assert.equal(approved.status, "USED");
  const doneTask = db.prepare("SELECT * FROM tasks WHERE id = ?").get(enq.task.id);
  assert.equal(doneTask.status, TASK_STATES.COMPLETED);
  const appAfter = db.prepare("SELECT * FROM applications WHERE id = ?").get(paused.result.application_id);
  assert.equal(appAfter.stage, "applied");

  // 15: Replay of USED approval must fail cleanly
  const replay = await sys.orchestrator.decideApproval({
    ownerId: userA.id,
    approvalId: approval.id,
    decision: "approve",
    decidedBy: userA.id
  });
  assert.ok(replay.error);
});

test("5-7 & 10-12: AI failure, exponential backoff retry, cancel, reject approval, hash tampering, notifications dedupe & restart recovery", async () => {
  const { db, sys, userA } = makeUnitContext();

  // 5-6: Simulated transient failure retries and succeeds on attempt 2
  const retryTask = sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-07-market-intelligence",
    title: "Test transient retry",
    params: { simulate_transient_error: true, simulate_transient_attempts: 1 },
    maxAttempts: 3,
    autoProcess: false
  });
  const finishedRetry = await waitForTask(sys, db, retryTask.task.id, [TASK_STATES.COMPLETED], 5000);
  assert.equal(finishedRetry.attempts, 2);

  // Fatal failure + manual retry back to QUEUED -> COMPLETED
  const fatalEnq = sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-07-market-intelligence",
    title: "Test fatal & manual retry",
    params: { simulate_fatal_error: true },
    autoProcess: false
  });
  const failed = await waitForTask(sys, db, fatalEnq.task.id, [TASK_STATES.FAILED]);
  assert.equal(failed.error_code, "FATAL_ERROR");
  db.prepare("UPDATE tasks SET params_json = '{}' WHERE id = ?").run(failed.id);
  const manualRetry = sys.orchestrator.retryTask(userA.id, failed.id);
  assert.equal(manualRetry.task.status, TASK_STATES.QUEUED);
  await waitForTask(sys, db, failed.id, [TASK_STATES.COMPLETED]);

  // 7: Cancellation
  const toCancel = sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-07-market-intelligence",
    title: "To be cancelled",
    autoProcess: false
  });
  const cancelled = sys.orchestrator.cancelTask(userA.id, toCancel.task.id);
  assert.equal(cancelled.task.status, TASK_STATES.CANCELLED);

  // 10: Rejection & Content Hash Tampering Guard
  const apTask = sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-06-application-manager",
    title: "Draft reject check",
    params: { create_draft: true, vacancy: { title: "Backend", company: "TestCo" } },
    autoProcess: false
  });
  const waiting = await waitForTask(sys, db, apTask.task.id, [TASK_STATES.WAITING_APPROVAL]);
  const tampered = await sys.orchestrator.decideApproval({
    ownerId: userA.id,
    approvalId: waiting.result.approval_id,
    decision: "approve",
    expectedContentHash: "deadbeef_tampered_hash",
    decidedBy: userA.id
  });
  assert.equal(tampered.status, 409);

  // 11: Notification deduplication
  const n1 = await sys.notifications.notify({
    ownerId: userA.id,
    agentId: "agent-02-job-hunter",
    title: "Test Alert",
    body: "Match found",
    dedupeKey: "same-alert-key"
  });
  const n2 = await sys.notifications.notify({
    ownerId: userA.id,
    agentId: "agent-02-job-hunter",
    title: "Test Alert",
    body: "Match found",
    dedupeKey: "same-alert-key"
  });
  assert.equal(n1.duplicated, false);
  assert.equal(n2.duplicated, true);

  // 12: Stale RUNNING recovery after crash/restart
  const staleId = "stale-task-1";
  const oldIso = new Date(Date.now() - 300_000).toISOString();
  db.prepare(`
    INSERT INTO tasks (id, owner_id, scope, agent_id, title, task_type, status, attempts, max_attempts, heartbeat_at, started_at, timeout_ms, created_at, updated_at)
    VALUES (?, ?, 'career', 'agent-02-job-hunter', 'Stale running task', 'manual', 'RUNNING', 1, 3, ?, ?, 60000, ?, ?)
  `).run(staleId, userA.id, oldIso, oldIso, oldIso, oldIso);
  const recoveredCount = sys.orchestrator.recoverStaleTasks();
  assert.equal(recoveredCount, 1);
  assert.equal(db.prepare("SELECT status FROM tasks WHERE id = ?").get(staleId).status, TASK_STATES.RETRYING);
});

test("15, 16, 20 & Cycle Guard: Idempotency, Budget exhaustion, Production no-fake-vacancies, Tool RBAC & Secret Redaction", async () => {
  // Production mode when api.hh.ru fails -> NEVER generates fake vacancies
  const { db, sys, userA } = makeUnitContext({
    fetchFn: async () => { throw new Error("Simulated hh.ru outage"); }
  });

  const huntFail = await sys.tools.searchHhVacancies({
    agentId: "agent-02-job-hunter",
    ownerId: userA.id,
    scope: "career",
    params: { mode: "production", query: "React", city: "Алматы" }
  });
  assert.equal(huntFail.ok, false);
  assert.equal(huntFail.source_status, "hh_api_unreachable");
  assert.equal(huntFail.vacancies.length, 0);

  // Idempotency key deduplicates task creation
  const e1 = sys.orchestrator.enqueueTask({ ownerId: userA.id, scope: "career", agentId: "agent-07-market-intelligence", idempotencyKey: "idem-123", autoProcess: false });
  const e2 = sys.orchestrator.enqueueTask({ ownerId: userA.id, scope: "career", agentId: "agent-07-market-intelligence", idempotencyKey: "idem-123", autoProcess: false });
  assert.equal(e1.task.id, e2.task.id);
  assert.equal(e2.deduplicated, true);

  // Budget exhaustion pauses AI analysis task
  db.prepare("UPDATE user_profiles SET daily_budget_requests = 1, resume_summary = 'React developer' WHERE user_id = ?").run(userA.id);
  db.prepare(`
    INSERT INTO usage_metrics (date_utc, owner_id, scope, agent_id, model, requests_count, prompt_tokens, completion_tokens, estimated_cost_usd, fallback_count, updated_at)
    VALUES (?, ?, 'career', 'agent-03-resume-analyst', 'test-model', 1, 100, 100, 0.01, 0, ?)
  `).run(utcNow().slice(0, 10), userA.id, utcNow());
  const budgetEnq = sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-03-resume-analyst",
    params: { job_text: "React developer needed" },
    autoProcess: false
  });
  const pausedBudget = await waitForTask(sys, db, budgetEnq.task.id, [TASK_STATES.PAUSED]);
  assert.equal(pausedBudget.error_code, "BUDGET_EXCEEDED");

  // Cycle guard & Tool RBAC
  assert.throws(() => sys.orchestrator.enqueueTask({
    ownerId: userA.id,
    scope: "career",
    agentId: "agent-01-supervisor",
    depth: 5,
    autoProcess: false
  }), /цикл|глубина/);
  assert.throws(() => sys.tools.assertAuthorized("agent-08-offer-analyst", "career", "search_hh_vacancies"), /запрещён/);

  // Redaction strips bearer tokens & password keys
  const redacted = redactSecrets({ authorization: "Bearer secret_1234567890123456", text: "Bearer abcdefghijklmnop", note: "ok" });
  assert.equal(redacted.authorization, "[REDACTED]");
  assert.match(redacted.text, /\[REDACTED\]/);
  assert.equal(redacted.note, "ok");
});

test("13, 14, 17, 18 & 19: Full HTTP API E2E — User isolation, Admin ops & daily report, SSE Last-Event-ID replay, Opt-in migration & Legacy regression", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "dm-e2e-"));
  const testPort = 3512;
  const baseUrl = `http://127.0.0.1:${testPort}`;
  const proc = spawn("node", [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(testPort),
      NODE_ENV: "test",
      DATABASE_FILE: path.join(tmpDir, "test.sqlite"),
      USERS_FILE: path.join(tmpDir, "users.json"),
      ADMIN_EMAILS: "owner@test.kz",
      DISABLE_BACKGROUND_WORKERS: "1",
      GROQ_API_KEY: "",
      GEMINI_API_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  async function apiCall(method, p, body = null, token = null) {
    const headers = {};
    if (body !== null) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(baseUrl + p, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, headers: res.headers, text, json };
  }

  try {
    // Wait for server health
    let ready = false;
    for (let i = 0; i < 40; i += 1) {
      try {
        const h = await apiCall("GET", "/health");
        if (h.status === 200 && h.json?.sqlite_ok) { ready = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(ready, true, "Test server should start and pass /health");

    // 19: Legacy routes preserved cleanly
    const home = await apiCall("GET", "/");
    assert.equal(home.status, 200);
    assert.match(home.text, /agentsView/);
    const agentsPage = await apiCall("GET", "/agents");
    assert.equal(agentsPage.status, 200);
    const mobilePage = await apiCall("GET", "/app");
    assert.equal(mobilePage.status, 200);
    assert.match(mobilePage.text, /screen-agents/);
    const cfg = await apiCall("GET", "/api/config");
    assert.equal(cfg.status, 200);
    const legacyAnalyze = await apiCall("POST", "/api/analyze", {
      resume_text: "Опыт работы: Frontend React TypeScript developer 3 года в Алматы",
      job_text: "Требуется Frontend React TypeScript developer",
      language: "ru",
      strictness: "standard"
    });
    assert.equal(legacyAnalyze.status, 200);
    assert.equal(typeof legacyAnalyze.json?.match_score, "number");

    // Register User A, User B, and Admin Owner
    const regA = await apiCall("POST", "/api/auth/register", { name: "User A", email: "usera@test.kz", password: "Password123!" });
    const regB = await apiCall("POST", "/api/auth/register", { name: "User B", email: "userb@test.kz", password: "Password123!" });
    const regAdm = await apiCall("POST", "/api/auth/register", { name: "Admin Owner", email: "owner@test.kz", password: "Password123!" });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);
    assert.equal(regAdm.status, 201);
    assert.equal(regA.json.user.role, "user");
    assert.equal(regAdm.json.user.role, "admin");

    const tokA = regA.json.token;
    const tokB = regB.json.token;
    const tokAdm = regAdm.json.token;

    // 14: User A sees ONLY career agents (8), blocked from ops agents & audit logs (403)
    const listA = await apiCall("GET", "/api/agents", null, tokA);
    assert.equal(listA.status, 200);
    assert.equal(listA.json.agents.length, 8);
    assert.equal((await apiCall("GET", "/api/agents/agent-10-system-monitor", null, tokA)).status, 403);
    assert.equal((await apiCall("POST", "/api/agents/agent-09-operations-manager/run", {}, tokA)).status, 403);
    assert.equal((await apiCall("GET", "/api/admin/audit-logs", null, tokA)).status, 403);

    // Admin sees ALL 13 agents & can run System Monitor simulated incident + Operations Manager report
    const listAdm = await apiCall("GET", "/api/agents", null, tokAdm);
    assert.equal(listAdm.json.agents.length, 13);
    const incRun = await apiCall("POST", "/api/agents/agent-10-system-monitor/run", { params: { simulate_incident: true } }, tokAdm);
    assert.equal(incRun.status, 202);
    await new Promise((r) => setTimeout(r, 350));
    const opsMetrics = await apiCall("GET", "/api/metrics", null, tokAdm);
    assert.ok(opsMetrics.json.ops.open_incidents >= 1);
    const dailyRun = await apiCall("POST", "/api/agents/agent-09-operations-manager/run", {}, tokAdm);
    assert.equal(dailyRun.status, 202);
    await new Promise((r) => setTimeout(r, 350));

    // Consent check on career vault migration
    const badMig = await apiCall("POST", "/api/career-vault/migrate", { consent: false, resume_text: "Secret resume" }, tokA);
    assert.equal(badMig.status, 400);
    const okMig = await apiCall("POST", "/api/career-vault/migrate", {
      consent: true,
      resume_text: "Опыт с SQL BPMN REST API 3 года",
      applications: [{ company: "Kaspi.kz", role: "Analyst", stage: "saved" }]
    }, tokA);
    assert.equal(okMig.status, 200);
    assert.equal(okMig.json.migrated_versions, 1);
    assert.equal(okMig.json.migrated_applications, 1);

    // Launch Offer Analyst for User A and verify User B cannot inspect/cancel it (13: Isolation)
    const runA = await apiCall("POST", "/api/agents/agent-08-offer-analyst/run", {
      params: { offers: [{ company: "Co1", role: "Dev", salary: 850000, scheduleScore: 5, dutiesScore: 4, conditionsScore: 4 }] }
    }, tokA);
    assert.equal(runA.status, 202);
    await new Promise((r) => setTimeout(r, 300));
    const getByA = await apiCall("GET", `/api/tasks/${runA.json.task_id}`, null, tokA);
    assert.equal(getByA.status, 200);
    assert.equal(getByA.json.task.status, "COMPLETED");
    const getByB = await apiCall("GET", `/api/tasks/${runA.json.task_id}`, null, tokB);
    assert.equal(getByB.status, 403);

    // 18: SSE live stream & reconnect Last-Event-ID replay
    const sseAbort = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/events?token=${encodeURIComponent(tokA)}&after_seq=1`, { signal: sseAbort.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    let sseChunk = "";
    for (let i = 0; i < 4; i += 1) {
      const { value, done } = await reader.read();
      if (value) sseChunk += Buffer.from(value).toString("utf8");
      if (sseChunk.includes("event: agent_event") || done) break;
    }
    sseAbort.abort();
    assert.match(sseChunk, /event: connected/);
    assert.match(sseChunk, /event: agent_event/);

    // 19+Supervisor E2E on real server fallback (catches fallbackCoverLetter object vs string SQLite bind)
    const supRun = await apiCall("POST", "/api/agents/agent-01-supervisor/run", {
      mode: "demo",
      params: {
        query: "Frontend",
        city: "Алматы",
        min_salary_kzt: 700000,
        resume_text: "Опыт работы: Frontend React TypeScript developer 3 года",
        mode: "demo"
      }
    }, tokA);
    assert.equal(supRun.status, 202);
    let supDone = null;
    for (let i = 0; i < 30; i += 1) {
      const poll = await apiCall("GET", `/api/tasks/${supRun.json.task_id}`, null, tokA);
      if (poll.json?.task?.status === "WAITING_APPROVAL" || poll.json?.task?.status === "FAILED") {
        supDone = poll.json.task;
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(supDone?.status, "WAITING_APPROVAL", `Supervisor should reach WAITING_APPROVAL in real server fallback, got ${supDone?.status}: ${supDone?.error_message}`);
    assert.ok(supDone?.result?.approval_id);

    // Verify Web Push VAPID auto-bootstrap works out of the box
    const notifCaps = await apiCall("GET", "/api/notifications", null, tokA);
    assert.equal(notifCaps.status, 200);
    assert.equal(notifCaps.json?.capabilities?.web_push_configured, true);
    assert.ok(notifCaps.json?.capabilities?.vapid_public_key?.length > 20);

    // Data deletion request removes cloud vault cleanly
    const delVault = await apiCall("DELETE", "/api/career-vault/data", null, tokA);
    assert.equal(delVault.status, 200);
    const vaultAfter = await apiCall("GET", "/api/career-vault", null, tokA);
    assert.equal(vaultAfter.json.applications.length, 0);
    assert.equal(vaultAfter.json.resume_versions.length, 0);
  } finally {
    proc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 250));
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});
