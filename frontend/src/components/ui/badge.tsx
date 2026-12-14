import * as React from "react";
import { cn, getStatusBadgeStyle } from "@/lib/utils";

export function Badge({
  className,
  status,
  children,
}: {
  className?: string;
  status?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        status ? getStatusBadgeStyle(status) : "bg-slate-100 text-slate-700 border-slate-200",
        className
      )}
    >
      {children}
    </span>
  );
}
