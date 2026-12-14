"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  ListTodo,
  PlusCircle,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";
import { formatDateTime, formatTimeOnly } from "@/lib/utils";
import type { Category, DashboardData, ReminderOccurrence, User } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

export default function DashboardPage() {
  const { setCreateModalOpen, refreshTrigger, triggerRefresh } = useAuth();
  const router = useRouter();

  const [data, setData] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [datePreset, setDatePreset] = useState("");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [assignedToId, setAssignedToId] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (datePreset) params.set("datePreset", datePreset);
    if (datePreset === "custom" && customFrom) params.set("from", customFrom);
    if (datePreset === "custom" && customTo) params.set("to", customTo);
    if (categoryId) params.set("categoryId", categoryId);
    if (statusFilter) params.set("status", statusFilter);
    if (assignedToId) params.set("assignedToId", assignedToId);

    const res = await apiFetch<DashboardData>(
      `/reminders/dashboard?${params.toString()}`
    );
    if (res.success && res.data) {
      setData(res.data);
    }
    setLoading(false);
  }, [datePreset, customFrom, customTo, categoryId, statusFilter, assignedToId]);

  useEffect(() => {
    apiFetch<Category[]>("/categories").then((res) => {
      if (res.success && res.data) setCategories(res.data);
    });
    apiFetch<User[]>("/users").then((res) => {
      if (res.success && res.data) setUsers(res.data);
    });
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshTrigger]);

  const handleRetry = async (occurrenceId: string) => {
    await apiFetch(`/reminders/occurrences/${occurrenceId}/retry`, {
      method: "POST",
    });
    triggerRefresh();
  };

  const summaryCards = [
    {
      label: "Today's Reminders",
      count: data?.counts.today ?? 0,
      icon: Calendar,
      color: "text-blue-600 bg-blue-50",
      href: "/reminders?preset=today",
    },
    {
      label: "Upcoming Reminders",
      count: data?.counts.upcoming ?? 0,
      icon: Clock,
      color: "text-indigo-600 bg-indigo-50",
      href: "/reminders?status=SCHEDULED",
    },
    {
      label: "Overdue Reminders",
      count: data?.counts.overdue ?? 0,
      icon: AlertCircle,
      color: "text-amber-600 bg-amber-50",
      href: "/reminders?status=FAILED",
    },
    {
      label: "Scheduled Reminders",
      count: data?.counts.scheduled ?? 0,
      icon: ListTodo,
      color: "text-sky-600 bg-sky-50",
      href: "/reminders?status=SCHEDULED",
    },
    {
      label: "Sent Reminders",
      count: data?.counts.sent ?? 0,
      icon: CheckCircle2,
      color: "text-emerald-600 bg-emerald-50",
      href: "/reminders?status=SENT",
    },
    {
      label: "Failed Reminders",
      count: data?.counts.failed ?? 0,
      icon: XCircle,
      color: "text-red-600 bg-red-50",
      href: "/reminders?status=FAILED",
    },
  ];

  const getPrimaryRecipient = (occ: ReminderOccurrence) => {
    const toList =
      occ.reminder?.recipients
        ?.filter((r) => r.type === "TO")
        .map((r) => r.email) ?? [];
    return toList.join(", ") || "—";
  };

  return (
    <div className="space-y-6">
      {/* Top Quick Actions & Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Dashboard</h2>
          <p className="text-sm text-slate-500">
            Overview of your scheduled, overdue, and delivered reminders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setCreateModalOpen(true)}>
            <PlusCircle className="h-4 w-4" />
            Create Reminder
          </Button>
          <Link href="/templates">
            <Button variant="outline">
              <FileText className="h-4 w-4" />
              Create Email Template
            </Button>
          </Link>
          <Link href="/reminders">
            <Button variant="secondary">View All Reminders</Button>
          </Link>
        </div>
      </div>

      {/* Dashboard Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value)}
            >
              <option value="">All Dates (Default)</option>
              <option value="today">Today</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="this_week">This Week</option>
              <option value="next_week">Next Week</option>
              <option value="this_month">This Month</option>
              <option value="custom">Custom Date Range</option>
            </Select>

            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="SENT">Sent</option>
              <option value="FAILED">Failed</option>
              <option value="PAUSED">Paused</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>

            <Select
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
            >
              <option value="">All Assigned Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>

            <Button
              variant="outline"
              onClick={() => {
                setDatePreset("");
                setCustomFrom("");
                setCustomTo("");
                setCategoryId("");
                setStatusFilter("");
                setAssignedToId("");
              }}
            >
              Reset Filters
            </Button>
          </div>

          {datePreset === "custom" && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-600">From:</span>
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="w-44"
                />
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-600">To:</span>
                <Input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="w-44"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.label}
              onClick={() => router.push(card.href)}
              className="cursor-pointer transition-all hover:border-blue-300 hover:shadow-sm"
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className={`rounded-lg p-2 ${card.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-2xl font-bold text-slate-900">
                    {loading ? "—" : card.count}
                  </span>
                </div>
                <p className="mt-3 text-xs font-medium text-slate-600">
                  {card.label}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* A. Today's Reminders */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Today&apos;s Reminders</CardTitle>
          <Link
            href="/reminders"
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            View all
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reminder Title</th>
                  <th className="px-4 py-3">Recipient Email</th>
                  <th className="px-4 py-3">Email Subject</th>
                  <th className="px-4 py-3">Scheduled Time</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data?.sections.today.length ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No reminders scheduled for today.
                    </td>
                  </tr>
                ) : (
                  data.sections.today.map((occ) => (
                    <tr key={occ.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {occ.reminder?.title}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate">
                        {getPrimaryRecipient(occ)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate">
                        {occ.reminder?.subject}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatTimeOnly(occ.scheduledAt)}
                      </td>
                      <td className="px-4 py-3">
                        {occ.reminder?.category ? (
                          <span
                            className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                            style={{
                              backgroundColor: occ.reminder.category.color,
                            }}
                          >
                            {occ.reminder.category.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge status={occ.status}>{occ.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {(occ.status === "FAILED" ||
                            occ.status === "OVERDUE") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRetry(occ.id)}
                            >
                              <RefreshCw className="h-3 w-3" />
                              Retry
                            </Button>
                          )}
                          <Link href={`/reminders?highlight=${occ.reminderId}`}>
                            <Button size="sm" variant="ghost">
                              View
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* B. Upcoming, C. Overdue, D. Recently Sent */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* B. Upcoming Reminders */}
        <Card>
          <CardHeader>
            <CardTitle>Upcoming Reminders</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {!data?.sections.upcoming.length ? (
              <p className="p-5 text-sm text-slate-500">
                No upcoming reminders scheduled.
              </p>
            ) : (
              data.sections.upcoming.map((occ) => (
                <div key={occ.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {occ.reminder?.title}
                    </p>
                    <Badge status={occ.status}>{occ.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    To: {getPrimaryRecipient(occ)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-blue-600">
                    {formatDateTime(occ.scheduledAt)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* C. Overdue Reminders */}
        <Card>
          <CardHeader>
            <CardTitle className="text-amber-700">Overdue Reminders</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {!data?.sections.overdue.length ? (
              <p className="p-5 text-sm text-slate-500">
                No overdue reminders requiring attention.
              </p>
            ) : (
              data.sections.overdue.map((occ) => (
                <div key={occ.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {occ.reminder?.title}
                    </p>
                    <Badge status={occ.status}>{occ.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    To: {getPrimaryRecipient(occ)}
                  </p>
                  {occ.lastError && (
                    <p className="mt-1 text-xs text-red-600 line-clamp-2">
                      {occ.lastError}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      Due: {formatDateTime(occ.scheduledAt)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRetry(occ.id)}
                    >
                      <Send className="h-3 w-3" />
                      Retry Now
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* D. Recently Sent */}
        <Card>
          <CardHeader>
            <CardTitle>Recently Sent</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {!data?.sections.recentlySent.length ? (
              <p className="p-5 text-sm text-slate-500">
                No recently sent reminders.
              </p>
            ) : (
              data.sections.recentlySent.map((occ) => (
                <div key={occ.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {occ.reminder?.title}
                    </p>
                    <Badge status={occ.status}>{occ.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    To: {getPrimaryRecipient(occ)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-600">
                    Sent: {formatDateTime(occ.sentAt || occ.scheduledAt)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
