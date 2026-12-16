import { safeJsonParse, utcNow } from "./db.js";

/**
 * Interval, daily-timezone (default Asia/Almaty), and event-driven trigger engine.
 */

export function localClockParts(timezone = "Asia/Almaty", date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(date);
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return {
      dateLocal: `${map.year}-${map.month}-${map.day}`,
      hmLocal: `${map.hour}:${map.minute}`
    };
  } catch {
    return {
      dateLocal: date.toISOString().slice(0, 10),
      hmLocal: date.toISOString().slice(11, 16)
    };
  }
}

export function createScheduler({ db, orchestrator }) {
  let timer = null;

  function tick(nowDate = new Date()) {
    const nowIso = nowDate.toISOString();
    const dueSchedules = db.prepare(`
      SELECT * FROM schedules
      WHERE enabled = 1 AND trigger_type IN ('interval', 'daily')
    `).all();

    let triggered = 0;
    for (const sched of dueSchedules) {
      const payload = safeJsonParse(sched.payload_json, {});
      if (sched.trigger_type === "interval") {
        if (!sched.next_run_at || sched.next_run_at <= nowIso) {
          const intervalMs = Math.max(5, Number(sched.interval_minutes) || 60) * 60_000;
          const nextIso = new Date(nowDate.getTime() + intervalMs).toISOString();
          const bucket = Math.floor(nowDate.getTime() / intervalMs);
          orchestrator.enqueueTask({
            ownerId: sched.owner_id,
            scope: sched.scope,
            agentId: sched.agent_id,
            title: sched.title,
            taskType: sched.task_type,
            params: payload,
            triggerSource: "schedule",
            idempotencyKey: `sched:${sched.id}:${bucket}`
          });
          db.prepare("UPDATE schedules SET last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?")
            .run(nowIso, nextIso, utcNow(), sched.id);
          triggered += 1;
        }
      } else if (sched.trigger_type === "daily") {
        const tz = sched.timezone || "Asia/Almaty";
        const { dateLocal, hmLocal } = localClockParts(tz, nowDate);
        const lastDateLocal = sched.last_run_at ? localClockParts(tz, new Date(sched.last_run_at)).dateLocal : "";
        if (lastDateLocal !== dateLocal && hmLocal >= (sched.daily_at_local || "09:00")) {
          orchestrator.enqueueTask({
            ownerId: sched.owner_id,
            scope: sched.scope,
            agentId: sched.agent_id,
            title: sched.title,
            taskType: sched.task_type,
            params: payload,
            triggerSource: "daily_schedule",
            idempotencyKey: `daily:${sched.id}:${dateLocal}`
          });
          db.prepare("UPDATE schedules SET last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?")
            .run(nowIso, new Date(nowDate.getTime() + 12 * 3600_000).toISOString(), utcNow(), sched.id);
          triggered += 1;
        }
      }
    }
    return triggered;
  }

  function triggerEvent({ ownerId, eventName, payload = {}, idempotencySuffix = "" }) {
    const map = {
      vacancy_created: { agentId: "agent-03-resume-analyst", title: "Авторазбор новой вакансии", scope: "career" },
      resume_created: { agentId: "agent-03-resume-analyst", title: "Перепроверка нового резюме", scope: "career" },
      application_status_changed: { agentId: "agent-06-application-manager", title: "Обновление карьерной воронки", scope: "career" },
      before_interview: { agentId: "agent-05-interview-coach", title: "Напоминание и подготовка к собеседованию", scope: "career" },
      system_error: { agentId: "agent-10-system-monitor", title: "Реакция на системную ошибку", scope: "ops" }
    };
    const preset = map[eventName];
    if (!preset) return null;
    const cfg = db.prepare("SELECT enabled FROM agent_configurations WHERE user_id = ? AND agent_id = ?").get(ownerId, preset.agentId);
    if (cfg && cfg.enabled === 0) return null;
    return orchestrator.enqueueTask({
      ownerId,
      scope: preset.scope,
      agentId: preset.agentId,
      title: preset.title,
      taskType: eventName,
      params: payload,
      triggerSource: `event:${eventName}`,
      idempotencyKey: idempotencySuffix ? `ev:${eventName}:${idempotencySuffix}` : null
    });
  }

  function start(intervalMs = 30_000) {
    if (!timer) {
      timer = setInterval(() => {
        try { tick(); } catch {}
      }, intervalMs);
      timer.unref?.();
    }
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { tick, triggerEvent, start, stop };
}
