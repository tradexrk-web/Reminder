"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PlusCircle, UserPlus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { Reminder, RoleName, User } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export default function TeamPage() {
  const { user, setCreateModalOpen, refreshTrigger } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<RoleName>("USER");
  const [error, setError] = useState("");

  const loadTeamData = useCallback(async () => {
    const [uRes, rRes] = await Promise.all([
      apiFetch<User[]>("/users"),
      apiFetch<Reminder[]>(
        `/reminders?limit=50${
          assigneeFilter ? `&assignedToId=${assigneeFilter}` : ""
        }`
      ),
    ]);
    if (uRes.success && uRes.data) setUsers(uRes.data);
    if (rRes.success && rRes.data) setReminders(rRes.data);
  }, [assigneeFilter]);

  useEffect(() => {
    loadTeamData();
  }, [loadTeamData, refreshTrigger]);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await apiFetch("/users", {
      method: "POST",
      body: JSON.stringify({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        timezone: user?.timezone || "UTC",
      }),
    });
    if (res.success) {
      setAddOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      loadTeamData();
    } else {
      setError(res.message || "Failed to create user");
    }
  };

  const toggleUserActive = async (target: User) => {
    await apiFetch(`/users/${target.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !target.isActive }),
    });
    loadTeamData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Team Reminders</h2>
          <p className="text-sm text-slate-500">
            Collaborate with team members, assign reminders, and manage roles
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user?.role === "ADMIN" && (
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Add Team Member
            </Button>
          )}
          <Button onClick={() => setCreateModalOpen(true)}>
            <PlusCircle className="h-4 w-4" />
            Assign Reminder
          </Button>
        </div>
      </div>

      {/* Team Members */}
      <Card>
        <CardHeader>
          <CardTitle>Team Members ({users.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Timezone</th>
                  <th className="px-4 py-3">Status</th>
                  {user?.role === "ADMIN" && (
                    <th className="px-4 py-3 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge>{u.role}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{u.timezone}</td>
                    <td className="px-4 py-3">
                      <Badge status={u.isActive !== false ? "ACTIVE" : "CANCELLED"}>
                        {u.isActive !== false ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    {user?.role === "ADMIN" && (
                      <td className="px-4 py-3 text-right">
                        {u.id !== user.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toggleUserActive(u)}
                          >
                            {u.isActive !== false ? "Deactivate" : "Activate"}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Assigned Reminders */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Team & Assigned Reminders</CardTitle>
          <Select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="w-56"
          >
            <option value="">All Team Members</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3">Assigned To</th>
                  <th className="px-4 py-3">Scheduled</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reminders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No team reminders found.
                    </td>
                  </tr>
                ) : (
                  reminders.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {r.title}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {r.createdBy?.name || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {r.assignedTo?.name || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDateTime(r.occurrences?.[0]?.scheduledAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge status={r.status}>{r.status}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Team Member"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddUser} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Full Name
            </label>
            <Input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <Input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Password (min 8 chars)
            </label>
            <Input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Role
            </label>
            <Select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as RoleName)}
            >
              <option value="USER">User</option>
              <option value="MANAGER">Manager</option>
              <option value="ADMIN">Admin</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Create User</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
