import {
  DeliveryAttemptStatus,
  NotificationType,
  OccurrenceStatus,
  RecipientType,
  RecurringScheduleStatus,
  ReminderStatus,
} from "@prisma/client";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { sendEmailViaSmtp } from "./email.service";
import { createNotification } from "./notification.service";
import { computeNextOccurrenceUtc } from "./recurrence.service";

/**
 * Claims and processes a single ReminderOccurrence atomically to prevent duplicate delivery.
 */
export async function processOccurrence(
  occurrenceId: string,
  forceRetry = false
): Promise<{ processed: boolean; accepted: boolean; error?: string }> {
  const allowedStatuses: OccurrenceStatus[] = forceRetry
    ? [OccurrenceStatus.SCHEDULED, OccurrenceStatus.FAILED, OccurrenceStatus.OVERDUE]
    : [OccurrenceStatus.SCHEDULED];

  const now = new Date();

  // Atomic claim: only one worker/request can transition from allowedStatuses -> PROCESSING
  const claim = await prisma.reminderOccurrence.updateMany({
    where: {
      id: occurrenceId,
      status: { in: allowedStatuses },
    },
    data: {
      status: OccurrenceStatus.PROCESSING,
      processingStartedAt: now,
    },
  });

  if (claim.count === 0) {
    return { processed: false, accepted: false, error: "Occurrence already claimed or not eligible" };
  }

  const occurrence = await prisma.reminderOccurrence.findUnique({
    where: { id: occurrenceId },
    include: {
      reminder: {
        include: {
          recipients: true,
          createdBy: true,
          assignedTo: true,
          recurringSchedule: true,
        },
      },
      recurringSchedule: true,
    },
  });

  if (!occurrence || !occurrence.reminder) {
    return { processed: false, accepted: false, error: "Occurrence not found" };
  }

  const { reminder } = occurrence;

  // Ensure reminder itself is still active
  if (
    reminder.status === ReminderStatus.CANCELLED ||
    reminder.status === ReminderStatus.PAUSED
  ) {
    await prisma.reminderOccurrence.update({
      where: { id: occurrence.id },
      data: {
        status:
          reminder.status === ReminderStatus.CANCELLED
            ? OccurrenceStatus.CANCELLED
            : OccurrenceStatus.PAUSED,
      },
    });
    return { processed: true, accepted: false, error: `Reminder is ${reminder.status}` };
  }

  const toList = reminder.recipients
    .filter((r) => r.type === RecipientType.TO)
    .map((r) => r.email);
  const ccList = reminder.recipients
    .filter((r) => r.type === RecipientType.CC)
    .map((r) => r.email);
  const bccList = reminder.recipients
    .filter((r) => r.type === RecipientType.BCC)
    .map((r) => r.email);

  const firstRecipient = reminder.recipients.find(
    (r) => r.type === RecipientType.TO
  );

  const formattedDate = formatInTimeZone(
    occurrence.scheduledAt,
    reminder.timezone || "UTC",
    "MMM d, yyyy h:mm a zzz"
  );

  const sendResult = await sendEmailViaSmtp({
    to: toList,
    cc: ccList,
    bcc: bccList,
    subject: reminder.subject,
    html: reminder.body,
    placeholders: {
      recipientName: firstRecipient?.name || firstRecipient?.email || "Valued Contact",
      senderName: reminder.createdBy.name,
      companyName: "Reminder CRM",
      reminderDate: formattedDate,
    },
  });

  const attemptNumber = occurrence.retryCount + 1;

  // Record delivery log for every attempt
  await prisma.emailDeliveryLog.create({
    data: {
      occurrenceId: occurrence.id,
      reminderId: reminder.id,
      attemptNumber,
      status: sendResult.accepted
        ? DeliveryAttemptStatus.ACCEPTED
        : DeliveryAttemptStatus.FAILED,
      messageId: sendResult.messageId,
      smtpResponse: sendResult.smtpResponse,
      errorMessage: sendResult.errorMessage,
      acceptedRecipients: sendResult.acceptedRecipients,
      rejectedRecipients: sendResult.rejectedRecipients,
    },
  });

  if (sendResult.accepted) {
    await prisma.reminderOccurrence.update({
      where: { id: occurrence.id },
      data: {
        status: OccurrenceStatus.SENT,
        sentAt: new Date(),
        smtpResponse: sendResult.smtpResponse,
        lastError: null,
        nextRetryAt: null,
      },
    });

    // Generate next recurring occurrence if applicable
    let hasNextOccurrence = false;
    if (occurrence.recurringScheduleId && occurrence.recurringSchedule) {
      hasNextOccurrence = await scheduleNextRecurringOccurrence(
        reminder.id,
        occurrence.recurringSchedule.id,
        occurrence.occurrenceIndex,
        occurrence.scheduledAt
      );
    }

    await prisma.reminder.update({
      where: { id: reminder.id },
      data: {
        status: hasNextOccurrence ? ReminderStatus.SCHEDULED : ReminderStatus.SENT,
      },
    });

    await createNotification({
      userId: reminder.createdById,
      type: NotificationType.REMINDER_SENT,
      title: "Reminder Sent",
      message: `"${reminder.title}" was delivered to ${toList.join(", ")}.`,
      reminderId: reminder.id,
    });

    if (reminder.assignedToId && reminder.assignedToId !== reminder.createdById) {
      await createNotification({
        userId: reminder.assignedToId,
        type: NotificationType.REMINDER_SENT,
        title: "Assigned Reminder Sent",
        message: `"${reminder.title}" was delivered to ${toList.join(", ")}.`,
        reminderId: reminder.id,
      });
    }

    return { processed: true, accepted: true };
  }

  // Delivery failed: handle controlled retry or permanent failure
  const newRetryCount = occurrence.retryCount + 1;
  const canRetry = newRetryCount < occurrence.maxRetries;
  const delayMs = env.WORKER_RETRY_BASE_DELAY_MS * Math.pow(2, newRetryCount - 1);
  const nextRetryAt = canRetry ? new Date(Date.now() + delayMs) : null;

  await prisma.reminderOccurrence.update({
    where: { id: occurrence.id },
    data: {
      status: canRetry ? OccurrenceStatus.SCHEDULED : OccurrenceStatus.FAILED,
      retryCount: newRetryCount,
      nextRetryAt,
      lastError: sendResult.errorMessage || "Email delivery failed",
      smtpResponse: sendResult.smtpResponse,
    },
  });

  if (!canRetry) {
    // If recurring, still schedule next occurrence so future dates aren't lost
    let hasNextOccurrence = false;
    if (occurrence.recurringScheduleId && occurrence.recurringSchedule) {
      hasNextOccurrence = await scheduleNextRecurringOccurrence(
        reminder.id,
        occurrence.recurringSchedule.id,
        occurrence.occurrenceIndex,
        occurrence.scheduledAt
      );
    }

    await prisma.reminder.update({
      where: { id: reminder.id },
      data: {
        status: hasNextOccurrence ? ReminderStatus.SCHEDULED : ReminderStatus.FAILED,
      },
    });

    await createNotification({
      userId: reminder.createdById,
      type: NotificationType.REMINDER_FAILED,
      title: "Reminder Delivery Failed",
      message: `"${reminder.title}" failed after ${newRetryCount} attempts: ${sendResult.errorMessage}`,
      reminderId: reminder.id,
    });
  }

  return {
    processed: true,
    accepted: false,
    error: sendResult.errorMessage,
  };
}

