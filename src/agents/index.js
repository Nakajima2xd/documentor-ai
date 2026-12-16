import { initAgentSchema } from "./db.js";
import { AgentEventBus } from "./eventBus.js";
import { NotificationService } from "./notifications.js";
import { createToolRegistry } from "./tools.js";
import { createOrchestrator } from "./orchestrator.js";
import { createScheduler } from "./scheduler.js";
import { createAgentRouter } from "./routes.js";

/**
 * Composes and starts the DocuMentor AI autonomous multi-agent runtime.
 */
export function createAgentSystem({ db, services = {}, authenticateToken, startBackgroundLoops = true }) {
  initAgentSchema(db);
  const eventBus = new AgentEventBus(db);
  const notifications = new NotificationService(db, eventBus);
  const tools = createToolRegistry(db, services);
  const orchestrator = createOrchestrator({ db, tools, eventBus, notifications, services });
  const scheduler = createScheduler({ db, orchestrator });
  const router = createAgentRouter({
    db,
    tools,
    eventBus,
    notifications,
    orchestrator,
    scheduler,
    authenticateToken
  });

  if (startBackgroundLoops) {
    orchestrator.startWorkerLoop(3000);
    scheduler.start(30_000);
  }

  return {
    router,
    eventBus,
    notifications,
    tools,
    orchestrator,
    scheduler,
    shutdown() {
      scheduler.stop();
      orchestrator.stopWorkerLoop();
    }
  };
}
