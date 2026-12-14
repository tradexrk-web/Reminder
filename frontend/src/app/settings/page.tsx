"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Mail, ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

interface SmtpInfo {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  hasPassword: boolean;
  senderName: string;
  senderEmail: string;
  isActive: boolean;
  lastTestStatus?: string | null;
}

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  // Account & General Settings
  const [name, setName] = useState(user?.name || "");
  const [timezone, setTimezone] = useState(user?.timezone || "UTC");
  const [dateFormat, setDateFormat] = useState(user?.dateFormat || "MM/dd/yyyy");
  const [timeFormat, setTimeFormat] = useState<"12h" | "24h">(
    (user?.timeFormat as "12h" | "24h") || "12h"
  );
  const [notifyOnSent, setNotifyOnSent] = useState(user?.notifyOnSent ?? true);
  const [notifyOnFailed, setNotifyOnFailed] = useState(
    user?.notifyOnFailed ?? true
  );
  const [notifyOnOverdue, setNotifyOnOverdue] = useState(
    user?.notifyOnOverdue ?? true
  );
  const [accountMsg, setAccountMsg] = useState("");

  // Password Change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");

  // SMTP Settings (Admin Only)
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUsername, setSmtpUsername] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [hasSavedPassword, setHasSavedPassword] = useState(false);
  const [senderName, setSenderName] = useState("Reminder CRM");
  const [senderEmail, setSenderEmail] = useState("");
  const [smtpActive, setSmtpActive] = useState(true);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [smtpMsg, setSmtpMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setTimezone(user.timezone);
      setDateFormat(user.dateFormat);
      setTimeFormat((user.timeFormat as "12h" | "24h") || "12h");
      setNotifyOnSent(user.notifyOnSent ?? true);
      setNotifyOnFailed(user.notifyOnFailed ?? true);
      setNotifyOnOverdue(user.notifyOnOverdue ?? true);
      setTestEmailTo(user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!isAdmin) return;
    apiFetch<SmtpInfo | null>("/settings/smtp").then((res) => {
      if (res.success && res.data) {
        setSmtpHost(res.data.host);
        setSmtpPort(String(res.data.port));
        setSmtpSecure(res.data.secure);
        setSmtpUsername(res.data.username);
        setHasSavedPassword(res.data.hasPassword);
        setSenderName(res.data.senderName);
        setSenderEmail(res.data.senderEmail);
        setSmtpActive(res.data.isActive);
      }
    });
  }, [isAdmin]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountMsg("");
    const res = await apiFetch("/settings/account", {
      method: "PATCH",
      body: JSON.stringify({
        name,
        timezone,
        dateFormat,
        timeFormat,
        notifyOnSent,
        notifyOnFailed,
        notifyOnOverdue,
      }),
    });
    if (res.success) {
      setAccountMsg("Account & general preferences saved.");
      refreshUser();
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg("");
    const res = await apiFetch("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setPwMsg(res.message);
    if (res.success) {
      setCurrentPassword("");
      setNewPassword("");
    }
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmtpMsg(null);
    const res = await apiFetch("/settings/smtp", {
      method: "PUT",
      body: JSON.stringify({
        host: smtpHost,
        port: Number(smtpPort),
        secure: smtpSecure,
        username: smtpUsername,
        password: smtpPassword || undefined,
        senderName,
        senderEmail,
        isActive: smtpActive,
      }),
    });
    if (res.success) {
      setSmtpPassword("");
      setHasSavedPassword(true);
      setSmtpMsg({ type: "success", text: "SMTP settings saved securely." });
    } else {
      setSmtpMsg({
        type: "error",
        text: res.message || "Failed to save SMTP settings.",
      });
    }
  };

  const handleTestConnection = async () => {
    setSmtpMsg(null);
    const res = await apiFetch("/settings/smtp/test-connection", {
      method: "POST",
      body: JSON.stringify({
        host: smtpHost,
        port: Number(smtpPort),
        secure: smtpSecure,
        username: smtpUsername,
        password: smtpPassword || undefined,
        senderName,
        senderEmail,
      }),
    });
    setSmtpMsg({
      type: res.success ? "success" : "error",
      text: res.message,
    });
  };

  const handleSendTestEmail = async () => {
    setSmtpMsg(null);
    const res = await apiFetch("/settings/smtp/send-test", {
      method: "POST",
      body: JSON.stringify({
        toEmail: testEmailTo,
        host: smtpHost,
        port: Number(smtpPort),
        secure: smtpSecure,
        username: smtpUsername,
        password: smtpPassword || undefined,
        senderName,
        senderEmail,
      }),
    });
    setSmtpMsg({
      type: res.success ? "success" : "error",
      text: res.message,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Settings</h2>
        <p className="text-sm text-slate-500">
          Manage your account, regional preferences, and SMTP configuration
        </p>
      </div>

      {/* Account & General Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Account & General Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <Input value={user?.email || ""} disabled />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Default Timezone
                </label>
                <Select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="America/Chicago">America/Chicago</option>
                  <option value="America/Los_Angeles">America/Los_Angeles</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                  <option value="Asia/Singapore">Asia/Singapore</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Time Format
                </label>
                <Select
                  value={timeFormat}
                  onChange={(e) =>
                    setTimeFormat(e.target.value as "12h" | "24h")
                  }
                >
                  <option value="12h">12-hour (AM/PM)</option>
                  <option value="24h">24-hour</option>
                </Select>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <p className="text-sm font-medium text-slate-700">
                Notification Preferences
              </p>
              <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnSent}
                  onChange={(e) => setNotifyOnSent(e.target.checked)}
                />
                Notify when a reminder is sent
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnFailed}
                  onChange={(e) => setNotifyOnFailed(e.target.checked)}
                />
                Notify when an email fails
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyOnOverdue}
                  onChange={(e) => setNotifyOnOverdue(e.target.checked)}
                />
                Notify when a reminder becomes overdue
              </label>
            </div>

            {accountMsg && (
              <p className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {accountMsg}
              </p>
            )}

            <Button type="submit">Save Preferences</Button>
          </form>
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Current Password
              </label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                New Password (min 8 chars)
              </label>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            {pwMsg && <p className="text-sm text-slate-700">{pwMsg}</p>}
            <Button type="submit" variant="secondary">
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Email / SMTP Settings (Admin Only) */}
      {isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>Email & SMTP Settings (Admin Only)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {smtpMsg && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-sm ${
                  smtpMsg.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {smtpMsg.text}
              </div>
            )}

            <form onSubmit={handleSaveSmtp} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    SMTP Host *
                  </label>
                  <Input
                    required
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    SMTP Port *
                  </label>
                  <Input
                    type="number"
                    required
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder="587"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    SMTP Username
                  </label>
                  <Input
                    value={smtpUsername}
                    onChange={(e) => setSmtpUsername(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    SMTP Password{" "}
                    {hasSavedPassword && (
                      <span className="text-xs text-slate-400">
                        (saved — leave blank to keep)
                      </span>
                    )}
                  </label>
                  <Input
                    type="password"
                    value={smtpPassword}
                    onChange={(e) => setSmtpPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Sender Name *
                  </label>
                  <Input
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Sender Email *
                  </label>
                  <Input
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={smtpSecure}
                    onChange={(e) => setSmtpSecure(e.target.checked)}
                  />
                  Use Secure TLS/SSL (port 465)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={smtpActive}
                    onChange={(e) => setSmtpActive(e.target.checked)}
                  />
                  Activate this SMTP configuration
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button type="submit">Save SMTP Settings</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestConnection}
                >
                  Test SMTP Connection
                </Button>
              </div>
            </form>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-sm font-medium text-slate-700">
                Send Test Email
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="test@company.com"
                  className="max-w-xs"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSendTestEmail}
                >
                  <Mail className="h-4 w-4" />
                  Send Test Email
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-5 text-sm text-slate-500">
            <ShieldAlert className="h-5 w-5 text-slate-400" />
            <span>
              SMTP configuration is restricted to system administrators.
            </span>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
