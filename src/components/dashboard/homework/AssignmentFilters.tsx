"use client";

import React from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { UserRole } from "@/types";

export interface FilterOptionItem {
  value: string;
  label: string;
}

interface AssignmentFiltersProps {
  role: UserRole;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  statusOptions: FilterOptionItem[];
  subjectFilter: string;
  onSubjectFilterChange: (value: string) => void;
  subjects: string[];
  batchFilter: string;
  onBatchFilterChange: (value: string) => void;
  batches: FilterOptionItem[];
  teacherFilter?: string;
  onTeacherFilterChange?: (value: string) => void;
  teachers?: FilterOptionItem[];
  linkedChildren?: { id: string; name: string; label?: string }[];
  selectedStudentId?: string;
  onSelectStudentId?: (studentId: string) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}

export function AssignmentFilters({
  role,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  statusOptions,
  subjectFilter,
  onSubjectFilterChange,
  subjects,
  batchFilter,
  onBatchFilterChange,
  batches,
  teacherFilter,
  onTeacherFilterChange,
  teachers,
  linkedChildren,
  selectedStudentId,
  onSelectStudentId,
  hasActiveFilters,
  onReset,
}: AssignmentFiltersProps) {
  const selectStyle: React.CSSProperties = {
    padding: "8px 10px",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--color-border)",
    fontSize: "var(--text-xs)",
    backgroundColor: "var(--color-surface)",
    color: "var(--color-primary)",
  };

  return (
    <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
        {role === "parent" && linkedChildren && linkedChildren.length > 0 && onSelectStudentId && (
          <select
            aria-label="Filter assignments by linked child"
            value={selectedStudentId ?? ""}
            onChange={(e) => onSelectStudentId(e.target.value)}
            style={{ ...selectStyle, fontWeight: 600, backgroundColor: "var(--brand-limestone-subtle)" }}
          >
            {linkedChildren.map((c) => (
              <option key={c.id} value={c.id}>
                Child: {c.name}{c.label ? ` (${c.label})` : ""}
              </option>
            ))}
          </select>
        )}

        <div style={{ position: "relative", flex: "1 1 210px" }}>
          <Search
            size={14}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "10px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--color-neutral-dark)",
            }}
          />
          <input
            type="search"
            aria-label="Search assignments"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search assignment title, subject, teacher, batch..."
            style={{
              width: "100%",
              padding: "8px 10px 8px 30px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border)",
              fontSize: "var(--text-xs)",
              backgroundColor: "var(--color-surface)",
              color: "var(--color-primary)",
            }}
          />
        </div>

        <select
          aria-label="Filter by assignment status"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          style={selectStyle}
        >
          {statusOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by assignment subject"
          value={subjectFilter}
          onChange={(e) => onSubjectFilterChange(e.target.value)}
          style={selectStyle}
        >
          <option value="ALL">All Subjects</option>
          {subjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by assignment batch"
          value={batchFilter}
          onChange={(e) => onBatchFilterChange(e.target.value)}
          style={selectStyle}
        >
          <option value="ALL">All Batches</option>
          {batches.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>

        {role === "academy-admin" && teachers && teachers.length > 0 && onTeacherFilterChange && (
          <select
            aria-label="Filter by teacher"
            value={teacherFilter ?? "ALL"}
            onChange={(e) => onTeacherFilterChange(e.target.value)}
            style={selectStyle}
          >
            <option value="ALL">All Faculty</option>
            {teachers.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        )}

        {hasActiveFilters && (
          <Button type="button" variant="secondary" size="sm" onClick={onReset}>
            Reset
          </Button>
        )}
      </div>
    </Card>
  );
}
