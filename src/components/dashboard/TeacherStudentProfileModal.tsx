"use client";

import React, { useEffect } from "react";
import { GraduationCap, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export interface TeacherStudentProfileData {
  studentName: string;
  admissionNumber: string;
  className?: string;
  boardName?: string | null;
  subjectName: string;
  batchName: string;
  joinedDate?: string;
  attendance: { total: number; attended: number } | null;
  assessments: {
    id: string;
    title: string;
    date?: string | null;
    marksObtained: number | null;
    totalMarks: number;
    status: string;
  }[];
}

export interface TeacherStudentProfileModalProps {
  profile: TeacherStudentProfileData | null;
  onClose: () => void;
  onOpenAttendance: () => void;
  onOpenAssessments: () => void;
}

export function TeacherStudentProfileModal({
  profile,
  onClose,
  onOpenAttendance,
  onOpenAssessments,
}: TeacherStudentProfileModalProps) {
  useEffect(() => {
    if (!profile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [profile, onClose]);

  if (!profile) return null;

  const attRate =
    profile.attendance && profile.attendance.total > 0
      ? Math.round((profile.attendance.attended / profile.attendance.total) * 100)
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Academic profile for ${profile.studentName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--color-overlay)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--space-4)",
        zIndex: 110,
      }}
    >
      <div
        style={{
          backgroundColor: "var(--color-surface)",
          borderRadius: "var(--radius-xl)",
          maxWidth: "560px",
          width: "100%",
          maxHeight: "90vh",
          overflowY: "auto",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--color-border)",
          padding: "var(--space-6)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "var(--space-3)",
            marginBottom: "var(--space-4)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <GraduationCap size={20} style={{ color: "var(--color-accent)" }} aria-hidden="true" />
            <div>
              <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                {profile.studentName}
              </h3>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                {profile.admissionNumber}
                {profile.className ? ` - ${profile.className}` : ""}
                {profile.boardName ? ` (${profile.boardName})` : ""}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              color: "var(--color-neutral-dark)",
              cursor: "pointer",
              background: "transparent",
              border: "none",
              padding: "4px",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div
            style={{
              padding: "var(--space-3)",
              backgroundColor: "var(--color-surface-muted)",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--color-border-subtle)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "var(--space-3)",
            }}
          >
            <div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                Assigned Subject
              </div>
              <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)" }}>
                {profile.subjectName}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                Batch
              </div>
              <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)" }}>
                {profile.batchName}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                Joined Academy
              </div>
              <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)" }}>
                {profile.joinedDate || "Not recorded"}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                Subject Attendance
              </div>
              <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-accent)" }}>
                {attRate !== null && profile.attendance
                  ? `${attRate}% (${profile.attendance.attended}/${profile.attendance.total})`
                  : "No sessions marked"}
              </div>
            </div>
          </div>

          <div>
            <h4 style={{ fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)", margin: "0 0 var(--space-2)" }}>
              Recent Academic Assessments
            </h4>
            {profile.assessments.length === 0 ? (
              <div
                style={{
                  padding: "var(--space-3)",
                  borderRadius: "var(--radius-md)",
                  border: "1px dashed var(--color-border)",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-neutral-dark)",
                }}
              >
                No graded test records yet for {profile.subjectName}.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                {profile.assessments.map((entry) => (
                  <div
                    key={entry.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "var(--space-2)",
                      padding: "var(--space-2) var(--space-3)",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--color-border-subtle)",
                      backgroundColor: "var(--color-surface)",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--color-primary)" }}>
                        {entry.title}
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                        {entry.date || "Draft"}
                      </div>
                    </div>
                    <Badge variant="accent" size="sm">
                      {entry.marksObtained !== null
                        ? `${entry.marksObtained}/${entry.totalMarks}`
                        : entry.status === "published"
                          ? "Pending"
                          : "Draft"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "var(--space-2)",
              flexWrap: "wrap",
              marginTop: "var(--space-2)",
            }}
          >
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => {
                onClose();
                onOpenAttendance();
              }}
            >
              Open Attendance
            </Button>
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => {
                onClose();
                onOpenAssessments();
              }}
            >
              Open Test Series &amp; Marks
            </Button>
            <Button variant="primary" size="sm" type="button" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
