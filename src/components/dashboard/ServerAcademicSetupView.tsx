"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search, X } from "lucide-react";
import { WorkspaceSectionTransition } from "@/components/common/WorkspaceSectionTransition";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatTitleStatus, useWorkspace } from "@/lib/workspace";
import type { WorkspaceSetupBatch, WorkspaceSetupData } from "@/lib/workspace";

export interface ServerAcademicSetupViewProps {
  onNavigateTab?: (tab: string) => void;
}

type SetupTab = "batches" | "class" | "board" | "subject" | "assignments";

type ConfirmAction =
  | { kind: "archiveCatalog"; catalogKind: "class" | "board" | "subject"; id: string; name: string }
  | { kind: "archiveBatch"; batch: WorkspaceSetupBatch }
  | { kind: "reassignBatch"; batch: WorkspaceSetupBatch; nextTeacherId: string; nextTeacherName: string }
  | { kind: "removeQualification"; teacherId: string; teacherName: string; subjectId: string; subjectName: string };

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

const thStyle: React.CSSProperties = {
  padding: "10px 8px",
  fontSize: "11px",
  textTransform: "uppercase",
  color: "var(--color-neutral-dark)",
  fontWeight: 700,
  textAlign: "left",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 8px",
  fontSize: "var(--text-xs)",
  color: "var(--color-primary)",
  verticalAlign: "middle",
};

function statusVariant(status?: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "active") return "success";
  if (status === "paused" || status === "upcoming") return "warning";
  if (status === "inactive") return "danger";
  return "neutral";
}

function formatError(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case "unauthorized":
      return "Your session expired. Sign in again to manage academic setup.";
    case "forbidden":
      return fallback || "Only Academy Administrators can modify academic setup.";
    case "conflict":
      return fallback || "This record changed in another session or conflicts with existing data. Refresh and try again.";
    case "invalid_request":
      return fallback || "Check the selected records and required fields.";
    default:
      return fallback || "Academic setup records could not be loaded or saved. Please try again.";
  }
}

