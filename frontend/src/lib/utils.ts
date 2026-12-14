import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "—";
  return format(d, "MMM d, yyyy h:mm a");
}

export function formatDateOnly(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "—";
  return format(d, "MMM d, yyyy");
}

export function formatTimeOnly(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "—";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "—";
  return format(d, "h:mm a");
}

export function getStatusBadgeStyle(status: string): string {
  switch (status) {
    case "SENT":
    case "ACCEPTED":
    case "COMPLETED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "SCHEDULED":
    case "ACTIVE":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "PROCESSING":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "FAILED":
    case "OVERDUE":
      return "bg-red-50 text-red-700 border-red-200";
    case "PAUSED":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "CANCELLED":
      return "bg-slate-100 text-slate-600 border-slate-200";
    case "DRAFT":
    default:
      return "bg-slate-50 text-slate-700 border-slate-200";
  }
}

export function formatRecurrenceSummary(schedule?: {
  patternType: string;
  interval: number;
  customUnit?: string | null;
  weekdays?: number[];
} | null): string {
  if (!schedule) return "One-time";
  const interval = schedule.interval || 1;
  switch (schedule.patternType) {
    case "DAILY":
      return interval === 1 ? "Daily" : `Every ${interval} days`;
    case "WEEKDAYS":
      return "Every weekday (Mon–Fri)";
    case "WEEKLY":
      return interval === 1 ? "Weekly" : `Every ${interval} weeks`;
    case "MONTHLY":
      return interval === 1 ? "Monthly" : `Every ${interval} months`;
    case "ANNUALLY":
      return interval === 1 ? "Annually" : `Every ${interval} years`;
    case "CUSTOM":
      return `Every ${interval} ${(schedule.customUnit || "DAYS").toLowerCase()}`;
    default:
      return schedule.patternType;
  }
}
