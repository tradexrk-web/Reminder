"use client";

import React, { useState } from "react";
import { Calendar, Clock, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export type RecurrenceOption =
  | "NONE"
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "ANNUALLY"
  | "WEEKDAYS"
  | "CUSTOM";

export interface SchedulePayload {
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm 24h
  timezone: string;
  recurrence: {
    patternType: "DAILY" | "WEEKLY" | "MONTHLY" | "ANNUALLY" | "WEEKDAYS" | "CUSTOM";
    interval: number;
    customUnit?: "DAYS" | "WEEKS" | "MONTHS" | "YEARS";
    weekdays: number[];
    monthlyMode?: "DATE" | "WEEKDAY";
    monthDay?: number;
    weekOfMonth?: number;
    weekdayForMonthly?: number;
    monthOfYear?: number;
    endDate?: string | null;
    maxOccurrences?: number | null;
  } | null;
}

const WEEKDAYS = [
  { label: "Sun", value: 0 },
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

interface SchedulePopupProps {
  open: boolean;
  onClose: () => void;
  defaultTimezone?: string;
  onSave: (payload: SchedulePayload) => void;
}

export function SchedulePopup({
  open,
  onClose,
  defaultTimezone = "UTC",
  onSave,
}: SchedulePopupProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [dateStr, setDateStr] = useState(todayStr);
  const [hour12, setHour12] = useState("09");
  const [minute, setMinute] = useState("00");
  const [ampm, setAmpm] = useState<"AM" | "PM">("AM");
  const [timezone, setTimezone] = useState(defaultTimezone);

  const [recurrenceType, setRecurrenceType] = useState<RecurrenceOption>("NONE");
  const [interval, setInterval] = useState(1);
  const [customUnit, setCustomUnit] = useState<"DAYS" | "WEEKS" | "MONTHS" | "YEARS">("DAYS");
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1]);
  const [monthlyMode, setMonthlyMode] = useState<"DATE" | "WEEKDAY">("DATE");
  const [monthDay, setMonthDay] = useState(15);
  const [weekOfMonth, setWeekOfMonth] = useState(1);
  const [weekdayForMonthly, setWeekdayForMonthly] = useState(1);
  const [annualMonth, setAnnualMonth] = useState(12);
  const [annualDay, setAnnualDay] = useState(14);
  const [endType, setEndType] = useState<"NEVER" | "DATE" | "COUNT">("NEVER");
  const [endDate, setEndDate] = useState("");
  const [maxOccurrences, setMaxOccurrences] = useState(10);

  const toggleWeekday = (day: number) => {
    setSelectedWeekdays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort((a, b) => a - b)
    );
  };

  const to24HourTime = () => {
    let h = parseInt(hour12, 10) || 12;
    if (ampm === "AM" && h === 12) h = 0;
    if (ampm === "PM" && h < 12) h += 12;
    return `${String(h).padStart(2, "0")}:${minute.padStart(2, "0")}`;
  };

  const handleSave = () => {
    if (!dateStr) return;
    const time24 = to24HourTime();

    let recurrence: SchedulePayload["recurrence"] = null;
    if (recurrenceType !== "NONE") {
      recurrence = {
        patternType: recurrenceType,
        interval: Math.max(1, interval),
        customUnit: recurrenceType === "CUSTOM" ? customUnit : undefined,
        weekdays:
          recurrenceType === "WEEKLY" ||
          (recurrenceType === "CUSTOM" && customUnit === "WEEKS")
            ? selectedWeekdays
            : [],
        monthlyMode: recurrenceType === "MONTHLY" ? monthlyMode : undefined,
        monthDay:
          recurrenceType === "MONTHLY" && monthlyMode === "DATE"
            ? monthDay
            : recurrenceType === "ANNUALLY"
            ? annualDay
            : undefined,
        weekOfMonth:
          recurrenceType === "MONTHLY" && monthlyMode === "WEEKDAY"
            ? weekOfMonth
            : undefined,
        weekdayForMonthly:
          recurrenceType === "MONTHLY" && monthlyMode === "WEEKDAY"
            ? weekdayForMonthly
            : undefined,
        monthOfYear: recurrenceType === "ANNUALLY" ? annualMonth : undefined,
        endDate: endType === "DATE" && endDate ? endDate : null,
        maxOccurrences: endType === "COUNT" ? maxOccurrences : null,
      };
    }

    onSave({
      scheduledDate: dateStr,
      scheduledTime: time24,
      timezone,
      recurrence,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule Reminder"
      subtitle="Select date, 12-hour time, timezone, and optional recurrence"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* A. Date */}
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
            <Calendar className="h-4 w-4 text-blue-600" />
            Date
          </label>
          <Input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            required
          />
        </div>

        {/* B. Time (12-hour with AM/PM) & Timezone */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
              <Clock className="h-4 w-4 text-blue-600" />
              Time (12-Hour)
            </label>
            <div className="flex items-center gap-1.5">
              <Select
                value={hour12}
                onChange={(e) => setHour12(e.target.value)}
                className="w-20"
              >
                {Array.from({ length: 12 }, (_, i) =>
                  String(i + 1).padStart(2, "0")
                ).map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
              <span className="text-slate-500 font-semibold">:</span>
              <Select
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
                className="w-20"
              >
                {Array.from({ length: 60 }, (_, i) =>
                  String(i).padStart(2, "0")
                ).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
              <div className="flex rounded-lg border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setAmpm("AM")}
                  className={`px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    ampm === "AM"
                      ? "bg-blue-600 text-white"
                      : "bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => setAmpm("PM")}
                  className={`px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    ampm === "PM"
                      ? "bg-blue-600 text-white"
                      : "bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  PM
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Timezone
            </label>
            <Select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* C. Recurrence */}
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
            <Repeat className="h-4 w-4 text-blue-600" />
            Recurrence
          </label>
          <Select
            value={recurrenceType}
            onChange={(e) =>
              setRecurrenceType(e.target.value as RecurrenceOption)
            }
          >
            <option value="NONE">Does Not Repeat</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="ANNUALLY">Annually</option>
            <option value="WEEKDAYS">Every Weekday (Mon–Fri)</option>
            <option value="CUSTOM">Custom</option>
          </Select>
        </div>

        {/* Pattern-specific options */}
        {recurrenceType === "DAILY" && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm">
              <span>Repeat every</span>
              <Input
                type="number"
                min={1}
                max={365}
                value={interval}
                onChange={(e) => setInterval(Number(e.target.value) || 1)}
                className="w-20"
              />
              <span>day(s)</span>
            </div>
          </div>
        )}

        {recurrenceType === "WEEKLY" && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm">
              <span>Repeat every</span>
              <Input
                type="number"
                min={1}
                max={52}
                value={interval}
                onChange={(e) => setInterval(Number(e.target.value) || 1)}
                className="w-20"
              />
              <span>week(s) on:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((wd) => (
                <button
                  key={wd.value}
                  type="button"
                  onClick={() => toggleWeekday(wd.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                    selectedWeekdays.includes(wd.value)
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {wd.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {recurrenceType === "MONTHLY" && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={monthlyMode === "DATE"}
                  onChange={() => setMonthlyMode("DATE")}
                />
                <span>On day</span>
              </label>
              <Input
                type="number"
                min={1}
                max={31}
                disabled={monthlyMode !== "DATE"}
                value={monthDay}
                onChange={(e) => setMonthDay(Number(e.target.value) || 1)}
                className="w-20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={monthlyMode === "WEEKDAY"}
                  onChange={() => setMonthlyMode("WEEKDAY")}
                />
                <span>On the</span>
              </label>
              <Select
                disabled={monthlyMode !== "WEEKDAY"}
                value={weekOfMonth}
                onChange={(e) => setWeekOfMonth(Number(e.target.value))}
                className="w-28"
              >
                <option value={1}>First</option>
                <option value={2}>Second</option>
                <option value={3}>Third</option>
                <option value={4}>Fourth</option>
                <option value={-1}>Last</option>
              </Select>
              <Select
                disabled={monthlyMode !== "WEEKDAY"}
                value={weekdayForMonthly}
                onChange={(e) => setWeekdayForMonthly(Number(e.target.value))}
                className="w-32"
              >
                {WEEKDAYS.map((wd) => (
                  <option key={wd.value} value={wd.value}>
                    {wd.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}

        {recurrenceType === "ANNUALLY" && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center gap-2 text-sm">
            <span>Every year on</span>
            <Select
              value={annualMonth}
              onChange={(e) => setAnnualMonth(Number(e.target.value))}
              className="w-36"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </Select>
            <Input
              type="number"
              min={1}
              max={31}
              value={annualDay}
              onChange={(e) => setAnnualDay(Number(e.target.value) || 1)}
              className="w-20"
            />
          </div>
        )}

        {recurrenceType === "CUSTOM" && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Repeat every</span>
              <Input
                type="number"
                min={1}
                max={365}
                value={interval}
                onChange={(e) => setInterval(Number(e.target.value) || 1)}
                className="w-20"
              />
              <Select
                value={customUnit}
                onChange={(e) =>
                  setCustomUnit(
                    e.target.value as "DAYS" | "WEEKS" | "MONTHS" | "YEARS"
                  )
                }
                className="w-32"
              >
                <option value="DAYS">Days</option>
                <option value="WEEKS">Weeks</option>
                <option value="MONTHS">Months</option>
                <option value="YEARS">Years</option>
              </Select>
            </div>
            {customUnit === "WEEKS" && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((wd) => (
                  <button
                    key={wd.value}
                    type="button"
                    onClick={() => toggleWeekday(wd.value)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                      selectedWeekdays.includes(wd.value)
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {wd.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* End Condition for any recurring pattern */}
        {recurrenceType !== "NONE" && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-sm">
            <p className="font-medium text-slate-700">Ends</p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={endType === "NEVER"}
                onChange={() => setEndType("NEVER")}
              />
              <span>No end date</span>
            </label>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={endType === "DATE"}
                  onChange={() => setEndType("DATE")}
                />
                <span>On date</span>
              </label>
              <Input
                type="date"
                disabled={endType !== "DATE"}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-44"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={endType === "COUNT"}
                  onChange={() => setEndType("COUNT")}
                />
                <span>After</span>
              </label>
              <Input
                type="number"
                min={1}
                max={1000}
                disabled={endType !== "COUNT"}
                value={maxOccurrences}
                onChange={(e) =>
                  setMaxOccurrences(Number(e.target.value) || 1)
                }
                className="w-24"
              />
              <span>occurrences</span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave}>
            Save Schedule
          </Button>
        </div>
      </div>
    </Modal>
  );
}
