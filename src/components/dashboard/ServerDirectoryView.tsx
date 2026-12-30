"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Edit, Lock, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { WorkspaceSectionTransition } from "@/components/common/WorkspaceSectionTransition";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useWorkspace } from "@/lib/workspace";
import { getEligibleServerBatches } from "@/lib/batchScheduleUtils";
import { formatPaise, formatTitleStatus, parsePaiseInput } from "@/lib/workspace/money";
import type {
  WorkspaceAccountSummary,
  WorkspaceSetupData,
  WorkspaceSetupStudent,
} from "@/lib/workspace";
import { MetricCard } from "./MetricCard";
import {
  ServerFacultyModals,
  ServerFacultyProvisionBanner,
  type ServerFacultyConfirmAction,
  type ServerFacultyModalAction,
  type ServerProvisionBannerData,
} from "./ServerFacultyModals";

export interface ServerDirectoryViewProps {
  onNavigateTab?: (tab: string) => void;
}

type ConfirmAction =
  | { kind: "deactivateStudent"; student: WorkspaceSetupStudent }
  | {
      kind: "updateEnrollment";
      enrollmentId: string;
      version: string;
      batchName: string;
      studentName: string;
      nextStatus: "paused" | "completed";
    };

const PAGE_SIZE = 10;

const selectStyle: React.CSSProperties = {
  fontSize: "var(--text-xs)",
  padding: "6px 10px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--color-input-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-primary)",
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--color-input-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-primary)",
  fontSize: "var(--text-xs)",
  boxSizing: "border-box",
};

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  backgroundColor: "var(--color-overlay)",
  backdropFilter: "blur(4px)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 120,
  padding: "var(--space-4)",
};

function statusVariant(status?: string): "success" | "danger" | "warning" | "neutral" {
  if (status === "active" || status === "activated") return "success";
  if (status === "inactive" || status === "suspended") return "danger";
  if (status === "paused" || status === "pending") return "warning";
  return "neutral";
}

function formatError(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case "unauthorized":
      return "Your session expired. Sign in again to manage the directory.";
    case "forbidden":
      return fallback || "Only Academy Administrators can manage the institutional directory.";
    case "conflict":
      return fallback || "This record changed in another session or conflicts with existing data. Refresh and try again.";
    case "invalid_request":
      return fallback || "Check the selected records and required fields.";
    default:
      return fallback || "Directory records could not be loaded or saved. Please try again.";
  }
}

