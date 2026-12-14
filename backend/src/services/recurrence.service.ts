import {
  CustomRecurrenceUnit,
  MonthlyRecurrenceMode,
  RecurrencePattern,
  RecurringSchedule,
} from "@prisma/client";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  getDate,
  getDay,
  getDaysInMonth,
  setDate,
  startOfMonth,
} from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";

export interface ScheduleTimeInput {
  dateStr: string; // YYYY-MM-DD in user's timezone
  timeOfDay: string; // HH:mm (24h) in user's timezone
  timezone: string; // IANA timezone, e.g. "America/New_York"
}

/**
 * Converts a local date ("YYYY-MM-DD") and time ("HH:mm") in a given IANA timezone
 * into a UTC Date object.
 */
export function localDateTimeToUtc(
  dateStr: string,
  timeOfDay: string,
  timezone: string
): Date {
  const normalizedTime = timeOfDay.length === 5 ? `${timeOfDay}:00` : timeOfDay;
  return fromZonedTime(`${dateStr}T${normalizedTime}`, timezone || "UTC");
}

/**
 * Applies HH:mm timeOfDay to a zoned calendar date and converts back to UTC.
 */
function zonedDateWithTimeToUtc(
  zonedDate: Date,
  timeOfDay: string,
  timezone: string
): Date {
  const year = zonedDate.getFullYear();
  const month = String(zonedDate.getMonth() + 1).padStart(2, "0");
  const day = String(zonedDate.getDate()).padStart(2, "0");
  return localDateTimeToUtc(`${year}-${month}-${day}`, timeOfDay, timezone);
}

/**
 * Clamps a day-of-month (1..31) to the actual number of days in the target month.
 */
function setClampedDayOfMonth(date: Date, targetDay: number): Date {
  const maxDays = getDaysInMonth(date);
  const clamped = Math.min(Math.max(1, targetDay), maxDays);
  return setDate(date, clamped);
}

/**
 * Finds the Nth weekday (1..4, or -1 for last) in the month of `baseDate`.
 */
function getNthWeekdayOfMonth(
  baseDate: Date,
  weekOfMonth: number,
  weekday: number
): Date {
  if (weekOfMonth === -1) {
    const lastDay = endOfMonth(baseDate);
    const diff = (getDay(lastDay) - weekday + 7) % 7;
    return addDays(lastDay, -diff);
  }

  const firstDay = startOfMonth(baseDate);
  const firstOffset = (weekday - getDay(firstDay) + 7) % 7;
  const firstOccurrence = addDays(firstDay, firstOffset);
  const target = addWeeks(firstOccurrence, Math.max(0, weekOfMonth - 1));

  // If the 5th week overflows into next month, fall back to last occurrence in month
  if (target.getMonth() !== baseDate.getMonth()) {
    return addWeeks(target, -1);
  }
  return target;
}

/**
 * Given a RecurringSchedule and the UTC Date of the occurrence just processed (or start),
 * computes the next occurrence UTC Date, or returns null if the schedule has ended.
 */
