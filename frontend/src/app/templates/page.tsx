"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Copy,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { Category, EmailTemplate } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { RichTextEditor } from "@/components/reminders/RichTextEditor";

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const [previewItem, setPreviewItem] = useState<EmailTemplate | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (categoryFilter) params.set("categoryId", categoryFilter);
    const res = await apiFetch<EmailTemplate[]>(
      `/templates?${params.toString()}`
    );
    if (res.success && res.data) setTemplates(res.data);
    setLoading(false);
  }, [search, categoryFilter]);

  useEffect(() => {
    apiFetch<Category[]>("/categories").then((res) => {
      if (res.success && res.data) setCategories(res.data);
    });
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const openCreate = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setCategoryId("");
    setSubject("");
    setBody("");
    setFormOpen(true);
  };

  const openEdit = (tpl: EmailTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description || "");
    setCategoryId(tpl.categoryId || "");
    setSubject(tpl.subject);
    setBody(tpl.body);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name,
      description: description || null,
      categoryId: categoryId || null,
      subject,
      body,
    };

    const res = editingId
      ? await apiFetch(`/templates/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiFetch("/templates", {
          method: "POST",
          body: JSON.stringify(payload),
        });

    setSaving(false);
    if (res.success) {
      setFormOpen(false);
      loadTemplates();
    }
  };

  const handleDuplicate = async (id: string) => {
    await apiFetch(`/templates/${id}/duplicate`, { method: "POST" });
    loadTemplates();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this email template?")) return;
    await apiFetch(`/templates/${id}`, { method: "DELETE" });
    loadTemplates();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Email Templates</h2>
          <p className="text-sm text-slate-500">
            Create and manage reusable email templates with optional placeholders
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Create Template
        </Button>
      </div>

      {/* Search & Category Filter */}
      <Card>
        <CardContent className="p-4 flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates..."
              className="pl-9"
            />
          </div>
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-56"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {/* Template Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Template Name</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3">Last Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Loading templates...
                    </td>
                  </tr>
                ) : templates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No templates found. Create your first template!
                    </td>
                  </tr>
                ) : (
                  templates.map((tpl) => (
                    <tr key={tpl.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{tpl.name}</p>
                        {tpl.description && (
                          <p className="text-xs text-slate-500 truncate max-w-xs">
                            {tpl.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 max-w-xs truncate">
                        {tpl.subject}
                      </td>
                      <td className="px-4 py-3">
                        {tpl.category ? (
                          <span
                            className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                            style={{ backgroundColor: tpl.category.color }}
                          >
                            {tpl.category.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {tpl.createdBy?.name || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatDateTime(tpl.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPreviewItem(tpl)}
                            title="Preview"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEdit(tpl)}
                            title="Edit"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDuplicate(tpl.id)}
                            title="Duplicate"
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(tpl.id)}
                            title="Delete"
                            className="text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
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

      {/* Create / Edit Template Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Edit Email Template" : "Create Email Template"}
        subtitle="Supported placeholders: {{recipient_name}}, {{sender_name}}, {{company_name}}, {{reminder_date}}"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Template Name *
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Payment Follow-Up"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Category
              </label>
              <Select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Template Description
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of when to use this template..."
              className="min-h-[60px]"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email Subject *
            </label>
            <Input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Enter template subject..."
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email Body *
            </label>
            <RichTextEditor value={body} onChange={setBody} />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Template"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.name || "Template Preview"}
        maxWidthClass="max-w-2xl"
      >
        {previewItem && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">
                Subject
              </p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {previewItem.subject}
              </p>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                Body
              </p>
              <div
                className="prose-email rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800"
                dangerouslySetInnerHTML={{ __html: previewItem.body }}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