export function ServerDirectoryView({ onNavigateTab }: ServerDirectoryViewProps) {
  const workspace = useWorkspace();

  const [data, setData] = useState<WorkspaceSetupData | null>(null);
  const [accounts, setAccounts] = useState<WorkspaceAccountSummary[]>([]);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string; conflict?: boolean } | null>(null);
  const [subTab, setSubTab] = useState<"students" | "teachers" | "accounts">("students");

  const [searchQuery, setSearchQuery] = useState("");
  const [filterClassId, setFilterClassId] = useState("all");
  const [filterBoardId, setFilterBoardId] = useState("all");
  const [filterSubjectId, setFilterSubjectId] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterRole, setFilterRole] = useState("all");
  const [sortBy, setSortBy] = useState<"name-asc" | "name-desc" | "admission-asc" | "status">("name-asc");
  const [page, setPage] = useState(1);

  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [placementClassId, setPlacementClassId] = useState("");
  const [placementBoardId, setPlacementBoardId] = useState("");
  const [enrollSubjectId, setEnrollSubjectId] = useState("");
  const [enrollTeacherId, setEnrollTeacherId] = useState("");
  const [enrollBatchId, setEnrollBatchId] = useState("");
  const [enrollFeeText, setEnrollFeeText] = useState("");
  const [showAddStudentInfoModal, setShowAddStudentInfoModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [facultyModalAction, setFacultyModalAction] = useState<ServerFacultyModalAction | null>(null);
  const [facultyConfirmAction, setFacultyConfirmAction] = useState<ServerFacultyConfirmAction | null>(null);
  const [facultyProvisionBanner, setFacultyProvisionBanner] = useState<ServerProvisionBannerData | null>(null);

  const reload = useCallback(() => {
    setRevision((v) => v + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setLoadError(null);
        setAccountsError(null);
      }
    });

    void Promise.all([
      workspace.readSetup(controller.signal),
      workspace.listAccounts(controller.signal),
    ]).then(([setupRes, acctRes]) => {
      if (cancelled || controller.signal.aborted) return;
      if (!setupRes.ok) {
        setData(null);
        setLoadError(formatError(setupRes.reason, setupRes.error ?? ""));
        setLoading(false);
        return;
      }
      setData(setupRes.data);
      if (acctRes.ok) {
        setAccounts(acctRes.data);
        setAccountsError(null);
      } else {
        setAccounts([]);
        setAccountsError(formatError(acctRes.reason, acctRes.error ?? ""));
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [workspace, revision]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmAction(null);
        setShowAddStudentInfoModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const classMap = useMemo(() => new Map((data?.classes ?? []).map((c) => [c.id, c.name])), [data]);
  const boardMap = useMemo(() => new Map((data?.boards ?? []).map((b) => [b.id, b.name])), [data]);
  const subjectMap = useMemo(() => new Map((data?.subjects ?? []).map((s) => [s.id, s.name])), [data]);
  const batchMap = useMemo(() => new Map((data?.batches ?? []).map((b) => [b.id, b])), [data]);

  const activeClasses = useMemo(() => (data?.classes ?? []).filter((c) => c.is_active !== false), [data]);
  const activeBoards = useMemo(() => (data?.boards ?? []).filter((b) => b.is_active !== false), [data]);
  const activeSubjects = useMemo(() => (data?.subjects ?? []).filter((s) => s.is_active !== false), [data]);
  const teacherMap = useMemo(() => new Map((data?.teachers ?? []).map((t) => [t.id, t])), [data]);
  const activeTeacherIds = useMemo(
    () => new Set((data?.teachers ?? []).filter((t) => (t.status ?? "active") === "active").map((t) => t.id)),
    [data],
  );
  const qualifiedEnrollTeachers = useMemo(() => {
    const activeTeachers = (data?.teachers ?? []).filter((t) => (t.status ?? "active") === "active");
    if (!enrollSubjectId || !data) return activeTeachers;
    const qualifiedIds = new Set(
      data.teacherSubjects
        .filter((ts) => ts.subject_id === enrollSubjectId)
        .map((ts) => ts.teacher_id),
    );
    return activeTeachers.filter((t) => qualifiedIds.has(t.id));
  }, [data, enrollSubjectId]);

  const selectedStudent = useMemo(
    () => (data?.students ?? []).find((s) => s.id === selectedStudentId) ?? null,
    [data, selectedStudentId]
  );

  const selectedStudentEnrollments = useMemo(() => {
    if (!selectedStudent || !data) return [];
    return data.enrollments.filter((e) => e.student_id === selectedStudent.id);
  }, [data, selectedStudent]);

  const {
    eligibleBatches,
    occupiedByBatchId,
    fullCount: fullMatchingBatchCount,
  } = useMemo(() => {
    if (!selectedStudent || !data) {
      return {
        eligibleBatches: [],
        occupiedByBatchId: new Map<string, number>(),
        fullCount: 0,
      };
    }
    return getEligibleServerBatches({
      batches: data.batches,
      enrollments: data.enrollments,
      classId: selectedStudent.class_id,
      boardId: selectedStudent.board_id,
      subjectId: enrollSubjectId || undefined,
      teacherId: enrollTeacherId || undefined,
      activeTeacherIds,
    });
  }, [data, selectedStudent, enrollSubjectId, enrollTeacherId, activeTeacherIds]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (data?.students ?? []).filter((s) => {
      if (filterClassId !== "all" && s.class_id !== filterClassId) return false;
      if (filterBoardId !== "all" && s.board_id !== filterBoardId) return false;
      if (filterStatus !== "all" && (s.status ?? "active") !== filterStatus) return false;
      if (q) {
        const hay = `${s.name} ${s.admission_number} ${classMap.get(s.class_id) ?? ""} ${boardMap.get(s.board_id) ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "name-desc") return b.name.localeCompare(a.name);
      if (sortBy === "admission-asc") return a.admission_number.localeCompare(b.admission_number);
      if (sortBy === "status") return (a.status ?? "").localeCompare(b.status ?? "");
      return a.name.localeCompare(b.name);
    });
  }, [data, searchQuery, filterClassId, filterBoardId, filterStatus, sortBy, classMap, boardMap]);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (data?.teachers ?? []).filter((t) => {
      if (filterStatus !== "all" && (t.status ?? "active") !== filterStatus) return false;
      if (filterSubjectId !== "all") {
        const holdsSubject = (data?.teacherSubjects ?? []).some(
          (ts) => ts.teacher_id === t.id && ts.subject_id === filterSubjectId,
        );
        if (!holdsSubject) return false;
      }
      if (q) {
        const subjects = (data?.teacherSubjects ?? [])
          .filter((ts) => ts.teacher_id === t.id)
          .map((ts) => subjectMap.get(ts.subject_id) ?? "")
          .join(" ");
        if (!`${t.name} ${t.email ?? ""} ${t.phone ?? ""} ${t.bio ?? ""} ${subjects}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sortBy === "name-desc" ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)
    );
  }, [data, searchQuery, filterStatus, filterSubjectId, sortBy, subjectMap]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = accounts.filter((a) => {
      if (filterRole !== "all" && a.role !== filterRole) return false;
      if (filterStatus !== "all" && a.status !== filterStatus) return false;
      if (q && !`${a.name} ${a.identifier} ${a.role}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sortBy === "name-desc" ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name)
    );
  }, [accounts, searchQuery, filterRole, filterStatus, sortBy]);

  const activeListLength =
    subTab === "students"
      ? filteredStudents.length
      : subTab === "teachers"
        ? filteredTeachers.length
        : filteredAccounts.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;

  const pagedStudents = filteredStudents.slice(pageStart, pageStart + PAGE_SIZE);
  const pagedTeachers = filteredTeachers.slice(pageStart, pageStart + PAGE_SIZE);
  const pagedAccounts = filteredAccounts.slice(pageStart, pageStart + PAGE_SIZE);

  const selectStudentForManage = (student: WorkspaceSetupStudent) => {
    setSelectedStudentId(student.id);
    setPlacementClassId(student.class_id);
    setPlacementBoardId(student.board_id);
    setEnrollSubjectId("");
    setEnrollTeacherId("");
    setEnrollBatchId("");
    setEnrollFeeText("");
    setNotice(null);
  };

  const handleUpdatePlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || busy) return;
    setBusy(true);
    setNotice(null);
    const res = await workspace.updateSetupItem({
      kind: "student",
      id: selectedStudent.id,
      version: selectedStudent.updated_at,
      classId: placementClassId,
      boardId: placementBoardId,
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({
        type: "error",
        text: formatError(res.reason, res.error ?? ""),
        conflict: res.reason === "conflict",
      });
      return;
    }
    setNotice({ type: "success", text: `Updated class and board placement for ${selectedStudent.name}.` });
    setEnrollSubjectId("");
    setEnrollTeacherId("");
    setEnrollBatchId("");
    reload();
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || busy) return;
    if (selectedStudent.status !== "active") {
      setNotice({ type: "error", text: "Only active students can be enrolled into a batch." });
      return;
    }
    const targetBatch = data?.batches.find((b) => b.id === enrollBatchId);
    if (targetBatch) {
      const occupiedSeats = data!.enrollments.filter((row) => row.batch_id === targetBatch.id && row.status === "active").length;
      if (occupiedSeats >= targetBatch.capacity) {
        setNotice({ type: "error", text: `Batch "${targetBatch.name}" has reached its capacity limit (${occupiedSeats} / ${targetBatch.capacity} seats).` });
        return;
      }
    }
    const feePaise = parsePaiseInput(enrollFeeText);
    if (enrollFeeText.trim() === "0" || enrollFeeText.trim() === "0.00") {
      setBusy(true);
      setNotice(null);
      const res = await workspace.createSetupItem({
        kind: "enrollment",
        studentId: selectedStudent.id,
        batchId: enrollBatchId,
        monthlyFeePaise: 0,
      });
      setBusy(false);
      if (!res.ok) {
        setNotice({ type: "error", text: formatError(res.reason, res.error ?? ""), conflict: res.reason === "conflict" });
        return;
      }
      setEnrollBatchId("");
      setEnrollFeeText("");
      setNotice({ type: "success", text: `Enrolled ${selectedStudent.name} in the selected batch.` });
      reload();
      return;
    }
    if (feePaise === null) {
      setNotice({ type: "error", text: "Enter a valid monthly fee amount in rupees (up to 2 decimal places)." });
      return;
    }
    setBusy(true);
    setNotice(null);
    const res = await workspace.createSetupItem({
      kind: "enrollment",
      studentId: selectedStudent.id,
      batchId: enrollBatchId,
      monthlyFeePaise: feePaise,
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({ type: "error", text: formatError(res.reason, res.error ?? ""), conflict: res.reason === "conflict" });
      return;
    }
    setEnrollSubjectId("");
    setEnrollTeacherId("");
    setEnrollBatchId("");
    setEnrollFeeText("");
    setNotice({ type: "success", text: `Enrolled ${selectedStudent.name} (${formatPaise(feePaise)}/mo).` });
    reload();
  };

  const handleConfirmMutation = async () => {
    if (!confirmAction || busy) return;
    setBusy(true);
    setNotice(null);
    let res;
    let successMsg = "";
    if (confirmAction.kind === "deactivateStudent") {
      res = await workspace.updateSetupItem({
        kind: "student",
        id: confirmAction.student.id,
        version: confirmAction.student.updated_at,
        classId: confirmAction.student.class_id,
        boardId: confirmAction.student.board_id,
        status: "inactive",
      });
      successMsg = `Deactivated student ${confirmAction.student.name}.`;
    } else {
      res = await workspace.updateSetupItem({
        kind: "enrollment",
        id: confirmAction.enrollmentId,
        version: confirmAction.version,
        status: confirmAction.nextStatus,
      });
      successMsg = `Marked ${confirmAction.studentName}'s ${confirmAction.batchName} enrollment as ${confirmAction.nextStatus}.`;
    }
    setBusy(false);
    setConfirmAction(null);
    if (!res.ok) {
      setNotice({
        type: "error",
        text: formatError(res.reason, res.error ?? ""),
        conflict: res.reason === "conflict",
      });
      return;
    }
    setNotice({ type: "success", text: successMsg });
    reload();
  };

  const resetFilters = () => {
    setSearchQuery("");
    setFilterClassId("all");
    setFilterBoardId("all");
    setFilterSubjectId("all");
    setFilterStatus("all");
    setFilterRole("all");
    setSortBy("name-asc");
    setPage(1);
  };

  return (
    <section aria-label="Students and Faculty Directory" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}>
      <Card padding="md">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap", marginBottom: "4px" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}>
                Students &amp; Faculty Directory
              </h2>
              <Badge variant="accent" size="sm">
                Active Roll: {data?.students.length ?? 0}
              </Badge>
            </div>
            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Search student admissions, manage enrollments, administer faculty lifecycle, and inspect user accounts.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <div
              style={{
                display: "flex",
                gap: "4px",
                backgroundColor: "var(--color-surface-muted)",
                padding: "4px",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--color-border)",
                flexWrap: "wrap",
              }}
            >
              {(["students", "teachers", "accounts"] as const).map((tabId) => {
                const label =
                  tabId === "students"
                    ? `Students Directory (${filteredStudents.length})`
                    : tabId === "teachers"
                      ? `Faculty Directory (${filteredTeachers.length})`
                      : `User & Parent Accounts (${filteredAccounts.length})`;
                const active = subTab === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSubTab(tabId);
                      setPage(1);
                    }}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "var(--radius-sm)",
                      fontSize: "var(--text-xs)",
                      fontWeight: active ? 600 : 400,
                      backgroundColor: active ? "var(--color-primary)" : "transparent",
                      color: active ? "var(--brand-white)" : "var(--color-neutral-dark)",
                      border: "none",
                      cursor: "pointer",
                      transition: "all var(--transition-fast)",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {subTab === "students" && (
              <Button size="sm" variant="primary" onClick={() => setShowAddStudentInfoModal(true)}>
                <Plus size={14} aria-hidden="true" /> Add Student
              </Button>
            )}
            {subTab === "teachers" && data && (
              <Button size="sm" variant="primary" onClick={() => setFacultyModalAction({ kind: "add" })}>
                <Plus size={14} aria-hidden="true" /> Add Faculty
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={reload} disabled={loading}>
              <RefreshCw size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {data && (
        <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
          <MetricCard
            metric={{
              id: "dir-students",
              label: "Total Registered Students",
              value: `${data.students.length}`,
              delta: `${data.students.filter((s) => s.status === "active").length} Active`,
              deltaType: "positive",
            }}
          />
          <MetricCard
            metric={{
              id: "dir-enrollments",
              label: "Active Enrollments",
              value: String(data.enrollments.filter((e) => e.status === "active").length),
              delta: `${data.enrollments.filter((e) => e.status === "paused").length} Paused`,
              deltaType: "neutral",
            }}
          />
          <MetricCard
            metric={{
              id: "dir-teachers",
              label: "Faculty",
              value: String(data.teachers.length),
              delta: `${data.teachers.filter((t) => t.status === "active").length} Active`,
              deltaType: "positive",
            }}
          />
          <MetricCard
            metric={{
              id: "dir-parents",
              label: "Parent Accounts",
              value: String(accounts.filter((a) => a.role === "parent").length),
              delta: `${accounts.length} Total Users`,
              deltaType: "neutral",
            }}
          />
        </div>
      )}

      <Card padding="sm">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
          <div style={{ position: "relative", flex: "1 1 220px", minWidth: "180px" }}>
            <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-neutral-dark)" }} />
            <input
              type="search"
              aria-label="Search directory"
              placeholder="Search name, admission no, identifier..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              style={{ ...fieldStyle, paddingLeft: "30px" }}
            />
          </div>

          {subTab === "students" && (
            <>
              <select aria-label="Filter by class" value={filterClassId} onChange={(e) => { setFilterClassId(e.target.value); setPage(1); }} style={selectStyle}>
                <option value="all">All Classes</option>
                {(data?.classes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select aria-label="Filter by board" value={filterBoardId} onChange={(e) => { setFilterBoardId(e.target.value); setPage(1); }} style={selectStyle}>
                <option value="all">All Boards</option>
                {(data?.boards ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </>
          )}

          {subTab === "teachers" && (
            <select aria-label="Filter faculty by subject" value={filterSubjectId} onChange={(e) => { setFilterSubjectId(e.target.value); setPage(1); }} style={selectStyle}>
              <option value="all">All Subjects</option>
              {(data?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}

          {subTab === "accounts" && (
            <select aria-label="Filter by role" value={filterRole} onChange={(e) => { setFilterRole(e.target.value); setPage(1); }} style={selectStyle}>
              <option value="all">All Roles</option>
              <option value="academy-admin">Academy Admin</option>
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
              <option value="parent">Parent</option>
            </select>
          )}

          <select aria-label="Filter by status" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }} style={selectStyle}>
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            {subTab === "accounts" && <option value="activated">Activated</option>}
            {subTab === "accounts" && <option value="suspended">Suspended</option>}
          </select>

          <select aria-label="Sort directory" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} style={selectStyle}>
            <option value="name-asc">Name A-Z</option>
            <option value="name-desc">Name Z-A</option>
            {subTab === "students" && <option value="admission-asc">Admission No</option>}
            <option value="status">Status</option>
          </select>

          <Button size="sm" variant="secondary" onClick={resetFilters}>
            Clear
          </Button>
        </div>

        {notice && (
          <div
            role={notice.type === "error" ? "alert" : "status"}
            style={{
              marginTop: "var(--space-3)",
              padding: "10px 12px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: notice.type === "error" ? "var(--brand-limestone-light)" : "var(--brand-sage-light)",
              border: `1px solid ${notice.type === "error" ? "var(--color-danger-border)" : "var(--color-success-border)"}`,
              color: notice.type === "error" ? "var(--color-danger)" : "var(--color-primary)",
              fontSize: "var(--text-xs)",
              fontWeight: 600,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "var(--space-2)",
              flexWrap: "wrap",
            }}
          >
            <span>{notice.text}</span>
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              {notice.conflict && (
                <Button size="sm" variant="secondary" onClick={reload}>
                  Reload latest
                </Button>
              )}
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: "2px" }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </Card>

      {loading && (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading directory records...
          </p>
        </Card>
      )}

      {!loading && loadError && (
        <Card padding="lg">
          <div style={{ textAlign: "center", padding: "16px" }}>
            <AlertCircle size={28} style={{ color: "var(--color-danger)", margin: "0 auto 8px" }} aria-hidden="true" />
            <p role="alert" style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", fontWeight: 600, margin: "0 0 12px" }}>
              {loadError}
            </p>
            <Button size="sm" variant="secondary" onClick={reload}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      <WorkspaceSectionTransition
        transitionKey={subTab}
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}
      >
      {!loading && !loadError && data && subTab === "students" && (
        <>
          <Card padding="lg">
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 var(--space-3)" }}>
              Students ({filteredStudents.length})
            </h3>
            {pagedStudents.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                No student records match the current filters.
              </p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Students directory table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontSize: "11px" }}>
                      <th style={{ padding: "10px 8px" }}>Admission No</th>
                      <th style={{ padding: "10px 8px" }}>Student</th>
                      <th style={{ padding: "10px 8px" }}>Class / Board</th>
                      <th style={{ padding: "10px 8px" }}>Enrollments</th>
                      <th style={{ padding: "10px 8px" }}>Status</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedStudents.map((s) => {
                      const sEnrs = data.enrollments.filter((e) => e.student_id === s.id);
                      const activeCount = sEnrs.filter((e) => e.status === "active").length;
                      const pausedCount = sEnrs.filter((e) => e.status === "paused").length;
                      return (
                        <tr key={s.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={{ padding: "10px 8px", fontFamily: "var(--font-mono)", fontWeight: 600 }}>{s.admission_number}</td>
                          <td style={{ padding: "10px 8px" }}>
                            <div><strong>{s.name}</strong></div>
                            {s.guardian_name && (
                              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                Guardian: {s.guardian_name}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <div>{classMap.get(s.class_id) ?? "-"} / {boardMap.get(s.board_id) ?? "-"}</div>
                            {s.joining_date && (
                              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                Joined {s.joining_date}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            {activeCount} Active{pausedCount > 0 ? `, ${pausedCount} Paused` : ""}
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <Badge variant={statusVariant(s.status)} size="sm">
                              {formatTitleStatus(s.status ?? "unknown")}
                            </Badge>
                          </td>
                          <td style={{ padding: "10px 8px", textAlign: "right" }}>
                            <Button
                              size="sm"
                              variant={selectedStudentId === s.id ? "primary" : "secondary"}
                              onClick={() => selectStudentForManage(s)}
                            >
                              {selectedStudentId === s.id ? "Selected" : "Manage"}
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

          {selectedStudent && (
            <Card padding="lg">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
                <div>
                  <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                    {selectedStudent.name} ({selectedStudent.admission_number})
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                    Profile status and individual enrollment states are tracked independently.
                  </p>
                </div>
                <Badge variant={statusVariant(selectedStudent.status)} size="sm">
                  {formatTitleStatus(selectedStudent.status ?? "unknown")}
                </Badge>
              </div>

              <div style={{ marginBottom: "var(--space-4)" }}>
                <strong style={{ display: "block", fontSize: "var(--text-xs)", marginBottom: "6px" }}>
                  Enrollments ({selectedStudentEnrollments.length})
                </strong>
                {selectedStudentEnrollments.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>No enrollments recorded.</p>
                ) : (
                  <div style={{ display: "grid", gap: "8px" }}>
                    {selectedStudentEnrollments.map((enr) => {
                      const batch = batchMap.get(enr.batch_id);
                      const batchLabel = batch?.name ?? "Unknown batch";
                      return (
                        <div
                          key={enr.id}
                          style={{
                            padding: "10px 12px",
                            borderRadius: "var(--radius-sm)",
                            backgroundColor: "var(--color-surface-muted)",
                            border: "1px solid var(--color-border)",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: "8px",
                            fontSize: "var(--text-xs)",
                          }}
                        >
                          <div>
                            <strong>{batchLabel}</strong>
                            {typeof enr.monthly_fee_paise === "number" && (
                              <span style={{ color: "var(--color-neutral-dark)" }}> | {formatPaise(enr.monthly_fee_paise)}/mo</span>
                            )}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                            <Badge variant={statusVariant(enr.status)} size="sm">{formatTitleStatus(enr.status)}</Badge>
                            {enr.status === "active" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      kind: "updateEnrollment",
                                      enrollmentId: enr.id,
                                      version: enr.updated_at,
                                      batchName: batchLabel,
                                      studentName: selectedStudent.name,
                                      nextStatus: "paused",
                                    })
                                  }
                                >
                                  Pause
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      kind: "updateEnrollment",
                                      enrollmentId: enr.id,
                                      version: enr.updated_at,
                                      batchName: batchLabel,
                                      studentName: selectedStudent.name,
                                      nextStatus: "completed",
                                    })
                                  }
                                >
                                  Complete
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <form onSubmit={(e) => { void handleUpdatePlacement(e); }} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-4)", alignItems: "end" }}>
                <label style={{ display: "grid", gap: "4px", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                  Class
                  <select value={placementClassId} onChange={(e) => setPlacementClassId(e.target.value)} required style={fieldStyle}>
                    <option value="">Select class</option>
                    {activeClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label style={{ display: "grid", gap: "4px", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                  Board
                  <select value={placementBoardId} onChange={(e) => setPlacementBoardId(e.target.value)} required style={fieldStyle}>
                    <option value="">Select board</option>
                    {activeBoards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <Button type="submit" size="sm" disabled={busy}>Update Placement</Button>
                  {selectedStudent.status === "active" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      style={{ backgroundColor: "var(--brand-limestone-light)", color: "var(--color-danger)", borderColor: "var(--color-danger-border)" }}
                      onClick={() => setConfirmAction({ kind: "deactivateStudent", student: selectedStudent })}
                    >
                      Deactivate Student
                    </Button>
                  )}
                </div>
              </form>

              <form onSubmit={(e) => { void handleEnrollStudent(e); }} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)", alignItems: "end" }}>
                <label style={{ display: "grid", gap: "4px", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                  Filter Subject (Optional)
                  <select
                    aria-label="Enroll Subject"
                    value={enrollSubjectId}
                    onChange={(e) => {
                      const nextSubjectId = e.target.value;
                      setEnrollSubjectId(nextSubjectId);
                      const nextQualifiedIds = nextSubjectId && data
                        ? new Set(
                            data.teacherSubjects
                              .filter((ts) => ts.subject_id === nextSubjectId)
                              .map((ts) => ts.teacher_id),
                          )
                        : null;
                      if (enrollTeacherId && nextQualifiedIds && !nextQualifiedIds.has(enrollTeacherId)) {
                        setEnrollTeacherId("");
                      }
                      const selectedBatch = data?.batches.find((b) => b.id === enrollBatchId);
                      if (selectedBatch && nextSubjectId && selectedBatch.subject_id !== nextSubjectId) {
                        setEnrollBatchId("");
                      }
                    }}
                    style={fieldStyle}
                  >
                    <option value="">All Subjects</option>
                    {activeSubjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "grid", gap: "4px", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                  Filter Faculty (Optional)
                  <select
                    aria-label="Enroll Faculty"
                    value={enrollTeacherId}
                    onChange={(e) => {
                      const nextTeacherId = e.target.value;
                      setEnrollTeacherId(nextTeacherId);
                      const selectedBatch = data?.batches.find((b) => b.id === enrollBatchId);
                      if (selectedBatch && nextTeacherId && selectedBatch.teacher_id !== nextTeacherId) {
                        setEnrollBatchId("");
                      }
                    }}
                    style={fieldStyle}
                  >
                    <option value="">All eligible faculty</option>
                    {qualifiedEnrollTeachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "grid", gap: "4px", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                  Enroll into Batch (matching Class/Board)
                  <select
                    aria-label="Enroll Batch"
                    value={eligibleBatches.some((b) => b.id === enrollBatchId) ? enrollBatchId : ""}
                    onChange={(e) => {
                      const nextBatchId = e.target.value;
                      setEnrollBatchId(nextBatchId);
                      const selectedBatch = eligibleBatches.find((b) => b.id === nextBatchId);
                      if (selectedBatch && activeTeacherIds.has(selectedBatch.teacher_id)) {
                        setEnrollTeacherId(selectedBatch.teacher_id);
                      }
                    }}
                    required
                    style={fieldStyle}
                  >
                    {eligibleBatches.length > 0 ? (
                      <>
                        <option value="">Select batch</option>
                        {eligibleBatches.map((b) => {
                          const occupiedSeats = occupiedByBatchId.get(b.id) ?? 0;
                          const subLabel = subjectMap.get(b.subject_id) ?? "Subject";
                          const teacherLabel = teacherMap.get(b.teacher_id)?.name ?? "Faculty";
                          return (
                            <option key={b.id} value={b.id}>
                              {b.name} - {subLabel} - {teacherLabel} ({occupiedSeats}/{b.capacity} seats)
                            </option>
                          );
                        })}
                      </>
                    ) : (
                      <option value="" disabled>
                        No available batches match this class, board and subject.
                      </option>
                    )}
                  </select>
                </label>
                <label style={{ display: "grid", gap: "4px", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                  Monthly Fee (INR)
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 1500.00"
                    required
                    value={enrollFeeText}
                    onChange={(e) => setEnrollFeeText(e.target.value)}
                    style={fieldStyle}
                  />
                </label>
                <div>
                  <Button type="submit" size="sm" disabled={busy || selectedStudent.status !== "active" || eligibleBatches.length === 0}>
                    Enroll Student
                  </Button>
                </div>
                {eligibleBatches.length === 0 && (
                  <p role="status" style={{ gridColumn: "1 / -1", margin: 0, fontSize: "var(--text-xs)", color: "var(--color-danger)" }}>
                    No available batches match this class, board and subject.
                    {fullMatchingBatchCount > 0 ? ` (${fullMatchingBatchCount} matching batch${fullMatchingBatchCount === 1 ? " is" : "es are"} currently full.)` : ""}
                  </p>
                )}
              </form>
            </Card>
          )}
        </>
      )}

      {!loading && !loadError && data && subTab === "teachers" && (
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <ServerFacultyProvisionBanner
            banner={facultyProvisionBanner}
            onDismiss={() => setFacultyProvisionBanner(null)}
          />
          <Card padding="lg">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                Faculty ({filteredTeachers.length})
              </h3>
              <Button size="sm" variant="primary" onClick={() => setFacultyModalAction({ kind: "add" })}>
                <Plus size={14} aria-hidden="true" /> Add Faculty
              </Button>
            </div>
            {pagedTeachers.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                No faculty profiles match the current filters.
              </p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Faculty directory table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontSize: "11px" }}>
                      <th style={{ padding: "10px 8px" }}>Name &amp; Specialization</th>
                      <th style={{ padding: "10px 8px" }}>Qualified Subjects</th>
                      <th style={{ padding: "10px 8px" }}>Assigned Batches</th>
                      <th style={{ padding: "10px 8px" }}>Official Contact</th>
                      <th style={{ padding: "10px 8px" }}>Status</th>
                      <th style={{ padding: "10px 8px", textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedTeachers.map((t) => {
                      const subjectList = data.teacherSubjects
                        .filter((ts) => ts.teacher_id === t.id)
                        .map((ts) => subjectMap.get(ts.subject_id))
                        .filter((n): n is string => Boolean(n));
                      const teacherBatches = data.batches.filter((b) => b.teacher_id === t.id && b.status === "active");
                      const batchIds = new Set(teacherBatches.map((b) => b.id));
                      const activeStudentCount = data.enrollments.filter(
                        (e) => e.status === "active" && batchIds.has(e.batch_id),
                      ).length;
                      const isActive = (t.status ?? "active") === "active";
                      return (
                        <tr key={t.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={{ padding: "10px 8px" }}>
                            <div><strong>{t.name}</strong></div>
                            {t.bio && (
                              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                                {t.bio}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            {subjectList.length > 0 ? (
                              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                                {subjectList.map((sub) => (
                                  <Badge key={sub} variant="accent" size="sm">{sub}</Badge>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: "var(--color-neutral-dark)", fontStyle: "italic" }}>None assigned</span>
                            )}
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <div>{teacherBatches.length} active</div>
                            <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              {activeStudentCount} student{activeStudentCount === 1 ? "" : "s"}
                            </div>
                          </td>
                          <td style={{ padding: "10px 8px", fontSize: "11px" }}>
                            <div>{t.email || "No email"}</div>
                            {t.phone && <div style={{ color: "var(--color-neutral-dark)" }}>{t.phone}</div>}
                          </td>
                          <td style={{ padding: "10px 8px" }}>
                            <Badge variant={statusVariant(t.status)} size="sm">{formatTitleStatus(t.status ?? "unknown")}</Badge>
                          </td>
                          <td style={{ padding: "10px 8px", textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => setFacultyModalAction({ kind: "inspect", teacher: t })}
                              >
                                Inspect Profile
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => setFacultyModalAction({ kind: "edit", teacher: t })}
                              >
                                <Edit size={12} aria-hidden="true" /> Edit Details
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() =>
                                  setFacultyConfirmAction({
                                    kind: isActive ? "deactivateTeacher" : "reactivateTeacher",
                                    teacher: t,
                                  })
                                }
                              >
                                {isActive ? "Deactivate" : "Activate"}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                style={{ backgroundColor: "var(--brand-limestone-light)", color: "var(--color-danger)", borderColor: "var(--color-danger-border)" }}
                                onClick={() => setFacultyConfirmAction({ kind: "removeTeacher", teacher: t })}
                              >
                                <Trash2 size={12} aria-hidden="true" /> Remove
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
        </div>
      )}

      {!loading && !loadError && subTab === "accounts" && (
        <Card padding="lg">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
              User &amp; Parent Accounts ({filteredAccounts.length})
            </h3>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
              Parent-student links are managed in Registration Approvals.
            </span>
          </div>
          {accountsError ? (
            <p role="alert" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-danger)" }}>
              {accountsError}
            </p>
          ) : pagedAccounts.length === 0 ? (
            <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
              No user accounts match the current filters.
            </p>
          ) : (
            <div tabIndex={0} role="region" aria-label="User accounts directory table" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontSize: "11px" }}>
                    <th style={{ padding: "10px 8px" }}>Name</th>
                    <th style={{ padding: "10px 8px" }}>Identifier</th>
                    <th style={{ padding: "10px 8px" }}>Role</th>
                    <th style={{ padding: "10px 8px" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedAccounts.map((a) => (
                    <tr key={a.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                      <td style={{ padding: "10px 8px" }}><strong>{a.name}</strong></td>
                      <td style={{ padding: "10px 8px" }}>{a.identifier}</td>
                      <td style={{ padding: "10px 8px" }}>{formatTitleStatus(a.role)}</td>
                      <td style={{ padding: "10px 8px" }}>
                        <Badge variant={statusVariant(a.status)} size="sm">{formatTitleStatus(a.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      </WorkspaceSectionTransition>

      {!loading && !loadError && activeListLength > PAGE_SIZE && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
          <span>
            Showing {pageStart + 1} to {Math.min(pageStart + PAGE_SIZE, activeListLength)} of {activeListLength}
          </span>
          <div style={{ display: "flex", gap: "6px" }}>
            <Button size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft size={14} aria-hidden="true" /> Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next <ChevronRight size={14} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {confirmAction && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmAction(null);
          }}
          style={overlayStyle}
          role="dialog"
          aria-modal="true"
          aria-labelledby="dir-confirm-title"
        >
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "460px", width: "100%", padding: "var(--space-6)", boxShadow: "var(--shadow-lg)", border: "1px solid var(--color-border)" }}>
            <h3 id="dir-confirm-title" style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-danger)", margin: "0 0 8px" }}>
              {confirmAction.kind === "deactivateStudent"
                ? "Deactivate Student"
                : `Mark Enrollment ${confirmAction.nextStatus === "paused" ? "Paused" : "Completed"}`}
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-5)", lineHeight: 1.5 }}>
              {confirmAction.kind === "deactivateStudent"
                ? `Deactivate ${confirmAction.student.name} (${confirmAction.student.admission_number})? Reactivation is not yet supported in server mode.`
                : `Update ${confirmAction.studentName}'s enrollment in ${confirmAction.batchName} to ${confirmAction.nextStatus}? Paused enrollments are not automatically reactivated.`}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmAction(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                style={{ backgroundColor: "var(--color-danger)", borderColor: "var(--color-danger)", color: "var(--brand-white)" }}
                onClick={() => { void handleConfirmMutation(); }}
              >
                {busy ? "Saving..." : "Confirm"}
              </Button>
            </div>
          </div>
        </div>
      )}
      <div
        role="status"
        style={{
          padding: "10px 14px",
          backgroundColor: "var(--brand-limestone-light)",
          color: "var(--color-primary)",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
          fontSize: "var(--text-xs)",
          display: "flex",
          alignItems: "flex-start",
          gap: "8px",
          lineHeight: 1.45,
        }}
      >
        <Lock size={14} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden="true" />
        <span>
          Server mode creates new students and parent-to-student links atomically via Registration Approvals and issues credentials in Account.
        </span>
      </div>

      {showAddStudentInfoModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddStudentInfoModal(false);
          }}
          style={overlayStyle}
          role="dialog"
          aria-modal="true"
          aria-labelledby="dir-add-student-title"
        >
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "480px", width: "100%", padding: "var(--space-6)", boxShadow: "var(--shadow-lg)", border: "1px solid var(--color-border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 id="dir-add-student-title" style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                Student Admission &amp; Account Provisioning
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAddStudentInfoModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4)", lineHeight: 1.55 }}>
              Direct unverified student creation in Directory is disabled in server mode to enforce atomic admission numbering, parent linking, and invitation security. Approve incoming student registrations in Registration Approvals or issue onboarding invitations from Account.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", flexWrap: "wrap" }}>
              {onNavigateTab && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setShowAddStudentInfoModal(false);
                      onNavigateTab("Account");
                    }}
                  >
                    Open Account &amp; Invites
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setShowAddStudentInfoModal(false);
                      onNavigateTab("Registration Approvals");
                    }}
                  >
                    Open Registration Approvals
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => setShowAddStudentInfoModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {data && (
        <ServerFacultyModals
          data={data}
          accounts={accounts}
          modalAction={facultyModalAction}
          confirmAction={facultyConfirmAction}
          onCloseModal={() => setFacultyModalAction(null)}
          onOpenEdit={(teacher) => setFacultyModalAction({ kind: "edit", teacher })}
          onOpenConfirm={(action) => setFacultyConfirmAction(action)}
          onCloseConfirm={() => setFacultyConfirmAction(null)}
          onNotice={setNotice}
          onProvisionBanner={setFacultyProvisionBanner}
          onReload={reload}
        />
      )}
    </section>
  );
}
