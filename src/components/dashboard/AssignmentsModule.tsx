"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, RefreshCw, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatTitleStatus, pluralizeCount, useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type {
  WorkspaceAcademicSnapshot,
  WorkspaceAssignmentsData,
  WorkspaceFeesData,
} from "@/lib/workspace";
import { SubjectFeeStatusCard } from "./SubjectFeeStatusCard";
import {
  TeacherStudentProfileModal,
  type TeacherStudentProfileData,
} from "./TeacherStudentProfileModal";

export interface AssignmentsModuleProps {
  role: "teacher" | "student" | "parent";
  studentId?: string;
  studentName?: string;
  onNavigateTab?: (tab: string) => void;
}

function formatError(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case "unauthorized":
      return "Your session expired. Sign in again to view assignments.";
    case "forbidden":
      return fallback || "These batch or student records are not accessible to your account.";
    case "incomplete_setup":
      return fallback || "Your profile is not linked yet. Contact the Academy Administrator.";
    default:
      return fallback || "Assignments could not be loaded. Please try again.";
  }
}

export function AssignmentsModule({ role, studentId, studentName, onNavigateTab }: AssignmentsModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isUnlinkedLearner = (role === "student" || role === "parent") && !studentId;

  const [data, setData] = useState<WorkspaceAssignmentsData | null>(null);
  const [fees, setFees] = useState<WorkspaceFeesData | null>(null);
  const [academic, setAcademic] = useState<WorkspaceAcademicSnapshot | null>(null);
  const [teacherProfileModal, setTeacherProfileModal] = useState<TeacherStudentProfileData | null>(null);
  const [loading, setLoading] = useState(!isUnlinkedLearner);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("all");

  const reload = useCallback(() => {
    setRevision((v) => v + 1);
  }, []);

  useEffect(() => {
    if (isUnlinkedLearner) return;
    const controller = new AbortController();
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setError(null);
      }
    });

    const assignPromise = workspace.readAssignments({
      studentId: role === "parent" ? studentId : undefined,
      signal: controller.signal,
    });
    const extraPromise =
      role === "teacher"
        ? workspace.readAcademic({ signal: controller.signal })
        : studentId
          ? workspace.readFees({ studentId }, controller.signal)
          : Promise.resolve(null);

    void Promise.all([assignPromise, extraPromise]).then(([res, extra]) => {
      if (cancelled || controller.signal.aborted) return;
      if (!res.ok) {
        setData(null);
        setFees(null);
        setAcademic(null);
        setError(formatError(res.reason, res.error ?? ""));
        setLoading(false);
        return;
      }
      setData(res.data);
      if (role === "teacher") {
        setAcademic(extra && extra.ok ? (extra.data as WorkspaceAcademicSnapshot) : null);
        setFees(null);
      } else {
        setFees(extra && extra.ok ? (extra.data as WorkspaceFeesData) : null);
        setAcademic(null);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [workspace, role, studentId, isUnlinkedLearner, revision]);

  const teacherSummary = useMemo(() => {
    if (role !== "teacher" || !data) return null;
    const subjects = Array.from(new Set(data.batches.map((b) => b.subjectName).filter(Boolean)));
    const uniqueStudents = new Set(data.students.map((s) => s.id));
    return {
      batchCount: data.batches.length,
      subjectCount: subjects.length,
      subjectLabel: subjects.join(", "),
      studentCount: uniqueStudents.size,
    };
  }, [role, data]);

  const batchById = useMemo(
    () => new Map((data?.batches ?? []).map((b) => [b.id, b])),
    [data]
  );

  const attendanceMap = useMemo(() => {
    const map = new Map<string, { total: number; attended: number }>();
    for (const row of academic?.rosterAttendanceSummary ?? []) {
      map.set(`${row.studentId}:${row.batchId}`, { total: row.total, attended: row.attended });
    }
    return map;
  }, [academic]);

  const filteredTeacherRows = useMemo(() => {
    if (role !== "teacher" || !data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.students.filter((student) => {
      if (selectedBatchId !== "all" && student.batchId !== selectedBatchId) return false;
      const batch = batchById.get(student.batchId);
      if (!q) return true;
      return `${student.name} ${student.admissionNumber} ${student.className ?? ""} ${batch?.name ?? ""} ${batch?.subjectName ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [role, data, selectedBatchId, searchQuery, batchById]);

  if (isUnlinkedLearner) {
    return (
      <Card padding="lg">
        <div style={{ textAlign: "center", padding: "32px 16px" }}>
          <Users size={36} style={{ margin: "0 auto 12px", color: "var(--color-primary)" }} aria-hidden="true" />
          <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", margin: "0 0 8px" }}>
            No linked student record found
          </h2>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", maxWidth: "460px", margin: "0 auto 16px" }}>
            Your account is not linked to an active student profile yet. Contact the Academy Admissions Desk to finish linking.
          </p>
          <Button href="/#enquiry" variant="primary" size="sm">
            Contact Admissions Desk
          </Button>
        </div>
      </Card>
    );
  }

  if (role !== "teacher") {
    return (
      <section aria-label="Enrolled Subjects and Batches" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}>
        {loading && (
          <Card padding="lg">
            <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
              Loading enrolled subjects...
            </p>
          </Card>
        )}

        {!loading && error && (
          <Card padding="lg">
            <div style={{ textAlign: "center", padding: "16px" }}>
              <AlertCircle size={28} style={{ color: "var(--color-danger)", margin: "0 auto 8px" }} aria-hidden="true" />
              <p role="alert" style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", fontWeight: 600, margin: "0 0 12px" }}>
                {error}
              </p>
              <Button size="sm" variant="secondary" onClick={reload}>
                Retry
              </Button>
            </div>
          </Card>
        )}

        {!loading && !error && data && (
          <SubjectFeeStatusCard
            role={role}
            studentName={data.studentProfile?.name ?? studentName}
            batches={data.batches}
            fees={fees}
            isServerMode={caps.persistsToDatabase}
            onRefresh={reload}
            refreshDisabled={loading}
            onNavigateFees={() =>
              onNavigateTab?.(role === "parent" ? "Fee Receipts & Ledger" : "Fee Receipts & History")
            }
          />
        )}

        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
          Need help updating linked profile details? Visit <Link href="/#enquiry" style={{ color: "var(--color-primary)", fontWeight: 600 }}>Admissions Desk</Link>.
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Assigned Batches and Students" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}>
      <Card padding="lg">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}>
                My Assigned Students{teacherSummary?.subjectLabel ? ` (${teacherSummary.subjectLabel})` : ""}
              </h2>
              {teacherSummary && (
                <Badge variant="neutral" size="sm">
                  {pluralizeCount(teacherSummary.batchCount, "Batch", "Batches")} | {pluralizeCount(teacherSummary.subjectCount, "Subject")} | {pluralizeCount(teacherSummary.studentCount, "Student")}
                </Badge>
              )}
            </div>
            <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Assigned teaching roster: Only students enrolled in your subjects and batches are visible here.
            </p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {caps.supportsOnlineClassroom && onNavigateTab && (
              <Button size="sm" variant="secondary" onClick={() => onNavigateTab("Online Classroom")}>
                Online Classroom
              </Button>
            )}
            {onNavigateTab && (
              <>
                <Button size="sm" variant="secondary" onClick={() => onNavigateTab("Attendance")}>
                  Attendance
                </Button>
                <Button size="sm" variant="secondary" onClick={() => onNavigateTab("Test Series & Marks")}>
                  Test Series &amp; Marks
                </Button>
              </>
            )}
            <Button size="sm" variant="primary" onClick={reload} disabled={loading}>
              <RefreshCw size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              My Students
            </Button>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)", alignItems: "center" }}>
          <div style={{ position: "relative", flex: "1 1 220px", minWidth: "180px" }}>
            <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-neutral-dark)" }} />
            <input
              type="search"
              aria-label="Search assigned students or batches"
              placeholder="Search student by name, ID, or class..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 12px 8px 30px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-input-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                fontSize: "var(--text-xs)",
                boxSizing: "border-box",
              }}
            />
          </div>
          <select
            aria-label="Filter by assigned batch"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-input-border)",
              backgroundColor: "var(--color-surface)",
              color: "var(--color-primary)",
              fontSize: "var(--text-xs)",
            }}
          >
            <option value="all">All Assigned Batches</option>
            {(data?.batches ?? []).map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        {loading && (
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading assignments...
          </p>
        )}

        {!loading && error && (
          <div style={{ textAlign: "center", padding: "16px" }}>
            <AlertCircle size={28} style={{ color: "var(--color-danger)", margin: "0 auto 8px" }} aria-hidden="true" />
            <p role="alert" style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", fontWeight: 600, margin: "0 0 12px" }}>
              {error}
            </p>
            <Button size="sm" variant="secondary" onClick={reload}>
              Retry
            </Button>
          </div>
        )}

        {!loading && !error && filteredTeacherRows.length === 0 && (
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            No active enrolled students match this view.
          </p>
        )}

        {!loading && !error && filteredTeacherRows.length > 0 && (
          <div tabIndex={0} role="region" aria-label="Assigned students roster table" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-sm)", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)", fontSize: "11px", textTransform: "uppercase" }}>
                  <th style={{ padding: "10px 12px" }}>Student ID</th>
                  <th style={{ padding: "10px 12px" }}>Student Name</th>
                  <th style={{ padding: "10px 12px" }}>Class / Board</th>
                  <th style={{ padding: "10px 12px" }}>Subject &amp; Batch</th>
                  <th style={{ padding: "10px 12px" }}>Enrolled Since</th>
                  <th style={{ padding: "10px 12px" }}>Attendance</th>
                  <th style={{ padding: "10px 12px" }}>Status</th>
                  <th style={{ padding: "10px 12px", textAlign: "right" }}>Academic Profile</th>
                </tr>
              </thead>
              <tbody>
                {filteredTeacherRows.map((student) => {
                  const batch = batchById.get(student.batchId);
                  const attStats = attendanceMap.get(`${student.id}:${student.batchId}`) ?? null;
                  const attPct =
                    attStats && attStats.total > 0
                      ? Math.round((attStats.attended / attStats.total) * 100)
                      : null;
                  const openProfile = () => {
                    const batchAssessments = (academic?.assessments ?? [])
                      .filter((a) => a.batchId === student.batchId)
                      .map((a) => {
                        const mark = (academic?.marks ?? []).find(
                          (m) => m.assessmentId === a.id && m.studentId === student.id
                        );
                        return {
                          id: a.id,
                          title: a.title,
                          date: a.publishedAt ? a.publishedAt.slice(0, 10) : null,
                          marksObtained: mark ? mark.marks : null,
                          totalMarks: a.maxMarks,
                          status: a.status,
                        };
                      });
                    setTeacherProfileModal({
                      studentName: student.name,
                      admissionNumber: student.admissionNumber,
                      className: student.className ?? batch?.className,
                      boardName: student.boardName ?? batch?.boardName,
                      subjectName: batch?.subjectName ?? "General",
                      batchName: batch?.name ?? student.batchId,
                      joinedDate: student.joiningDate ?? student.enrollmentDate,
                      attendance: attStats,
                      assessments: batchAssessments,
                    });
                  };
                  return (
                    <tr key={`${student.batchId}:${student.id}`} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                      <td style={{ padding: "12px", fontFamily: "var(--font-mono)", fontSize: "var(--text-xs)", color: "var(--color-primary)", fontWeight: 600 }}>
                        {student.admissionNumber}
                      </td>
                      <td style={{ padding: "12px", fontWeight: 600, color: "var(--color-primary)" }}>
                        {student.name}
                      </td>
                      <td style={{ padding: "12px", color: "var(--color-neutral-dark)" }}>
                        {student.className ?? batch?.className ?? "-"}
                        {(student.boardName ?? batch?.boardName) ? ` (${student.boardName ?? batch?.boardName})` : ""}
                      </td>
                      <td style={{ padding: "12px" }}>
                        <span style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                          {batch?.subjectName ?? "General"}
                        </span>
                        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                          {batch?.name ?? student.batchId}
                        </div>
                      </td>
                      <td style={{ padding: "12px", color: "var(--color-neutral-dark)", fontSize: "var(--text-xs)", whiteSpace: "nowrap" }}>
                        {student.enrollmentDate || student.joiningDate || "-"}
                      </td>
                      <td style={{ padding: "12px", fontSize: "var(--text-xs)" }}>
                        {attPct !== null && attStats ? (
                          <span style={{ fontWeight: 600, color: attPct >= 75 ? "var(--color-success)" : "var(--color-warning)" }}>
                            {attPct}% ({attStats.attended}/{attStats.total})
                          </span>
                        ) : (
                          <span style={{ color: "var(--color-neutral-dark)" }}>No sessions</span>
                        )}
                      </td>
                      <td style={{ padding: "12px" }}>
                        <Badge variant="success" size="sm">
                          {formatTitleStatus(student.enrollmentStatus ?? "active")}
                        </Badge>
                      </td>
                      <td style={{ padding: "12px", textAlign: "right" }}>
                        <Button size="sm" variant="secondary" onClick={openProfile}>
                          View Academic Profile
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <TeacherStudentProfileModal
        profile={teacherProfileModal}
        onClose={() => setTeacherProfileModal(null)}
        onOpenAttendance={() => onNavigateTab?.("Attendance")}
        onOpenAssessments={() => onNavigateTab?.("Test Series & Marks")}
      />

      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
        Need help updating linked profile details? Visit <Link href="/#enquiry" style={{ color: "var(--color-primary)", fontWeight: 600 }}>Admissions Desk</Link>.
      </div>
    </section>
  );
}
