import { randomUUID } from "node:crypto";
import { assertValidTaskTransition, getAgentDefinition, TASK_STATES } from "./registry.js";
import { safeJsonParse, sha256Hex, utcNow, writeAuditLog } from "./db.js";

/**
 * Persistent Task Queue, Background Worker, Supervisor Orchestrator,
 * Approval Enforcement, Stale Recovery & Cycle Guard.
 */

const WORKER_ID = `worker-${process.pid}-${randomUUID().slice(0, 6)}`;
const MAX_CONCURRENT = 3;
const MAX_DEPTH = 4;

export function createOrchestrator({ db, tools, eventBus, notifications, services }) {
  const activeTaskIds = new Set();
  const cancelledTaskIds = new Set();
  let workerTimer = null;
  let runningTick = false;

  function formatTask(row) {
    if (!row) return null;
    const steps = db.prepare("SELECT * FROM task_steps WHERE task_id = ? ORDER BY step_order ASC").all(row.id);
    return {
      id: row.id,
      owner_id: row.owner_id,
      scope: row.scope,
      agent_id: row.agent_id,
      parent_task_id: row.parent_task_id,
      root_task_id: row.root_task_id,
      depth: row.depth,
      title: row.title,
      task_type: row.task_type,
      status: row.status,
      priority: row.priority,
      trigger_source: row.trigger_source,
      idempotency_key: row.idempotency_key,
      params: safeJsonParse(row.params_json, {}),
      mode: row.mode,
      current_stage: row.current_stage,
      progress: row.progress,
      attempts: row.attempts,
      max_attempts: row.max_attempts,
      next_retry_at: row.next_retry_at,
      heartbeat_at: row.heartbeat_at,
      timeout_ms: row.timeout_ms,
      result: safeJsonParse(row.result_json, null),
      error_code: row.error_code,
      error_message: row.error_message,
      depends_on: safeJsonParse(row.depends_on_json, []),
      requires_approval: Boolean(row.requires_approval),
      steps,
      created_at: row.created_at,
      started_at: row.started_at,
      completed_at: row.completed_at,
      updated_at: row.updated_at
    };
  }

  function transitionTask(taskId, toStatus, patch = {}) {
    const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
    if (!row) throw new Error(`Task not found: ${taskId}`);
    if (row.status !== toStatus) {
      assertValidTaskTransition(row.status, toStatus);
    }
    const now = utcNow();
    const sets = ["status = ?", "updated_at = ?"];
    const args = [toStatus, now];

    const fieldMap = {
      current_stage: patch.currentStage,
      progress: patch.progress,
      next_retry_at: patch.nextRetryAt,
      heartbeat_at: patch.heartbeatAt,
      locked_by: patch.lockedBy,
      started_at: patch.startedAt,
      completed_at: patch.completedAt,
      result_json: patch.result !== undefined ? JSON.stringify(patch.result) : undefined,
      error_code: patch.errorCode,
      error_message: patch.errorMessage,
      requires_approval: patch.requiresApproval !== undefined ? (patch.requiresApproval ? 1 : 0) : undefined
    };
    for (const [col, val] of Object.entries(fieldMap)) {
      if (val !== undefined) {
        sets.push(`${col} = ?`);
        args.push(val);
      }
    }
    args.push(taskId);
    db.prepare(`UPDATE tasks SET ${sets.join(", ")} WHERE id = ?`).run(...args);
    const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);

    eventBus?.publish({
      ownerId: updated.owner_id,
      scope: updated.scope,
      taskId: updated.id,
      agentId: updated.agent_id,
      eventType: `task_${toStatus.toLowerCase()}`,
      message: patch.eventMessage || `${getAgentDefinition(updated.agent_id)?.name || updated.agent_id}: ${updated.current_stage || toStatus}`,
      metadata: {
        status: toStatus,
        progress: updated.progress,
        stage: updated.current_stage,
        error_code: updated.error_code
      }
    });
    return updated;
  }

  function addTaskSteps(taskId, stepDefs) {
    const stmt = db.prepare(`
      INSERT INTO task_steps (id, task_id, step_order, step_key, agent_id, title, status, detail)
      VALUES (?, ?, ?, ?, ?, ?, 'PENDING', '')
    `);
    stepDefs.forEach((step, idx) => {
      stmt.run(randomUUID(), taskId, idx + 1, step.key, step.agentId, step.title);
    });
  }

  function setStepStatus(taskId, stepKey, status, detail = "") {
    const now = utcNow();
    const row = db.prepare("SELECT * FROM task_steps WHERE task_id = ? AND step_key = ?").get(taskId, stepKey);
    if (!row) return;
    const startedAt = status === "RUNNING" && !row.started_at ? now : row.started_at;
    const completedAt = (status === "COMPLETED" || status === "FAILED" || status === "SKIPPED" || status === "CANCELLED") ? now : row.completed_at;
    db.prepare(`
      UPDATE task_steps SET status = ?, detail = ?, started_at = ?, completed_at = ?
      WHERE id = ?
    `).run(status, String(detail || "").slice(0, 600), startedAt, completedAt, row.id);
  }

  function enqueueTask({
    ownerId,
    scope = "career",
    agentId,
    title,
    taskType = "default",
    params = {},
    priority = 5,
    triggerSource = "manual",
    idempotencyKey = null,
    parentTaskId = null,
    rootTaskId = null,
    depth = 0,
    callStack = [],
    dependsOn = [],
    maxAttempts = 3,
    mode = null,
    autoProcess = true
  }) {
    const agent = getAgentDefinition(agentId);
    if (!agent) {
      const err = new Error(`Неизвестный агент: ${agentId}`);
      err.status = 400;
      throw err;
    }
    if (scope !== agent.scope && !(scope === "ops" && agent.scope === "career")) {
      const err = new Error(`Агент ${agentId} недоступен в контуре ${scope}.`);
      err.status = 403;
      throw err;
    }
    if (depth > MAX_DEPTH || callStack.includes(agentId)) {
      const err = new Error(`Обнаружен потенциальный цикл или превышена глубина вызовов (${depth}/${MAX_DEPTH}) для ${agentId}.`);
      err.code = "CYCLE_GUARD_BLOCKED";
      err.status = 400;
      throw err;
    }
    if (idempotencyKey) {
      const existing = db.prepare("SELECT * FROM tasks WHERE owner_id = ? AND idempotency_key = ?").get(ownerId, idempotencyKey);
      if (existing) {
        return { deduplicated: true, task: formatTask(existing) };
      }
    }

    const profile = db.prepare("SELECT mode FROM user_profiles WHERE user_id = ?").get(ownerId);
    const effectiveMode = mode === "demo" || mode === "production" ? mode : (profile?.mode === "demo" ? "demo" : "production");
    const taskId = randomUUID();
    const now = utcNow();
    const paramsWithGuard = { ...params, _call_stack: [...callStack, agentId] };

    db.prepare(`
      INSERT INTO tasks (
        id, owner_id, scope, agent_id, parent_task_id, root_task_id, depth,
        title, task_type, status, priority, trigger_source, idempotency_key,
        params_json, mode, current_stage, progress, attempts, max_attempts,
        timeout_ms, depends_on_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CREATED', ?, ?, ?, ?, ?, 'Создана', NULL, 0, ?, ?, ?, ?, ?)
    `).run(
      taskId, ownerId, scope, agentId, parentTaskId, rootTaskId || taskId, depth,
      String(title || `${agent.name} — задача`).slice(0, 180),
      String(taskType),
      Math.max(1, Math.min(10, Number(priority) || 5)),
      String(triggerSource || "manual"),
      idempotencyKey || null,
      JSON.stringify(paramsWithGuard),
      effectiveMode,
      Math.max(1, Math.min(5, Number(maxAttempts) || agent.maxSteps || 3)),
      agent.timeoutMs || 45_000,
      JSON.stringify(Array.isArray(dependsOn) ? dependsOn : []),
      now,
      now
    );

    if (agentId === "agent-01-supervisor") {
      addTaskSteps(taskId, [
        { key: "hunt", agentId: "agent-02-job-hunter", title: "Поиск подходящих вакансий" },
        { key: "analyze", agentId: "agent-03-resume-analyst", title: "ATS-оценка и сравнение резюме" },
        { key: "write", agentId: "agent-04-resume-writer", title: "Подготовка версии резюме и письма" },
        { key: "coach", agentId: "agent-05-interview-coach", title: "Подготовка вопросов к интервью" },
        { key: "apply", agentId: "agent-06-application-manager", title: "Черновик отклика и запрос подтверждения" }
      ]);
    } else {
      addTaskSteps(taskId, [
        { key: "run", agentId, title: String(title || agent.name) }
      ]);
    }

    transitionTask(taskId, TASK_STATES.QUEUED, {
      currentStage: "В очереди на выполнение",
      eventMessage: `${agent.name}: задача поставлена в очередь`
    });

    writeAuditLog(db, {
      actorId: ownerId,
      actorRole: scope === "ops" ? "admin" : "user",
      scope,
      agentId,
      action: "task_enqueued",
      targetType: "task",
      targetId: taskId,
      metadata: { task_type: taskType, trigger_source: triggerSource, mode: effectiveMode }
    });

    if (autoProcess) {
      queueMicrotask(() => { void processQueue(); });
    }
    return { deduplicated: false, task: formatTask(db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId)) };
  }

  function recoverStaleTasks(nowMs = Date.now()) {
    const running = db.prepare("SELECT * FROM tasks WHERE status = 'RUNNING'").all();
    let recovered = 0;
    for (const task of running) {
      if (activeTaskIds.has(task.id)) continue;
      const lastBeat = Date.parse(task.heartbeat_at || task.started_at || task.updated_at || 0);
      const staleThreshold = Math.max(30_000, Number(task.timeout_ms || 60_000));
      if (!lastBeat || (nowMs - lastBeat) > staleThreshold || !task.locked_by?.startsWith(`worker-${process.pid}-`)) {
        if (task.attempts < task.max_attempts) {
          transitionTask(task.id, TASK_STATES.RETRYING, {
            currentStage: "Восстановление после перезапуска сервера",
            nextRetryAt: new Date(nowMs + 1000).toISOString(),
            lockedBy: null,
            errorCode: "RESTART_RECOVERY",
            errorMessage: "Предыдущий воркер завершился; задача поставлена на повтор."
          });
        } else {
          transitionTask(task.id, TASK_STATES.FAILED, {
            currentStage: "Прервана (исчерпан лимит повторов)",
            lockedBy: null,
            completedAt: utcNow(),
            errorCode: "STALE_HEARTBEAT_RECOVERY",
            errorMessage: "Задача прервалась во время выполнения и исчерпала число повторов."
          });
        }
        recovered += 1;
      }
    }
    return recovered;
  }

  function checkCancelled(taskId) {
    if (cancelledTaskIds.has(taskId)) {
      const err = new Error("Задача отменена пользователем.");
      err.code = "TASK_CANCELLED";
      throw err;
    }
    const status = db.prepare("SELECT status FROM tasks WHERE id = ?").get(taskId)?.status;
    if (status === TASK_STATES.CANCELLED || status === TASK_STATES.PAUSED) {
      const err = new Error("Задача остановлена.");
      err.code = status === TASK_STATES.PAUSED ? "TASK_PAUSED" : "TASK_CANCELLED";
      throw err;
    }
  }

  async function executeAgentTask(task) {
    const params = safeJsonParse(task.params_json, {});
    const ctx = tools.readProfileContext(task.owner_id);
    const mode = task.mode || ctx.mode;

    if (params.simulate_transient_error && task.attempts <= Number(params.simulate_transient_attempts || 1)) {
      const err = new Error("Временная ошибка ИИ API (HTTP 503 / rate limit)");
      err.code = "TRANSIENT_AI_ERROR";
      err.retryable = true;
      throw err;
    }

    if (params.simulate_fatal_error) {
      const err = new Error("Невосстановимая ошибка конфигурации");
      err.code = "FATAL_ERROR";
      throw err;
    }

    switch (task.agent_id) {
      case "agent-01-supervisor": {
        // Step 1: Job Hunter
        checkCancelled(task.id);
        setStepStatus(task.id, "hunt", "RUNNING", "Запрос к источникам вакансий…");
        transitionTask(task.id, TASK_STATES.RUNNING, { currentStage: "Этап 1/5 · Job Hunter ищет вакансии", progress: 15 });
        const hunt = await tools.searchHhVacancies({
          agentId: "agent-02-job-hunter",
          ownerId: task.owner_id,
          scope: "career",
          params: { ...params, mode }
        });
        const vacancies = hunt.vacancies || [];
        setStepStatus(task.id, "hunt", "COMPLETED", `Найдено ${vacancies.length} (${hunt.source_status})`);
        eventBus.publish({
          ownerId: task.owner_id,
          scope: "career",
          taskId: task.id,
          agentId: "agent-02-job-hunter",
          eventType: "agent_handoff",
          message: `Job Hunter нашёл ${vacancies.length} вакансий (${hunt.source_status})`
        });

        if (!vacancies.length) {
          setStepStatus(task.id, "analyze", "SKIPPED", "Подходящие вакансии не найдены");
          setStepStatus(task.id, "write", "SKIPPED", "Пропущено");
          setStepStatus(task.id, "coach", "SKIPPED", "Пропущено");
          setStepStatus(task.id, "apply", "SKIPPED", "Пропущено");
          return {
            completed: true,
            summary: hunt.error || "Подходящие вакансии по заданным фильтрам не найдены. Фейковые вакансии не добавлялись.",
            source_status: hunt.source_status,
            vacancies_count: 0
          };
        }

        // Step 2: Parallel Resume Analyst on top 2 vacancies
        checkCancelled(task.id);
        setStepStatus(task.id, "analyze", "RUNNING", "Параллельная оценка совпадения…");
        transitionTask(task.id, TASK_STATES.RUNNING, { currentStage: "Этап 2/5 · Resume Analyst проверяет резюме", progress: 35 });
        const topCandidates = vacancies.slice(0, 2);
        const analyses = await Promise.all(topCandidates.map(async (vac) => {
          const res = await tools.analyzeResumeEvidence({
            agentId: "agent-03-resume-analyst",
            ownerId: task.owner_id,
            scope: "career",
            taskId: task.id,
            resumeText: params.resume_text || ctx.resume_summary,
            jobText: `${vac.title}\n${vac.company}\n${vac.description}`
          });
          return { vacancy: vac, analysis: res };
        }));
        const ranked = analyses
          .filter((a) => a.analysis?.ok)
          .sort((a, b) => (b.analysis.result?.match_score || 0) - (a.analysis.result?.match_score || 0));
        const best = ranked[0] || { vacancy: vacancies[0], analysis: null };
        const bestScore = best.analysis?.result?.match_score ?? best.vacancy.match_score ?? null;
        setStepStatus(task.id, "analyze", "COMPLETED", bestScore !== null ? `Лучшее совпадение: ${bestScore}% (${best.vacancy.title})` : "Анализ не выполнен (нет текста резюме)");

        // Step 3: Resume Writer
        checkCancelled(task.id);
        setStepStatus(task.id, "write", "RUNNING", "Подготовка версии А4 и сопроводительного письма…");
        transitionTask(task.id, TASK_STATES.RUNNING, { currentStage: "Этап 3/5 · Resume Writer готовит документы", progress: 60 });
        let writerOut = null;
        if (ctx.resume_summary || params.resume_text) {
          writerOut = await tools.draftTailoredResumeAndCover({
            agentId: "agent-04-resume-writer",
            ownerId: task.owner_id,
            scope: "career",
            taskId: task.id,
            vacancy: best.vacancy,
            resumeText: params.resume_text || ctx.resume_summary,
            analysisResult: best.analysis?.result || null
          });
          setStepStatus(task.id, "write", "COMPLETED", `Создана версия ${writerOut.title}`);
        } else {
          setStepStatus(task.id, "write", "SKIPPED", "Добавьте текст резюме в профиль или задачу для адаптации.");
        }

        // Step 4: Interview Coach
        checkCancelled(task.id);
        setStepStatus(task.id, "coach", "RUNNING", "Формирование плана подготовки и вопросов…");
        transitionTask(task.id, TASK_STATES.RUNNING, { currentStage: "Этап 4/5 · Interview Coach готовит вопросы", progress: 78 });
        const questions = Array.isArray(best.analysis?.result?.interview_questions) && best.analysis.result.interview_questions.length
          ? best.analysis.result.interview_questions
          : [
              { question: `Расскажите о самом сложном проекте по профилю «${best.vacancy.title}» по модели STAR.`, hint: "Сделайте акцент на конкретной метрике и вашей личной роли." },
              { question: "Какие компромиссы вы принимали при выборе архитектуры или инструментов?", hint: "Опишите альтернативы и критерии выбора." }
            ];
        setStepStatus(task.id, "coach", "COMPLETED", `Готово ${questions.length} вопросов и план подготовки`);

        // Step 5: Application Manager + HITL Approval
        checkCancelled(task.id);
        setStepStatus(task.id, "apply", "WAITING_APPROVAL", "Ожидает вашего подтверждения перед откликом");
        transitionTask(task.id, TASK_STATES.RUNNING, { currentStage: "Этап 5/5 · Application Manager ждёт решения", progress: 90 });
        const appOut = tools.manageApplicationPipeline({
          agentId: "agent-06-application-manager",
          ownerId: task.owner_id,
          scope: "career",
          taskId: task.id,
          vacancy: best.vacancy,
          resumeVersionId: writerOut?.version_id || null,
          coverLetter: writerOut?.cover_letter || "",
          createApproval: true
        });

        await notifications.notify({
          ownerId: task.owner_id,
          scope: "career",
          priority: "important",
          category: "approval",
          title: `Supervisor: отклик на «${best.vacancy.title}» ждёт подтверждения`,
          body: `Найдено вакансий: ${vacancies.length}. Лучшее совпадение: ${bestScore ?? "—"}%. Подготовлены версия резюме, письмо и ${questions.length} вопросов интервью.`,
          agentId: "agent-01-supervisor",
          taskId: task.id,
          approvalId: appOut.approval_id,
          actions: ["approve", "reject", "open"],
          dedupeKey: `supervisor-approval-${task.id}`
        });

        return {
          waiting_approval: true,
          approval_id: appOut.approval_id,
          application_id: appOut.application_id,
          summary: `Офис ИИ подготовил отклик на «${best.vacancy.title}» (${best.vacancy.company}). Требуется ваше подтверждение.`,
          source_status: hunt.source_status,
          vacancies_count: vacancies.length,
          best_match: { title: best.vacancy.title, company: best.vacancy.company, score: bestScore },
          resume_version_id: writerOut?.version_id || null,
          interview_questions: questions
        };
      }

      case "agent-02-job-hunter": {
        setStepStatus(task.id, "run", "RUNNING", "Поиск вакансий…");
        const hunt = await tools.searchHhVacancies({ agentId: task.agent_id, ownerId: task.owner_id, scope: task.scope, params: { ...params, mode } });
        setStepStatus(task.id, "run", "COMPLETED", `Найдено ${hunt.vacancies?.length || 0}`);
        if ((hunt.vacancies?.length || 0) > 0) {
          const best = [...hunt.vacancies].sort((a, b) => (b.match_score || 0) - (a.match_score || 0))[0];
          await notifications.notify({
            ownerId: task.owner_id,
            scope: "career",
            priority: "normal",
            category: "task",
            title: "Job Hunter",
            body: `Найдено вакансий: ${hunt.vacancies.length}. Лучшее совпадение: ${best.match_score ?? "—"}% (${best.title}).`,
            agentId: task.agent_id,
            taskId: task.id,
            actions: ["open"],
            dedupeKey: `jobhunter-${task.id}`
          });
        }
        return hunt;
      }

      case "agent-03-resume-analyst": {
        setStepStatus(task.id, "run", "RUNNING", "Анализ резюме и вакансии…");
        const topVac = params.job_text
          ? { title: "Переданная вакансия", description: params.job_text }
          : db.prepare("SELECT * FROM vacancies WHERE owner_id = ? ORDER BY fetched_at DESC LIMIT 1").get(task.owner_id);
        const out = await tools.analyzeResumeEvidence({
          agentId: task.agent_id,
          ownerId: task.owner_id,
          scope: task.scope,
          taskId: task.id,
          resumeText: params.resume_text || ctx.resume_summary,
          jobText: params.job_text || (topVac ? `${topVac.title}\n${topVac.description}` : "")
        });
        setStepStatus(task.id, "run", out.ok ? "COMPLETED" : "FAILED", out.ok ? `Match Score ${out.result?.match_score}%` : out.error);
        if (!out.ok) throw Object.assign(new Error(out.error), { code: "INSUFFICIENT_DATA" });
        return out;
      }

      case "agent-04-resume-writer": {
        setStepStatus(task.id, "run", "RUNNING", "Создание новой версии резюме и письма…");
        const vac = db.prepare("SELECT * FROM vacancies WHERE owner_id = ? ORDER BY fetched_at DESC LIMIT 1").get(task.owner_id) || {
          title: params.target_role || ctx.target_role || "Целевая роль",
          company: params.company || "Работодатель",
          description: params.job_text || ctx.target_role || ""
        };
        if (!(params.resume_text || ctx.resume_summary).trim()) {
          throw Object.assign(new Error("Добавьте текст резюме в профиль или задачу."), { code: "INSUFFICIENT_DATA" });
        }
        const draft = await tools.draftTailoredResumeAndCover({
          agentId: task.agent_id,
          ownerId: task.owner_id,
          scope: task.scope,
          taskId: task.id,
          vacancy: vac,
          resumeText: params.resume_text || ctx.resume_summary,
          analysisResult: null
        });
        setStepStatus(task.id, "run", "COMPLETED", draft.title);
        return draft;
      }

      case "agent-05-interview-coach": {
        setStepStatus(task.id, "run", "RUNNING", "Подготовка вопросов и плана к интервью…");
        const upcoming = db.prepare(
          "SELECT * FROM applications WHERE owner_id = ? AND stage IN ('screening','interview') ORDER BY updated_at DESC LIMIT 1"
        ).get(task.owner_id);
        const targetRole = params.role || upcoming?.role_title || ctx.target_role || "IT-специалист";
        const plan = {
          role: targetRole,
          company: upcoming?.company || "Ваша целевая компания",
          questions: [
            { type: "technical", q: `Разберите ключевой технологический стек для позиции «${targetRole}» и недавнюю сложную задачу.`, hint: "Приведите конкретные ограничения и замеры результата." },
            { type: "behavioral", q: "Ситуация по методу STAR: конфликт сроков или смена требований прямо перед релизом.", hint: "Ситуация -> Задача -> Ваше действие -> Измеримый итог." }
          ],
          roadmap_7d: [
            "День 1–2: Повторение ключевых технологий вакансии и 5 STAR-кейсов",
            "День 3–5: Голосовая репетиция ответов в тренажёре DocuMentor /interview",
            "День 6–7: Разбор вопросов к работодателю и проверка условий оффера"
          ]
        };
        await notifications.notify({
          ownerId: task.owner_id,
          scope: "career",
          priority: "normal",
          category: "task",
          title: "Interview Coach",
          body: `Готов план подготовки к интервью на позицию «${targetRole}» (${plan.questions.length} вопроса + план на 7 дней).`,
          agentId: task.agent_id,
          taskId: task.id,
          dedupeKey: `coach-${task.id}`
        });
        setStepStatus(task.id, "run", "COMPLETED", "План подготовки готов");
        return plan;
      }

      case "agent-06-application-manager": {
        setStepStatus(task.id, "run", "RUNNING", "Аудит воронки откликов…");
        const nowIso = utcNow();
        const staleApps = db.prepare(
          "SELECT * FROM applications WHERE owner_id = ? AND stage NOT IN ('rejected','archived','offer') AND deadline_at IS NOT NULL AND deadline_at < ?"
        ).all(task.owner_id, nowIso);
        const activeApps = db.prepare(
          "SELECT COUNT(*) AS cnt FROM applications WHERE owner_id = ? AND stage NOT IN ('rejected','archived')"
        ).get(task.owner_id).cnt;
        if (params.vacancy || params.create_draft) {
          const out = tools.manageApplicationPipeline({
            agentId: task.agent_id,
            ownerId: task.owner_id,
            scope: task.scope,
            taskId: task.id,
            vacancy: params.vacancy || { title: ctx.target_role || "Целевая роль", company: params.company || "Компания" },
            createApproval: true
          });
          setStepStatus(task.id, "run", "WAITING_APPROVAL", "Черновик отклика ждёт подтверждения");
          await notifications.notify({
            ownerId: task.owner_id,
            scope: "career",
            priority: "important",
            category: "approval",
            title: "Application Manager",
            body: `Подготовлен новый отклик (${out.role_title}). Требуется ваше подтверждение.`,
            agentId: task.agent_id,
            taskId: task.id,
            approvalId: out.approval_id,
            actions: ["approve", "reject", "open"],
            dedupeKey: `app-approval-${task.id}`
          });
          return { waiting_approval: true, ...out };
        }
        if (staleApps.length > 0) {
          await notifications.notify({
            ownerId: task.owner_id,
            scope: "career",
            priority: "important",
            category: "task",
            title: "Application Manager",
            body: `Обнаружены просроченные этапы по ${staleApps.length} откликам. Рекомендуется отправить follow-up рекрутеру.`,
            agentId: task.agent_id,
            taskId: task.id,
            dedupeKey: `stale-apps-${nowIso.slice(0, 10)}-${staleApps.length}`
          });
        }
        setStepStatus(task.id, "run", "COMPLETED", `Активных: ${activeApps}, просроченных: ${staleApps.length}`);
        return { active_applications: activeApps, overdue_applications: staleApps.length };
      }

      case "agent-07-market-intelligence": {
        setStepStatus(task.id, "run", "RUNNING", "Анализ рынка и зарплатных данных…");
        const report = tools.runMarketResearch({ agentId: task.agent_id, ownerId: task.owner_id, scope: task.scope, roleFilter: params.role || "" });
        setStepStatus(task.id, "run", "COMPLETED", `Реальных вакансий: ${report.confirmed_vacancies_count}`);
        return report;
      }

      case "agent-08-offer-analyst": {
        setStepStatus(task.id, "run", "RUNNING", "Взвешенное сравнение офферов…");
        const out = tools.runOfferComparison({
          agentId: task.agent_id,
          ownerId: task.owner_id,
          scope: task.scope,
          offers: params.offers || [],
          priorities: params.priorities || { salaryTarget: ctx.salary_expectation_kzt || 600000 }
        });
        setStepStatus(task.id, "run", "COMPLETED", out.best_candidate ? `Лидер: ${out.best_candidate.company}` : "Список офферов пуст");
        return out;
      }

      case "agent-09-operations-manager": {
        setStepStatus(task.id, "run", "RUNNING", "Сбор ежедневного отчёта владельцу…");
        const today = utcNow().slice(0, 10);
        const completedToday = db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE status='COMPLETED' AND substr(completed_at,1,10)=?").get(today).cnt;
        const inProgress = db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE status IN ('CREATED','QUEUED','RUNNING','RETRYING')").get().cnt;
        const waitingDecision = db.prepare("SELECT COUNT(*) AS cnt FROM approvals WHERE status='PENDING'").get().cnt;
        const failedToday = db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE status='FAILED' AND substr(updated_at,1,10)=?").get(today).cnt;
        const cost = tools.computeCostReport({ agentId: "agent-11-cost-controller", ownerId: task.owner_id, scope: "ops" });
        const analytics = tools.aggregateProductMetrics({ agentId: "agent-12-product-analytics", ownerId: task.owner_id, scope: "ops" });
        const openIncidents = db.prepare("SELECT * FROM system_incidents WHERE status != 'RESOLVED' ORDER BY created_at DESC LIMIT 10").all();
        const report = {
          date_utc: today,
          completed_today: completedToday,
          in_progress: inProgress,
          waiting_decision: waitingDecision,
          failed_today: failedToday,
          ai_requests_today: cost.today.requests,
          tokens_today: cost.today.prompt_tokens + cost.today.completion_tokens,
          open_incidents: openIncidents.length,
          popular_agents: analytics.top_agents.slice(0, 5),
          recommendations: openIncidents.length
            ? ["Проверьте открытые системные инциденты в центре решений."]
            : ["Система работает штатно. Регулярно проверяйте Render Free ограничения и расход токенов."]
        };
        await notifications.notify({
          ownerId: task.owner_id,
          scope: "ops",
          priority: openIncidents.length ? "important" : "normal",
          category: "digest",
          title: "Ежедневный отчёт",
          body: `Выполнено: ${completedToday}. В работе: ${inProgress}. Ждут решения: ${waitingDecision}. Ошибок: ${failedToday}. ИИ-запросов: ${cost.today.requests}.`,
          agentId: task.agent_id,
          taskId: task.id,
          dedupeKey: `daily-owner-report-${today}-${task.id}`
        });
        setStepStatus(task.id, "run", "COMPLETED", "Сводный отчёт сформирован");
        return report;
      }

      case "agent-10-system-monitor": {
        setStepStatus(task.id, "run", "RUNNING", "Проверка health БД, очередей и ИИ…");
        const probe = tools.runHealthProbe({ agentId: task.agent_id, scope: "ops" });
        const simulateIncident = Boolean(params.simulate_incident);
        if (!probe.ok || simulateIncident) {
          const incidentId = randomUUID();
          const title = simulateIncident ? "Симуляция: превышение времени ответа ИИ API" : `Обнаружено ${probe.stuck_tasks} зависших задач / сбой БД`;
          const diagnosis = simulateIncident
            ? "Тестовый инцидент для проверки сценария №3: тайм-аут шлюза Groq/Gemini > 15s."
            : `sqlite_ok=${probe.sqlite_ok}, stuck_tasks=${probe.stuck_tasks}, db_latency=${probe.db_latency_ms}ms.`;
          db.prepare(`
            INSERT INTO system_incidents (id, severity, component, title, diagnosis, recommended_action, status, created_at)
            VALUES (?, 'warning', 'ai_queue', ?, ?, 'Очистить зависшие блокировки и перевести задачи в RETRYING после подтверждения владельца.', 'WAITING_APPROVAL', ?)
          `).run(incidentId, title, diagnosis, utcNow());
          const approval = tools.createApprovalRequest({
            agentId: task.agent_id,
            ownerId: task.owner_id,
            scope: "ops",
            taskId: task.id,
            actionType: "resolve_system_incident",
            title: `Инцидент: ${title}`,
            recipient: "Operations Console",
            payload: { incident_id: incidentId, action: "recover_stale_tasks" },
            reason: diagnosis,
            expectedOutcome: "Восстановление зависших задач и закрытие инцидента без потери данных.",
            riskNote: "Потребует повторного запуска прерванных фоновых задач."
          });
          db.prepare("UPDATE system_incidents SET approval_id = ? WHERE id = ?").run(approval.id, incidentId);
          await notifications.notify({
            ownerId: task.owner_id,
            scope: "ops",
            priority: "critical",
            category: "incident",
            title: "System Monitor",
            body: `${title}. Действие: открыть диагностику и подтвердить восстановление.`,
            agentId: task.agent_id,
            taskId: task.id,
            approvalId: approval.id,
            actions: ["approve", "open"]
          });
          setStepStatus(task.id, "run", "WAITING_APPROVAL", "Создан инцидент, ожидает подтверждения");
          return { waiting_approval: true, incident_id: incidentId, approval_id: approval.id, probe };
        }
        setStepStatus(task.id, "run", "COMPLETED", `БД OK (${probe.db_latency_ms}ms), очередь=${probe.queue_depth}`);
        return probe;
      }

      case "agent-11-cost-controller": {
        setStepStatus(task.id, "run", "RUNNING", "Расчёт фактических запросов и бюджета…");
        const report = tools.computeCostReport({ agentId: task.agent_id, ownerId: task.owner_id, scope: "ops" });
        setStepStatus(task.id, "run", "COMPLETED", `Сегодня запросов: ${report.today.requests}`);
        return report;
      }

      case "agent-12-product-analytics": {
        setStepStatus(task.id, "run", "RUNNING", "Агрегация обезличенных метрик…");
        const stats = tools.aggregateProductMetrics({ agentId: task.agent_id, ownerId: task.owner_id, scope: "ops" });
        setStepStatus(task.id, "run", "COMPLETED", `Пользователей: ${stats.users_total}`);
        return stats;
      }

      case "agent-13-customer-support": {
        setStepStatus(task.id, "run", "RUNNING", "Классификация обращения и поиск в базе знаний…");
        const out = tools.triageSupportTicket({
          agentId: task.agent_id,
          ownerId: task.owner_id,
          scope: "ops",
          taskId: task.id,
          question: params.question || "Как работает импорт вакансий hh.kz и восстановление пароля?",
          userLabel: params.user_label || "Обращение из формы"
        });
        await notifications.notify({
          ownerId: task.owner_id,
          scope: "ops",
          priority: "normal",
          category: "approval",
          title: "Customer Support",
          body: `Подготовлен черновик ответа (${out.category}). Требуется подтверждение перед отправкой.`,
          agentId: task.agent_id,
          taskId: task.id,
          approvalId: out.approval_id,
          actions: ["approve", "reject", "open"],
          dedupeKey: `support-approval-${task.id}`
        });
        setStepStatus(task.id, "run", "WAITING_APPROVAL", "Черновик ответа ожидает одобрения");
        return { waiting_approval: true, ...out };
      }

      default:
        throw new Error(`Unsupported agent handler: ${task.agent_id}`);
    }
  }

  async function processSingleTask(task) {
    activeTaskIds.add(task.id);
    const heartbeatTimer = setInterval(() => {
      try {
        db.prepare("UPDATE tasks SET heartbeat_at = ? WHERE id = ? AND status = 'RUNNING'").run(utcNow(), task.id);
      } catch {}
    }, 5000);

    try {
      const outcome = await executeAgentTask(task);
      const latestStatus = db.prepare("SELECT status FROM tasks WHERE id = ?").get(task.id)?.status;
      if (latestStatus === TASK_STATES.CANCELLED || latestStatus === TASK_STATES.PAUSED) {
        return;
      }
      if (outcome?.waiting_approval) {
        transitionTask(task.id, TASK_STATES.WAITING_APPROVAL, {
          currentStage: "Ожидает подтверждения пользователя",
          progress: 90,
          lockedBy: null,
          requiresApproval: true,
          result: outcome,
          eventMessage: `${getAgentDefinition(task.agent_id)?.name}: требуется подтверждение в Центре решений`
        });
      } else {
        transitionTask(task.id, TASK_STATES.COMPLETED, {
          currentStage: "Успешно завершено",
          progress: 100,
          lockedBy: null,
          completedAt: utcNow(),
          result: outcome,
          eventMessage: `${getAgentDefinition(task.agent_id)?.name}: задача завершена`
        });
      }
    } catch (error) {
      const latestStatus = db.prepare("SELECT * FROM tasks WHERE id = ?").get(task.id);
      if (!latestStatus || latestStatus.status === TASK_STATES.CANCELLED) return;

      if (error.code === "TASK_CANCELLED") {
        setStepStatus(task.id, "run", "CANCELLED", error.message);
        transitionTask(task.id, TASK_STATES.CANCELLED, {
          currentStage: "Отменено",
          lockedBy: null,
          completedAt: utcNow(),
          errorCode: "TASK_CANCELLED",
          errorMessage: error.message
        });
        return;
      }

      if (error.code === "BUDGET_EXCEEDED") {
        transitionTask(task.id, TASK_STATES.PAUSED, {
          currentStage: "Приостановлено лимитом бюджета ИИ",
          lockedBy: null,
          errorCode: "BUDGET_EXCEEDED",
          errorMessage: error.message
        });
        await notifications.notify({
          ownerId: task.owner_id,
          scope: task.scope,
          priority: "important",
          category: "incident",
          title: "AI Cost Controller",
          body: error.message,
          agentId: "agent-11-cost-controller",
          taskId: task.id,
          dedupeKey: `budget-pause-${task.id}`
        });
        return;
      }

      const retryable = Boolean(error.retryable || /429|timeout|network|ECONNRESET|503/i.test(error.message || ""));
      if (retryable && latestStatus.attempts < latestStatus.max_attempts) {
        const delayMs = Math.min(60_000, 1200 * (2 ** Math.max(0, latestStatus.attempts - 1)));
        transitionTask(task.id, TASK_STATES.RETRYING, {
          currentStage: `Повтор через ${Math.round(delayMs / 1000)} с (попытка ${latestStatus.attempts}/${latestStatus.max_attempts})`,
          lockedBy: null,
          nextRetryAt: new Date(Date.now() + delayMs).toISOString(),
          errorCode: error.code || "RETRYABLE_ERROR",
          errorMessage: error.message
        });
        setTimeout(() => { void processQueue(); }, delayMs + 50);
      } else {
        transitionTask(task.id, TASK_STATES.FAILED, {
          currentStage: "Завершена с ошибкой",
          lockedBy: null,
          completedAt: utcNow(),
          errorCode: error.code || "EXECUTION_ERROR",
          errorMessage: error.message || "Не удалось выполнить задачу."
        });
        await notifications.notify({
          ownerId: task.owner_id,
          scope: task.scope,
          priority: "important",
          category: "incident",
          title: `${getAgentDefinition(task.agent_id)?.name || "Агент"} · ошибка задачи`,
          body: error.message || "Выполнение завершилось ошибкой.",
          agentId: task.agent_id,
          taskId: task.id,
          dedupeKey: `failed-${task.id}`
        });
      }
    } finally {
      clearInterval(heartbeatTimer);
      activeTaskIds.delete(task.id);
      cancelledTaskIds.delete(task.id);
    }
  }

  async function processQueue() {
    if (runningTick) return 0;
    runningTick = true;
    let launched = 0;
    try {
      while (activeTaskIds.size < MAX_CONCURRENT) {
        const nowIso = utcNow();
        let claimed = null;
        db.exec("BEGIN IMMEDIATE");
        try {
          const candidate = db.prepare(`
            SELECT * FROM tasks
            WHERE (status = 'QUEUED' OR (status = 'RETRYING' AND COALESCE(next_retry_at, '') <= ?))
            ORDER BY priority DESC, created_at ASC
            LIMIT 1
          `).get(nowIso);
          if (candidate) {
            const deps = safeJsonParse(candidate.depends_on_json, []);
            let depsOk = true;
            if (Array.isArray(deps) && deps.length) {
              for (const depId of deps) {
                const depRow = db.prepare("SELECT status FROM tasks WHERE id = ?").get(depId);
                if (depRow && depRow.status !== TASK_STATES.COMPLETED) {
                  depsOk = false;
                  break;
                }
              }
            }
            if (depsOk) {
              const res = db.prepare(`
                UPDATE tasks
                SET status = 'RUNNING', attempts = attempts + 1, locked_by = ?, heartbeat_at = ?,
                    started_at = COALESCE(started_at, ?), current_stage = 'Выполняется агентом', updated_at = ?
                WHERE id = ? AND status IN ('QUEUED', 'RETRYING')
              `).run(WORKER_ID, nowIso, nowIso, nowIso, candidate.id);
              if (res.changes > 0) {
                claimed = db.prepare("SELECT * FROM tasks WHERE id = ?").get(candidate.id);
              }
            }
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        if (!claimed) break;
        launched += 1;
        eventBus.publish({
          ownerId: claimed.owner_id,
          scope: claimed.scope,
          taskId: claimed.id,
          agentId: claimed.agent_id,
          eventType: "task_running",
          message: `${getAgentDefinition(claimed.agent_id)?.name || claimed.agent_id}: начал выполнение (попытка ${claimed.attempts})`
        });
        void processSingleTask(claimed).finally(() => {
          void processQueue();
        });
      }
      return launched;
    } finally {
      runningTick = false;
    }
  }

  function cancelTask(ownerId, taskId, isAdmin = false) {
    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
    if (!task) return { error: "Задача не найдена.", status: 404 };
    if (task.owner_id !== ownerId && !(isAdmin && task.scope === "ops")) {
      return { error: "Нет доступа к этой задаче.", status: 403 };
    }
    if (task.status === TASK_STATES.COMPLETED || task.status === TASK_STATES.CANCELLED) {
      return { error: `Задачу в статусе ${task.status} нельзя отменить.`, status: 409 };
    }
    cancelledTaskIds.add(taskId);
    if (task.status === TASK_STATES.RUNNING && activeTaskIds.has(taskId)) {
      const updated = transitionTask(taskId, TASK_STATES.CANCELLED, {
        currentStage: "Отменено пользователем",
        completedAt: utcNow(),
        lockedBy: null,
        errorCode: "USER_CANCELLED"
      });
      return { task: formatTask(updated) };
    }
    const updated = transitionTask(taskId, TASK_STATES.CANCELLED, {
      currentStage: "Отменено пользователем",
      completedAt: utcNow(),
      lockedBy: null
    });
    return { task: formatTask(updated) };
  }

  function retryTask(ownerId, taskId, isAdmin = false) {
    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId);
    if (!task) return { error: "Задача не найдена.", status: 404 };
    if (task.owner_id !== ownerId && !(isAdmin && task.scope === "ops")) {
      return { error: "Нет доступа к этой задаче.", status: 403 };
    }
    if (task.status !== TASK_STATES.FAILED && task.status !== TASK_STATES.PAUSED) {
      return { error: `Повтор доступен только для FAILED или PAUSED (сейчас: ${task.status}).`, status: 409 };
    }
    const updated = transitionTask(taskId, TASK_STATES.QUEUED, {
      currentStage: "Поставлено в очередь на повтор",
      nextRetryAt: null,
      errorCode: null,
      errorMessage: null
    });
    queueMicrotask(() => { void processQueue(); });
    return { task: formatTask(updated) };
  }

  async function decideApproval({ ownerId, approvalId, decision, expectedContentHash = null, editedPayload = null, decisionNote = "", decidedBy, isAdmin = false }) {
    const row = db.prepare("SELECT * FROM approvals WHERE id = ?").get(approvalId);
    if (!row) return { error: "Запрос подтверждения не найден.", status: 404 };
    if (row.owner_id !== ownerId && !(isAdmin && row.scope === "ops")) {
      return { error: "Нет доступа к этому подтверждению.", status: 403 };
    }
    if (row.status !== "PENDING") {
      return { error: `Подтверждение уже обработано (${row.status}) и не может быть использовано повторно.`, status: 409 };
    }
    if (Date.parse(row.expires_at) <= Date.now()) {
      db.prepare("UPDATE approvals SET status = 'EXPIRED', decided_at = ? WHERE id = ?").run(utcNow(), row.id);
      return { error: "Срок действия подтверждения истёк. Запустите задачу заново.", status: 409 };
    }
    const currentHash = sha256Hex(`${row.action_type}:${row.recipient}:${row.payload_json}`);
    if (currentHash !== row.content_hash || (expectedContentHash && expectedContentHash !== row.content_hash)) {
      db.prepare("UPDATE approvals SET status = 'EXPIRED', decided_at = ?, decision_note = ? WHERE id = ?")
        .run(utcNow(), "Содержимое изменилось после создания запроса.", row.id);
      return { error: "Содержимое действия изменилось после создания запроса. Требуется новое подтверждение.", status: 409 };
    }

    const now = utcNow();
    if (decision === "reject") {
      db.prepare(`
        UPDATE approvals SET status = 'REJECTED', decided_at = ?, decided_by = ?, decision_note = ?
        WHERE id = ? AND status = 'PENDING'
      `).run(now, decidedBy, String(decisionNote || "").slice(0, 500), row.id);
      const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(row.task_id);
      if (task && task.status === TASK_STATES.WAITING_APPROVAL) {
        setStepStatus(task.id, "apply", "CANCELLED", "Отклонено пользователем");
        transitionTask(task.id, TASK_STATES.CANCELLED, {
          currentStage: "Отклонено в Центре решений",
          completedAt: now,
          result: { ...safeJsonParse(task.result_json, {}), approved: false, rejected_reason: decisionNote || "Отклонено пользователем" }
        });
      }
      if (row.action_type === "submit_application") {
        const p = safeJsonParse(row.payload_json, {});
        if (p.application_id) {
          db.prepare("UPDATE applications SET stage = 'preparing', updated_at = ? WHERE id = ? AND owner_id = ?").run(now, p.application_id, row.owner_id);
        }
      }
      writeAuditLog(db, {
        actorId: decidedBy,
        actorRole: isAdmin ? "admin" : "user",
        scope: row.scope,
        agentId: row.agent_id,
        action: "approval_rejected",
        targetType: "approval",
        targetId: row.id
      });
      return { status: "REJECTED", approval: db.prepare("SELECT * FROM approvals WHERE id = ?").get(row.id) };
    }

    // APPROVE + atomic transition PENDING -> USED
    const effectivePayload = editedPayload && typeof editedPayload === "object" ? editedPayload : safeJsonParse(row.payload_json, {});
    const upd = db.prepare(`
      UPDATE approvals SET status = 'USED', decided_at = ?, decided_by = ?, edited_payload_json = ?, decision_note = ?
      WHERE id = ? AND status = 'PENDING'
    `).run(now, decidedBy, editedPayload ? JSON.stringify(editedPayload) : null, String(decisionNote || "").slice(0, 500), row.id);
    if (upd.changes === 0) {
      return { error: "Подтверждение уже использовано.", status: 409 };
    }

    let executionSummary = "Действие подтверждено.";
    if (row.action_type === "submit_application" && effectivePayload.application_id) {
      const appRow = db.prepare("SELECT * FROM applications WHERE id = ? AND owner_id = ?").get(effectivePayload.application_id, row.owner_id);
      if (appRow) {
        const hist = safeJsonParse(appRow.history_json, []);
        hist.push({ stage: "applied", at: now, by: decidedBy, approval_id: row.id });
        db.prepare(`
          UPDATE applications SET stage = 'applied', recruiter_draft = COALESCE(?, recruiter_draft), history_json = ?, updated_at = ?
          WHERE id = ?
        `).run(effectivePayload.recruiter_draft || null, JSON.stringify(hist), now, appRow.id);
        executionSummary = `Отклик на «${appRow.role_title}» (${appRow.company}) подтверждён и переведён в этап «Отклик отправлен».`;
      }
    } else if (row.action_type === "resolve_system_incident" && effectivePayload.incident_id) {
      const recovered = recoverStaleTasks();
      db.prepare("UPDATE system_incidents SET status = 'RESOLVED', resolved_at = ? WHERE id = ?").run(now, effectivePayload.incident_id);
      executionSummary = `Инцидент закрыт. Восстановлено зависших задач: ${recovered}.`;
    } else if (row.action_type === "send_support_reply") {
      executionSummary = "Черновик ответа поддержки одобрен владельцем для отправки.";
    }

    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(row.task_id);
    if (task && task.status === TASK_STATES.WAITING_APPROVAL) {
      setStepStatus(task.id, "apply", "COMPLETED", executionSummary);
      setStepStatus(task.id, "run", "COMPLETED", executionSummary);
      transitionTask(task.id, TASK_STATES.COMPLETED, {
        currentStage: executionSummary,
        progress: 100,
        completedAt: now,
        result: { ...safeJsonParse(task.result_json, {}), approved: true, approval_execution: executionSummary }
      });
    }

    await notifications.notify({
      ownerId: row.owner_id,
      scope: row.scope,
      priority: "info",
      category: "task",
      title: "Действие выполнено",
      body: executionSummary,
      agentId: row.agent_id,
      taskId: row.task_id,
      approvalId: row.id,
      dedupeKey: `approval-used-${row.id}`
    });

    writeAuditLog(db, {
      actorId: decidedBy,
      actorRole: isAdmin ? "admin" : "user",
      scope: row.scope,
      agentId: row.agent_id,
      action: "approval_used",
      targetType: "approval",
      targetId: row.id
    });

    return {
      status: "USED",
      summary: executionSummary,
      approval: db.prepare("SELECT * FROM approvals WHERE id = ?").get(row.id)
    };
  }

  function startWorkerLoop(intervalMs = 3000) {
    recoverStaleTasks();
    void processQueue();
    if (!workerTimer) {
      workerTimer = setInterval(() => {
        recoverStaleTasks();
        void processQueue();
      }, intervalMs);
      workerTimer.unref?.();
    }
  }

  function stopWorkerLoop() {
    if (workerTimer) {
      clearInterval(workerTimer);
      workerTimer = null;
    }
  }

  return {
    enqueueTask,
    processQueue,
    recoverStaleTasks,
    cancelTask,
    retryTask,
    decideApproval,
    formatTask,
    startWorkerLoop,
    stopWorkerLoop,
    getActiveCount: () => activeTaskIds.size
  };
}
