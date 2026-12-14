import { Router, Request, Response } from "express";
import { prisma } from "../config/prisma";
import { authenticate } from "../middleware/auth.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";

const router = Router();

router.get("/", authenticate, async (req: Request, res: Response) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: req.user!.id, isRead: false },
  });

  return sendSuccess(res, { notifications, unreadCount });
});

router.patch("/:id/read", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.notification.findFirst({
    where: { id, userId: req.user!.id },
  });

  if (!existing) {
    return sendError(res, "Notification not found", 404);
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true },
  });

  return sendSuccess(res, updated, "Notification marked as read");
});

router.post("/read-all", authenticate, async (req: Request, res: Response) => {
  await prisma.notification.updateMany({
    where: { userId: req.user!.id, isRead: false },
    data: { isRead: true },
  });

  return sendSuccess(res, null, "All notifications marked as read");
});

export default router;