/**
 * Generates the next occurrence for an active RecurringSchedule if within bounds.
 * Uses idempotencyKey to guarantee no duplicate occurrence is ever created.
 */
async function scheduleNextRecurringOccurrence(
  reminderId: string,
  scheduleId: string,
  currentIndex: number,
  currentScheduledAt: Date
): Promise<boolean> {
  const schedule = await prisma.recurringSchedule.findUnique({
    where: { id: scheduleId },
  });

  if (!schedule || schedule.status !== RecurringScheduleStatus.ACTIVE) {
    return false;
  }

  const nextUtc = computeNextOccurrenceUtc(schedule, currentScheduledAt);
  if (!nextUtc) {
    await prisma.recurringSchedule.update({
      where: { id: schedule.id },
      data: { status: RecurringScheduleStatus.COMPLETED },
    });
    return false;
  }

  const nextIndex = currentIndex + 1;
  const idempotencyKey = `${reminderId}:${nextIndex}`;

  const existing = await prisma.reminderOccurrence.findUnique({
    where: { idempotencyKey },
  });

  if (existing) {
    return true;
  }

  await prisma.$transaction([
    prisma.reminderOccurrence.create({
      data: {
        reminderId,
        recurringScheduleId: schedule.id,
        occurrenceIndex: nextIndex,
        scheduledAt: nextUtc,
        status: OccurrenceStatus.SCHEDULED,
        maxRetries: env.WORKER_MAX_RETRIES,
        idempotencyKey,
      },
    }),
    prisma.recurringSchedule.update({
      where: { id: schedule.id },
      data: {
        occurrencesGenerated: { increment: 1 },
      },
    }),
  ]);

  return true;
}

/**
 * Polls for due occurrences (scheduledAt <= now, and either never retried or nextRetryAt <= now)
 * and processes them in batches. Also recovers stale PROCESSING locks (> 5 min).
 */
export async function runSchedulerBatch(): Promise<{
  checked: number;
  sent: number;
  failed: number;
}> {
  const now = new Date();
  const staleThreshold = new Date(now.getTime() - 5 * 60 * 1000);

  // Recover occurrences stuck in PROCESSING due to an unexpected worker crash
  await prisma.reminderOccurrence.updateMany({
    where: {
      status: OccurrenceStatus.PROCESSING,
      processingStartedAt: { lt: staleThreshold },
    },
    data: {
      status: OccurrenceStatus.SCHEDULED,
      processingStartedAt: null,
    },
  });

  const dueOccurrences = await prisma.reminderOccurrence.findMany({
    where: {
      status: OccurrenceStatus.SCHEDULED,
      scheduledAt: { lte: now },
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
      reminder: {
        status: {
          notIn: [ReminderStatus.CANCELLED, ReminderStatus.PAUSED, ReminderStatus.DRAFT],
        },
      },
    },
    orderBy: { scheduledAt: "asc" },
    take: env.WORKER_BATCH_SIZE,
    select: { id: true },
  });

  let sent = 0;
  let failed = 0;

  for (const occ of dueOccurrences) {
    const result = await processOccurrence(occ.id, false);
    if (result.processed) {
      if (result.accepted) sent += 1;
      else failed += 1;
    }
  }

  return {
    checked: dueOccurrences.length,
    sent,
    failed,
  };
}