export function ServerAcademicSetupView({ onNavigateTab }: ServerAcademicSetupViewProps) {
  const workspace = useWorkspace();

  const [data, setData] = useState<WorkspaceSetupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string; conflict?: boolean } | null>(null);

  const [setupTab, setSetupTab] = useState<SetupTab>("batches");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [expandedBatchId, setExpandedBatchId] = useState("");
  const [catalogName, setCatalogName] = useState("");
  const [catalogCode, setCatalogCode] = useState("");

  const [batchName, setBatchName] = useState("");
  const [batchClassId, setBatchClassId] = useState("");
  const [batchBoardId, setBatchBoardId] = useState("");
  const [batchSubjectId, setBatchSubjectId] = useState("");
  const [batchTeacherId, setBatchTeacherId] = useState("");
  const [batchCapacity, setBatchCapacity] = useState("30");

  const [qualTeacherId, setQualTeacherId] = useState("");
  const [qualSubjectId, setQualSubjectId] = useState("");

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [isAddBatchModalOpen, setIsAddBatchModalOpen] = useState(false);
  const [isAddCatalogModalOpen, setIsAddCatalogModalOpen] = useState(false);
  const [isAddQualModalOpen, setIsAddQualModalOpen] = useState(false);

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
      }
    });
    void workspace.readSetup(controller.signal).then((res) => {
      if (cancelled || controller.signal.aborted) return;
      if (!res.ok) {
        setData(null);
        setLoadError(formatError(res.reason, res.error ?? ""));
        setLoading(false);
        return;
      }
      setData(res.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [workspace, revision]);

  useEffect(() => {
    if (!confirmAction && !isAddBatchModalOpen && !isAddCatalogModalOpen && !isAddQualModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setConfirmAction(null);
        setIsAddBatchModalOpen(false);
        setIsAddCatalogModalOpen(false);
        setIsAddQualModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmAction, isAddBatchModalOpen, isAddCatalogModalOpen, isAddQualModalOpen, busy]);

  const classMap = useMemo(() => new Map((data?.classes ?? []).map((c) => [c.id, c])), [data]);
  const boardMap = useMemo(() => new Map((data?.boards ?? []).map((b) => [b.id, b])), [data]);
  const subjectMap = useMemo(() => new Map((data?.subjects ?? []).map((s) => [s.id, s])), [data]);
  const teacherMap = useMemo(() => new Map((data?.teachers ?? []).map((t) => [t.id, t])), [data]);
  const studentMap = useMemo(() => new Map((data?.students ?? []).map((s) => [s.id, s])), [data]);

  const activeClasses = useMemo(() => (data?.classes ?? []).filter((c) => c.is_active !== false), [data]);
  const activeBoards = useMemo(() => (data?.boards ?? []).filter((b) => b.is_active !== false), [data]);
  const activeSubjects = useMemo(() => (data?.subjects ?? []).filter((s) => s.is_active !== false), [data]);
  const activeTeachers = useMemo(() => (data?.teachers ?? []).filter((t) => t.status === "active"), [data]);

  const qualifiedBatchTeachers = useMemo(() => {
    if (!data || !batchSubjectId) return [];
    return activeTeachers.filter((t) =>
      data.teacherSubjects.some((ts) => ts.teacher_id === t.id && ts.subject_id === batchSubjectId)
    );
  }, [data, activeTeachers, batchSubjectId]);

  const q = searchQuery.trim().toLowerCase();

  const filteredBatches = useMemo(() => {
    return (data?.batches ?? []).filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (classFilter !== "all" && b.class_id !== classFilter) return false;
      if (subjectFilter !== "all" && b.subject_id !== subjectFilter) return false;
      if (!q) return true;
      const hay = [
        b.name,
        classMap.get(b.class_id)?.name ?? "",
        b.board_id ? boardMap.get(b.board_id)?.name ?? "" : "",
        subjectMap.get(b.subject_id)?.name ?? "",
        teacherMap.get(b.teacher_id)?.name ?? "",
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [data, statusFilter, classFilter, subjectFilter, q, classMap, boardMap, subjectMap, teacherMap]);

  const filteredCatalog = useMemo(() => {
    if (!data || (setupTab !== "class" && setupTab !== "board" && setupTab !== "subject")) return [];
    const list = setupTab === "class" ? data.classes : setupTab === "board" ? data.boards : data.subjects;
    return list.filter((item) => {
      const isActive = item.is_active !== false;
      if (statusFilter === "active" && !isActive) return false;
      if (statusFilter === "inactive" && isActive) return false;
      if (!q) return true;
      return `${item.name} ${item.code ?? ""}`.toLowerCase().includes(q);
    });
  }, [data, setupTab, statusFilter, q]);

  const filteredQualifications = useMemo(() => {
    return (data?.teacherSubjects ?? []).filter((row) => {
      if (teacherFilter !== "all" && row.teacher_id !== teacherFilter) return false;
      if (!q) return true;
      const hay = `${teacherMap.get(row.teacher_id)?.name ?? ""} ${subjectMap.get(row.subject_id)?.name ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, teacherFilter, q, teacherMap, subjectMap]);

  const activeListLength =
    setupTab === "batches"
      ? filteredBatches.length
      : setupTab === "assignments"
        ? filteredQualifications.length
        : filteredCatalog.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const pagedBatches = filteredBatches.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedCatalog = filteredCatalog.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedQualifications = filteredQualifications.slice(startIdx, startIdx + PAGE_SIZE);

  const switchTab = (next: SetupTab) => {
    setSetupTab(next);
    setSearchQuery("");
    setStatusFilter("all");
    setClassFilter("all");
    setSubjectFilter("all");
    setTeacherFilter("all");
    setCatalogName("");
    setCatalogCode("");
    setPage(1);
    setNotice(null);
  };

  async function runCreateCatalog(event: React.FormEvent) {
    event.preventDefault();
    if (!data || (setupTab !== "class" && setupTab !== "board" && setupTab !== "subject")) return;
    const cleanName = catalogName.trim();
    const cleanCode = catalogCode.trim().toUpperCase();
    if (cleanName.length < 2 || !/^[A-Za-z0-9_-]{2,50}$/.test(cleanCode)) {
      setNotice({ type: "error", text: "Provide a name (2-100 chars) and code (2-50 letters, numbers, _ or -)." });
      return;
    }
    const existing = setupTab === "class" ? data.classes : setupTab === "board" ? data.boards : data.subjects;
    if (existing.some((item) => (item.code ?? "").toUpperCase() === cleanCode)) {
      setNotice({ type: "error", text: `A ${setupTab} with code "${cleanCode}" already exists.` });
      return;
    }
    if (existing.some((item) => item.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      setNotice({ type: "error", text: `A ${setupTab} named "${cleanName}" already exists.` });
      return;
    }
    setBusy(true);
    setNotice(null);
    const res = await workspace.createSetupItem({ kind: setupTab, name: cleanName, code: cleanCode });
    setBusy(false);
    if (!res.ok) {
      setNotice({ type: "error", text: formatError(res.reason, res.error ?? ""), conflict: res.reason === "conflict" });
      return;
    }
    setCatalogName("");
    setCatalogCode("");
    setIsAddCatalogModalOpen(false);
    setNotice({ type: "success", text: `Created ${setupTab} "${cleanName}" (${cleanCode}).` });
    reload();
  }

  async function runCreateBatch(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    const cleanName = batchName.trim();
    const cap = Number(batchCapacity);
    if (cleanName.length < 2 || !batchClassId || !batchBoardId || !batchSubjectId || !batchTeacherId || !Number.isInteger(cap) || cap < 1 || cap > 500) {
      setNotice({ type: "error", text: "Fill in batch name, active class, board, subject, qualified teacher, and capacity (1-500)." });
      return;
    }
    if (data.batches.some((b) => b.name.trim().toLowerCase() === cleanName.toLowerCase() && b.class_id === batchClassId && b.board_id === batchBoardId && b.subject_id === batchSubjectId)) {
      setNotice({ type: "error", text: "A matching batch with the same name, class, board, and subject already exists." });
      return;
    }
    setBusy(true);
    setNotice(null);
    const res = await workspace.createSetupItem({
      kind: "batch",
      name: cleanName,
      classId: batchClassId,
      boardId: batchBoardId,
      subjectId: batchSubjectId,
      teacherId: batchTeacherId,
      capacity: cap,
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({ type: "error", text: formatError(res.reason, res.error ?? ""), conflict: res.reason === "conflict" });
      return;
    }
    setBatchName("");
    setBatchBoardId("");
    setBatchTeacherId("");
    setBatchCapacity("30");
    setIsAddBatchModalOpen(false);
    setNotice({ type: "success", text: `Created batch "${cleanName}".` });
    reload();
  }

  async function runAddQualification(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    if (!qualTeacherId || !qualSubjectId) {
      setNotice({ type: "error", text: "Select both an active teacher and an active subject." });
      return;
    }
    if (data.teacherSubjects.some((row) => row.teacher_id === qualTeacherId && row.subject_id === qualSubjectId)) {
      setNotice({ type: "error", text: "That teacher is already assigned to the selected subject." });
      return;
    }
    setBusy(true);
    setNotice(null);
    const res = await workspace.createSetupItem({
      kind: "teacherSubject",
      teacherId: qualTeacherId,
      subjectId: qualSubjectId,
    });
    setBusy(false);
    if (!res.ok) {
      setNotice({ type: "error", text: formatError(res.reason, res.error ?? ""), conflict: res.reason === "conflict" });
      return;
    }
    setQualTeacherId("");
    setQualSubjectId("");
    setIsAddQualModalOpen(false);
    setNotice({ type: "success", text: "Teacher subject qualification added." });
    reload();
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    setBusy(true);
    setNotice(null);
    let payload: Record<string, unknown>;
    let successText: string;

    if (confirmAction.kind === "archiveCatalog") {
      payload = { kind: confirmAction.catalogKind, id: confirmAction.id, version: "active", status: "inactive" };
      successText = `Archived ${confirmAction.catalogKind} "${confirmAction.name}".`;
    } else if (confirmAction.kind === "archiveBatch") {
      payload = { kind: "batch", id: confirmAction.batch.id, version: confirmAction.batch.updated_at, status: "archived" };
      successText = `Archived batch "${confirmAction.batch.name}".`;
    } else if (confirmAction.kind === "reassignBatch") {
      payload = { kind: "batch", id: confirmAction.batch.id, version: confirmAction.batch.updated_at, teacherId: confirmAction.nextTeacherId };
      successText = `Reassigned "${confirmAction.batch.name}" to ${confirmAction.nextTeacherName}.`;
    } else {
      payload = {
        kind: "teacherSubject",
        teacherId: confirmAction.teacherId,
        subjectId: confirmAction.subjectId,
        version: "present",
        status: "removed",
      };
      successText = `Removed ${confirmAction.subjectName} qualification from ${confirmAction.teacherName}.`;
    }

    const res = await workspace.updateSetupItem(payload);
    setBusy(false);
    setConfirmAction(null);
    if (!res.ok) {
      setNotice({ type: "error", text: formatError(res.reason, res.error ?? ""), conflict: res.reason === "conflict" });
      return;
    }
    setNotice({ type: "success", text: successText });
    reload();
  }

  const expandedBatch = expandedBatchId ? (data?.batches ?? []).find((b) => b.id === expandedBatchId) ?? null : null;
  const expandedEnrollments = expandedBatch
    ? (data?.enrollments ?? []).filter((e) => e.batch_id === expandedBatch.id)
    : [];

  return (
    <section aria-label="Academic Setup and Master Catalogs" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)", minWidth: 0 }}>
      <Card padding="md">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap", marginBottom: "4px" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}>
                Academic Setup &amp; Master Catalogs
              </h2>
              <Badge variant="accent" size="sm">Academy Admin Master Data</Badge>
            </div>
            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Configure master records for Grades, Boards, Subject catalogs, Faculty qualifications, and Physical Classroom Batches.
            </p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {setupTab === "batches" && (
              <Button type="button" size="sm" variant="primary" onClick={() => setIsAddBatchModalOpen(true)}>
                + Create New Batch
              </Button>
            )}
            {(setupTab === "class" || setupTab === "board" || setupTab === "subject") && (
              <Button type="button" size="sm" variant="primary" onClick={() => setIsAddCatalogModalOpen(true)}>
                + Add {setupTab === "class" ? "Class" : setupTab === "board" ? "Board" : "Subject"}
              </Button>
            )}
            {setupTab === "assignments" && (
              <Button type="button" size="sm" variant="primary" onClick={() => setIsAddQualModalOpen(true)}>
                + Assign Qualification
              </Button>
            )}
            {onNavigateTab && (
              <Button type="button" size="sm" variant="secondary" onClick={() => onNavigateTab("Students & Faculty Directory")}>
                Directory
              </Button>
            )}
            <Button type="button" size="sm" variant="secondary" disabled={loading || busy} onClick={reload}>
              <RefreshCw size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Academic setup sections"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--space-2)",
            marginTop: "var(--space-4)",
            borderTop: "1px solid var(--color-border)",
            paddingTop: "var(--space-3)",
          }}
        >
          {([
            ["batches", `Classroom Batches (${data?.batches.length ?? 0})`],
            ["class", `Classes (${data?.classes.length ?? 0})`],
            ["board", `Boards (${data?.boards.length ?? 0})`],
            ["subject", `Subjects Catalog (${data?.subjects.length ?? 0})`],
            ["assignments", `Faculty Allocations (${data?.teacherSubjects.length ?? 0})`],
          ] as [SetupTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={setupTab === key}
              onClick={() => switchTab(key)}
              className={`server-subtab-btn ${setupTab === key ? "is-active" : ""}`}
              style={{ flexShrink: 0, whiteSpace: "nowrap" }}
            >
              {label}
            </button>
          ))}
        </div>

        {notice && (
          <div
            role={notice.type === "error" ? "alert" : "status"}
            style={{
              marginTop: "var(--space-3)",
              padding: "10px 12px",
              borderRadius: "var(--radius-sm)",
              border: `1px solid ${notice.type === "error" ? "var(--color-danger-border)" : "var(--color-success-border)"}`,
              backgroundColor: notice.type === "error" ? "var(--brand-limestone-light)" : "var(--brand-sage-light)",
              color: notice.type === "error" ? "var(--color-danger)" : "var(--brand-ink)",
              fontSize: "var(--text-xs)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <span>{notice.text}</span>
            {notice.conflict && (
              <Button type="button" size="sm" variant="secondary" onClick={reload}>Reload Latest</Button>
            )}
          </div>
        )}
      </Card>

      {loading && (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading academic setup records...
          </p>
        </Card>
      )}

      {!loading && loadError && (
        <Card padding="lg">
          <div style={{ textAlign: "center", padding: "16px" }}>
            <AlertCircle size={28} style={{ color: "var(--color-danger)", margin: "0 auto 8px" }} aria-hidden="true" />
            <p role="alert" style={{ margin: "0 0 12px", color: "var(--color-danger)", fontSize: "var(--text-sm)", fontWeight: 600 }}>
              {loadError}
            </p>
            <Button type="button" size="sm" variant="secondary" onClick={reload}>Retry</Button>
          </div>
        </Card>
      )}

      <WorkspaceSectionTransition
        transitionKey={setupTab}
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}
      >
      {!loading && !loadError && data && setupTab === "batches" && (
        <>
          <Card padding="lg">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Batches ({filteredBatches.length})</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-neutral-dark)" }} />
                  <input type="search" aria-label="Search batches" placeholder="Search batch, subject, teacher..." value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }} style={{ ...selectStyle, paddingLeft: "30px", minWidth: "180px" }} />
                </div>
                <select aria-label="Filter batches by class" value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setPage(1); }} style={selectStyle}>
                  <option value="all">All Classes</option>
                  {data.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select aria-label="Filter batches by subject" value={subjectFilter} onChange={(e) => { setSubjectFilter(e.target.value); setPage(1); }} style={selectStyle}>
                  <option value="all">All Subjects</option>
                  {data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <select aria-label="Filter batches by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} style={selectStyle}>
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            {pagedBatches.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>No matching batches found.</p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Academic batches table" className="server-table-wrap">
                <table className="server-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <th style={thStyle}>Batch Name</th>
                      <th style={thStyle}>Subject &amp; Class</th>
                      <th style={thStyle}>Assigned Instructor</th>
                      <th style={thStyle}>Capacity</th>
                      <th style={thStyle}>Status</th>
                      <th style={{ ...thStyle, textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedBatches.map((batch) => {
                      const batchEnrollments = data.enrollments.filter((e) => e.batch_id === batch.id);
                      const activeEnrCount = batchEnrollments.filter((e) => e.status === "active").length;
                      const reassignOptions = data.teachers.filter(
                        (t) =>
                          t.id === batch.teacher_id ||
                          (t.status === "active" &&
                            data.teacherSubjects.some((ts) => ts.teacher_id === t.id && ts.subject_id === batch.subject_id))
                      );
                      return (
                        <tr key={batch.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={tdStyle}><strong>{batch.name}</strong></td>
                          <td style={tdStyle}>
                            <div style={{ fontWeight: 600 }}>{subjectMap.get(batch.subject_id)?.name ?? "-"}</div>
                            <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              {classMap.get(batch.class_id)?.name ?? "-"}{batch.board_id ? ` - ${boardMap.get(batch.board_id)?.name ?? "-"}` : ""}
                            </div>
                          </td>
                          <td style={tdStyle}>{teacherMap.get(batch.teacher_id)?.name ?? "-"}</td>
                          <td style={tdStyle}>
                            {activeEnrCount} / {batch.capacity} seats
                            {batchEnrollments.length > activeEnrCount ? ` (${batchEnrollments.length} total)` : ""}
                          </td>
                          <td style={tdStyle}>
                            <Badge variant={statusVariant(batch.status)} size="sm">{formatTitleStatus(batch.status ?? "unknown")}</Badge>
                          </td>
                          <td style={{ ...tdStyle, textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                              <Button
                                type="button"
                                size="sm"
                                variant={expandedBatchId === batch.id ? "primary" : "secondary"}
                                onClick={() => setExpandedBatchId(expandedBatchId === batch.id ? "" : batch.id)}
                              >
                                Students ({batchEnrollments.length})
                              </Button>
                              {batch.status !== "archived" && (
                                <>
                                  <select
                                    aria-label={`Reassign teacher for ${batch.name}`}
                                    style={{ ...selectStyle, maxWidth: "160px" }}
                                    value={batch.teacher_id}
                                    disabled={busy}
                                    onChange={(e) => {
                                      const nextId = e.target.value;
                                      if (!nextId || nextId === batch.teacher_id) return;
                                      setConfirmAction({
                                        kind: "reassignBatch",
                                        batch,
                                        nextTeacherId: nextId,
                                        nextTeacherName: teacherMap.get(nextId)?.name ?? "Selected teacher",
                                      });
                                    }}
                                  >
                                    {reassignOptions.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.name}{t.status === "inactive" ? " (inactive)" : ""}
                                      </option>
                                    ))}
                                  </select>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy}
                                    onClick={() => setConfirmAction({ kind: "archiveBatch", batch })}
                                  >
                                    Archive
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "var(--space-3)", fontSize: "var(--text-xs)" }}>
                <span>Page {safePage} of {totalPages}</span>
                <div style={{ display: "flex", gap: "6px" }}>
                  <Button type="button" size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft size={14} aria-hidden="true" /> Prev
                  </Button>
                  <Button type="button" size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                    Next <ChevronRight size={14} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {expandedBatch && (
            <Card padding="lg">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "var(--space-3)" }}>
                <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  Enrolled Students - {expandedBatch.name} ({expandedEnrollments.length})
                </h3>
                <Button type="button" size="sm" variant="secondary" onClick={() => setExpandedBatchId("")}>Close</Button>
              </div>
              {expandedEnrollments.length === 0 ? (
                <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                  No students enrolled in this batch yet. Manage student enrollments in Students &amp; Faculty Directory.
                </p>
              ) : (
                <div tabIndex={0} role="region" aria-label={`Students in ${expandedBatch.name}`} className="server-table-wrap">
                  <table className="server-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                        <th style={thStyle}>Student</th>
                        <th style={thStyle}>Admission No</th>
                        <th style={thStyle}>Account Status</th>
                        <th style={thStyle}>Enrollment Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expandedEnrollments.map((enr) => {
                        const student = studentMap.get(enr.student_id);
                        return (
                          <tr key={enr.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                            <td style={tdStyle}><strong>{student?.name ?? enr.student_id}</strong></td>
                            <td style={{ ...tdStyle, fontFamily: "var(--font-mono)" }}>{student?.admission_number ?? "-"}</td>
                            <td style={tdStyle}>
                              <Badge variant={statusVariant(student?.status)} size="sm">{formatTitleStatus(student?.status ?? "unknown")}</Badge>
                            </td>
                            <td style={tdStyle}>
                              <Badge variant={statusVariant(enr.status)} size="sm">{formatTitleStatus(enr.status)}</Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {!loading && !loadError && data && (setupTab === "class" || setupTab === "board" || setupTab === "subject") && (
        <>
          <Card padding="lg">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                {setupTab === "class" ? "Classes" : setupTab === "board" ? "Boards" : "Subjects"} ({filteredCatalog.length})
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-neutral-dark)" }} />
                  <input type="search" aria-label={`Search ${setupTab} records`} placeholder="Search name or code..." value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }} style={{ ...selectStyle, paddingLeft: "30px" }} />
                </div>
                <select aria-label={`Filter ${setupTab} by status`} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} style={selectStyle}>
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Archived</option>
                </select>
              </div>
            </div>

            {pagedCatalog.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                No matching {setupTab} records found.
              </p>
            ) : (
              <div tabIndex={0} role="region" aria-label={`Academic ${setupTab} catalog table`} className="server-table-wrap">
                <table className="server-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <th style={thStyle}>Name</th>
                      <th style={thStyle}>Code</th>
                      <th style={thStyle}>{setupTab === "subject" ? "Qualified Teachers" : "Linked Students"}</th>
                      <th style={thStyle}>Linked Batches</th>
                      <th style={thStyle}>Status</th>
                      <th style={{ ...thStyle, textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedCatalog.map((item) => {
                      const isActive = item.is_active !== false;
                      const linkedBatches = data.batches.filter((b) =>
                        setupTab === "class" ? b.class_id === item.id : setupTab === "board" ? b.board_id === item.id : b.subject_id === item.id
                      ).length;
                      const thirdCol =
                        setupTab === "subject"
                          ? data.teacherSubjects
                              .filter((ts) => ts.subject_id === item.id)
                              .map((ts) => teacherMap.get(ts.teacher_id)?.name)
                              .filter(Boolean)
                              .join(", ") || "None"
                          : String(
                              data.students.filter((s) => (setupTab === "class" ? s.class_id === item.id : s.board_id === item.id)).length
                            );
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={tdStyle}><strong>{item.name}</strong></td>
                          <td style={{ ...tdStyle, fontFamily: "var(--font-mono)" }}>{item.code ?? "-"}</td>
                          <td style={tdStyle}>{thirdCol}</td>
                          <td style={tdStyle}>{linkedBatches}</td>
                          <td style={tdStyle}>
                            <Badge variant={isActive ? "success" : "neutral"} size="sm">{isActive ? "Active" : "Archived"}</Badge>
                          </td>
                          <td style={{ ...tdStyle, textAlign: "right" }}>
                            {isActive ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => setConfirmAction({ kind: "archiveCatalog", catalogKind: setupTab, id: item.id, name: item.name })}
                              >
                                Archive
                              </Button>
                            ) : (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Read-only</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "var(--space-3)", fontSize: "var(--text-xs)" }}>
                <span>Page {safePage} of {totalPages}</span>
                <div style={{ display: "flex", gap: "6px" }}>
                  <Button type="button" size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft size={14} aria-hidden="true" /> Prev
                  </Button>
                  <Button type="button" size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                    Next <ChevronRight size={14} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      )}

      {!loading && !loadError && data && setupTab === "assignments" && (
        <>
          <Card padding="lg">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                Teacher-Subject Qualifications ({filteredQualifications.length})
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <div style={{ position: "relative" }}>
                  <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-neutral-dark)" }} />
                  <input type="search" aria-label="Search teacher assignments" placeholder="Search teacher or subject..." value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }} style={{ ...selectStyle, paddingLeft: "30px" }} />
                </div>
                <select aria-label="Filter by teacher" value={teacherFilter} onChange={(e) => { setTeacherFilter(e.target.value); setPage(1); }} style={selectStyle}>
                  <option value="all">All Teachers</option>
                  {data.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </div>

            {pagedQualifications.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                No matching teacher-subject assignments found.
              </p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Teacher subject qualifications table" className="server-table-wrap">
                <table className="server-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <th style={thStyle}>Teacher</th>
                      <th style={thStyle}>Subject</th>
                      <th style={thStyle}>Active/Upcoming Batches</th>
                      <th style={{ ...thStyle, textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedQualifications.map((row) => {
                      const teacherName = teacherMap.get(row.teacher_id)?.name ?? row.teacher_id;
                      const subjectName = subjectMap.get(row.subject_id)?.name ?? row.subject_id;
                      const batchCount = data.batches.filter(
                        (b) =>
                          b.teacher_id === row.teacher_id &&
                          b.subject_id === row.subject_id &&
                          (b.status === "active" || b.status === "upcoming")
                      ).length;
                      return (
                        <tr key={`${row.teacher_id}:${row.subject_id}`} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={tdStyle}><strong>{teacherName}</strong></td>
                          <td style={tdStyle}>{subjectName}</td>
                          <td style={tdStyle}>{batchCount}</td>
                          <td style={{ ...tdStyle, textAlign: "right" }}>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={busy || batchCount > 0}
                              title={batchCount > 0 ? "Reassign or archive active/upcoming batches first" : undefined}
                              onClick={() =>
                                setConfirmAction({
                                  kind: "removeQualification",
                                  teacherId: row.teacher_id,
                                  teacherName,
                                  subjectId: row.subject_id,
                                  subjectName,
                                })
                              }
                            >
                              Remove
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "var(--space-3)", fontSize: "var(--text-xs)" }}>
                <span>Page {safePage} of {totalPages}</span>
                <div style={{ display: "flex", gap: "6px" }}>
                  <Button type="button" size="sm" variant="secondary" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft size={14} aria-hidden="true" /> Prev
                  </Button>
                  <Button type="button" size="sm" variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                    Next <ChevronRight size={14} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card padding="lg">
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 var(--space-3)" }}>
              Teacher-to-Batch Assignments Summary ({data.batches.length})
            </h3>
            {data.batches.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>No batches configured yet.</p>
            ) : (
              <div tabIndex={0} role="region" aria-label="Teacher to batch assignments summary" className="server-table-wrap">
                <table className="server-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <th style={thStyle}>Teacher</th>
                      <th style={thStyle}>Batch</th>
                      <th style={thStyle}>Subject</th>
                      <th style={thStyle}>Class / Board</th>
                      <th style={thStyle}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.batches.map((b) => (
                      <tr key={b.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                        <td style={tdStyle}><strong>{teacherMap.get(b.teacher_id)?.name ?? "-"}</strong></td>
                        <td style={tdStyle}>{b.name}</td>
                        <td style={tdStyle}>{subjectMap.get(b.subject_id)?.name ?? "-"}</td>
                        <td style={tdStyle}>
                          {classMap.get(b.class_id)?.name ?? "-"} / {b.board_id ? boardMap.get(b.board_id)?.name ?? "-" : "Any"}
                        </td>
                        <td style={tdStyle}>
                          <Badge variant={statusVariant(b.status)} size="sm">{formatTitleStatus(b.status ?? "unknown")}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
      </WorkspaceSectionTransition>

      {isAddBatchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="setup-add-batch-title"
          style={overlayStyle}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setIsAddBatchModalOpen(false);
          }}
        >
          <Card padding="lg" style={{ maxWidth: "600px", width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 id="setup-add-batch-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Create Batch</h3>
              <button
                type="button"
                aria-label="Close modal"
                disabled={busy}
                onClick={() => setIsAddBatchModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", color: "var(--color-primary)" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Requires active class, board, subject, and a qualified active teacher. Date-specific timetable sessions are scheduled under Timetable &amp; Rooms and monthly fees are set per enrollment.
            </p>
            <form onSubmit={(e) => { void runCreateBatch(e); }} className="server-form-grid">
              <label className="server-label">
                Batch name
                <input className="server-field" style={fieldStyle} required minLength={2} maxLength={255} value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="e.g. Alpha X ICSE Maths" />
              </label>
              <label className="server-label">
                Class
                <select className="server-field" style={fieldStyle} required value={batchClassId} onChange={(e) => { setBatchClassId(e.target.value); setBatchBoardId(""); }}>
                  <option value="">Select class</option>
                  {activeClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="server-label">
                Board
                <select className="server-field" style={fieldStyle} required value={batchBoardId} onChange={(e) => setBatchBoardId(e.target.value)} disabled={!batchClassId}>
                  <option value="">Select board</option>
                  {activeBoards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label className="server-label">
                Subject
                <select className="server-field" style={fieldStyle} required value={batchSubjectId} onChange={(e) => { setBatchSubjectId(e.target.value); setBatchTeacherId(""); }}>
                  <option value="">Select subject</option>
                  {activeSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="server-label">
                Qualified teacher
                <select className="server-field" style={fieldStyle} required value={batchTeacherId} onChange={(e) => setBatchTeacherId(e.target.value)} disabled={!batchSubjectId}>
                  <option value="">Select qualified teacher</option>
                  {qualifiedBatchTeachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label className="server-label">
                Capacity (1-500)
                <input className="server-field" style={fieldStyle} type="number" min={1} max={500} required value={batchCapacity} onChange={(e) => setBatchCapacity(e.target.value)} />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", gridColumn: "1 / -1", marginTop: "var(--space-2)" }}>
                <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setIsAddBatchModalOpen(false)}>Cancel</Button>
                <Button type="submit" size="sm" variant="primary" disabled={busy}>Create Batch</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {isAddCatalogModalOpen && (setupTab === "class" || setupTab === "board" || setupTab === "subject") && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="setup-add-catalog-title"
          style={overlayStyle}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setIsAddCatalogModalOpen(false);
          }}
        >
          <Card padding="lg" style={{ maxWidth: "480px", width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 id="setup-add-catalog-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                Add {setupTab === "class" ? "Class" : setupTab === "board" ? "Board" : "Subject"}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                disabled={busy}
                onClick={() => setIsAddCatalogModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", color: "var(--color-primary)" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => { void runCreateCatalog(e); }} className="server-form-grid">
              <label className="server-label">
                Name
                <input className="server-field" style={fieldStyle} required minLength={2} maxLength={100} value={catalogName} onChange={(e) => setCatalogName(e.target.value)} />
              </label>
              <label className="server-label">
                Code
                <input className="server-field" style={fieldStyle} required minLength={2} maxLength={50} pattern="[A-Za-z0-9_-]{2,50}" value={catalogCode} onChange={(e) => setCatalogCode(e.target.value)} placeholder="e.g. CLS-10" />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", gridColumn: "1 / -1", marginTop: "var(--space-2)" }}>
                <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setIsAddCatalogModalOpen(false)}>Cancel</Button>
                <Button type="submit" size="sm" variant="primary" disabled={busy}>
                  Add {setupTab === "class" ? "Class" : setupTab === "board" ? "Board" : "Subject"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {isAddQualModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="setup-add-qual-title"
          style={overlayStyle}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setIsAddQualModalOpen(false);
          }}
        >
          <Card padding="lg" style={{ maxWidth: "520px", width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 id="setup-add-qual-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Assign Teacher to Subject</h3>
              <button
                type="button"
                aria-label="Close modal"
                disabled={busy}
                onClick={() => setIsAddQualModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", color: "var(--color-primary)" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Teachers must be provisioned in Account before qualifying them for subjects here. Removing a qualification is blocked if active or upcoming batches use it.
            </p>
            <form onSubmit={(e) => { void runAddQualification(e); }} className="server-form-grid">
              <label className="server-label">
                Teacher
                <select className="server-field" style={fieldStyle} required value={qualTeacherId} onChange={(e) => setQualTeacherId(e.target.value)}>
                  <option value="">Select active teacher</option>
                  {activeTeachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label className="server-label">
                Subject
                <select className="server-field" style={fieldStyle} required value={qualSubjectId} onChange={(e) => setQualSubjectId(e.target.value)}>
                  <option value="">Select active subject</option>
                  {activeSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", gridColumn: "1 / -1", marginTop: "var(--space-2)" }}>
                {onNavigateTab && (
                  <Button type="button" size="sm" variant="secondary" onClick={() => { setIsAddQualModalOpen(false); onNavigateTab("Account"); }}>
                    Provision Teacher
                  </Button>
                )}
                <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setIsAddQualModalOpen(false)}>Cancel</Button>
                <Button type="submit" size="sm" variant="primary" disabled={busy}>Assign Qualification</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {confirmAction && (
        <div role="dialog" aria-modal="true" aria-labelledby="setup-confirm-title" style={overlayStyle}>
          <Card padding="lg" style={{ maxWidth: "460px", width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 id="setup-confirm-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                {confirmAction.kind === "archiveCatalog"
                  ? `Archive ${confirmAction.catalogKind}`
                  : confirmAction.kind === "archiveBatch"
                    ? "Archive batch"
                    : confirmAction.kind === "reassignBatch"
                      ? "Reassign batch teacher"
                      : "Remove teacher qualification"}
              </h3>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", color: "var(--color-primary)" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4)", lineHeight: 1.5 }}>
              {confirmAction.kind === "archiveCatalog"
                ? `Archive "${confirmAction.name}"? Existing linked records stay intact, and reactivation is not available through /api/admin/setup.`
                : confirmAction.kind === "archiveBatch"
                  ? `Archive batch "${confirmAction.batch.name}"? Existing enrollments and history are preserved, and archived batches cannot be unarchived.`
                  : confirmAction.kind === "reassignBatch"
                    ? `Reassign batch "${confirmAction.batch.name}" to ${confirmAction.nextTeacherName}? This updates the teacher immediately with optimistic version checking.`
                    : `Remove ${confirmAction.subjectName} qualification from ${confirmAction.teacherName}?`}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmAction(null)}>Cancel</Button>
              <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => { void executeConfirmedAction(); }}>
                {busy ? "Saving..." : "Confirm"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}
