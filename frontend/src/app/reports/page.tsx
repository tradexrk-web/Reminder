"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { ReportData } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

export default function ReportsPage() {
  const [report, setReport] = useState<ReportData | null>(null);
  const [preset, setPreset] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const loadReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (preset) params.set("preset", preset);
    if (preset === "custom" && from) params.set("from", from);
    if (preset === "custom" && to) params.set("to", to);

    const res = await apiFetch<ReportData>(`/reports?${params.toString()}`);
    if (res.success && res.data) setReport(res.data);
  }, [preset, from, to]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const metrics = [
    { label: "Total Reminders Created", value: report?.summary.totalReminders ?? 0 },
    { label: "Emails Sent", value: report?.summary.emailsSent ?? 0 },
    { label: "Scheduled Reminders", value: report?.summary.scheduledReminders ?? 0 },
    { label: "Failed Emails", value: report?.summary.failedEmails ?? 0 },
    { label: "Cancelled Reminders", value: report?.summary.cancelledReminders ?? 0 },
    { label: "Recurring Reminders", value: report?.summary.recurringReminders ?? 0 },
    {
      label: "Completion Percentage",
      value: `${report?.summary.completionPercentage ?? 0}%`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reports</h2>
          <p className="text-sm text-slate-500">
            Reminder delivery performance by time period, category, and user
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="w-48"
          >
            <option value="">All Time</option>
            <option value="today">Today</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
            <option value="this_quarter">This Quarter</option>
            <option value="this_year">This Year</option>
            <option value="custom">Custom Date Range</option>
          </Select>

          {preset === "custom" && (
            <>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-40"
              />
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-40"
              />
            </>
          )}
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {metrics.map((m) => (
          <Card key={m.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500">{m.label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{m.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Category & User Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Category-Wise Reporting</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Sent</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3">Failed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!report?.byCategory.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No data for selected period.
                    </td>
                  </tr>
                ) : (
                  report.byCategory.map((c) => (
                    <tr key={c.name}>
                      <td className="px-4 py-3 font-medium text-slate-900 flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.name}
                      </td>
                      <td className="px-4 py-3">{c.total}</td>
                      <td className="px-4 py-3 text-emerald-600">{c.sent}</td>
                      <td className="px-4 py-3 text-blue-600">{c.scheduled}</td>
                      <td className="px-4 py-3 text-red-600">{c.failed}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>User-Wise Reporting</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Sent</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3">Failed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!report?.byUser.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No data for selected period.
                    </td>
                  </tr>
                ) : (
                  report.byUser.map((u) => (
                    <tr key={u.userId}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {u.name}
                      </td>
                      <td className="px-4 py-3">{u.total}</td>
                      <td className="px-4 py-3 text-emerald-600">{u.sent}</td>
                      <td className="px-4 py-3 text-blue-600">{u.scheduled}</td>
                      <td className="px-4 py-3 text-red-600">{u.failed}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
