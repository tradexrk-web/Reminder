"use client";

import React, { useEffect, useState } from "react";
import { Eye, FileText, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { EmailTemplate } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

interface TemplateSelectorModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (template: EmailTemplate) => void;
}

export function TemplateSelectorModal({
  open,
  onClose,
  onSelect,
}: TemplateSelectorModalProps) {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<EmailTemplate | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    apiFetch<EmailTemplate[]>(
      `/templates${search ? `?search=${encodeURIComponent(search)}` : ""}`
    ).then((res) => {
      if (res.success && res.data) {
        setTemplates(res.data);
      }
      setLoading(false);
    });
  }, [open, search]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Select an Email Template"
      subtitle="Choose a saved template to populate your subject and email body"
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates by name or subject..."
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Loading templates...
              </p>
            ) : templates.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No templates found.
              </p>
            ) : (
              templates.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => setPreviewTemplate(tpl)}
                  className={`rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    previewTemplate?.id === tpl.id
                      ? "border-blue-500 bg-blue-50/50"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                      <h4 className="text-sm font-semibold text-slate-900">
                        {tpl.name}
                      </h4>
                    </div>
                    {tpl.category && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                        style={{ backgroundColor: tpl.category.color }}
                      >
                        {tpl.category.name}
                      </span>
                    )}
                  </div>
                  {tpl.description && (
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                      {tpl.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewTemplate(tpl);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(tpl);
                        onClose();
                      }}
                    >
                      Use This Template
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            {previewTemplate ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Template Preview
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onSelect(previewTemplate);
                      onClose();
                    }}
                  >
                    Use This Template
                  </Button>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Subject</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {previewTemplate.subject}
                  </p>
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium text-slate-500">Body</p>
                  <div
                    className="prose-email rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 max-h-[250px] overflow-y-auto"
                    dangerouslySetInnerHTML={{ __html: previewTemplate.body }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[240px] items-center justify-center text-center text-sm text-slate-500">
                Click a template on the left to preview its subject and content.
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
