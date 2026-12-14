import { Router, Request, Response } from "express";
import {
  CustomRecurrenceUnit,
  MonthlyRecurrenceMode,
  NotificationType,
  OccurrenceStatus,
  RecurrencePattern,
  RecurringScheduleStatus,
  ReminderStatus,
  RoleName,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";
import {
  localDateTimeToUtc,
  previewUpcomingOccurrences,
} from "../services/recurrence.service";
import { createNotification } from "../services/notification.service";
import { recordAuditLog } from "../services/audit.service";

const router = Router();

const editRecurringSchema = z.object({
  scope: z.enum(["THIS_ONLY", "THIS_AND_FUTURE", "ENTIRE_SCHEDULE"]),
  occurrenceId: z.string().uuid().optional(),
  subject: z.string().min(1).max(255).optional(),
  body: z.string().min(1).optional(),
  scheduledDate: z.string().optional(),
  scheduledTime: z.string().optional(),
  timezone: z.string().optional(),
  patternType: z.nativeEnum(RecurrencePattern).optional(),
  interval: z.number().int().min(1).max(365).optional(),
  customUnit: z.nativeEnum(CustomRecurrenceUnit).optional().nullable(),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  monthlyMode: z.nativeEnum(MonthlyRecurrenceMode).optional().nullable(),
  monthDay: z.number().int().min(1).max(31).optional().nullable(),
  weekOfMonth: z.number().int().min(-1).max(4).optional().nullable(),
  weekdayForMonthly: z.number().int().min(0).max(6).optional().nullable(),
  monthOfYear: z.number().int().min(1).max(12).optional().nullable(),
  endDate: z.string().optional().nullable(),
  maxOccurrences: z.number().int().min(1).max(1000).optional().nullable(),
});

// List all recurring schedules visible to the user
router.get("/", authenticate, async (req: Request, res: Response) => {
  const accessWhere =
    req.user!.role === RoleName.ADMIN || req.user!.role === RoleName.MANAGER
      ? {}
      : {
          reminders: {
            some: {
              OR: [{ createdById: req.user!.id }, { assignedToId: req.user!.id }],
            },
          },
        };

  const schedules = await prisma.recurringSchedule.findMany({
    where: accessWhere,
    include: {
      reminders: {
        include: {
          recipients: true,
          category: true,
          createdBy: { select: { id: true, name: true, email: true } },
        },
      },
      occurrences: {
        orderBy: { scheduledAt: "desc" },
        take: 5,
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const enriched = schedules.map((s) => {
    const nextOcc = s.occurrences.find(
      (o) => o.status === OccurrenceStatus.SCHEDULED
    );
    const upcomingPreview = nextOcc
      ? previewUpcomingOccurrences(s, nextOcc.scheduledAt, 5)
      : [];

    return {
      ...s,
      nextScheduledAt: nextOcc?.scheduledAt ?? null,
      upcomingPreview,
    };
  });

  return sendSuccess(res, enriched);
});

// Get single recurring schedule with full history & upcoming occurrences preview
router.get("/:id", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const schedule = await prisma.recurringSchedule.findUnique({
    where: { id },
    include: {
      reminders: {
        include: {
          recipients: true,
          category: true,
          createdBy: { select: { id: true, name: true, email: true } },
        },
      },
      occurrences: {
        orderBy: { occurrenceIndex: "desc" },
        include: {
          deliveryLogs: { orderBy: { attemptedAt: "desc" } },
        },
      },
    },
  });

  if (!schedule) {
    return sendError(res, "Recurring schedule not found", 404);
  }

  const nextOcc = schedule.occurrences.find(
    (o) => o.status === OccurrenceStatus.SCHEDULED
  );
  const upcomingPreview = nextOcc
    ? previewUpcomingOccurrences(schedule, nextOcc.scheduledAt, 10)
    : [];

  return sendSuccess(res, {
    ...schedule,
    nextScheduledAt: nextOcc?.scheduledAt ?? null,
    upcomingPreview,
  });
});

// Pause recurring schedule
router.post("/:id/pause", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const schedule = await prisma.recurringSchedule.findUnique({
    where: { id },
    include: { reminders: true },
  });

  if (!schedule) {
    return sendError(res, "Recurring schedule not found", 404);
  }

  await prisma.$transaction([
    prisma.recurringSchedule.update({
      where: { id },
      data: { status: RecurringScheduleStatus.PAUSED },
    }),
    prisma.reminder.updateMany({
      where: { recurringScheduleId: id },
      data: { status: ReminderStatus.PAUSED },
    }),
    prisma.reminderOccurrence.updateMany({
      where: {
        recurringScheduleId: id,
        status: OccurrenceStatus.SCHEDULED,
      },
      data: { status: OccurrenceStatus.PAUSED },
    }),
  ]);

  const primaryReminder = schedule.reminders[0];
  if (primaryReminder) {
    await createNotification({
      userId: primaryReminder.createdById,
      type: NotificationType.SCHEDULE_PAUSED,
      title: "Recurring Schedule Paused",
      message: `Recurring schedule for "${primaryReminder.title}" was paused.`,
      reminderId: primaryReminder.id,
    });
  }

  await recordAuditLog({
    userId: req.user!.id,
    action: "RECURRING_SCHEDULE_PAUSED",
    entityType: "RecurringSchedule",
    entityId: id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, null, "Recurring schedule paused");
});

// Resume recurring schedule
router.post("/:id/resume", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const schedule = await prisma.recurringSchedule.findUnique({ where: { id } });
  if (!schedule) {
    return sendError(res, "Recurring schedule not found", 404);
  }

  await prisma.$transaction([
    prisma.recurringSchedule.update({
      where: { id },
      data: { status: RecurringScheduleStatus.ACTIVE },
    }),
    prisma.reminder.updateMany({
      where: { recurringScheduleId: id },
      data: { status: ReminderStatus.SCHEDULED },
    }),
    prisma.reminderOccurrence.updateMany({
      where: {
        recurringScheduleId: id,
        status: OccurrenceStatus.PAUSED,
      },
      data: { status: OccurrenceStatus.SCHEDULED },
    }),
  ]);

  await recordAuditLog({
    userId: req.user!.id,
    action: "RECURRING_SCHEDULE_RESUMED",
    entityType: "RecurringSchedule",
    entityId: id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, null, "Recurring schedule resumed");
});

// Cancel recurring schedule
router.post("/:id/cancel", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const schedule = await prisma.recurringSchedule.findUnique({ where: { id } });
  if (!schedule) {
    return sendError(res, "Recurring schedule not found", 404);
  }

  await prisma.$transaction([
    prisma.recurringSchedule.update({
      where: { id },
      data: { status: RecurringScheduleStatus.CANCELLED },
    }),
    prisma.reminder.updateMany({
      where: { recurringScheduleId: id },
      data: { status: ReminderStatus.CANCELLED },
    }),
    prisma.reminderOccurrence.updateMany({
      where: {
        recurringScheduleId: id,
        status: { in: [OccurrenceStatus.SCHEDULED, OccurrenceStatus.PAUSED] },
      },
      data: { status: OccurrenceStatus.CANCELLED },
    }),
  ]);

  await recordAuditLog({
    userId: req.user!.id,
    action: "RECURRING_SCHEDULE_CANCELLED",
    entityType: "RecurringSchedule",
    entityId: id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, null, "Recurring schedule cancelled");
});

// Edit recurring schedule with scope: THIS_ONLY | THIS_AND_FUTURE | ENTIRE_SCHEDULE
router.patch(
  "/:id",
  authenticate,
  validateBody(editRecurringSchema),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const data = req.body as z.infer<typeof editRecurringSchema>;

    const schedule = await prisma.recurringSchedule.findUnique({
      where: { id },
      include: {
        reminders: { include: { recipients: true } },
        occurrences: {
          where: { status: OccurrenceStatus.SCHEDULED },
          orderBy: { scheduledAt: "asc" },
        },
      },
    });

    if (!schedule || !schedule.reminders[0]) {
      return sendError(res, "Recurring schedule not found", 404);
    }

    const baseReminder = schedule.reminders[0];
    const tz = data.timezone ?? schedule.timezone;

    if (data.scope === "THIS_ONLY") {
      const targetOccId = data.occurrenceId ?? schedule.occurrences[0]?.id;
      if (!targetOccId) {
        return sendError(res, "No upcoming occurrence found to edit", 400);
      }

      const newUtc =
        data.scheduledDate && data.scheduledTime
          ? localDateTimeToUtc(data.scheduledDate, data.scheduledTime, tz)
          : undefined;

      if (newUtc) {
        await prisma.reminderOccurrence.update({
          where: { id: targetOccId },
          data: { scheduledAt: newUtc },
        });
      }

      return sendSuccess(res, null, "Updated this occurrence only");
    }

    // THIS_AND_FUTURE or ENTIRE_SCHEDULE: update schedule & reminder
    const newTimeOfDay = data.scheduledTime ?? schedule.timeOfDay;
    await prisma.$transaction(async (tx) => {
      await tx.recurringSchedule.update({
        where: { id },
        data: {
          ...(data.patternType !== undefined ? { patternType: data.patternType } : {}),
          ...(data.interval !== undefined ? { interval: data.interval } : {}),
          ...(data.customUnit !== undefined ? { customUnit: data.customUnit } : {}),
          ...(data.weekdays !== undefined ? { weekdays: data.weekdays } : {}),
          ...(data.monthlyMode !== undefined ? { monthlyMode: data.monthlyMode } : {}),
          ...(data.monthDay !== undefined ? { monthDay: data.monthDay } : {}),
          ...(data.weekOfMonth !== undefined ? { weekOfMonth: data.weekOfMonth } : {}),
          ...(data.weekdayForMonthly !== undefined
            ? { weekdayForMonthly: data.weekdayForMonthly }
            : {}),
          ...(data.monthOfYear !== undefined ? { monthOfYear: data.monthOfYear } : {}),
          ...(data.endDate !== undefined
            ? { endDate: data.endDate ? new Date(data.endDate) : null }
            : {}),
          ...(data.maxOccurrences !== undefined
            ? { maxOccurrences: data.maxOccurrences }
            : {}),
          timeOfDay: newTimeOfDay,
          timezone: tz,
        },
      });

      if (data.subject || data.body || data.timezone) {
        await tx.reminder.update({
          where: { id: baseReminder.id },
          data: {
            ...(data.subject ? { subject: data.subject } : {}),
            ...(data.body ? { body: data.body } : {}),
            timezone: tz,
          },
        });
      }

      if (data.scheduledDate && newTimeOfDay && schedule.occurrences[0]) {
        const nextUtc = localDateTimeToUtc(data.scheduledDate, newTimeOfDay, tz);
        await tx.reminderOccurrence.update({
          where: { id: schedule.occurrences[0].id },
          data: { scheduledAt: nextUtc },
        });
      }
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "RECURRING_SCHEDULE_UPDATED",
      entityType: "RecurringSchedule",
      entityId: id,
      details: { scope: data.scope },
      ipAddress: req.ip,
    });

    return sendSuccess(res, null, "Recurring schedule updated");
  }
);

export default router;
