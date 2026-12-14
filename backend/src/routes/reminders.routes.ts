import { Router, Request, Response } from "express";
import {
  CustomRecurrenceUnit,
  MonthlyRecurrenceMode,
  NotificationType,
  OccurrenceStatus,
  Prisma,
  RecipientType,
  RecurrencePattern,
  RecurringScheduleStatus,
  ReminderStatus,
  RoleName,
} from "@prisma/client";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  endOfWeek,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { AuthenticatedUser, authenticate } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";
import { localDateTimeToUtc } from "../services/recurrence.service";
import { processOccurrence } from "../services/scheduler.service";
import { createNotification } from "../services/notification.service";
import { recordAuditLog } from "../services/audit.service";

const router = Router();

export function buildReminderAccessWhere(
  user: AuthenticatedUser
): Prisma.ReminderWhereInput {
  if (user.role === RoleName.ADMIN || user.role === RoleName.MANAGER) {
    return {};
  }
  return {
    OR: [{ createdById: user.id }, { assignedToId: user.id }],
  };
}

const recurrenceSchema = z.object({
  patternType: z.nativeEnum(RecurrencePattern),
  interval: z.number().int().min(1).max(365).default(1),
  customUnit: z.nativeEnum(CustomRecurrenceUnit).optional().nullable(),
  weekdays: z.array(z.number().int().min(0).max(6)).default([]),
  monthlyMode: z.nativeEnum(MonthlyRecurrenceMode).optional().nullable(),
  monthDay: z.number().int().min(1).max(31).optional().nullable(),
  weekOfMonth: z.number().int().min(-1).max(4).optional().nullable(),
  weekdayForMonthly: z.number().int().min(0).max(6).optional().nullable(),
  monthOfYear: z.number().int().min(1).max(12).optional().nullable(),
  endDate: z.string().optional().nullable(),
  maxOccurrences: z.number().int().min(1).max(1000).optional().nullable(),
});

const createReminderSchema = z.object({
  title: z.string().max(255).optional(),
  to: z.array(z.string().email("Invalid To email address")).min(1, "At least one To recipient is required"),
  cc: z.array(z.string().email("Invalid CC email address")).default([]),
  bcc: z.array(z.string().email("Invalid BCC email address")).default([]),
  subject: z.string().min(1, "Email subject is required").max(255),
  body: z.string().min(1, "Email body is required"),
  categoryId: z.string().uuid().optional().nullable(),
  templateId: z.string().uuid().optional().nullable(),
  assignedToId: z.string().uuid().optional().nullable(),
  timezone: z.string().default("UTC"),
  mode: z.enum(["SEND_NOW", "SCHEDULE", "DRAFT"]).default("SCHEDULE"),
  scheduledDate: z.string().optional(), // YYYY-MM-DD
  scheduledTime: z.string().optional(), // HH:mm (24h)
  recurrence: recurrenceSchema.optional().nullable(),
});

const updateReminderSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  subject: z.string().min(1).max(255).optional(),
  body: z.string().min(1).optional(),
  categoryId: z.string().uuid().optional().nullable(),
  assignedToId: z.string().uuid().optional().nullable(),
  to: z.array(z.string().email()).min(1).optional(),
  cc: z.array(z.string().email()).optional(),
  bcc: z.array(z.string().email()).optional(),
});

const rescheduleSchema = z.object({
  scheduledDate: z.string().min(1, "Date is required"),
  scheduledTime: z.string().min(1, "Time is required"),
  timezone: z.string().default("UTC"),
});

function resolveDatePresetRange(
  preset: string | undefined,
  fromParam?: string,
  toParam?: string
): { gte?: Date; lte?: Date } | undefined {
  const now = new Date();
  switch (preset) {
    case "today":
      return { gte: startOfDay(now), lte: endOfDay(now) };
    case "tomorrow": {
      const tom = addDays(now, 1);
      return { gte: startOfDay(tom), lte: endOfDay(tom) };
    }
    case "this_week":
      return { gte: startOfWeek(now), lte: endOfWeek(now) };
    case "next_week": {
      const nw = addWeeks(now, 1);
      return { gte: startOfWeek(nw), lte: endOfWeek(nw) };
    }
    case "this_month":
      return { gte: startOfMonth(now), lte: endOfMonth(now) };
    case "custom": {
      if (!fromParam && !toParam) return undefined;
      return {
        ...(fromParam ? { gte: startOfDay(new Date(fromParam)) } : {}),
        ...(toParam ? { lte: endOfDay(new Date(toParam)) } : {}),
      };
    }
    default:
      return undefined;
  }
}

