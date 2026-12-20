"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, Lock, RefreshCw, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { calculateAttendanceStats } from "@/lib/attendanceCalculations";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import { kolkataToday } from "@/lib/workspace/money";
import type {
  WorkspaceAcademicSnapshot,
  WorkspaceAttendancePage,
} from "@/lib/workspace";
import type { AttendanceRecord, AttendanceStatus, UserRole } from "@/types";

export interface AttendanceModuleProps {
  role: UserRole;
  currentTeacherId?: string;
  currentStudentId?: string;
}

function statusBadge(status: string) {
  if (status === "present") return <Badge variant="success" size="sm">Present</Badge>;
  if (status === "late") return <Badge variant="accent" size="sm">Late</Badge>;
  if (status === "excused") return <Badge variant="neutral" size="sm">Excused</Badge>;
  if (status === "absent") return <Badge variant="warning" size="sm">Absent</Badge>;
  return <Badge variant="neutral" size="sm">Not marked</Badge>;
}

function formatAttendanceError(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case "unauthorized":
      return "Your session expired. Sign in again to view attendance.";
    case "forbidden":
      return fallback || "You do not have permission to access or mark this attendance record.";
    case "conflict":
      return fallback || "This attendance record changed in another session. Refresh and try again.";
    case "incomplete_setup":
      return "Your account is not linked to a student record yet.";
    case "invalid_request":
      return fallback || "Check the selected date, status, and correction reason.";
    default:
      return fallback || "Attendance could not be loaded. Please try again.";
  }
}

