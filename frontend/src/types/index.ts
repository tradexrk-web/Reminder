export type RoleName = "ADMIN" | "MANAGER" | "USER";

export interface User {
  id: string;
  name: string;
  email: string;
  role: RoleName;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  notifyOnSent?: boolean;
  notifyOnFailed?: boolean;
  notifyOnOverdue?: boolean;
  isActive?: boolean;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  description?: string | null;
  isDefault?: boolean;
  _count?: {
    reminders: number;
    emailTemplates: number;
  };
}

export interface EmailTemplate {
  id: string;
  name: string;
  description?: string | null;
  subject: string;
  body: string;
  categoryId?: string | null;
  category?: Category | null;
  createdById: string;
  createdBy?: { id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
}

export interface ReminderRecipient {
  id: string;
  type: "TO" | "CC" | "BCC";
  email: string;
  name?: string | null;
}

export interface RecurringSchedule {
  id: string;
  patternType: "DAILY" | "WEEKLY" | "MONTHLY" | "ANNUALLY" | "WEEKDAYS" | "CUSTOM";
  interval: number;
  customUnit?: "DAYS" | "WEEKS" | "MONTHS" | "YEARS" | null;
  weekdays: number[];
  monthlyMode?: "DATE" | "WEEKDAY" | null;
  monthDay?: number | null;
  weekOfMonth?: number | null;
  weekdayForMonthly?: number | null;
  monthOfYear?: number | null;
  startDate: string;
  endDate?: string | null;
  maxOccurrences?: number | null;
  occurrencesGenerated: number;
  timeOfDay: string;
  timezone: string;
  status: "ACTIVE" | "PAUSED" | "CANCELLED" | "COMPLETED";
  nextScheduledAt?: string | null;
  upcomingPreview?: string[];
  reminders?: Reminder[];
  occurrences?: ReminderOccurrence[];
}

export interface EmailDeliveryLog {
  id: string;
  attemptNumber: number;
  status: "ACCEPTED" | "FAILED";
  messageId?: string | null;
  smtpResponse?: string | null;
  errorMessage?: string | null;
  acceptedRecipients: string[];
  rejectedRecipients: string[];
  attemptedAt: string;
}

export interface ReminderOccurrence {
  id: string;
  reminderId: string;
  occurrenceIndex: number;
  scheduledAt: string;
  status: "SCHEDULED" | "PROCESSING" | "SENT" | "FAILED" | "CANCELLED" | "PAUSED" | "OVERDUE";
  retryCount: number;
  maxRetries: number;
  sentAt?: string | null;
  lastError?: string | null;
  smtpResponse?: string | null;
  reminder?: Reminder;
  deliveryLogs?: EmailDeliveryLog[];
}

export interface Reminder {
  id: string;
  title: string;
  subject: string;
  body: string;
  categoryId?: string | null;
  category?: Category | null;
  templateId?: string | null;
  template?: { id: string; name: string } | null;
  createdById: string;
  createdBy?: { id: string; name: string; email: string };
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; email: string } | null;
  recurringScheduleId?: string | null;
  recurringSchedule?: RecurringSchedule | null;
  timezone: string;
  status: "DRAFT" | "SCHEDULED" | "PROCESSING" | "SENT" | "FAILED" | "CANCELLED" | "PAUSED";
  recipients: ReminderRecipient[];
  occurrences?: ReminderOccurrence[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  reminderId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardData {
  counts: {
    today: number;
    upcoming: number;
    overdue: number;
    scheduled: number;
    sent: number;
    failed: number;
  };
  sections: {
    today: ReminderOccurrence[];
    upcoming: ReminderOccurrence[];
    overdue: ReminderOccurrence[];
    recentlySent: ReminderOccurrence[];
  };
}

export interface ReportData {
  summary: {
    totalReminders: number;
    emailsSent: number;
    scheduledReminders: number;
    failedEmails: number;
    cancelledReminders: number;
    recurringReminders: number;
    completionPercentage: number;
  };
  byCategory: {
    name: string;
    color: string;
    total: number;
    sent: number;
    failed: number;
    scheduled: number;
  }[];
  byUser: {
    userId: string;
    name: string;
    email: string;
    total: number;
    sent: number;
    failed: number;
    scheduled: number;
  }[];
}
