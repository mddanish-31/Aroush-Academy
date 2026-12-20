"use client";

import React from "react";
import {
  STATUS_DISPLAY_LABELS,
  type AssignmentLifecycleStatus,
} from "@/lib/homeworkUiTypes";

interface AssignmentStatusBadgeProps {
  status: AssignmentLifecycleStatus;
  size?: "sm" | "md";
}

const STATUS_STYLE_MAP: Record<
  AssignmentLifecycleStatus,
  { color: string; bg: string; border: string }
> = {
  draft: {
    color: "var(--color-primary)",
    bg: "var(--color-surface-muted)",
    border: "var(--color-border)",
  },
  published: {
    color: "var(--brand-sage-deep)",
    bg: "var(--brand-sage-light)",
    border: "var(--brand-sage-border)",
  },
  "not-started": {
    color: "var(--color-primary)",
    bg: "var(--brand-limestone-soft)",
    border: "var(--brand-limestone-strong)",
  },
  "in-progress": {
    color: "var(--brand-brick-dark)",
    bg: "var(--brand-brick-soft)",
    border: "var(--brand-brick)",
  },
  submitted: {
    color: "var(--brand-sage-deep)",
    bg: "var(--brand-sage-muted)",
    border: "var(--brand-sage-border)",
  },
  "submitted-late": {
    color: "var(--color-warning)",
    bg: "var(--color-warning-bg)",
    border: "var(--color-warning-border)",
  },
  "under-review": {
    color: "var(--brand-brick-dark)",
    bg: "var(--brand-brick-soft)",
    border: "var(--brand-brick)",
  },
  reviewed: {
    color: "var(--color-success)",
    bg: "var(--color-success-bg)",
    border: "var(--color-success-border)",
  },
  overdue: {
    color: "var(--color-danger)",
    bg: "var(--color-danger-bg)",
    border: "var(--color-danger-border)",
  },
};

export function AssignmentStatusBadge({ status, size = "sm" }: AssignmentStatusBadgeProps) {
  const tokens = STATUS_STYLE_MAP[status];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        fontSize: size === "sm" ? "11px" : "var(--text-xs)",
        fontWeight: 600,
        lineHeight: 1.2,
        padding: size === "sm" ? "3px 8px" : "4px 10px",
        borderRadius: "var(--radius-sm)",
        color: tokens.color,
        backgroundColor: tokens.bg,
        border: `1px solid ${tokens.border}`,
        whiteSpace: "nowrap",
      }}
    >
      {STATUS_DISPLAY_LABELS[status]}
    </span>
  );
}
