import { Router, Request, Response } from "express";
import { OccurrenceStatus, Prisma, ReminderStatus } from "@prisma/client";
import {
  endOfDay,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { prisma } from "../config/prisma";
import { authenticate } from "../middleware/auth.middleware";
import { sendSuccess } from "../utils/apiResponse";
import { buildReminderAccessWhere } from "./reminders.routes";

const router = Router();

function resolveReportRange(
  preset: string | undefined,
  from?: string,
  to?: string
): { gte?: Date; lte?: Date } | undefined {
  const now = new Date();
  switch (preset) {
    case "today":
      return { gte: startOfDay(now), lte: endOfDay(now) };
    case "this_week":
      return { gte: startOfWeek(now), lte: endOfWeek(now) };
    case "this_month":
      return { gte: startOfMonth(now), lte: endOfMonth(now) };
    case "this_quarter":
      return { gte: startOfQuarter(now), lte: endOfQuarter(now) };
    case "this_year":
      return { gte: startOfYear(now), lte: endOfYear(now) };
    case "custom":
      if (!from && !to) return undefined;
      return {
        ...(from ? { gte: startOfDay(new Date(from)) } : {}),
        ...(to ? { lte: endOfDay(new Date(to)) } : {}),
      };
    default:
      return undefined;
  }
}

router.get("/", authenticate, async (req: Request, res: Response) => {
  const accessWhere = buildReminderAccessWhere(req.user!);
  const preset = typeof req.query.preset === "string" ? req.query.preset : undefined;
  const from = typeof req.query.from === "string" ? req.query.from : undefined;
  const to = typeof req.query.to === "string" ? req.query.to : undefined;

  const dateRange = resolveReportRange(preset, from, to);

  const reminderWhere: Prisma.ReminderWhereInput = {
    ...accessWhere,
    ...(dateRange ? { createdAt: dateRange } : {}),
  };

  const occurrenceWhere: Prisma.ReminderOccurrenceWhereInput = {
    reminder: accessWhere,
    ...(dateRange ? { scheduledAt: dateRange } : {}),
  };

  const [
    totalReminders,
    recurringReminders,
    cancelledReminders,
    sentOccurrences,
    scheduledOccurrences,
    failedOccurrences,
    remindersForBreakdown,
  ] = await Promise.all([
    prisma.reminder.count({ where: reminderWhere }),
    prisma.reminder.count({
      where: { ...reminderWhere, recurringScheduleId: { not: null } },
    }),
    prisma.reminder.count({
      where: { ...reminderWhere, status: ReminderStatus.CANCELLED },
    }),
    prisma.reminderOccurrence.count({
      where: { ...occurrenceWhere, status: OccurrenceStatus.SENT },
    }),
    prisma.reminderOccurrence.count({
      where: { ...occurrenceWhere, status: OccurrenceStatus.SCHEDULED },
    }),
    prisma.reminderOccurrence.count({
      where: { ...occurrenceWhere, status: OccurrenceStatus.FAILED },
    }),
    prisma.reminder.findMany({
      where: reminderWhere,
      include: {
        category: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  const totalActionable = sentOccurrences + failedOccurrences;
  const completionPercentage =
    totalActionable > 0
      ? Math.round((sentOccurrences / totalActionable) * 100)
      : totalReminders > 0 && sentOccurrences > 0
      ? 100
      : 0;

  // Category-wise breakdown
  const categoryStatsMap = new Map<
    string,
    { name: string; color: string; total: number; sent: number; failed: number; scheduled: number }
  >();

  // User-wise breakdown
  const userStatsMap = new Map<
    string,
    { userId: string; name: string; email: string; total: number; sent: number; failed: number; scheduled: number }
  >();

  for (const r of remindersForBreakdown) {
    const catName = r.category?.name ?? "Uncategorized";
    const catColor = r.category?.color ?? "#94A3B8";
    const catEntry = categoryStatsMap.get(catName) ?? {
      name: catName,
      color: catColor,
      total: 0,
      sent: 0,
      failed: 0,
      scheduled: 0,
    };
    catEntry.total += 1;
    if (r.status === ReminderStatus.SENT) catEntry.sent += 1;
    if (r.status === ReminderStatus.FAILED) catEntry.failed += 1;
    if (r.status === ReminderStatus.SCHEDULED) catEntry.scheduled += 1;
    categoryStatsMap.set(catName, catEntry);

    const userEntry = userStatsMap.get(r.createdBy.id) ?? {
      userId: r.createdBy.id,
      name: r.createdBy.name,
      email: r.createdBy.email,
      total: 0,
      sent: 0,
      failed: 0,
      scheduled: 0,
    };
    userEntry.total += 1;
    if (r.status === ReminderStatus.SENT) userEntry.sent += 1;
    if (r.status === ReminderStatus.FAILED) userEntry.failed += 1;
    if (r.status === ReminderStatus.SCHEDULED) userEntry.scheduled += 1;
    userStatsMap.set(r.createdBy.id, userEntry);
  }

  return sendSuccess(res, {
    summary: {
      totalReminders,
      emailsSent: sentOccurrences,
      scheduledReminders: scheduledOccurrences,
      failedEmails: failedOccurrences,
      cancelledReminders,
      recurringReminders,
      completionPercentage,
    },
    byCategory: Array.from(categoryStatsMap.values()),
    byUser: Array.from(userStatsMap.values()),
  });
});

export default router;
