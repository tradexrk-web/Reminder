"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Edit2,
  Eye,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";
import {
  formatDateOnly,
  formatDateTime,
  formatRecurrenceSummary,
  formatTimeOnly,
} from "@/lib/utils";
import type { RecurringSchedule } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export default function RecurringRemindersPage() {
  const { refreshTrigger, triggerRefresh } = useAuth();
  const [schedules, setSchedules] = useState<RecurringSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailSchedule, setDetailSchedule] =
    useState<RecurringSchedule | null>(null);

  const [editTarget, setEditTarget] = useState<RecurringSchedule | null>(null);
  const [editScope, setEditScope] = useState<
    "THIS_ONLY" | "THIS_AND_FUTURE" | "ENTIRE_SCHEDULE"
  >("THIS_AND_FUTURE");
  const [editSubject, setEditSubject] = useState("");
  const [editTime, setEditTime] = useState("09:00");

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    const res = await apiFetch<RecurringSchedule[]>("/recurring-schedules");
    if (res.success && res.data) {
      setSchedules(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules, refreshTrigger]);

  const openDetail = async (id: string) => {
    const res = await apiFetch<RecurringSchedule>(`/recurring-schedules/${id}`);
    if (res.success && res.data) {
      setDetailSchedule(res.data);
    }
  };

  const handlePause = async (id: string) => {
    await apiFetch(`/recurring-schedules/${id}/pause`, { method: "POST" });
    triggerRefresh();
  };

  const handleResume = async (id: string) => {
    await apiFetch(`/recurring-schedules/${id}/resume`, { method: "POST" });
    triggerRefresh();
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm("Cancel this recurring schedule permanently?")) return;
    await apiFetch(`/recurring-schedules/${id}/cancel`, { method: "POST" });
    triggerRefresh();
  };

  const handleRetryOccurrence = async (occurrenceId: string) => {
    await apiFetch(`/reminders/occurrences/${occurrenceId}/retry`, {
      method: "POST",
    });
    if (detailSchedule) openDetail(detailSchedule.id);
    triggerRefresh();
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    await apiFetch(`/recurring-schedules/${editTarget.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        scope: editScope,
        subject: editSubject || undefined,
        scheduledTime: editTime || undefined,
      }),
    });
    setEditTarget(null);
    triggerRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Recurring Reminders
        </h2>
        <p className="text-sm text-slate-500">
          Manage master recurring schedules, upcoming occurrences, and delivery
          history
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reminder Name</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Recurrence Pattern</th>
                  <th className="px-4 py-3">Next Scheduled Date</th>
                  <th className="px-4 py-3">Next Time</th>
                  <th className="px-4 py-3">Start Date</th>
                  <th className="px-4 py-3">End Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                      Loading recurring schedules...
                    </td>
                  </tr>
                ) : schedules.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                      No recurring reminders found.
                    </td>
                  </tr>
                ) : (
                  schedules.map((s) => {
                    const rem = s.reminders?.[0];
                    const toEmails =
                      rem?.recipients
                        ?.filter((r) => r.type === "TO")
                        .map((r) => r.email)
                        .join(", ") || "—";

                    return (
                      <tr key={s.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-medium text-slate-900 max-w-[160px] truncate">
                          {rem?.title || "Recurring Schedule"}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-[160px] truncate">
                          {toEmails}
                        </td>
                        <td className="px-4 py-3 text-slate-700 max-w-[180px] truncate">
                          {rem?.subject || "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatRecurrenceSummary(s)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatDateOnly(s.nextScheduledAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatTimeOnly(s.nextScheduledAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                          {formatDateOnly(s.startDate)}
                        </td>
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                          {s.endDate ? formatDateOnly(s.endDate) : "No end date"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge status={s.status}>{s.status}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {rem?.createdBy?.name || "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openDetail(s.id)}
                              title="View History & Upcoming"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditTarget(s);
                                setEditSubject(rem?.subject || "");
                                setEditTime(s.timeOfDay);
                              }}
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            {s.status === "ACTIVE" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handlePause(s.id)}
                                title="Pause"
                                className="text-amber-600"
                              >
                                <Pause className="h-4 w-4" />
                              </Button>
                            )}
                            {s.status === "PAUSED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleResume(s.id)}
                                title="Resume"
                                className="text-emerald-600"
                              >
                                <Play className="h-4 w-4" />
                              </Button>
                            )}
                            {s.status !== "CANCELLED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleCancel(s.id)}
                                title="Cancel"
                                className="text-red-600"
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* View Upcoming Occurrences & History Modal */}
      <Modal
        open={Boolean(detailSchedule)}
        onClose={() => setDetailSchedule(null)}
        title="Recurring Schedule Details"
        maxWidthClass="max-w-3xl"
      >
        {detailSchedule && (
          <div className="space-y-5">
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Upcoming Occurrences Preview
              </h4>
              <div className="flex flex-wrap gap-2">
                {detailSchedule.upcomingPreview?.length ? (
                  detailSchedule.upcomingPreview.map((dt, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                    >
                      {formatDateTime(dt)}
                    </span>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">
                    No upcoming occurrences scheduled.
                  </p>
                )}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Occurrence History
              </h4>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {detailSchedule.occurrences?.map((occ) => (
                  <div
                    key={occ.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        Occurrence #{occ.occurrenceIndex} —{" "}
                        {formatDateTime(occ.scheduledAt)}
                      </p>
                      {occ.lastError && (
                        <p className="text-xs text-red-600 mt-0.5">
                          {occ.lastError}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge status={occ.status}>{occ.status}</Badge>
                      {occ.status === "FAILED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRetryOccurrence(occ.id)}
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Recurring Schedule Modal with Scope */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Recurring Schedule"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Edit Scope
            </label>
            <Select
              value={editScope}
              onChange={(e) =>
                setEditScope(
                  e.target.value as
                    | "THIS_ONLY"
                    | "THIS_AND_FUTURE"
                    | "ENTIRE_SCHEDULE"
                )
              }
            >
              <option value="THIS_ONLY">This occurrence only</option>
              <option value="THIS_AND_FUTURE">This and future occurrences</option>
              <option value="ENTIRE_SCHEDULE">Entire recurring schedule</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email Subject
            </label>
            <Input
              value={editSubject}
              onChange={(e) => setEditSubject(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Scheduled Time (24h HH:mm)
            </label>
            <Input
              type="time"
              value={editTime}
              onChange={(e) => setEditTime(e.target.value)}
            />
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