// Dashboard summary & sections
router.get("/dashboard", authenticate, async (req: Request, res: Response) => {
  const accessWhere = buildReminderAccessWhere(req.user!);
  const datePreset = typeof req.query.datePreset === "string" ? req.query.datePreset : undefined;
  const from = typeof req.query.from === "string" ? req.query.from : undefined;
  const to = typeof req.query.to === "string" ? req.query.to : undefined;
  const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
  const status = typeof req.query.status === "string" ? (req.query.status as ReminderStatus) : undefined;
  const assignedToId = typeof req.query.assignedToId === "string" ? req.query.assignedToId : undefined;

  const baseReminderFilter: Prisma.ReminderWhereInput = {
    ...accessWhere,
    ...(categoryId ? { categoryId } : {}),
    ...(status ? { status } : {}),
    ...(assignedToId ? { assignedToId } : {}),
  };

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const customRange = resolveDatePresetRange(datePreset, from, to);

  const occurrenceInclude = {
    reminder: {
      include: {
        category: true,
        recipients: true,
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        recurringSchedule: true,
      },
    },
  } satisfies Prisma.ReminderOccurrenceInclude;

  const [
    todaysCount,
    upcomingCount,
    overdueCount,
    scheduledCount,
    sentCount,
    failedCount,
    todaysList,
    upcomingList,
    overdueList,
    recentlySentList,
  ] = await Promise.all([
    prisma.reminderOccurrence.count({
      where: {
        reminder: baseReminderFilter,
        scheduledAt: customRange ?? { gte: todayStart, lte: todayEnd },
        status: { not: OccurrenceStatus.CANCELLED },
      },
    }),
    prisma.reminderOccurrence.count({
      where: {
        reminder: baseReminderFilter,
        scheduledAt: customRange ?? { gt: now },
        status: OccurrenceStatus.SCHEDULED,
      },
    }),
    prisma.reminderOccurrence.count({
      where: {
        reminder: baseReminderFilter,
        OR: [
          { status: { in: [OccurrenceStatus.FAILED, OccurrenceStatus.OVERDUE] } },
          { status: OccurrenceStatus.SCHEDULED, scheduledAt: { lt: now } },
        ],
        ...(customRange ? { scheduledAt: customRange } : {}),
      },
    }),
    prisma.reminderOccurrence.count({
      where: {
        reminder: baseReminderFilter,
        status: OccurrenceStatus.SCHEDULED,
        ...(customRange ? { scheduledAt: customRange } : {}),
      },
    }),
    prisma.reminderOccurrence.count({
      where: {
        reminder: baseReminderFilter,
        status: OccurrenceStatus.SENT,
        ...(customRange ? { scheduledAt: customRange } : {}),
      },
    }),
    prisma.reminderOccurrence.count({
      where: {
        reminder: baseReminderFilter,
        status: OccurrenceStatus.FAILED,
        ...(customRange ? { scheduledAt: customRange } : {}),
      },
    }),
    prisma.reminderOccurrence.findMany({
      where: {
        reminder: baseReminderFilter,
        scheduledAt: customRange ?? { gte: todayStart, lte: todayEnd },
        status: { not: OccurrenceStatus.CANCELLED },
      },
      include: occurrenceInclude,
      orderBy: { scheduledAt: "asc" },
      take: 15,
    }),
    prisma.reminderOccurrence.findMany({
      where: {
        reminder: baseReminderFilter,
        scheduledAt: customRange ?? { gt: now },
        status: OccurrenceStatus.SCHEDULED,
      },
      include: occurrenceInclude,
      orderBy: { scheduledAt: "asc" },
      take: 10,
    }),
    prisma.reminderOccurrence.findMany({
      where: {
        reminder: baseReminderFilter,
        OR: [
          { status: { in: [OccurrenceStatus.FAILED, OccurrenceStatus.OVERDUE] } },
          { status: OccurrenceStatus.SCHEDULED, scheduledAt: { lt: now } },
        ],
      },
      include: occurrenceInclude,
      orderBy: { scheduledAt: "desc" },
      take: 10,
    }),
    prisma.reminderOccurrence.findMany({
      where: {
        reminder: baseReminderFilter,
        status: OccurrenceStatus.SENT,
        ...(customRange ? { sentAt: customRange } : {}),
      },
      include: occurrenceInclude,
      orderBy: { sentAt: "desc" },
      take: 10,
    }),
  ]);

  return sendSuccess(res, {
    counts: {
      today: todaysCount,
      upcoming: upcomingCount,
      overdue: overdueCount,
      scheduled: scheduledCount,
      sent: sentCount,
      failed: failedCount,
    },
    sections: {
      today: todaysList,
      upcoming: upcomingList,
      overdue: overdueList,
      recentlySent: recentlySentList,
    },
  });
});

