"use client";

import React, { useEffect, useRef } from "react";
import {
  Bold,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write your reminder email...",
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastExternalValue = useRef<string>(value);

  useEffect(() => {
    if (
      editorRef.current &&
      value !== lastExternalValue.current &&
      editorRef.current.innerHTML !== value
    ) {
      editorRef.current.innerHTML = value;
      lastExternalValue.current = value;
    }
  }, [value]);

  const exec = (command: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, val);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      lastExternalValue.current = html;
      onChange(html);
    }
  };

  const handleLink = () => {
    const url = window.prompt("Enter URL (https://...):", "https://");
    if (url && url.trim()) {
      exec("createLink", url.trim());
    }
  };

  const handleFormatBlock = (tag: string) => {
    exec("formatBlock", tag);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2.5 py-1.5">
        <select
          onChange={(e) => {
            if (e.target.value) handleFormatBlock(e.target.value);
            e.target.value = "";
          }}
          defaultValue=""
          className="h-7 rounded border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none"
          title="Paragraph formatting"
        >
          <option value="" disabled>
            Format
          </option>
          <option value="P">Paragraph</option>
          <option value="H2">Heading</option>
          <option value="H3">Subheading</option>
        </select>

        <div className="mx-1 h-4 w-px bg-slate-300" />

        <button
          type="button"
          onClick={() => exec("bold")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Bold"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec("italic")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Italic"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec("underline")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Underline"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-slate-300" />

        <button
          type="button"
          onClick={() => exec("insertUnorderedList")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Bullet list"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec("insertOrderedList")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Numbered list"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleLink}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Insert link"
        >
          <LinkIcon className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-slate-300" />

        <button
          type="button"
          onClick={() => exec("undo")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Undo"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec("redo")}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Redo"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => {
          if (editorRef.current) {
            const html = editorRef.current.innerHTML;
            lastExternalValue.current = html;
            onChange(html);
          }
        }}
        className="prose-email min-h-[180px] max-h-[300px] overflow-y-auto px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
      />
    </div>
  );
}
