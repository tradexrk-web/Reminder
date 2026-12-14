"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, FileText, Send } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { apiFetch } from "@/lib/api";
import type { Category, EmailTemplate, User } from "@/types";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmailChipInput } from "./EmailChipInput";
import { RichTextEditor } from "./RichTextEditor";
import { TemplateSelectorModal } from "./TemplateSelectorModal";
import { SchedulePayload, SchedulePopup } from "./SchedulePopup";

interface CreateReminderModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateReminderModal({
  open,
  onClose,
}: CreateReminderModalProps) {
  const { user, triggerRefresh } = useAuth();
  const [to, setTo] = useState<string[]>([]);
  const [cc, setCc] = useState<string[]>([]);
  const [bcc, setBcc] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    apiFetch<Category[]>("/categories").then((res) => {
      if (res.success && res.data) setCategories(res.data);
    });
    apiFetch<User[]>("/users").then((res) => {
      if (res.success && res.data) setUsers(res.data);
    });
  }, [open]);

  const resetForm = () => {
    setTo([]);
    setCc([]);
    setBcc([]);
    setSubject("");
    setBody("");
    setTitle("");
    setCategoryId("");
    setAssignedToId("");
    setTemplateId(null);
    setFeedback(null);
  };

  const validateFields = () => {
    if (to.length === 0) {
      setFeedback({
        type: "error",
        text: "Please add at least one recipient in the To field.",
      });
      return false;
    }
    if (!subject.trim()) {
      setFeedback({ type: "error", text: "Email subject is required." });
      return false;
    }
    const stripped = body.replace(/<[^>]*>/g, "").trim();
    if (!stripped) {
      setFeedback({ type: "error", text: "Email body is required." });
      return false;
    }
    return true;
  };

  const handleTemplateSelect = (tpl: EmailTemplate) => {
    setTemplateId(tpl.id);
    setSubject(tpl.subject);
    setBody(tpl.body);
    if (tpl.categoryId && !categoryId) {
      setCategoryId(tpl.categoryId);
    }
    setFeedback(null);
  };

  const handleSendNow = async () => {
    setFeedback(null);
    if (!validateFields()) return;

    setSubmitting(true);
    const res = await apiFetch("/reminders", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim() || subject.trim(),
        to,
        cc,
        bcc,
        subject: subject.trim(),
        body,
        categoryId: categoryId || null,
        templateId,
        assignedToId: assignedToId || user?.id || null,
        timezone: user?.timezone || "UTC",
        mode: "SEND_NOW",
      }),
    });
    setSubmitting(false);

    if (res.success) {
      triggerRefresh();
      resetForm();
      onClose();
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Failed to send reminder email.",
      });
    }
  };

  const handleOpenSchedule = () => {
    setFeedback(null);
    if (!validateFields()) return;
    setScheduleModalOpen(true);
  };

  const handleScheduleSave = async (schedule: SchedulePayload) => {
    setScheduleModalOpen(false);
    setSubmitting(true);
    const res = await apiFetch("/reminders", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim() || subject.trim(),
        to,
        cc,
        bcc,
        subject: subject.trim(),
        body,
        categoryId: categoryId || null,
        templateId,
        assignedToId: assignedToId || user?.id || null,
        timezone: schedule.timezone,
        mode: "SCHEDULE",
        scheduledDate: schedule.scheduledDate,
        scheduledTime: schedule.scheduledTime,
        recurrence: schedule.recurrence,
      }),
    });
    setSubmitting(false);

    if (res.success) {
      triggerRefresh();
      resetForm();
      onClose();
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Failed to schedule reminder.",
      });
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Create Reminder"
        subtitle="Compose a reminder email to send immediately or schedule for later"
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          {feedback && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-sm ${
                feedback.type === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* A. Recipient Information (To, CC, BCC) */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <EmailChipInput
              label="To"
              emails={to}
              onChange={setTo}
              placeholder="recipient@company.com (press Enter to add)"
              required
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <EmailChipInput
                label="CC"
                emails={cc}
                onChange={setCc}
                placeholder="Optional CC email..."
              />
              <EmailChipInput
                label="BCC"
                emails={bcc}
                onChange={setBcc}
                placeholder="Optional BCC email..."
              />
            </div>
          </div>

          {/* B. Email Subject */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Email Subject <span className="text-red-500">*</span>
            </label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Enter email subject..."
              required
            />
          </div>

          {/* C. Email Template Selection */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-slate-800">
                Need a starting point?
              </p>
              <p className="text-xs text-slate-500">
                Populate subject and body from a saved email template
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTemplateModalOpen(true)}
              className="border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <FileText className="h-4 w-4" />
              Use an Email Template
            </Button>
          </div>

          {/* D. Email Body */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Email Body <span className="text-red-500">*</span>
            </label>
            <RichTextEditor value={body} onChange={setBody} />
          </div>

          {/* Optional CRM Metadata (Title, Category, Assigned To) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Reminder Title (optional)
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Defaults to subject"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Category
              </label>
              <Select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Select category...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Assign To
              </label>
              <Select
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
              >
                <option value="">Myself ({user?.name})</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* E. Schedule and Send Options */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleOpenSchedule}
              disabled={submitting}
            >
              <CalendarClock className="h-4 w-4" />
              Schedule
            </Button>
            <Button
              type="button"
              onClick={handleSendNow}
              disabled={submitting}
            >
              <Send className="h-4 w-4" />
              {submitting ? "Processing..." : "Send Now"}
            </Button>
          </div>
        </div>
      </Modal>

      <TemplateSelectorModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        onSelect={handleTemplateSelect}
      />

      <SchedulePopup
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        defaultTimezone={user?.timezone || "UTC"}
        onSave={handleScheduleSave}
      />
    </>
  );
}
