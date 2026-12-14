"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit2,
  Eye,
  PlusCircle,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";
import {
  formatDateOnly,
  formatDateTime,
  formatRecurrenceSummary,
  formatTimeOnly,
} from "@/lib/utils";
import type { Category, Reminder, User } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { RichTextEditor } from "@/components/reminders/RichTextEditor";

export default function RemindersPage() {
  const { setCreateModalOpen, refreshTrigger, triggerRefresh } = useAuth();

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [assignedToFilter, setAssignedToFilter] = useState("");
  const [recurringFilter, setRecurringFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const [detailReminder, setDetailReminder] = useState<Reminder | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Reminder | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("09:00");

  const [editTarget, setEditTarget] = useState<Reminder | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");

  const loadReminders = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: "15",
      sortBy,
      sortOrder,
    });
    if (search) params.set("search", search);
    if (statusFilter) params.set("status", statusFilter);
    if (categoryFilter) params.set("categoryId", categoryFilter);
    if (assignedToFilter) params.set("assignedToId", assignedToFilter);
    if (recurringFilter) params.set("recurring", recurringFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);

    const res = await apiFetch<Reminder[]>(`/reminders?${params.toString()}`);
    if (res.success && res.data) {
      setReminders(res.data);
      setTotalPages(res.meta?.totalPages ?? 1);
      setTotal(res.meta?.total ?? res.data.length);
    }
    setLoading(false);
  }, [
    page,
    search,
    statusFilter,
    categoryFilter,
    assignedToFilter,
    recurringFilter,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    apiFetch<Category[]>("/categories").then((res) => {
      if (res.success && res.data) setCategories(res.data);
    });
    apiFetch<User[]>("/users").then((res) => {
      if (res.success && res.data) setUsers(res.data);
    });
  }, []);

  useEffect(() => {
    loadReminders();
  }, [loadReminders, refreshTrigger]);

  const openDetail = async (id: string) => {
    const res = await apiFetch<Reminder>(`/reminders/${id}`);
    if (res.success && res.data) {
      setDetailReminder(res.data);
    }
  };

  const handleSendNow = async (id: string) => {
    const res = await apiFetch(`/reminders/${id}/send-now`, { method: "POST" });
    if (!res.success) {
      alert(res.message || "Failed to send reminder");
    }
    triggerRefresh();
  };

  const handleDuplicate = async (id: string) => {
    await apiFetch(`/reminders/${id}/duplicate`, { method: "POST" });
    triggerRefresh();
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm("Cancel this scheduled reminder?")) return;
    await apiFetch(`/reminders/${id}/cancel`, { method: "POST" });
    triggerRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Permanently delete this reminder?")) return;
    await apiFetch(`/reminders/${id}`, { method: "DELETE" });
    triggerRefresh();
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    await apiFetch(`/reminders/${rescheduleTarget.id}/reschedule`, {
      method: "POST",
      body: JSON.stringify({
        scheduledDate: rescheduleDate,
        scheduledTime: rescheduleTime,
        timezone: rescheduleTarget.timezone || "UTC",
      }),
    });
    setRescheduleTarget(null);
    triggerRefresh();
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    await apiFetch(`/reminders/${editTarget.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: editTitle,
        subject: editSubject,
        body: editBody,
      }),
    });
    setEditTarget(null);
    triggerRefresh();
  };

  const handleRetryOccurrence = async (occurrenceId: string) => {
    const res = await apiFetch(`/reminders/occurrences/${occurrenceId}/retry`, {
      method: "POST",
    });
    if (!res.success) {
      alert(res.message || "Retry failed");
    }
    if (detailReminder) openDetail(detailReminder.id);
    triggerRefresh();
  };

  const getRecipientsByType = (r: Reminder, type: "TO" | "CC") =>
    r.recipients
      .filter((rec) => rec.type === type)
      .map((rec) => rec.email)
      .join(", ") || "—";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Reminders</h2>
          <p className="text-sm text-slate-500">
            Manage scheduled, sent, failed, and draft reminders ({total} total)
          </p>
        </div>
        <Button onClick={() => setCreateModalOpen(true)}>
          <PlusCircle className="h-4 w-4" />
          Create Reminder
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, subject, recipient..."
                className="pl-9"
              />
            </div>

            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PROCESSING">Processing</option>
              <option value="SENT">Sent</option>
              <option value="FAILED">Failed</option>
              <option value="PAUSED">Paused</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>

            <Select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              value={assignedToFilter}
              onChange={(e) => {
                setAssignedToFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Assigned Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>

            <Select
              value={recurringFilter}
              onChange={(e) => {
                setRecurringFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Recurring & One-Time</option>
              <option value="true">Recurring Only</option>
              <option value="false">One-Time Only</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-slate-500">Scheduled Date:</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-40"
            />
            <span className="text-slate-400">to</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-40"
            />
            <Select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(":");
                setSortBy(f);
                setSortOrder(o as "asc" | "desc");
              }}
              className="w-44 ml-auto"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="title:asc">Title A–Z</option>
              <option value="status:asc">Status A–Z</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Reminders Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reminder Title</th>
                  <th className="px-4 py-3">To</th>
                  <th className="px-4 py-3">CC</th>
                  <th className="px-4 py-3">Email Subject</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Scheduled Date</th>
                  <th className="px-4 py-3">Scheduled Time</th>
                  <th className="px-4 py-3">Recurrence</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                      Loading reminders...
                    </td>
                  </tr>
                ) : reminders.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                      No reminders match your filters.
                    </td>
                  </tr>
                ) : (
                  reminders.map((r) => {
                    const nextOcc = r.occurrences?.[0];
                    const canSendNow = ["SCHEDULED", "FAILED", "DRAFT"].includes(
                      r.status
                    );
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-medium text-slate-900 max-w-[180px] truncate">
                          {r.title}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-[160px] truncate">
                          {getRecipientsByType(r, "TO")}
                        </td>
                        <td className="px-4 py-3 text-slate-500 max-w-[140px] truncate">
                          {getRecipientsByType(r, "CC")}
                        </td>
                        <td className="px-4 py-3 text-slate-700 max-w-[180px] truncate">
                          {r.subject}
                        </td>
                        <td className="px-4 py-3">
                          {r.category ? (
                            <span
                              className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium text-white whitespace-nowrap"
                              style={{ backgroundColor: r.category.color }}
                            >
                              {r.category.name}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatDateOnly(nextOcc?.scheduledAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatTimeOnly(nextOcc?.scheduledAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatRecurrenceSummary(r.recurringSchedule)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge status={r.status}>{r.status}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {r.createdBy?.name || "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openDetail(r.id)}
                              title="View"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditTarget(r);
                                setEditTitle(r.title);
                                setEditSubject(r.subject);
                                setEditBody(r.body);
                              }}
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            {canSendNow && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleSendNow(r.id)}
                                title="Send Now"
                                className="text-blue-600"
                              >
                                <Send className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setRescheduleTarget(r);
                                setRescheduleDate(
                                  new Date().toISOString().slice(0, 10)
                                );
                              }}
                              title="Reschedule"
                            >
                              <CalendarClock className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDuplicate(r.id)}
                              title="Duplicate"
                            >
                              <Copy className="h-4 w-4" />
                            </Button>
                            {r.status !== "CANCELLED" && r.status !== "SENT" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleCancel(r.id)}
                                title="Cancel"
                                className="text-amber-600"
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDelete(r.id)}
                              title="Delete"
                              className="text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* View Detail & Delivery Logs Modal */}
      <Modal
        open={Boolean(detailReminder)}
        onClose={() => setDetailReminder(null)}
        title={detailReminder?.title || "Reminder Details"}
        maxWidthClass="max-w-3xl"
      >
        {detailReminder && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <Badge status={detailReminder.status} className="mt-1">
                  {detailReminder.status}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-slate-500">Assigned To</p>
                <p className="font-medium text-slate-900">
                  {detailReminder.assignedTo?.name || "—"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-slate-500">Recipients</p>
                <p className="text-slate-800">
                  {detailReminder.recipients
                    .map((r) => `${r.type}: ${r.email}`)
                    .join(" | ")}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-slate-500">Subject</p>
                <p className="font-semibold text-slate-900">
                  {detailReminder.subject}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase text-slate-500">
                Email Body
              </p>
              <div
                className="prose-email rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800"
                dangerouslySetInnerHTML={{ __html: detailReminder.body }}
              />
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Occurrences & Delivery History
              </p>
              <div className="space-y-2">
                {detailReminder.occurrences?.map((occ) => (
                  <div
                    key={occ.id}
                    className="rounded-xl border border-slate-200 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-medium">
                          Occurrence #{occ.occurrenceIndex}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          Scheduled: {formatDateTime(occ.scheduledAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge status={occ.status}>{occ.status}</Badge>
                        {occ.status !== "SENT" && occ.status !== "CANCELLED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRetryOccurrence(occ.id)}
                          >
                            <RefreshCw className="h-3 w-3" />
                            Retry / Send
                          </Button>
                        )}
                      </div>
                    </div>
                    {occ.lastError && (
                      <p className="mt-1.5 text-xs text-red-600">
                        Error: {occ.lastError}
                      </p>
                    )}
                    {occ.deliveryLogs && occ.deliveryLogs.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                        {occ.deliveryLogs.map((log) => (
                          <p key={log.id} className="text-xs text-slate-600">
                            Attempt #{log.attemptNumber} ({log.status}) at{" "}
                            {formatDateTime(log.attemptedAt)} —{" "}
                            {log.smtpResponse || log.errorMessage || "Recorded"}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Reminder"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              New Date
            </label>
            <Input
              type="date"
              required
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              New Time
            </label>
            <Input
              type="time"
              required
              value={rescheduleTime}
              onChange={(e) => setRescheduleTime(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRescheduleTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save New Time</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Reminder"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Title
            </label>
            <Input
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Subject
            </label>
            <Input
              required
              value={editSubject}
              onChange={(e) => setEditSubject(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Body
            </label>
            <RichTextEditor value={editBody} onChange={setEditBody} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
