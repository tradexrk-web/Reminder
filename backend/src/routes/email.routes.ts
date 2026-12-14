import { Router, Request, Response } from "express";
import { prisma } from "../config/prisma";
import { authenticate } from "../middleware/auth.middleware";
import { sendSuccess } from "../utils/apiResponse";
import { buildReminderAccessWhere } from "./reminders.routes";

const router = Router();

// Get email delivery logs
router.get("/logs", authenticate, async (req: Request, res: Response) => {
  const accessWhere = buildReminderAccessWhere(req.user!);
  const reminderId =
    typeof req.query.reminderId === "string" ? req.query.reminderId : undefined;

  const logs = await prisma.emailDeliveryLog.findMany({
    where: {
      ...(reminderId ? { reminderId } : {}),
      reminder: accessWhere,
    },
    include: {
      reminder: { select: { id: true, title: true, subject: true } },
    },
    orderBy: { attemptedAt: "desc" },
    take: 100,
  });

  return sendSuccess(res, logs);
});

export default router;
