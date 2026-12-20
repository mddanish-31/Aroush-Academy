"use client";

import React from "react";
import { Clock } from "lucide-react";
import type { SubmissionTimelineEntry } from "@/lib/homeworkUiTypes";
import { AssignmentStatusBadge } from "./AssignmentStatusBadge";

interface SubmissionTimelineProps {
  entries: SubmissionTimelineEntry[];
}

export function SubmissionTimeline({ entries }: SubmissionTimelineProps) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
      <h4
        style={{
          margin: 0,
          fontSize: "var(--text-xs)",
          lineHeight: 1.5,
          fontWeight: 700,
          color: "var(--color-primary)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
        }}
      >
        <Clock size={14} aria-hidden="true" />
        <span>Submission &amp; Evaluation History</span>
      </h4>
      <ol
        aria-label="Assignment submission timeline"
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {entries.map((entry) => (
          <li
            key={entry.id}
            style={{
              padding: "8px 10px",
              borderRadius: "var(--radius-sm)",
              borderLeft: "3px solid var(--brand-brick)",
              backgroundColor: "var(--color-surface-muted)",
              borderTop: "1px solid var(--color-border-subtle)",
              borderRight: "1px solid var(--color-border-subtle)",
              borderBottom: "1px solid var(--color-border-subtle)",
              fontSize: "11px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "6px",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 600, color: "var(--color-primary)" }}>
                <AssignmentStatusBadge status={entry.status} />
                <span>{entry.label}</span>
              </span>
              <span style={{ color: "var(--color-neutral-dark)", fontSize: "10px" }}>
                {entry.actorName} - {entry.timestamp}
              </span>
            </div>
            {entry.note && (
              <p style={{ margin: "4px 0 0", color: "var(--color-primary)", lineHeight: 1.4 }}>
                {entry.note}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
