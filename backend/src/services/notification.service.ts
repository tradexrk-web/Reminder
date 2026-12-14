import { NotificationType } from "@prisma/client";
import { prisma } from "../config/prisma";

interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  reminderId?: string;
}

export async function createNotification(
  input: CreateNotificationInput
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        notifyOnSent: true,
        notifyOnFailed: true,
        notifyOnOverdue: true,
      },
    });

    if (!user) return;

    if (input.type === NotificationType.REMINDER_SENT && !user.notifyOnSent) {
      return;
    }
    if (input.type === NotificationType.REMINDER_FAILED && !user.notifyOnFailed) {
      return;
    }
    if (input.type === NotificationType.REMINDER_OVERDUE && !user.notifyOnOverdue) {
      return;
    }

    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        reminderId: input.reminderId,
      },
    });
  } catch (error) {
    console.error("Failed to create notification:", (error as Error).message);
  }
}
