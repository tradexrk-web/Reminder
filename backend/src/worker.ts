import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { runSchedulerBatch } from "./services/scheduler.service";

let isRunning = false;
let shouldStop = false;

async function tick() {
  if (isRunning || shouldStop) return;
  isRunning = true;
  try {
    const result = await runSchedulerBatch();
    if (result.checked > 0) {
      console.log(
        `[Worker] Processed ${result.checked} due occurrence(s): ${result.sent} sent, ${result.failed} failed`
      );
    }
  } catch (error) {
    console.error("[Worker] Error during scheduler tick:", (error as Error).message);
  } finally {
    isRunning = false;
  }
}

async function startWorker() {
  console.log(
    `[Worker] Reminder CRM Background Worker started (poll interval: ${env.WORKER_POLL_INTERVAL_MS}ms)`
  );

  // Run immediately on startup, then at configured interval
  await tick();
  const interval = setInterval(tick, env.WORKER_POLL_INTERVAL_MS);

  const shutdown = async (signal: string) => {
    console.log(`[Worker] Received ${signal}, shutting down gracefully...`);
    shouldStop = true;
    clearInterval(interval);
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startWorker().catch((err) => {
  console.error("[Worker] Fatal startup error:", err);
  process.exit(1);
});
