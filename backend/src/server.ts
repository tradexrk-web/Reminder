import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { errorHandler } from "./middleware/error.middleware";
import { runSchedulerBatch } from "./services/scheduler.service";
import authRoutes from "./routes/auth.routes";
import usersRoutes from "./routes/users.routes";
import categoriesRoutes from "./routes/categories.routes";
import templatesRoutes from "./routes/templates.routes";
import remindersRoutes from "./routes/reminders.routes";
import recurringRoutes from "./routes/recurring.routes";
import notificationsRoutes from "./routes/notifications.routes";
import reportsRoutes from "./routes/reports.routes";
import settingsRoutes from "./routes/settings.routes";
import emailRoutes from "./routes/email.routes";

const app = express();

// Security & Middleware
app.use(helmet());
const allowedOrigins = env.FRONTEND_URL.split(",")
  .map((u) => u.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests, please try again later." },
});
app.use("/api", apiLimiter);

// Health Check
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true, status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ success: false, status: "error", database: "disconnected" });
  }
});

// REST API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/templates", templatesRoutes);
app.use("/api/reminders", remindersRoutes);
app.use("/api/recurring-schedules", recurringRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/email", emailRoutes);

// 404 Handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Endpoint not found" });
});

// Global Error Handler
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`Reminder CRM API running on port ${env.PORT} (${env.NODE_ENV})`);

  if (env.ENABLE_EMBEDDED_WORKER) {
    console.log(
      `[Embedded Worker] Enabled (poll interval: ${env.WORKER_POLL_INTERVAL_MS}ms)`
    );
    let busy = false;
    setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        await runSchedulerBatch();
      } catch (err) {
        console.error("[Embedded Worker] Error:", (err as Error).message);
      } finally {
        busy = false;
      }
    }, env.WORKER_POLL_INTERVAL_MS);
  }
});

export default app;