export function AttendanceModule({
  role,
  currentTeacherId,
  currentStudentId,
}: AttendanceModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;
  const isPayer = role === "student" || role === "parent";
  const isStaff = role === "teacher" || role === "academy-admin";
  const canMarkAttendance = role === "teacher" || (!isServerMode && role === "academy-admin");

  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedDates, setAppliedDates] = useState({ from: "", to: "" });
  const [cursors, setCursors] = useState<string[]>([""]);
  const [studentPage, setStudentPage] = useState<WorkspaceAttendancePage | null>(null);

  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [sessionDate, setSessionDate] = useState(kolkataToday());
  const [academicSnap, setAcademicSnap] = useState<WorkspaceAcademicSnapshot | null>(null);
  const [demoHistory, setDemoHistory] = useState<AttendanceRecord[]>([]);

  const [filterSubject, setFilterSubject] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [correctionReason, setCorrectionReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  const [isMarkModalOpen, setIsMarkModalOpen] = useState(false);
  const [markStudentId, setMarkStudentId] = useState("");
  const [markStatus, setMarkStatus] = useState<AttendanceStatus>("present");
  const [markRemarks, setMarkRemarks] = useState("");
  const [markReason, setMarkReason] = useState("");
  const [markError, setMarkError] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<{
    batchId: string;
    studentId: string;
    studentName: string;
    subject: string;
    date: string;
    existingStatus: AttendanceStatus;
    version: string;
    remarks?: string;
  } | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>("present");
  const [editReason, setEditReason] = useState("");
  const [editRemarks, setEditRemarks] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const cursorIndex = cursors.length - 1;
  const activeCursor = cursors[cursorIndex] || undefined;

  const refresh = useCallback(() => {
    setRevision((r) => r + 1);
  }, []);

  useEffect(() => {
    if (!isMarkModalOpen && !editTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        setIsMarkModalOpen(false);
        setMarkError(null);
        setEditTarget(null);
        setEditError(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMarkModalOpen, editTarget, busy]);

  useEffect(() => {
    if (isServerMode || typeof window === "undefined") return;
    const onStorage = () => setRevision((r) => r + 1);
    window.addEventListener("aroush-demo-storage-change", onStorage);
    return () => window.removeEventListener("aroush-demo-storage-change", onStorage);
  }, [isServerMode]);

  useEffect(() => {
    if (!isPayer || !currentStudentId) return;
    const controller = new AbortController();
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setLoading(true);
        setLoadError(null);
      }
    });

    void workspace
      .readStudentAttendance(
        {
          studentId: currentStudentId,
          from: appliedDates.from || undefined,
          to: appliedDates.to || undefined,
          cursor: activeCursor,
          limit: 20,
        },
        controller.signal
      )
      .then((res) => {
        if (!active || controller.signal.aborted) return;
        if (!res.ok) {
          setStudentPage(null);
          setLoadError(formatAttendanceError(res.reason, res.error));
          return;
        }
        setStudentPage(res.data);
      })
      .catch(() => {
        if (active && !controller.signal.aborted) {
          setLoadError("Attendance could not be loaded. Please try again.");
        }
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, isPayer, currentStudentId, appliedDates, activeCursor, revision]);

  useEffect(() => {
    if (!isStaff) return;
    const controller = new AbortController();
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setLoading(true);
        setLoadError(null);
      }
    });

    void workspace
      .readAcademic(
        {
          batchId: selectedBatchId || undefined,
          date: sessionDate,
          signal: controller.signal,
        }
      )
      .then((res) => {
        if (!active || controller.signal.aborted) return;
        if (!res.ok) {
          setAcademicSnap(null);
          setLoadError(formatAttendanceError(res.reason, res.error));
          return;
        }
        setAcademicSnap(res.data);
        if (!isServerMode && workspace.readDemoSnapshot) {
          const snap = workspace.readDemoSnapshot();
          if (snap.ok && Array.isArray(snap.data.attendance)) {
            setDemoHistory(snap.data.attendance);
          }
        }
      })
      .catch(() => {
        if (active && !controller.signal.aborted) {
          setLoadError("Attendance roster could not be loaded. Please try again.");
        }
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, isStaff, isServerMode, selectedBatchId, sessionDate, revision]);

  const activeBatchId = selectedBatchId || academicSnap?.selectedBatch || academicSnap?.batches[0]?.id || "";
  const activeBatch = academicSnap?.batches.find((b) => b.id === activeBatchId) ?? null;

  const visibleStudentRecords = useMemo(() => {
    if (!studentPage) return [];
    const noteById = new Map((studentPage.legacyRecords ?? []).map((r) => [r.id, r.remarks ?? ""]));
    return studentPage.records
      .map((r) => ({ ...r, remarks: noteById.get(r.id) ?? "" }))
      .filter((r) => {
        if (filterSubject !== "all" && r.subject !== filterSubject) return false;
        if (filterStatus !== "all" && r.status !== filterStatus) return false;
        return true;
      });
  }, [studentPage, filterSubject, filterStatus]);

  const visibleDemoHistory = useMemo(() => {
    if (isServerMode || !isStaff) return [];
    return demoHistory.filter((r) => {
      if (role === "teacher" && currentTeacherId && r.teacherId !== currentTeacherId) return false;
      if (filterSubject !== "all" && r.subject !== filterSubject) return false;
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      return true;
    });
  }, [isServerMode, isStaff, demoHistory, role, currentTeacherId, filterSubject, filterStatus]);

  const subjectOptions = useMemo(() => {
    const names = new Set<string>();
    if (isPayer && studentPage) {
      for (const r of studentPage.records) names.add(r.subject);
    } else if (!isServerMode) {
      for (const r of demoHistory) {
        if (role !== "teacher" || !currentTeacherId || r.teacherId === currentTeacherId) {
          names.add(r.subject);
        }
      }
    }
    return Array.from(names).sort();
  }, [isPayer, studentPage, isServerMode, demoHistory, role, currentTeacherId]);

  const staffDayStats = useMemo(() => {
    const dayMarks = academicSnap?.dayMarks ?? [];
    const present = dayMarks.filter((m) => m.status === "present").length;
    const excused = dayMarks.filter((m) => m.status === "excused").length;
    const total = dayMarks.length;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, excused, rate };
  }, [academicSnap]);

  const demoStats = useMemo(
    () => calculateAttendanceStats(visibleDemoHistory),
    [visibleDemoHistory]
  );

  const summary = useMemo(() => {
    if (isPayer && studentPage) {
      return {
        rate: Math.round(studentPage.summary.percentage),
        total: studentPage.summary.totalClasses,
        present: studentPage.summary.attendedClasses,
        excused: studentPage.records.filter((r) => r.status === "excused").length,
        label: studentPage.summaryScope === "page" ? "Page Summary" : "Cumulative logged sessions",
      };
    }
    if (!isServerMode) {
      return {
        rate: Math.round(demoStats.percentage),
        total: demoStats.totalClasses,
        present: demoStats.attendedClasses,
        excused: demoStats.excused,
        label: "Cumulative logged sessions",
      };
    }
    return {
      rate: staffDayStats.rate,
      total: staffDayStats.total,
      present: staffDayStats.present,
      excused: staffDayStats.excused,
      label: `Selected session (${academicSnap?.date ?? sessionDate})`,
    };
  }, [isPayer, studentPage, isServerMode, demoStats, staffDayStats, academicSnap, sessionDate]);

  const submitMark = async (input: {
    batchId: string;
    studentId: string;
    studentName: string;
    date: string;
    status: AttendanceStatus;
    existingStatus?: AttendanceStatus;
    version?: string;
    reason?: string;
    remarks?: string;
  }) => {
    if (busy) return false;
    setBusy(true);
    setNotice(null);
    try {
      const res = await workspace.markAttendance({
        batchId: input.batchId,
        studentId: input.studentId,
        date: input.date,
        status: input.status,
        existingStatus: input.existingStatus,
        version: input.version,
        reason: input.reason,
        remarks: input.remarks,
      });
      if (!res.ok) {
        const msg = formatAttendanceError(res.reason, res.error);
        setNotice({ type: "error", text: msg });
        return { ok: false as const, error: msg };
      }
      setNotice({
        type: "success",
        text: res.data.unchanged
          ? `Attendance for ${input.studentName} is already ${input.status.toUpperCase()} (unchanged).`
          : `Saved ${input.status.toUpperCase()} for ${input.studentName} on ${input.date}.`,
      });
      refresh();
      return { ok: true as const };
    } catch {
      const msg = "Could not save attendance. Please try again.";
      setNotice({ type: "error", text: msg });
      return { ok: false as const, error: msg };
    } finally {
      setBusy(false);
    }
  };

  if (role === "developer") {
    return (
      <Card padding="lg" style={{ textAlign: "center", margin: "var(--space-6) 0" }}>
        <Lock size={36} style={{ margin: "0 auto var(--space-2)" }} aria-hidden="true" />
        <p role="alert" style={{ margin: 0 }}>Attendance tracking is unavailable for the developer role.</p>
      </Card>
    );
  }

  if (isPayer && !currentStudentId) {
    return (
      <Card padding="lg">
        <div style={{ textAlign: "center", padding: "var(--space-8)" }}>
          <p role="status" style={{ fontSize: "var(--text-base)", color: "var(--color-primary)", margin: "0 0 var(--space-4)" }}>
            Your account is not linked to a student record yet.
          </p>
          <Link href="/#enquiry" style={{ color: "var(--color-primary)", fontWeight: 600, textDecoration: "underline", fontSize: "var(--text-sm)" }}>
            Contact Academy Office
          </Link>
        </div>
      </Card>
    );
  }

  const handleModalMark = async (e: React.FormEvent) => {
    e.preventDefault();
    setMarkError(null);
    const targetStudentId = markStudentId || academicSnap?.roster[0]?.id || "";
    const rosterStu = academicSnap?.roster.find((s) => s.id === targetStudentId);
    if (!activeBatchId || !rosterStu) {
      setMarkError("Select a valid batch and enrolled student.");
      return;
    }
    const existingMark = academicSnap?.dayMarks.find((m) => m.studentId === targetStudentId);
    const existingStatus = existingMark?.status as AttendanceStatus | undefined;
    if (existingStatus && existingStatus !== markStatus && !markReason.trim()) {
      setMarkError("Correction reason is required when changing an existing mark.");
      return;
    }
    const res = await submitMark({
      batchId: activeBatchId,
      studentId: targetStudentId,
      studentName: rosterStu.name,
      date: sessionDate,
      status: markStatus,
      existingStatus,
      version: existingMark?.version,
      reason: existingStatus && existingStatus !== markStatus ? markReason.trim() : undefined,
      remarks: markRemarks.trim() || undefined,
    });
    if (!res || !res.ok) {
      setMarkError(res ? res.error : "Unable to save attendance.");
      return;
    }
    setIsMarkModalOpen(false);
    setMarkRemarks("");
    setMarkReason("");
    setMarkError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    if (editTarget.existingStatus !== editStatus && !editReason.trim()) {
      setEditError("Correction reason is required when changing an existing status.");
      return;
    }
    const res = await submitMark({
      batchId: editTarget.batchId,
      studentId: editTarget.studentId,
      studentName: editTarget.studentName,
      date: editTarget.date,
      status: editStatus,
      existingStatus: editTarget.existingStatus,
      version: editTarget.version,
      reason: editTarget.existingStatus !== editStatus ? editReason.trim() : undefined,
      remarks: editRemarks.trim() || undefined,
    });
    if (!res || !res.ok) {
      setEditError(res ? res.error : "Unable to update attendance.");
      return;
    }
    setEditTarget(null);
    setEditReason("");
    setEditError(null);
  };

  return (
    <section aria-label="Attendance" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}>
      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          style={{
            padding: "10px 16px",
            backgroundColor: notice.type === "error" ? "var(--brand-limestone-light)" : "var(--brand-sage-light)",
            color: notice.type === "error" ? "var(--color-danger)" : "var(--color-positive)",
            border: `1px solid ${notice.type === "error" ? "var(--color-danger-border)" : "var(--color-success-border)"}`,
            borderRadius: "var(--radius-md)",
            fontSize: "var(--text-xs)",
            fontWeight: 600,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            {notice.type === "error" ? <AlertCircle size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: "2px" }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <Card padding="md">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>
                {role === "parent"
                  ? "Ward's Attendance Tracker"
                  : role === "student"
                    ? "My Class Attendance"
                    : "Session Attendance Roster"}
              </h2>
              <Badge variant="accent" size="sm">
                {role === "teacher"
                  ? "Faculty Scope"
                  : role === "student"
                    ? "Student Scope"
                    : role === "parent"
                      ? "Guardian Scope"
                      : "Academy-Wide"}
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              {role === "parent"
                ? "Verified session attendance records for your linked ward."
                : role === "student"
                  ? "Physical and classroom attendance history across enrolled subjects."
                  : isServerMode && role === "academy-admin"
                    ? "Read-only session attendance oversight across active batches."
                    : "Session attendance marking with mandatory correction reasons and audit history."}
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <Button type="button" variant="secondary" size="sm" disabled={loading || busy} onClick={refresh}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
            {canMarkAttendance && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy || !activeBatchId || !(academicSnap?.roster.length)}
                onClick={() => {
                  setMarkError(null);
                  setMarkReason("");
                  setMarkRemarks("");
                  setMarkStatus("present");
                  setMarkStudentId(academicSnap?.roster[0]?.id ?? "");
                  setIsMarkModalOpen(true);
                }}
              >
                + Mark Session Attendance
              </Button>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "var(--space-3)", marginTop: "var(--space-4)" }}>
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Attendance Rate</span>
            <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: summary.rate >= 80 ? "var(--color-success)" : "var(--color-warning)", marginTop: "2px" }}>
              {summary.rate}%
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>Target: &gt;= 80%</span>
          </div>
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Recorded Sessions</span>
            <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)", marginTop: "2px" }}>
              {summary.total} Classes
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>{summary.label}</span>
          </div>
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Present Sessions</span>
            <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-success)", marginTop: "2px" }}>
              {summary.present} Present
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>{summary.excused} Excused</span>
          </div>
        </div>
      </Card>

      {isPayer && (
        <Card padding="md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCursors([""]);
              setAppliedDates({ from: fromInput, to: toInput });
            }}
            className="server-form-grid"
          >
            <label className="server-label">
              From Date
              <input className="server-field" type="date" value={fromInput} onChange={(e) => setFromInput(e.target.value)} />
            </label>
            <label className="server-label">
              To Date
              <input className="server-field" type="date" value={toInput} onChange={(e) => setToInput(e.target.value)} />
            </label>
            <div style={{ display: "flex", gap: "8px", alignItems: "end", flexWrap: "wrap" }}>
              <Button type="submit" size="sm">Apply dates</Button>
              {(appliedDates.from || appliedDates.to) && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFromInput("");
                    setToInput("");
                    setCursors([""]);
                    setAppliedDates({ from: "", to: "" });
                  }}
                >
                  Clear dates
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      {isStaff && (
        <Card padding="md">
          <div className="server-form-grid">
            <label className="server-label">
              Batch
              <select
                aria-label="Select batch"
                className="server-field"
                value={activeBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
              >
                {!academicSnap?.batches.length && <option value="">No active batches</option>}
                {(academicSnap?.batches ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} - {b.subjectName} ({b.className})
                  </option>
                ))}
              </select>
            </label>
            <label className="server-label">
              Session Date (Asia/Kolkata)
              <input
                aria-label="Session date"
                className="server-field"
                type="date"
                max={kolkataToday()}
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
              />
            </label>
            {canMarkAttendance && (
              <label className="server-label">
                Correction reason (for status changes)
                <input
                  aria-label="Correction reason"
                  className="server-field"
                  maxLength={500}
                  placeholder="Required when updating an existing mark"
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                />
              </label>
            )}
          </div>
          {isServerMode && role === "academy-admin" && (
            <p role="status" style={{ margin: "var(--space-3) 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              In server mode, Academy Admin attendance oversight is read-only; assigned faculty teachers mark and correct attendance. Cross-date batch history is not yet provisioned in server mode.
            </p>
          )}
          {isServerMode && role === "teacher" && (
            <p role="status" style={{ margin: "var(--space-3) 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Cross-date batch history export is not yet provisioned in server mode. Select any date above to inspect or update that session.
            </p>
          )}
        </Card>
      )}

      {loading && !studentPage && !academicSnap ? (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading attendance records...
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--space-3)" }}>
            <span style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", fontWeight: 600 }}>
              {loadError}
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={refresh}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {isStaff && (
            <Card padding="md">
              <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 var(--space-3)" }}>
                Daily Roster - {activeBatch ? `${activeBatch.name} (${activeBatch.subjectName})` : "No batch selected"} - {sessionDate}
              </h3>
              {!academicSnap?.roster.length ? (
                <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                  No active students are enrolled in this batch.
                </p>
              ) : (
                <div tabIndex={0} role="region" aria-label="Daily attendance roster table" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)", minWidth: "560px" }}>
                    <thead>
                      <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                        <th scope="col" style={{ padding: "10px 12px" }}>Student</th>
                        <th scope="col" style={{ padding: "10px 12px" }}>Admission No</th>
                        <th scope="col" style={{ padding: "10px 12px" }}>Status</th>
                        {canMarkAttendance && <th scope="col" style={{ padding: "10px 12px", textAlign: "right" }}>Mark / Update</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {academicSnap.roster.map((student) => {
                        const mark = academicSnap.dayMarks.find((m) => m.studentId === student.id);
                        return (
                          <tr key={student.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                            <td style={{ padding: "10px 12px", fontWeight: 600 }}>{student.name}</td>
                            <td style={{ padding: "10px 12px" }}>{student.admissionNumber}</td>
                            <td style={{ padding: "10px 12px" }}>{statusBadge(mark?.status ?? "")}</td>
                            {canMarkAttendance && (
                              <td style={{ padding: "10px 12px", textAlign: "right" }}>
                                <select
                                  aria-label={`Attendance status for ${student.name}`}
                                  className="server-field"
                                  style={{ maxWidth: "160px", display: "inline-block" }}
                                  value={mark?.status ?? ""}
                                  disabled={busy}
                                  onChange={(e) => {
                                    const next = e.target.value as AttendanceStatus | "";
                                    if (!next) return;
                                    const existingStatus = mark?.status as AttendanceStatus | undefined;
                                    if (existingStatus && existingStatus !== next && !correctionReason.trim()) {
                                      setEditTarget({
                                        batchId: activeBatchId,
                                        studentId: student.id,
                                        studentName: student.name,
                                        subject: activeBatch?.subjectName ?? "",
                                        date: sessionDate,
                                        existingStatus,
                                        version: mark!.version,
                                      });
                                      setEditStatus(next);
                                      setEditReason("");
                                      setEditRemarks("");
                                      setEditError(null);
                                      return;
                                    }
                                    void submitMark({
                                      batchId: activeBatchId,
                                      studentId: student.id,
                                      studentName: student.name,
                                      date: sessionDate,
                                      status: next,
                                      existingStatus,
                                      version: mark?.version,
                                      reason: existingStatus && existingStatus !== next ? correctionReason.trim() : undefined,
                                    });
                                  }}
                                >
                                  <option value="">Choose status</option>
                                  <option value="present">Present</option>
                                  <option value="absent">Absent</option>
                                  <option value="late">Late</option>
                                  <option value="excused">Excused</option>
                                </select>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {(isPayer || !isServerMode) && (
            <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                Subject:
                <select aria-label="Filter by subject" className="server-field" value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
                  <option value="all">All Subjects</option>
                  {subjectOptions.map((sub) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                Status:
                <select aria-label="Filter by status" className="server-field" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="present">Present Only</option>
                  <option value="absent">Absent Only</option>
                  <option value="late">Late Only</option>
                  <option value="excused">Excused Only</option>
                </select>
              </label>
            </div>
          )}

          {isPayer && studentPage && (
            <Card padding="md">
              <div tabIndex={0} role="region" aria-label="Attendance records table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)", minWidth: "560px" }}>
                  <thead>
                    <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                      <th scope="col" style={{ padding: "10px 12px" }}>Date</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Subject</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Batch</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Attendance Status</th>
                      {!isServerMode && <th scope="col" style={{ padding: "10px 12px" }}>Session Notes</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleStudentRecords.length === 0 ? (
                      <tr>
                        <td colSpan={isServerMode ? 4 : 5} style={{ padding: "var(--space-6)", textAlign: "center", color: "var(--color-neutral-dark)" }}>
                          No attendance records match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      visibleStudentRecords.map((r) => (
                        <tr key={r.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap", fontWeight: 500 }}>{r.date}</td>
                          <td style={{ padding: "10px 12px", fontWeight: 600 }}>{r.subject}</td>
                          <td style={{ padding: "10px 12px" }}>{r.batch}</td>
                          <td style={{ padding: "10px 12px" }}>{statusBadge(r.status)}</td>
                          {!isServerMode && <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>{r.remarks || "-"}</td>}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {(cursorIndex > 0 || studentPage.nextCursor) && (
                <div style={{ display: "flex", gap: "var(--space-3)", marginTop: "var(--space-4)", alignItems: "center" }}>
                  <Button type="button" variant="secondary" size="sm" disabled={cursorIndex === 0 || loading} onClick={() => setCursors((prev) => prev.slice(0, -1))}>
                    Previous page
                  </Button>
                  <span style={{ fontSize: "var(--text-xs)" }}>Page {cursorIndex + 1}</span>
                  <Button type="button" variant="secondary" size="sm" disabled={!studentPage.nextCursor || loading} onClick={() => setCursors((prev) => [...prev, studentPage.nextCursor!])}>
                    Next page
                  </Button>
                </div>
              )}
            </Card>
          )}

          {isStaff && !isServerMode && (
            <Card padding="md">
              <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 var(--space-3)" }}>
                Attendance History (Demo Cross-Date Ledger)
              </h3>
              <div tabIndex={0} role="region" aria-label="Attendance records table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)", minWidth: "660px" }}>
                  <thead>
                    <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                      <th scope="col" style={{ padding: "10px 12px" }}>Date</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Student Name</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Subject &amp; Batch</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Attendance Status</th>
                      <th scope="col" style={{ padding: "10px 12px" }}>Session Notes</th>
                      <th scope="col" style={{ padding: "10px 12px", textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleDemoHistory.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: "var(--space-6)", textAlign: "center", color: "var(--color-neutral-dark)" }}>
                          No attendance records match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      visibleDemoHistory.map((r) => (
                        <tr key={r.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>{r.date}</td>
                          <td style={{ padding: "10px 12px", fontWeight: 600 }}>{r.studentName}</td>
                          <td style={{ padding: "10px 12px" }}>
                            <strong>{r.subject}</strong>
                            <span style={{ display: "block", fontSize: "10px", color: "var(--color-neutral-dark)" }}>{r.batch}</span>
                          </td>
                          <td style={{ padding: "10px 12px" }}>{statusBadge(r.status)}</td>
                          <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>{r.remarks || "-"}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right" }}>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setEditTarget({
                                  batchId: r.batchId ?? r.batch,
                                  studentId: r.studentId,
                                  studentName: r.studentName,
                                  subject: r.subject,
                                  date: r.date,
                                  existingStatus: r.status,
                                  version: r.updatedAt ?? "demo",
                                  remarks: r.remarks,
                                });
                                setEditStatus(r.status);
                                setEditRemarks(r.remarks ?? "");
                                setEditReason("");
                                setEditError(null);
                              }}
                            >
                              Edit
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {isMarkModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mark-attendance-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setIsMarkModalOpen(false);
          }}
          style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 110, padding: "var(--space-4)" }}
        >
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "460px", width: "100%", maxHeight: "90vh", overflowY: "auto", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <h3 id="mark-attendance-modal-title" style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: 700 }}>
                Mark Session Attendance
              </h3>
              <button type="button" aria-label="Close modal" onClick={() => setIsMarkModalOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary)" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleModalMark} style={{ display: "grid", gap: "var(--space-3)" }}>
              <label className="server-label">
                Student
                <select className="server-field" value={markStudentId} onChange={(e) => setMarkStudentId(e.target.value)} required>
                  {(academicSnap?.roster ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.admissionNumber})</option>
                  ))}
                </select>
              </label>
              <label className="server-label">
                Status
                <select className="server-field" value={markStatus} onChange={(e) => setMarkStatus(e.target.value as AttendanceStatus)}>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                  <option value="excused">Excused</option>
                </select>
              </label>
              <label className="server-label">
                Correction reason (required if changing existing mark)
                <input className="server-field" maxLength={500} value={markReason} onChange={(e) => setMarkReason(e.target.value)} />
              </label>
              <label className="server-label">
                Remarks (optional)
                <input className="server-field" maxLength={1000} value={markRemarks} onChange={(e) => setMarkRemarks(e.target.value)} />
              </label>
              {markError && (
                <div role="alert" style={{ padding: "8px 12px", backgroundColor: "var(--brand-limestone-light)", color: "var(--color-danger)", border: "1px solid var(--color-danger-border)", borderRadius: "var(--radius-sm)", fontSize: "var(--text-xs)" }}>
                  {markError}
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsMarkModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  {busy ? "Saving..." : "Save Attendance"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-attendance-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setEditTarget(null);
          }}
          style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 110, padding: "var(--space-4)" }}
        >
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "420px", width: "100%", maxHeight: "90vh", overflowY: "auto", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 id="edit-attendance-modal-title" style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: 700 }}>
                Edit Attendance
              </h3>
              <button type="button" aria-label="Close modal" onClick={() => setEditTarget(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary)" }}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div style={{ padding: "8px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
              <div><strong>{editTarget.studentName}</strong> - {editTarget.subject}</div>
              <div>Date: {editTarget.date} - Current: {editTarget.existingStatus.toUpperCase()}</div>
            </div>
            <form onSubmit={handleSaveEdit} style={{ display: "grid", gap: "var(--space-3)" }}>
              <label className="server-label">
                New Status
                <select className="server-field" value={editStatus} onChange={(e) => setEditStatus(e.target.value as AttendanceStatus)}>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                  <option value="excused">Excused</option>
                </select>
              </label>
              <label className="server-label">
                Correction Reason {editStatus !== editTarget.existingStatus ? "*" : "(optional if unchanged)"}
                <input
                  id="edit-attendance-reason"
                  className="server-field"
                  maxLength={500}
                  required={editStatus !== editTarget.existingStatus}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </label>
              <label className="server-label">
                Remarks (optional)
                <input className="server-field" maxLength={1000} value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} />
              </label>
              {editError && (
                <div role="alert" style={{ padding: "8px 12px", backgroundColor: "var(--brand-limestone-light)", color: "var(--color-danger)", border: "1px solid var(--color-danger-border)", borderRadius: "var(--radius-sm)", fontSize: "var(--text-xs)" }}>
                  {editError}
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditTarget(null)}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  {busy ? "Saving..." : "Save"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
