"use client";

import React from "react";
import { Card } from "@/components/ui/Card";

export interface SummaryCardMetric {
  key: string;
  label: string;
  value: number | string;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
}

interface AssignmentSummaryCardsProps {
  items: SummaryCardMetric[];
  activeKey?: string;
  onSelectMetric?: (key: string) => void;
}

function toneColor(tone: SummaryCardMetric["tone"]): string {
  switch (tone) {
    case "accent":
      return "var(--color-accent)";
    case "success":
      return "var(--color-success)";
    case "warning":
      return "var(--color-warning)";
    case "danger":
      return "var(--color-danger)";
    default:
      return "var(--color-primary)";
  }
}

export function AssignmentSummaryCards({
  items,
  activeKey,
  onSelectMetric,
}: AssignmentSummaryCardsProps) {
  return (
    <div
      role="region"
      aria-label="Homework summary metrics"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        gap: "var(--space-3)",
      }}
    >
      {items.map((item) => {
        const isSelected = activeKey === item.key;
        const inner = (
          <>
            <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 500 }}>
              {item.label}
            </div>
            <div
              style={{
                fontSize: "var(--text-xl)",
                fontWeight: 700,
                color: toneColor(item.tone),
                marginTop: "2px",
              }}
            >
              {item.value}
            </div>
          </>
        );
        if (onSelectMetric) {
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectMetric(item.key)}
              aria-pressed={isSelected}
              style={{
                textAlign: "left",
                backgroundColor: isSelected ? "var(--brand-limestone-subtle)" : "var(--color-surface)",
                border: isSelected ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                padding: "var(--space-3) var(--space-4)",
                cursor: "pointer",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              {inner}
            </button>
          );
        }
        return (
          <Card key={item.key} padding="md" style={{ border: "1px solid var(--color-border)" }}>
            {inner}
          </Card>
        );
      })}
    </div>
  );
}