// List reminders with search, filters, sorting, pagination
router.get("/", authenticate, async (req: Request, res: Response) => {
  const accessWhere = buildReminderAccessWhere(req.user!);
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = typeof req.query.status === "string" ? (req.query.status as ReminderStatus) : undefined;
  const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
  const assignedToId = typeof req.query.assignedToId === "string" ? req.query.assignedToId : undefined;
  const recipient = typeof req.query.recipient === "string" ? req.query.recipient.trim() : "";
  const recurring = typeof req.query.recurring === "string" ? req.query.recurring : undefined;
  const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined;
  const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : undefined;
  const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy : "createdAt";
  const sortOrder = req.query.sortOrder === "asc" ? "asc" : "desc";

  const where: Prisma.ReminderWhereInput = {
    ...accessWhere,
    ...(status ? { status } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(assignedToId ? { assignedToId } : {}),
    ...(recurring === "true" ? { recurringScheduleId: { not: null } } : {}),
    ...(recurring === "false" ? { recurringScheduleId: null } : {}),
    ...(recipient
      ? {
          recipients: {
            some: { email: { contains: recipient, mode: "insensitive" } },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { subject: { contains: search, mode: "insensitive" } },
            {
              recipients: {
                some: { email: { contains: search, mode: "insensitive" } },
              },
            },
          ],
        }
      : {}),
    ...(dateFrom || dateTo
      ? {
          occurrences: {
            some: {
              scheduledAt: {
                ...(dateFrom ? { gte: startOfDay(new Date(dateFrom)) } : {}),
                ...(dateTo ? { lte: endOfDay(new Date(dateTo)) } : {}),
              },
            },
          },
        }
      : {}),
  };

  const validSortFields: Record<string, Prisma.ReminderOrderByWithRelationInput> = {
    title: { title: sortOrder },
    subject: { subject: sortOrder },
    status: { status: sortOrder },
    createdAt: { createdAt: sortOrder },
    updatedAt: { updatedAt: sortOrder },
  };

  const [total, items] = await Promise.all([
    prisma.reminder.count({ where }),
    prisma.reminder.findMany({
      where,
      include: {
        category: true,
        recipients: true,
        createdBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        recurringSchedule: true,
        occurrences: {
          orderBy: { scheduledAt: "asc" },
          take: 3,
        },
      },
      orderBy: validSortFields[sortBy] ?? { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return sendSuccess(res, items, "Reminders retrieved", 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

// Get single reminder detail with full occurrence & delivery log history
router.get("/:id", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const reminder = await prisma.reminder.findUnique({
    where: { id },
    include: {
      category: true,
      template: { select: { id: true, name: true } },
      recipients: true,
      createdBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
      recurringSchedule: true,
      occurrences: {
        orderBy: { occurrenceIndex: "asc" },
        include: {
          deliveryLogs: { orderBy: { attemptedAt: "desc" } },
        },
      },
    },
  });

  if (!reminder) {
    return sendError(res, "Reminder not found", 404);
  }

  if (
    req.user!.role === RoleName.USER &&
    reminder.createdById !== req.user!.id &&
    reminder.assignedToId !== req.user!.id
  ) {
    return sendError(res, "Access denied", 403);
  }

  return sendSuccess(res, reminder);
});

// Create reminder (Send Now, Schedule, or Draft)
router.post(
  "/",
  authenticate,
  validateBody(createReminderSchema),
  async (req: Request, res: Response) => {
    const data = req.body as z.infer<typeof createReminderSchema>;
    const title = data.title?.trim() || data.subject.trim();
    const tz = data.timezone || req.user!.timezone || "UTC";

    let scheduledAtUtc = new Date();
    if (data.mode === "SCHEDULE") {
      if (!data.scheduledDate || !data.scheduledTime) {
        return sendError(
          res,
          "Scheduled date and time are required when scheduling a reminder",
          400
        );
      }
      scheduledAtUtc = localDateTimeToUtc(
        data.scheduledDate,
        data.scheduledTime,
        tz
      );
      if (isNaN(scheduledAtUtc.getTime())) {
        return sendError(res, "Invalid scheduled date or time", 400);
      }
    }

    const recipientsData = [
      ...data.to.map((email) => ({ type: RecipientType.TO, email: email.trim() })),
      ...data.cc.map((email) => ({ type: RecipientType.CC, email: email.trim() })),
      ...data.bcc.map((email) => ({ type: RecipientType.BCC, email: email.trim() })),
    ];

    const created = await prisma.$transaction(async (tx) => {
      let recurringScheduleId: string | null = null;

      if (data.mode === "SCHEDULE" && data.recurrence) {
        const rec = data.recurrence;
        const schedule = await tx.recurringSchedule.create({
          data: {
            patternType: rec.patternType,
            interval: rec.interval,
            customUnit: rec.customUnit ?? null,
            weekdays: rec.weekdays ?? [],
            monthlyMode: rec.monthlyMode ?? null,
            monthDay: rec.monthDay ?? null,
            weekOfMonth: rec.weekOfMonth ?? null,
            weekdayForMonthly: rec.weekdayForMonthly ?? null,
            monthOfYear: rec.monthOfYear ?? null,
            startDate: scheduledAtUtc,
            endDate: rec.endDate ? new Date(rec.endDate) : null,
            maxOccurrences: rec.maxOccurrences ?? null,
            occurrencesGenerated: 1,
            timeOfDay: data.scheduledTime!,
            timezone: tz,
            status: RecurringScheduleStatus.ACTIVE,
          },
        });
        recurringScheduleId = schedule.id;
      }

      const initialStatus =
        data.mode === "DRAFT" ? ReminderStatus.DRAFT : ReminderStatus.SCHEDULED;

      const reminder = await tx.reminder.create({
        data: {
          title,
          subject: data.subject,
          body: data.body,
          categoryId: data.categoryId ?? null,
          templateId: data.templateId ?? null,
          createdById: req.user!.id,
          assignedToId: data.assignedToId ?? req.user!.id,
          recurringScheduleId,
          timezone: tz,
          status: initialStatus,
          recipients: {
            create: recipientsData,
          },
        },
      });

      let firstOccurrenceId: string | null = null;
      if (data.mode !== "DRAFT") {
        const occ = await tx.reminderOccurrence.create({
          data: {
            reminderId: reminder.id,
            recurringScheduleId,
            occurrenceIndex: 1,
            scheduledAt: scheduledAtUtc,
            status: OccurrenceStatus.SCHEDULED,
            maxRetries: env.WORKER_MAX_RETRIES,
            idempotencyKey: `${reminder.id}:1`,
          },
        });
        firstOccurrenceId = occ.id;
      }

      return { reminder, firstOccurrenceId };
    });

    // Notify assignee if assigned to someone else
    if (data.assignedToId && data.assignedToId !== req.user!.id) {
      await createNotification({
        userId: data.assignedToId,
        type: NotificationType.REMINDER_ASSIGNED,
        title: "New Reminder Assigned",
        message: `${req.user!.name} assigned "${title}" to you.`,
        reminderId: created.reminder.id,
      });
    }

    await recordAuditLog({
      userId: req.user!.id,
      action: "REMINDER_CREATED",
      entityType: "Reminder",
      entityId: created.reminder.id,
      details: { mode: data.mode, recurring: Boolean(data.recurrence) },
      ipAddress: req.ip,
    });

    // If Send Now, execute delivery immediately via scheduler service
    if (data.mode === "SEND_NOW" && created.firstOccurrenceId) {
      const sendResult = await processOccurrence(created.firstOccurrenceId, false);
      const updated = await prisma.reminder.findUnique({
        where: { id: created.reminder.id },
        include: {
          category: true,
          recipients: true,
          occurrences: true,
        },
      });

      if (!sendResult.accepted) {
        return res.status(200).json({
          success: false,
          message: sendResult.error || "Email delivery failed",
          data: updated,
        });
      }

      return sendSuccess(res, updated, "Reminder sent successfully", 201);
    }

    const full = await prisma.reminder.findUnique({
      where: { id: created.reminder.id },
      include: {
        category: true,
        recipients: true,
        recurringSchedule: true,
        occurrences: true,
      },
    });

    return sendSuccess(
      res,
      full,
      data.mode === "DRAFT" ? "Draft saved" : "Reminder scheduled successfully",
      201
    );
  }
);

// Update reminder content / recipients / assignee
router.patch(
  "/:id",
  authenticate,
  validateBody(updateReminderSchema),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const existing = await prisma.reminder.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, "Reminder not found", 404);
    }

    if (
      req.user!.role === RoleName.USER &&
      existing.createdById !== req.user!.id &&
      existing.assignedToId !== req.user!.id
    ) {
      return sendError(res, "Access denied", 403);
    }

    const { title, subject, body, categoryId, assignedToId, to, cc, bcc } =
      req.body as z.infer<typeof updateReminderSchema>;

    const updated = await prisma.$transaction(async (tx) => {
      if (to || cc || bcc) {
        await tx.reminderRecipient.deleteMany({ where: { reminderId: id } });
        const newRecipients = [
          ...(to ?? []).map((email) => ({
            reminderId: id,
            type: RecipientType.TO,
            email,
          })),
          ...(cc ?? []).map((email) => ({
            reminderId: id,
            type: RecipientType.CC,
            email,
          })),
          ...(bcc ?? []).map((email) => ({
            reminderId: id,
            type: RecipientType.BCC,
            email,
          })),
        ];
        if (newRecipients.length > 0) {
          await tx.reminderRecipient.createMany({ data: newRecipients });
        }
      }

      return tx.reminder.update({
        where: { id },
        data: {
          ...(title !== undefined ? { title } : {}),
          ...(subject !== undefined ? { subject } : {}),
          ...(body !== undefined ? { body } : {}),
          ...(categoryId !== undefined ? { categoryId } : {}),
          ...(assignedToId !== undefined ? { assignedToId } : {}),
        },
        include: {
          category: true,
          recipients: true,
          occurrences: true,
        },
      });
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "REMINDER_UPDATED",
      entityType: "Reminder",
      entityId: id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, "Reminder updated");
  }
);

// Send eligible scheduled/failed reminder immediately
router.post("/:id/send-now", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const reminder = await prisma.reminder.findUnique({
    where: { id },
    include: {
      occurrences: {
        where: {
          status: {
            in: [
              OccurrenceStatus.SCHEDULED,
              OccurrenceStatus.FAILED,
              OccurrenceStatus.OVERDUE,
            ],
          },
        },
        orderBy: { scheduledAt: "asc" },
        take: 1,
      },
    },
  });

  if (!reminder) {
    return sendError(res, "Reminder not found", 404);
  }

  if (
    req.user!.role === RoleName.USER &&
    reminder.createdById !== req.user!.id &&
    reminder.assignedToId !== req.user!.id
  ) {
    return sendError(res, "Access denied", 403);
  }

  let occurrenceId = reminder.occurrences[0]?.id;
  if (!occurrenceId) {
    // If draft or no pending occurrence, create one
    const maxIndex = await prisma.reminderOccurrence.count({
      where: { reminderId: id },
    });
    const occ = await prisma.reminderOccurrence.create({
      data: {
        reminderId: id,
        occurrenceIndex: maxIndex + 1,
        scheduledAt: new Date(),
        status: OccurrenceStatus.SCHEDULED,
        maxRetries: env.WORKER_MAX_RETRIES,
        idempotencyKey: `${id}:${maxIndex + 1}`,
      },
    });
    occurrenceId = occ.id;
  }

  const result = await processOccurrence(occurrenceId, true);
  if (!result.accepted) {
    return sendError(res, result.error || "Failed to send email", 400);
  }

  return sendSuccess(res, result, "Reminder sent successfully");
});

// Retry a specific failed occurrence safely
router.post(
  "/occurrences/:occurrenceId/retry",
  authenticate,
  async (req: Request, res: Response) => {
    const occurrenceId = req.params.occurrenceId as string;
    const occ = await prisma.reminderOccurrence.findUnique({
      where: { id: occurrenceId },
      include: { reminder: true },
    });

    if (!occ) {
      return sendError(res, "Occurrence not found", 404);
    }

    if (
      req.user!.role === RoleName.USER &&
      occ.reminder.createdById !== req.user!.id &&
      occ.reminder.assignedToId !== req.user!.id
    ) {
      return sendError(res, "Access denied", 403);
    }

    if (occ.status === OccurrenceStatus.SENT) {
      return sendError(res, "Occurrence was already sent", 400);
    }

    const result = await processOccurrence(occurrenceId, true);
    if (!result.accepted) {
      return sendError(res, result.error || "Retry failed", 400);
    }

    return sendSuccess(res, result, "Retry succeeded");
  }
);

// Reschedule a reminder's next pending occurrence
router.post(
  "/:id/reschedule",
  authenticate,
  validateBody(rescheduleSchema),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const { scheduledDate, scheduledTime, timezone } = req.body;
    const newUtc = localDateTimeToUtc(scheduledDate, scheduledTime, timezone);

    const reminder = await prisma.reminder.findUnique({
      where: { id },
      include: {
        occurrences: {
          where: {
            status: {
              in: [
                OccurrenceStatus.SCHEDULED,
                OccurrenceStatus.FAILED,
                OccurrenceStatus.OVERDUE,
              ],
            },
          },
          orderBy: { scheduledAt: "asc" },
          take: 1,
        },
      },
    });

    if (!reminder) {
      return sendError(res, "Reminder not found", 404);
    }

    if (reminder.occurrences[0]) {
      await prisma.reminderOccurrence.update({
        where: { id: reminder.occurrences[0].id },
        data: {
          scheduledAt: newUtc,
          status: OccurrenceStatus.SCHEDULED,
          nextRetryAt: null,
        },
      });
    } else {
      const count = await prisma.reminderOccurrence.count({
        where: { reminderId: id },
      });
      await prisma.reminderOccurrence.create({
        data: {
          reminderId: id,
          occurrenceIndex: count + 1,
          scheduledAt: newUtc,
          status: OccurrenceStatus.SCHEDULED,
          maxRetries: env.WORKER_MAX_RETRIES,
          idempotencyKey: `${id}:${count + 1}`,
        },
      });
    }

    await prisma.reminder.update({
      where: { id },
      data: { status: ReminderStatus.SCHEDULED, timezone },
    });

    return sendSuccess(res, { scheduledAt: newUtc }, "Reminder rescheduled");
  }
);

// Duplicate reminder
router.post("/:id/duplicate", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const source = await prisma.reminder.findUnique({
    where: { id },
    include: { recipients: true },
  });

  if (!source) {
    return sendError(res, "Reminder not found", 404);
  }

  const duplicated = await prisma.reminder.create({
    data: {
      title: `${source.title} (Copy)`,
      subject: source.subject,
      body: source.body,
      categoryId: source.categoryId,
      templateId: source.templateId,
      createdById: req.user!.id,
      assignedToId: source.assignedToId,
      timezone: source.timezone,
      status: ReminderStatus.DRAFT,
      recipients: {
        create: source.recipients.map((r) => ({
          type: r.type,
          email: r.email,
          name: r.name,
        })),
      },
    },
    include: { recipients: true, category: true },
  });

  return sendSuccess(res, duplicated, "Reminder duplicated as draft", 201);
});

// Cancel reminder
router.post("/:id/cancel", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.reminder.findUnique({ where: { id } });
  if (!existing) {
    return sendError(res, "Reminder not found", 404);
  }

  await prisma.$transaction([
    prisma.reminder.update({
      where: { id },
      data: { status: ReminderStatus.CANCELLED },
    }),
    prisma.reminderOccurrence.updateMany({
      where: {
        reminderId: id,
        status: { in: [OccurrenceStatus.SCHEDULED, OccurrenceStatus.PAUSED] },
      },
      data: { status: OccurrenceStatus.CANCELLED },
    }),
    ...(existing.recurringScheduleId
      ? [
          prisma.recurringSchedule.update({
            where: { id: existing.recurringScheduleId },
            data: { status: RecurringScheduleStatus.CANCELLED },
          }),
        ]
      : []),
  ]);

  await createNotification({
    userId: existing.createdById,
    type: NotificationType.REMINDER_CANCELLED,
    title: "Reminder Cancelled",
    message: `"${existing.title}" has been cancelled.`,
    reminderId: id,
  });

  await recordAuditLog({
    userId: req.user!.id,
    action: "REMINDER_CANCELLED",
    entityType: "Reminder",
    entityId: id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, null, "Reminder cancelled");
});

// Delete reminder
router.delete("/:id", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.reminder.findUnique({ where: { id } });
  if (!existing) {
    return sendError(res, "Reminder not found", 404);
  }

  if (
    req.user!.role === RoleName.USER &&
    existing.createdById !== req.user!.id
  ) {
    return sendError(res, "You can only delete reminders you created", 403);
  }

  await prisma.reminder.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.id,
    action: "REMINDER_DELETED",
    entityType: "Reminder",
    entityId: id,
    details: { title: existing.title },
    ipAddress: req.ip,
  });

  return sendSuccess(res, null, "Reminder deleted");
});

export default router;