export function computeNextOccurrenceUtc(
  schedule: Pick<
    RecurringSchedule,
    | "patternType"
    | "interval"
    | "customUnit"
    | "weekdays"
    | "monthlyMode"
    | "monthDay"
    | "weekOfMonth"
    | "weekdayForMonthly"
    | "monthOfYear"
    | "startDate"
    | "endDate"
    | "maxOccurrences"
    | "occurrencesGenerated"
    | "timeOfDay"
    | "timezone"
  >,
  currentUtcDate: Date
): Date | null {
  if (
    schedule.maxOccurrences !== null &&
    schedule.maxOccurrences !== undefined &&
    schedule.occurrencesGenerated >= schedule.maxOccurrences
  ) {
    return null;
  }

  const tz = schedule.timezone || "UTC";
  const currentZoned = toZonedTime(currentUtcDate, tz);
  const interval = Math.max(1, schedule.interval || 1);

  let nextZoned: Date;

  switch (schedule.patternType) {
    case RecurrencePattern.DAILY: {
      nextZoned = addDays(currentZoned, interval);
      break;
    }

    case RecurrencePattern.WEEKDAYS: {
      let candidate = addDays(currentZoned, 1);
      while (getDay(candidate) === 0 || getDay(candidate) === 6) {
        candidate = addDays(candidate, 1);
      }
      nextZoned = candidate;
      break;
    }

    case RecurrencePattern.WEEKLY: {
      nextZoned = findNextWeeklyDate(currentZoned, interval, schedule.weekdays);
      break;
    }

    case RecurrencePattern.MONTHLY: {
      const nextMonthBase = addMonths(startOfMonth(currentZoned), interval);
      if (
        schedule.monthlyMode === MonthlyRecurrenceMode.WEEKDAY &&
        schedule.weekOfMonth !== null &&
        schedule.weekdayForMonthly !== null
      ) {
        nextZoned = getNthWeekdayOfMonth(
          nextMonthBase,
          schedule.weekOfMonth,
          schedule.weekdayForMonthly
        );
      } else {
        const targetDay = schedule.monthDay ?? getDate(currentZoned);
        nextZoned = setClampedDayOfMonth(nextMonthBase, targetDay);
      }
      break;
    }

    case RecurrencePattern.ANNUALLY: {
      const nextYearBase = addYears(currentZoned, interval);
      const targetMonth = (schedule.monthOfYear ?? currentZoned.getMonth() + 1) - 1;
      const monthStart = new Date(nextYearBase.getFullYear(), targetMonth, 1);
      const targetDay = schedule.monthDay ?? getDate(currentZoned);
      nextZoned = setClampedDayOfMonth(monthStart, targetDay);
      break;
    }

    case RecurrencePattern.CUSTOM: {
      const unit = schedule.customUnit ?? CustomRecurrenceUnit.DAYS;
      if (unit === CustomRecurrenceUnit.DAYS) {
        nextZoned = addDays(currentZoned, interval);
      } else if (unit === CustomRecurrenceUnit.WEEKS) {
        if (schedule.weekdays && schedule.weekdays.length > 0) {
          nextZoned = findNextWeeklyDate(
            currentZoned,
            interval,
            schedule.weekdays
          );
        } else {
          nextZoned = addWeeks(currentZoned, interval);
        }
      } else if (unit === CustomRecurrenceUnit.MONTHS) {
        const nextMonthBase = addMonths(startOfMonth(currentZoned), interval);
        const targetDay = schedule.monthDay ?? getDate(currentZoned);
        nextZoned = setClampedDayOfMonth(nextMonthBase, targetDay);
      } else {
        const nextYearBase = addYears(currentZoned, interval);
        const targetDay = schedule.monthDay ?? getDate(currentZoned);
        nextZoned = setClampedDayOfMonth(
          new Date(nextYearBase.getFullYear(), currentZoned.getMonth(), 1),
          targetDay
        );
      }
      break;
    }

    default:
      return null;
  }

  const nextUtc = zonedDateWithTimeToUtc(nextZoned, schedule.timeOfDay, tz);

  if (schedule.endDate && nextUtc > schedule.endDate) {
    return null;
  }

  return nextUtc;
}

function findNextWeeklyDate(
  currentZoned: Date,
  intervalWeeks: number,
  weekdays: number[]
): Date {
  const validDays =
    weekdays && weekdays.length > 0
      ? [...new Set(weekdays)].sort((a, b) => a - b)
      : [getDay(currentZoned)];

  const currentDow = getDay(currentZoned);
  const laterThisWeek = validDays.find((d) => d > currentDow);

  if (laterThisWeek !== undefined) {
    return addDays(currentZoned, laterThisWeek - currentDow);
  }

  // Jump `intervalWeeks` weeks back to Sunday, then add the earliest valid weekday
  const daysToSunday = -currentDow;
  const currentWeekSunday = addDays(currentZoned, daysToSunday);
  const targetWeekSunday = addWeeks(currentWeekSunday, intervalWeeks);
  return addDays(targetWeekSunday, validDays[0]);
}

/**
 * Generates a preview list of upcoming occurrence UTC dates (up to `count`)
 * for display in the Recurring Reminders view.
 */
export function previewUpcomingOccurrences(
  schedule: Parameters<typeof computeNextOccurrenceUtc>[0],
  firstScheduledAtUtc: Date,
  count = 10
): Date[] {
  const results: Date[] = [firstScheduledAtUtc];
  let cursor = firstScheduledAtUtc;
  let generated = schedule.occurrencesGenerated;

  for (let i = 1; i < count; i++) {
    generated += 1;
    const next = computeNextOccurrenceUtc(
      { ...schedule, occurrencesGenerated: generated },
      cursor
    );
    if (!next) break;
    results.push(next);
    cursor = next;
  }

  return results;
}
