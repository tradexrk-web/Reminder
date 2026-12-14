import { describe, it, expect } from "vitest";
import {
  CustomRecurrenceUnit,
  MonthlyRecurrenceMode,
  RecurrencePattern,
} from "@prisma/client";
import {
  computeNextOccurrenceUtc,
  localDateTimeToUtc,
} from "../src/services/recurrence.service";

describe("Recurrence & Timezone Scheduling Engine", () => {
  it("converts local date/time in America/New_York to UTC accurately", () => {
    const utc = localDateTimeToUtc("2026-06-15", "09:30", "America/New_York");
    // June is EDT (UTC-4), so 09:30 EDT = 13:30 UTC
    expect(utc.toISOString()).toBe("2026-06-15T13:30:00.000Z");
  });

  it("computes DAILY recurrence", () => {
    const start = localDateTimeToUtc("2026-03-01", "10:00", "UTC");
    const next = computeNextOccurrenceUtc(
      {
        patternType: RecurrencePattern.DAILY,
        interval: 2,
        customUnit: null,
        weekdays: [],
        monthlyMode: null,
        monthDay: null,
        weekOfMonth: null,
        weekdayForMonthly: null,
        monthOfYear: null,
        startDate: start,
        endDate: null,
        maxOccurrences: null,
        occurrencesGenerated: 1,
        timeOfDay: "10:00",
        timezone: "UTC",
      },
      start
    );
    expect(next?.toISOString()).toBe("2026-03-03T10:00:00.000Z");
  });

  it("computes WEEKDAYS recurrence skipping Saturday & Sunday", () => {
    // 2026-03-06 is a Friday
    const friday = localDateTimeToUtc("2026-03-06", "09:00", "UTC");
    const next = computeNextOccurrenceUtc(
      {
        patternType: RecurrencePattern.WEEKDAYS,
        interval: 1,
        customUnit: null,
        weekdays: [],
        monthlyMode: null,
        monthDay: null,
        weekOfMonth: null,
        weekdayForMonthly: null,
        monthOfYear: null,
        startDate: friday,
        endDate: null,
        maxOccurrences: null,
        occurrencesGenerated: 1,
        timeOfDay: "09:00",
        timezone: "UTC",
      },
      friday
    );
    // Next weekday after Friday Mar 6 is Monday Mar 9
    expect(next?.toISOString()).toBe("2026-03-09T09:00:00.000Z");
  });

  it("handles MONTHLY on 31st safely for February", () => {
    const jan31 = localDateTimeToUtc("2026-01-31", "08:00", "UTC");
    const next = computeNextOccurrenceUtc(
      {
        patternType: RecurrencePattern.MONTHLY,
        interval: 1,
        customUnit: null,
        weekdays: [],
        monthlyMode: MonthlyRecurrenceMode.DATE,
        monthDay: 31,
        weekOfMonth: null,
        weekdayForMonthly: null,
        monthOfYear: null,
        startDate: jan31,
        endDate: null,
        maxOccurrences: null,
        occurrencesGenerated: 1,
        timeOfDay: "08:00",
        timezone: "UTC",
      },
      jan31
    );
    // 2026 is not a leap year -> Feb 28
    expect(next?.toISOString()).toBe("2026-02-28T08:00:00.000Z");
  });

  it("handles MONTHLY by Nth weekday (Last Friday of month)", () => {
    const janLastFri = localDateTimeToUtc("2026-01-30", "14:00", "UTC");
    const next = computeNextOccurrenceUtc(
      {
        patternType: RecurrencePattern.MONTHLY,
        interval: 1,
        customUnit: null,
        weekdays: [],
        monthlyMode: MonthlyRecurrenceMode.WEEKDAY,
        monthDay: null,
        weekOfMonth: -1,
        weekdayForMonthly: 5, // Friday
        monthOfYear: null,
        startDate: janLastFri,
        endDate: null,
        maxOccurrences: null,
        occurrencesGenerated: 1,
        timeOfDay: "14:00",
        timezone: "UTC",
      },
      janLastFri
    );
    // Last Friday of Feb 2026 is Feb 27
    expect(next?.toISOString()).toBe("2026-02-27T14:00:00.000Z");
  });

  it("stops when maxOccurrences is reached", () => {
    const start = localDateTimeToUtc("2026-03-01", "10:00", "UTC");
    const next = computeNextOccurrenceUtc(
      {
        patternType: RecurrencePattern.CUSTOM,
        interval: 3,
        customUnit: CustomRecurrenceUnit.DAYS,
        weekdays: [],
        monthlyMode: null,
        monthDay: null,
        weekOfMonth: null,
        weekdayForMonthly: null,
        monthOfYear: null,
        startDate: start,
        endDate: null,
        maxOccurrences: 5,
        occurrencesGenerated: 5,
        timeOfDay: "10:00",
        timezone: "UTC",
      },
      start
    );
    expect(next).toBeNull();
  });
});
