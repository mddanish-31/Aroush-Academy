"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, BookOpen, Calendar, Clock, Lock, RefreshCw, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getStudentAccountStatusBadge } from "@/lib/auth/profileTypes";
import type {
  WorkspaceAcademicSnapshot,
  WorkspaceAssignmentsData,
  WorkspaceAttendancePage,
  WorkspaceFeesData,
  WorkspaceSetupData,
} from "@/lib/workspace";
import { formatPaise, formatTitleStatus, pluralizeCount, useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { MetricItem, UserRole } from "@/types";
import { MetricCard } from "./MetricCard";
import { FeeReceiptModal, type FeeReceiptVoucherData } from "./FeeReceiptModal";
import { SubjectFeeStatusCard } from "./SubjectFeeStatusCard";
import {
  TeacherStudentProfileModal,
  type TeacherStudentProfileData,
} from "./TeacherStudentProfileModal";

export interface OverviewModuleProps {
  role: UserRole;
  userName: string;
  userIdentifier?: string;
  profile: {
    id: string;
    name: string;
    admissionNumber?: string;
    className?: string;
    boardName?: string;
    assignedSubjects?: string[];
    guardianPhone?: string;
    status?: string;
  } | null;
  onNavigateTab: (tab: string) => void;
  onOpenDemoIdCard?: (studentId: string, isParentView: boolean) => void;
  demoIdApproved?: boolean;
  demoFormattedStudentId?: string;
}

type OverviewSnapshotState = {
  setup?: WorkspaceSetupData;
  pendingRegistrationsCount?: number;
  assignments?: WorkspaceAssignmentsData;
  academic?: WorkspaceAcademicSnapshot;
  fees?: WorkspaceFeesData;
  attendance?: WorkspaceAttendancePage;
  demoAttendanceRate?: number | null;
  demoAttendanceCount?: number;
};

export function OverviewModule({
  role,
  userName,
  userIdentifier,
  profile,
  onNavigateTab,
  onOpenDemoIdCard,
  demoIdApproved,
  demoFormattedStudentId,
}: OverviewModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;

  const [snapshot, setSnapshot] = useState<OverviewSnapshotState>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [activeVoucher, setActiveVoucher] = useState<FeeReceiptVoucherData | null>(null);
  const [teacherProfileModal, setTeacherProfileModal] = useState<TeacherStudentProfileData | null>(null);

  const isUnlinkedStudent = role === "student" && !profile?.id;
  const isUnlinkedParent = role === "parent" && !profile?.id;

  useEffect(() => {
    if (isServerMode || typeof window === "undefined") return;
    const handleStorageChange = () => {
      setRevision((r) => r + 1);
    };
    window.addEventListener("aroush-demo-storage-change", handleStorageChange);
    return () => window.removeEventListener("aroush-demo-storage-change", handleStorageChange);
  }, [isServerMode]);

  useEffect(() => {
    if (isUnlinkedStudent || isUnlinkedParent) return;

    const controller = new AbortController();
    let active = true;

    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError(null);

      try {
        if (role === "academy-admin") {
          const [setupRes, feesRes, regRes, acadRes] = await Promise.all([
            workspace.readSetup(controller.signal),
            workspace.readFees(undefined, controller.signal),
            workspace.listRegistrations(controller.signal),
            workspace.readAcademic({ signal: controller.signal }),
          ]);
          if (!active || controller.signal.aborted) return;

          const firstFail = [setupRes, feesRes, regRes, acadRes].find((r) => !r.ok);
          if (firstFail && !firstFail.ok) {
            setSnapshot({});
            setError(firstFail.error || "Unable to load academy overview.");
            return;
          }

          let demoAttendanceRate: number | null = null;
          let demoAttendanceCount = 0;
          if (!isServerMode && workspace.readDemoSnapshot) {
            const snap = workspace.readDemoSnapshot();
            if (snap.ok) {
              demoAttendanceCount = snap.data.auditLogs ? snap.data.timetable.length : 0;
              demoAttendanceRate = null;
            }
          }

          setSnapshot({
            setup: setupRes.ok ? setupRes.data : undefined,
            fees: feesRes.ok ? feesRes.data : undefined,
            pendingRegistrationsCount: regRes.ok
              ? regRes.data.registrations.filter((r) => r.status === "pending").length
              : 0,
            academic: acadRes.ok ? acadRes.data : undefined,
            demoAttendanceRate,
            demoAttendanceCount,
          });
          return;
        }

        if (role === "teacher") {
          const [assignRes, acadRes] = await Promise.all([
            workspace.readAssignments({ signal: controller.signal }),
            workspace.readAcademic({ signal: controller.signal }),
          ]);
          if (!active || controller.signal.aborted) return;

          if (!assignRes.ok) {
            setSnapshot({});
            setError(
              assignRes.reason === "incomplete_setup"
                ? "Your teacher account is pending faculty profile linking."
                : assignRes.reason === "forbidden"
                  ? "You cannot view this teaching workspace."
                  : assignRes.error || "Unable to load teaching overview."
            );
            return;
          }

          setSnapshot({
            assignments: assignRes.data,
            academic: acadRes.ok ? acadRes.data : undefined,
          });
          return;
        }

        const studentId = profile?.id ?? "";
        const [assignRes, feesRes, attRes, acadRes] = await Promise.all([
          workspace.readAssignments({ studentId, signal: controller.signal }),
          workspace.readFees({ studentId }, controller.signal),
          workspace.readStudentAttendance({ studentId, limit: 20 }, controller.signal),
          workspace.readAcademic({ studentId, signal: controller.signal }),
        ]);
        if (!active || controller.signal.aborted) return;

        const firstCriticalFail = [assignRes, feesRes, attRes].find((r) => !r.ok);
        if (firstCriticalFail && !firstCriticalFail.ok) {
          setSnapshot({});
          setError(
            firstCriticalFail.reason === "incomplete_setup"
              ? "Your student profile is not linked yet. Contact the Academy Administrator."
              : firstCriticalFail.reason === "forbidden"
                ? "You do not have permission to view this student record."
                : firstCriticalFail.error || "Unable to load student overview."
          );
          return;
        }

        setSnapshot({
          assignments: assignRes.ok ? assignRes.data : undefined,
          fees: feesRes.ok ? feesRes.data : undefined,
          attendance: attRes.ok ? attRes.data : undefined,
          academic: acadRes.ok ? acadRes.data : undefined,
        });
      } catch {
        if (active && !controller.signal.aborted) {
          setError("Overview data could not be loaded. Please try again.");
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, role, profile?.id, isUnlinkedStudent, isUnlinkedParent, isServerMode, revision]);

  if (isUnlinkedStudent) {
    return (
      <div style={{ display: "grid", gap: "var(--space-6)" }}>
        <div className="server-kpi-grid">
          <MetricCard metric={{ id: "s-rec", label: "Academic Student Record", value: "Unlinked", delta: "Admin Action Required", deltaType: "negative" }} />
          <MetricCard metric={{ id: "s-tgt", label: "Fee Obligations", value: "₹0.00", delta: "No Active Enrollments", deltaType: "neutral" }} />
          <MetricCard metric={{ id: "s-paid", label: "Fee Cleared", value: "₹0.00", delta: "Unlinked Portal", deltaType: "neutral" }} />
          <MetricCard metric={{ id: "s-att", label: "Academic Attendance", value: "N/A", delta: "Awaiting Record Binding", deltaType: "neutral" }} />
        </div>
        <Card padding="lg" style={{ textAlign: "center" }}>
          <div style={{ marginBottom: "var(--space-2)" }}>
            <Lock size={40} style={{ margin: "0 auto var(--space-2)" }} aria-hidden="true" />
          </div>
          <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 var(--space-2)" }}>
            Unlinked Student Portal Account
          </h3>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)", maxWidth: "540px", margin: "0 auto var(--space-4)", lineHeight: 1.5 }}>
            Your authenticated account ({userIdentifier || userName || "student session"}) is not currently linked to an academic student record. Access to classes, marks, materials, receipts, and records is reserved for verified student admissions.
          </p>
          <div
            role="status"
            style={{
              display: "inline-flex",
              padding: "8px 16px",
              backgroundColor: "var(--color-surface-muted)",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--color-border)",
              fontSize: "12px",
              color: "var(--color-primary)",
            }}
          >
            Administrative Action: Request the Academy Admin to link your login account to your admission record.
          </div>
        </Card>
      </div>
    );
  }

  if (isUnlinkedParent) {
    return (
      <div style={{ display: "grid", gap: "var(--space-6)" }}>
        <div className="server-kpi-grid">
          <MetricCard metric={{ id: "p-ward", label: "Linked Ward", value: "Unresolved", delta: "Admin Link Required", deltaType: "negative" }} />
          <MetricCard metric={{ id: "p-subs", label: "Ward's Subjects", value: "0 Enrolled", delta: "Awaiting Association", deltaType: "neutral" }} />
          <MetricCard metric={{ id: "p-fees", label: "Fee Standing", value: "₹0.00", delta: "No Associated Ward", deltaType: "neutral" }} />
          <MetricCard metric={{ id: "p-att", label: "Attendance Record", value: "N/A", delta: "No Records", deltaType: "neutral" }} />
        </div>
        <Card padding="lg" style={{ textAlign: "center" }}>
          <div style={{ marginBottom: "var(--space-2)" }}>
            <Users size={40} style={{ margin: "0 auto var(--space-2)" }} aria-hidden="true" />
          </div>
          <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 var(--space-2)" }}>
            Unresolved Guardian-to-Ward Association
          </h3>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)", maxWidth: "540px", margin: "0 auto var(--space-4)", lineHeight: 1.5 }}>
            Your authenticated guardian account ({userIdentifier || userName || "parent session"}) does not currently have any associated student records. Parental access to attendance, results, and fee records is strictly isolated to verified children.
          </p>
          <div
            role="status"
            style={{
              display: "inline-flex",
              padding: "8px 16px",
              backgroundColor: "var(--color-surface-muted)",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--color-border)",
              fontSize: "12px",
              color: "var(--color-primary)",
            }}
          >
            Administrative Action: Contact the Academy Admin to link your guardian profile to your child&apos;s student record.
          </div>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <Card padding="lg">
        <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
          Loading workspace overview...
        </p>
      </Card>
    );
  }

  if (error) {
    return (
      <Card padding="lg">
        <div role="alert" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "flex-start" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--color-danger)", fontWeight: 600, fontSize: "var(--text-sm)" }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setRevision((r) => r + 1)}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  if (role === "academy-admin") {
    const setup = snapshot.setup;
    const fees = snapshot.fees;
    const pendingRegs = snapshot.pendingRegistrationsCount ?? 0;
    const totalObligationPaise = (fees?.obligations ?? []).reduce((sum, ob) => sum + ob.amountPaise, 0);
    const totalPendingPaise = (fees?.obligations ?? []).reduce((sum, ob) => sum + ob.balancePaise, 0);
    const totalCollectedPaise = Math.max(0, totalObligationPaise - totalPendingPaise);
    const activeTeachersCount = (setup?.teachers ?? []).filter((t) => t.is_active !== false && t.status !== "inactive").length;
    const activeStudentsCount = (setup?.students ?? []).filter((s) => s.status === "active").length;
    const nonActiveStudentsCount = (setup?.students.length ?? 0) - activeStudentsCount;
    const activeEnrollmentsCount = (setup?.enrollments ?? []).filter((e) => e.status === "active").length;
    const notices = (snapshot.academic?.posts ?? []).filter((p) => p.kind === "notice");

    const adminMetrics: MetricItem[] = [
      {
        id: "admin-students",
        label: "Active Students",
        value: `${activeStudentsCount}`,
        delta:
          nonActiveStudentsCount > 0
            ? `${nonActiveStudentsCount} Non-Active`
            : pluralizeCount(activeEnrollmentsCount, "Active Enrollment"),
        deltaType: nonActiveStudentsCount > 0 ? "negative" : "positive",
      },
      {
        id: "admin-faculty",
        label: "Active Faculty",
        value: `${activeTeachersCount}`,
        delta: pluralizeCount(setup?.batches.length ?? 0, "Configured Batch", "Configured Batches"),
        deltaType: "neutral",
      },
      {
        id: "admin-fees",
        label: "Fee Collections",
        value: formatPaise(totalCollectedPaise),
        delta: totalPendingPaise === 0 ? "All Dues Cleared" : `${formatPaise(totalPendingPaise)} Pending`,
        deltaType: totalPendingPaise === 0 ? "positive" : "negative",
      },
      {
        id: "admin-notices",
        label: "Bulletins & Pending UPI",
        value: pluralizeCount(notices.length, "Notice"),
        delta: `${fees?.pending.length ?? 0} UPI Proofs Pending`,
        deltaType: (fees?.pending.length ?? 0) > 0 ? "negative" : "neutral",
      },
    ];

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", marginBottom: "var(--space-6)", minWidth: 0 }}>
        <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
          {adminMetrics.map((m) => (
            <MetricCard key={m.id} metric={m} />
          ))}
        </div>

        {pendingRegs > 0 && (
          <div
            style={{
              backgroundColor: "var(--color-warning-bg)",
              border: "1px solid var(--color-warning-border)",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-3) var(--space-4)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "var(--space-3)",
            }}
            role="alert"
          >
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <Clock size={20} aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 600, fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                  {pendingRegs} Registration Application{pendingRegs > 1 ? "s" : ""} Awaiting Review
                </div>
                <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                  New student and parent accounts cannot sign in until authorized by an administrator.
                </div>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onNavigateTab("Registration Approvals")}
              style={{ fontSize: "11px", padding: "4px 12px" }}
            >
              Review Applications
            </Button>
          </div>
        )}
      </div>
    );
  }

  if (role === "teacher") {
    const batches = snapshot.assignments?.batches ?? [];
    const roster = snapshot.assignments?.students ?? [];
    const events = (snapshot.academic?.events ?? []).filter((e) => e.status !== "cancelled");
    const posts = snapshot.academic?.posts ?? [];
    const materialsCount = posts.filter((p) => p.kind === "material" && p.status !== "draft").length;
    const homeworkCount = posts.filter((p) => p.kind === "homework").length;
    const notices = posts.filter((p) => p.kind === "notice");
    const assessments = snapshot.academic?.assessments ?? [];
    const marks = snapshot.academic?.marks ?? [];
    const assessmentsCount = assessments.length;
    const batchById = new Map(batches.map((b) => [b.id, b]));
    const assessmentById = new Map(assessments.map((a) => [a.id, a]));
    const latestMarkByStudentBatch = new Map<string, { title: string; marks: number; maxMarks: number }>();
    for (const mark of marks) {
      const assessment = assessmentById.get(mark.assessmentId);
      if (!assessment) continue;
      const key = `${mark.studentId}:${assessment.batchId}`;
      if (!latestMarkByStudentBatch.has(key)) {
        latestMarkByStudentBatch.set(key, {
          title: assessment.title,
          marks: mark.marks,
          maxMarks: assessment.maxMarks,
        });
      }
    }
    const attendanceByStudentBatch = new Map<string, { total: number; attended: number }>();
    for (const row of snapshot.academic?.rosterAttendanceSummary ?? []) {
      attendanceByStudentBatch.set(`${row.studentId}:${row.batchId}`, {
        total: row.total,
        attended: row.attended,
      });
    }
    const formatIstEventTime = (iso: string) => {
      const parsed = new Date(iso);
      if (Number.isNaN(parsed.getTime())) return iso;
      return parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    };

    const teacherMetrics: MetricItem[] = [
      {
        id: "t-stu",
        label: "Assigned Students",
        value: pluralizeCount(roster.length, "Student"),
        delta: pluralizeCount(batches.length, "Assigned Batch", "Assigned Batches"),
        deltaType: "positive",
      },
      {
        id: "t-bat",
        label: "Active Batches & Sessions",
        value: pluralizeCount(batches.length, "Batch", "Batches"),
        delta: pluralizeCount(events.length, "Scheduled Session"),
        deltaType: "neutral",
      },
      {
        id: "t-res",
        label: "Materials & Homework",
        value: pluralizeCount(materialsCount, "Material"),
        delta: pluralizeCount(homeworkCount, "Homework Task"),
        deltaType: "neutral",
      },
      {
        id: "t-notices",
        label: "Assessments & Notices",
        value: pluralizeCount(assessmentsCount, "Test"),
        delta: pluralizeCount(notices.length, "Notice"),
        deltaType: "positive",
      },
    ];

    const derivedSubjects = Array.from(
      new Set(
        profile?.assignedSubjects && profile.assignedSubjects.length > 0
          ? profile.assignedSubjects
          : batches.map((b) => b.subjectName).filter(Boolean)
      )
    );
    const specialization =
      derivedSubjects.length > 0 ? ` (${derivedSubjects.join(", ")})` : "";

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)", marginBottom: "var(--space-6)", minWidth: 0 }}>
        <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
          {teacherMetrics.map((m) => (
            <MetricCard key={m.id} metric={m} />
          ))}
        </div>

        {isServerMode && (
          <>
            <Card padding="lg">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)", flexWrap: "wrap", gap: "var(--space-3)" }}>
                <div>
                  <h2 style={{ fontSize: "var(--text-lg)", margin: "0 0 2px" }}>
                    Teaching Workspace &amp; Assigned Students{specialization}
                  </h2>
                  <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                    Assigned teaching roster: Only students enrolled in your subjects and batches are visible here.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  {caps.supportsOnlineClassroom && (
                    <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Online Classroom")}>
                      Online Classroom
                    </Button>
                  )}
                  <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Attendance")}>
                    Attendance
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Test Series & Marks")}>
                    Test Series &amp; Marks
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("My Students")}>
                    My Students
                  </Button>
                </div>
              </div>

              {roster.length === 0 ? (
                <p role="status" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  No students enrolled in your assigned batches yet.
                </p>
              ) : (
                <div tabIndex={0} role="region" aria-label="Assigned students academic overview table" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-sm)", textAlign: "left" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)", fontSize: "11px", textTransform: "uppercase" }}>
                        <th style={{ padding: "10px 12px" }}>Student &amp; Subject</th>
                        <th style={{ padding: "10px 12px" }}>Batch &amp; Grade</th>
                        <th style={{ padding: "10px 12px" }}>Attendance Standing</th>
                        <th style={{ padding: "10px 12px" }}>Latest Assessment</th>
                        <th style={{ padding: "10px 12px" }}>Enrollment Status</th>
                        <th style={{ padding: "10px 12px", textAlign: "right" }}>Teaching Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roster.slice(0, 12).map((student) => {
                        const batch = batchById.get(student.batchId);
                        const latest = latestMarkByStudentBatch.get(`${student.id}:${student.batchId}`);
                        const attStats = attendanceByStudentBatch.get(`${student.id}:${student.batchId}`) ?? null;
                        const attPct =
                          attStats && attStats.total > 0
                            ? Math.round((attStats.attended / attStats.total) * 100)
                            : null;
                        const openStudentModal = () => {
                          const batchAssessments = assessments
                            .filter((a) => a.batchId === student.batchId)
                            .map((a) => {
                              const foundMark = marks.find(
                                (m) => m.assessmentId === a.id && m.studentId === student.id
                              );
                              return {
                                id: a.id,
                                title: a.title,
                                date: a.publishedAt ? a.publishedAt.slice(0, 10) : null,
                                marksObtained: foundMark ? foundMark.marks : null,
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
                            <td style={{ padding: "12px" }}>
                              <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{student.name}</div>
                              <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", fontWeight: 500 }}>
                                {batch?.subjectName ?? "General"} &bull; {student.admissionNumber}
                              </div>
                            </td>
                            <td style={{ padding: "12px" }}>
                              <div style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>
                                {student.className ?? batch?.className ?? "General"}
                                {(student.boardName ?? batch?.boardName) ? ` (${student.boardName ?? batch?.boardName})` : ""}
                              </div>
                              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                {batch?.name ?? student.batchId}
                              </div>
                            </td>
                            <td style={{ padding: "12px", fontSize: "var(--text-xs)" }}>
                              {attPct !== null && attStats ? (
                                <Badge variant={attPct >= 75 ? "success" : "warning"} size="sm">
                                  {attPct}% ({attStats.attended}/{attStats.total})
                                </Badge>
                              ) : (
                                <span style={{ color: "var(--color-neutral-dark)" }}>No sessions marked</span>
                              )}
                            </td>
                            <td style={{ padding: "12px", fontSize: "var(--text-xs)", fontWeight: 500 }}>
                              {latest ? (
                                <span>
                                  <strong>{latest.marks}/{latest.maxMarks}</strong> ({latest.title})
                                </span>
                              ) : (
                                <span style={{ color: "var(--color-neutral-dark)" }}>Pending evaluation</span>
                              )}
                            </td>
                            <td style={{ padding: "12px" }}>
                              <Badge variant={batch?.status === "upcoming" ? "neutral" : "success"} size="sm">
                                {formatTitleStatus(student.enrollmentStatus ?? (batch?.status === "upcoming" ? "Upcoming" : "Active"))}
                              </Badge>
                            </td>
                            <td style={{ padding: "12px", textAlign: "right" }}>
                              <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                                <Button type="button" variant="ghost" size="sm" onClick={openStudentModal}>
                                  Profile
                                </Button>
                                <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Attendance")}>
                                  Attendance
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-6)" }}>
              <Card padding="lg">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Calendar size={18} style={{ color: "var(--brand-brick)" }} aria-hidden="true" />
                    <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                      Weekly &amp; Scheduled Class Routine ({events.length})
                    </h3>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Timetable & Batches")}>
                    Full Timetable
                  </Button>
                </div>
                {events.length === 0 ? (
                  <p role="status" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                    No upcoming scheduled sessions found for your assigned batches.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {events.slice(0, 6).map((event) => {
                      const batch = batchById.get(event.batchId);
                      return (
                        <div
                          key={event.id}
                          style={{
                            border: "1px solid var(--color-border-subtle)",
                            borderRadius: "var(--radius-sm)",
                            backgroundColor: "var(--color-surface-muted)",
                            padding: "8px 10px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "8px",
                            flexWrap: "wrap",
                            fontSize: "var(--text-xs)",
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                              {event.title}
                            </div>
                            <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              {batch?.name ?? "Assigned Batch"}
                              {batch?.subjectName ? ` - ${batch.subjectName}` : ""}
                            </div>
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 600 }}>
                            {formatIstEventTime(event.startsAt)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card padding="lg">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <BookOpen size={18} style={{ color: "var(--brand-brick)" }} aria-hidden="true" />
                    <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                      Academic Modules &amp; Quick Tools
                    </h3>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "var(--text-xs)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                    <div>
                      <strong style={{ color: "var(--color-primary)" }}>Test Series &amp; Evaluation</strong>
                      <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                        {pluralizeCount(assessmentsCount, "assigned assessment")}
                      </div>
                    </div>
                    <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Test Series & Marks")}>
                      Open Tests
                    </Button>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                    <div>
                      <strong style={{ color: "var(--color-primary)" }}>Study Materials Library</strong>
                      <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                        {pluralizeCount(materialsCount, "published resource")}
                      </div>
                    </div>
                    <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Study Materials")}>
                      Open Materials
                    </Button>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                    <div>
                      <strong style={{ color: "var(--color-primary)" }}>Student Remarks</strong>
                      <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                        Record student feedback
                      </div>
                    </div>
                    <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Student Remarks")}>
                      Open Remarks
                    </Button>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                    <div>
                      <strong style={{ color: "var(--color-primary)" }}>Faculty Notices &amp; Circulars</strong>
                      <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                        {pluralizeCount(notices.length, "active notice")}
                      </div>
                    </div>
                    <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Notices")}>
                      Open Notices
                    </Button>
                  </div>
                </div>
              </Card>
            </div>

            <TeacherStudentProfileModal
              profile={teacherProfileModal}
              onClose={() => setTeacherProfileModal(null)}
              onOpenAttendance={() => onNavigateTab("Attendance")}
              onOpenAssessments={() => onNavigateTab("Test Series & Marks")}
            />
          </>
        )}
      </div>
    );
  }

  const apiStudent = snapshot.assignments?.studentProfile;
  const studentRecord = {
    ...profile!,
    className: apiStudent?.className ?? profile?.className,
    boardName: apiStudent?.boardName ?? profile?.boardName,
    joiningDate: apiStudent?.joiningDate,
    guardianName: apiStudent?.guardianName,
    guardianPhone: apiStudent?.guardianPhone ?? profile?.guardianPhone,
    admissionNumber: apiStudent?.admissionNumber ?? profile?.admissionNumber,
    status: apiStudent?.status ?? profile?.status,
  };
  const batches = snapshot.assignments?.batches ?? [];
  const activeBatchesCount = batches.filter((b) => (b.enrollmentStatus ?? b.status) === "active").length;
  const pausedBatchesCount = batches.filter((b) => b.enrollmentStatus === "paused").length;
  const nonActiveBatchesCount = batches.filter((b) => b.enrollmentStatus && b.enrollmentStatus !== "active").length;
  const studentStatusBadge = getStudentAccountStatusBadge(
    studentRecord.status,
    role === "parent" ? "ward" : "student",
  );
  const enrollmentStatusBadge =
    batches.length > 0 && pausedBatchesCount > 0
      ? { label: `${pausedBatchesCount} Paused`, variant: "warning" as const }
      : batches.length > 0 && activeBatchesCount === 0 && nonActiveBatchesCount > 0
        ? { label: `${nonActiveBatchesCount} Non-Active Enrollment`, variant: "neutral" as const }
        : null;
  const obligations = snapshot.fees?.obligations ?? [];
  const receipts = snapshot.fees?.receipts ?? [];
  const totalObligationPaise = obligations.reduce((sum, ob) => sum + ob.amountPaise, 0);
  const balancePaise = obligations.reduce((sum, ob) => sum + ob.balancePaise, 0);
  const paidPaise = Math.max(0, totalObligationPaise - balancePaise);
  const attSummary = snapshot.attendance?.summary ?? { totalClasses: 0, attendedClasses: 0, percentage: 0 };

  const learnerMetrics: MetricItem[] =
    role === "parent"
      ? [
          {
            id: "p-ward",
            label: "Linked Ward",
            value: studentRecord.name,
            delta: `${studentRecord.className ?? "Enrolled"}${studentRecord.boardName ? ` - ${studentRecord.boardName}` : ""}`,
            deltaType:
              studentRecord.status === "active"
                ? "positive"
                : studentRecord.status === "inactive"
                  ? "negative"
                  : "neutral",
          },
          {
            id: "p-subs",
            label: "Ward's Subjects",
            value: `${batches.length} Enrolled`,
            delta:
              batches.length === 0
                ? "None"
                : nonActiveBatchesCount > 0
                  ? `${activeBatchesCount} Active / ${batches.length} Total`
                  : batches.map((b) => b.subjectName).join(", "),
            deltaType: activeBatchesCount > 0 ? "positive" : "neutral",
          },
          {
            id: "p-fees",
            label: "Fee Standing",
            value: formatPaise(paidPaise),
            delta: balancePaise === 0 ? "₹0.00 Pending" : `${formatPaise(balancePaise)} Pending`,
            deltaType: balancePaise === 0 ? "positive" : "negative",
          },
          {
            id: "p-att",
            label: "Attendance Record",
            value: attSummary.totalClasses > 0 ? `${Math.round(attSummary.percentage)}%` : "N/A",
            delta:
              attSummary.totalClasses > 0
                ? `${attSummary.attendedClasses}/${attSummary.totalClasses} Sessions`
                : "No Sessions Logged",
            deltaType: attSummary.percentage >= 80 ? "positive" : "neutral",
          },
        ]
      : [
          {
            id: "s-subs",
            label: "Enrolled Subjects",
            value: pluralizeCount(batches.length, "Subject"),
            delta:
              batches.length === 0
                ? "None"
                : nonActiveBatchesCount > 0
                  ? `${activeBatchesCount} Active / ${batches.length} Total`
                  : batches.map((b) => b.subjectName).join(", "),
            deltaType: activeBatchesCount > 0 ? "positive" : "neutral",
          },
          {
            id: "s-tgt",
            label: "Fee Obligations",
            value: formatPaise(totalObligationPaise),
            delta: pluralizeCount(obligations.length, "Active Item"),
            deltaType: "neutral",
          },
          {
            id: "s-paid",
            label: "Fee Cleared",
            value: formatPaise(paidPaise),
            delta: balancePaise === 0 ? "100% Cleared" : `${formatPaise(balancePaise)} Pending`,
            deltaType: balancePaise === 0 ? "positive" : "negative",
          },
          {
            id: "s-att",
            label: "Academic Attendance",
            value: attSummary.totalClasses > 0 ? `${Math.round(attSummary.percentage)}%` : "N/A",
            delta:
              attSummary.totalClasses > 0
                ? `${attSummary.attendedClasses}/${attSummary.totalClasses} Sessions`
                : "No Sessions Logged",
            deltaType: attSummary.percentage >= 80 ? "positive" : "neutral",
          },
        ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)", marginBottom: isServerMode ? 0 : "var(--space-6)", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setRevision((r) => r + 1)}
          style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
        >
          <RefreshCw size={13} aria-hidden="true" /> Refresh Overview
        </Button>
      </div>

      <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
        {learnerMetrics.map((m) => (
          <MetricCard key={m.id} metric={m} />
        ))}
      </div>

      {role === "parent" ? (
        <Card padding="md" style={{ borderLeft: "4px solid var(--color-accent)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <Badge variant="accent" size="sm">Guardian Account</Badge>
                <Badge variant={studentStatusBadge.variant} size="sm">{studentStatusBadge.label}</Badge>
                {enrollmentStatusBadge && (
                  <Badge variant={enrollmentStatusBadge.variant} size="sm">{enrollmentStatusBadge.label}</Badge>
                )}
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  Verified Parent-to-Student Association
                </span>
              </div>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "4px 0 2px" }}>
                {userName} &bull; Guardian of {studentRecord.name}
              </h2>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                Linked Student ID:{" "}
                <strong style={{ color: "var(--color-primary)" }}>
                  {demoFormattedStudentId || studentRecord.admissionNumber || studentRecord.id}
                </strong>
                {studentRecord.className ? ` • ${studentRecord.className}` : ""}
                {studentRecord.boardName ? ` (${studentRecord.boardName})` : ""}
                {studentRecord.guardianPhone ? ` • Contact: ${studentRecord.guardianPhone}` : ""}
              </div>
            </div>

            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              {caps.supportsDigitalStudentId && onOpenDemoIdCard ? (
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  disabled={!demoIdApproved}
                  onClick={() => onOpenDemoIdCard(studentRecord.id, true)}
                >
                  {demoIdApproved ? "Print Student ID" : "ID Pending Approval"}
                </Button>
              ) : (
                <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Fee Receipts & Ledger")}>
                  Fee Receipts &amp; Ledger
                </Button>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <Card padding="md">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "var(--radius-full)",
                  backgroundColor: "var(--color-surface-muted)",
                  color: "var(--color-primary)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  fontSize: "18px",
                  flexShrink: 0,
                  border: "1px solid var(--color-border)",
                }}
              >
                {studentRecord.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                  <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>{studentRecord.name}</h2>
                  <Badge variant={studentStatusBadge.variant} size="sm">{studentStatusBadge.label}</Badge>
                  {enrollmentStatusBadge && (
                    <Badge variant={enrollmentStatusBadge.variant} size="sm">{enrollmentStatusBadge.label}</Badge>
                  )}
                </div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                  ID:{" "}
                  <strong style={{ color: "var(--color-primary)" }}>
                    {demoFormattedStudentId || studentRecord.admissionNumber || studentRecord.id}
                  </strong>
                  {studentRecord.className ? ` • ${studentRecord.className}` : ""}
                  {studentRecord.boardName ? ` (${studentRecord.boardName})` : ""}
                  {studentRecord.joiningDate ? ` • Enrolled since ${studentRecord.joiningDate}` : ""}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              {caps.supportsDigitalStudentId && onOpenDemoIdCard ? (
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  disabled={!demoIdApproved}
                  onClick={() => onOpenDemoIdCard(studentRecord.id, false)}
                >
                  {demoIdApproved ? "Print Digital Student ID" : "ID Pending Approval"}
                </Button>
              ) : (
                <Button type="button" variant="secondary" size="sm" onClick={() => onNavigateTab("Fee Receipts & History")}>
                  Fee Receipts &amp; History
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {isServerMode && (
        <>
          <SubjectFeeStatusCard
            role={role === "parent" ? "parent" : "student"}
            studentName={studentRecord.name}
            batches={batches}
            fees={snapshot.fees ?? null}
            isServerMode={isServerMode}
            onNavigateFees={() =>
              onNavigateTab(role === "parent" ? "Fee Receipts & Ledger" : "Fee Receipts & History")
            }
          />

          <Card padding="lg">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <div>
                <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  Official Fee Receipts ({receipts.length})
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  Instant receipt access for all verified payments. Unpaid obligations do not have receipts.
                </p>
              </div>
              <Badge variant="neutral" size="sm">{receipts.length} Issued</Badge>
            </div>
            {receipts.length === 0 ? (
              <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                No official receipts issued yet.
              </p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Official fee receipts" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-sm)", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)", fontSize: "11px", textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 12px" }}>Receipt No</th>
                      <th style={{ padding: "10px 12px" }}>Amount</th>
                      <th style={{ padding: "10px 12px" }}>Method</th>
                      <th style={{ padding: "10px 12px" }}>Date</th>
                      <th style={{ padding: "10px 12px", textAlign: "right" }}>Receipt Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((rec) => (
                      <tr key={rec.receiptNumber} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                        <td style={{ padding: "12px", fontWeight: 600 }}>{rec.receiptNumber}</td>
                        <td style={{ padding: "12px", fontWeight: 600 }}>{formatPaise(rec.amountPaise)}</td>
                        <td style={{ padding: "12px" }}>{formatTitleStatus(rec.method)}</td>
                        <td style={{ padding: "12px" }}>{rec.collectedOn}</td>
                        <td style={{ padding: "12px", textAlign: "right" }}>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setActiveVoucher({
                                receiptNumber: rec.receiptNumber,
                                paymentId: rec.paymentId,
                                studentName: rec.studentName,
                                amountPaise: rec.amountPaise,
                                method: rec.method,
                                collectedOn: rec.collectedOn,
                                payeeName: snapshot.fees?.payee?.name,
                              })
                            }
                          >
                            View &amp; Print Receipt
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <FeeReceiptModal
            isOpen={Boolean(activeVoucher)}
            onClose={() => setActiveVoucher(null)}
            mode={isServerMode ? "server" : "demo"}
            voucher={activeVoucher ?? undefined}
          />
        </>
      )}
    </div>
  );
}
