import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { safeJsonParse, utcNow } from "./db.js";

/**
 * Persistent task_events store + SSE EventBus with cursor replay (Last-Event-ID).
 */
export class AgentEventBus extends EventEmitter {
  constructor(db) {
    super();
    this.db = db;
    this.setMaxListeners(200);
  }

  publish({ ownerId, scope = "career", taskId = null, agentId, eventType, message, metadata = {} }) {
    const id = randomUUID();
    const createdAt = utcNow();
    const info = this.db.prepare(`
      INSERT INTO task_events (id, owner_id, scope, task_id, agent_id, event_type, message, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(ownerId),
      String(scope),
      taskId || null,
      String(agentId),
      String(eventType),
      String(message),
      JSON.stringify(metadata || {}),
      createdAt
    );
    const event = {
      seq: Number(info.lastInsertRowid),
      id,
      owner_id: String(ownerId),
      scope: String(scope),
      task_id: taskId || null,
      agent_id: String(agentId),
      event_type: String(eventType),
      message: String(message),
      metadata: metadata || {},
      created_at: createdAt
    };
    this.emit("agent_event", event);
    return event;
  }

  listSince({ ownerId, includeOps = false, afterSeq = 0, limit = 60 }) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 60));
    const rows = includeOps
      ? this.db.prepare(`
          SELECT * FROM task_events
          WHERE (owner_id = ? OR scope = 'ops') AND seq > ?
          ORDER BY seq ASC
          LIMIT ?
        `).all(ownerId, Number(afterSeq) || 0, safeLimit)
      : this.db.prepare(`
          SELECT * FROM task_events
          WHERE owner_id = ? AND scope = 'career' AND seq > ?
          ORDER BY seq ASC
          LIMIT ?
        `).all(ownerId, Number(afterSeq) || 0, safeLimit);
    return rows.map((row) => ({
      seq: row.seq,
      id: row.id,
      owner_id: row.owner_id,
      scope: row.scope,
      task_id: row.task_id,
      agent_id: row.agent_id,
      event_type: row.event_type,
      message: row.message,
      metadata: safeJsonParse(row.metadata_json, {}),
      created_at: row.created_at
    }));
  }

  recentFeed({ ownerId, includeOps = false, limit = 40 }) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 40));
    const rows = includeOps
      ? this.db.prepare(`
          SELECT * FROM task_events
          WHERE owner_id = ? OR scope = 'ops'
          ORDER BY seq DESC
          LIMIT ?
        `).all(ownerId, safeLimit)
      : this.db.prepare(`
          SELECT * FROM task_events
          WHERE owner_id = ? AND scope = 'career'
          ORDER BY seq DESC
          LIMIT ?
        `).all(ownerId, safeLimit);
    return rows.map((row) => ({
      seq: row.seq,
      id: row.id,
      owner_id: row.owner_id,
      scope: row.scope,
      task_id: row.task_id,
      agent_id: row.agent_id,
      event_type: row.event_type,
      message: row.message,
      metadata: safeJsonParse(row.metadata_json, {}),
      created_at: row.created_at
    }));
  }
}
