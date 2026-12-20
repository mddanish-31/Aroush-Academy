"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Edit,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { isValidFacultyEmail, isValidFacultyPhone } from "@/lib/facultyUtils";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type {
  WorkspaceAccountSummary,
  WorkspaceSetupData,
  WorkspaceSetupTeacher,
} from "@/lib/workspace";

export type ServerFacultyModalAction =
  | { kind: "add" }
  | { kind: "edit"; teacher: WorkspaceSetupTeacher }
  | { kind: "inspect"; teacher: WorkspaceSetupTeacher };

export type ServerFacultyConfirmAction =
  | { kind: "deactivateTeacher"; teacher: WorkspaceSetupTeacher }
  | { kind: "reactivateTeacher"; teacher: WorkspaceSetupTeacher }
  | { kind: "removeTeacher"; teacher: WorkspaceSetupTeacher };

export interface ServerProvisionBannerData {
  teacherName: string;
  email: string;
  code?: string;
  linked?: boolean;
}

export interface ServerFacultyModalsProps {
  data: WorkspaceSetupData;
  accounts: WorkspaceAccountSummary[];
  modalAction: ServerFacultyModalAction | null;
  confirmAction: ServerFacultyConfirmAction | null;
  onCloseModal: () => void;
  onOpenEdit: (teacher: WorkspaceSetupTeacher) => void;
  onOpenConfirm: (action: ServerFacultyConfirmAction) => void;
  onCloseConfirm: () => void;
  onNotice: (notice: { type: "success" | "error"; text: string; conflict?: boolean } | null) => void;
  onProvisionBanner: (banner: ServerProvisionBannerData | null) => void;
  onReload: () => void;
}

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

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--color-surface)",
  borderRadius: "var(--radius-lg)",
  maxWidth: "660px",
  width: "100%",
  maxHeight: "90vh",
  overflowY: "auto",
  padding: "var(--space-6)",
  boxShadow: "var(--shadow-lg)",
  border: "1px solid var(--color-border)",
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

const labelStyle: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: 600,
  display: "block",
  marginBottom: "4px",
  color: "var(--color-primary)",
};

function statusVariant(status?: string | null): "success" | "danger" | "warning" | "neutral" {
  if (status === "active" || status === "activated") return "success";
  if (status === "inactive" || status === "suspended") return "danger";
  if (status === "pending") return "warning";
  return "neutral";
}

export function ServerFacultyProvisionBanner({
  banner,
  onDismiss,
}: {
  banner: ServerProvisionBannerData | null;
  onDismiss: () => void;
}) {
  if (!banner) return null;
  return (
    <div
      role="status"
      style={{
        padding: "var(--space-3) var(--space-4)",
        borderRadius: "var(--radius-md)",
        backgroundColor: "var(--brand-sage-light)",
        border: "1px solid var(--color-success-border)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "var(--space-3)",
        flexWrap: "wrap",
        fontSize: "var(--text-xs)",
        color: "var(--color-primary)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <CheckCircle2 size={16} aria-hidden="true" />
        <span>
          <strong>{banner.teacherName}</strong> ({banner.email}){" "}
          {banner.code
            ? `provisioned. Share single-use activation code "${banner.code}" manually (valid 24 hours; shown once).`
            : banner.linked
              ? "linked to existing verified faculty user account."
              : "added to Faculty Directory."}
        </span>
      </div>
      <Button type="button" size="sm" variant="secondary" onClick={onDismiss}>
        Dismiss
      </Button>
    </div>
  );
}

function ServerAddFacultyDialog({
  data,
  onCloseModal,
  onNotice,
  onProvisionBanner,
  onReload,
}: Pick<ServerFacultyModalsProps, "data" | "onCloseModal" | "onNotice" | "onProvisionBanner" | "onReload">) {
  const workspace = useWorkspace();
  const capabilities = useWorkspaceCapabilities();
  const activeSubjects = useMemo(
    () => data.subjects.filter((s) => s.is_active !== false),
    [data.subjects],
  );

  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addBio, setAddBio] = useState("");
  const [addSubjectIds, setAddSubjectIds] = useState<string[]>([]);
  const [addError, setAddError] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !addBusy) onCloseModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addBusy, onCloseModal]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addBusy) return;
    const cleanName = addName.trim();
    const cleanEmail = addEmail.trim().toLowerCase();
    const cleanPhone = addPhone.trim();
    const cleanBio = addBio.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      setAddError("Faculty full name must be between 2 and 100 characters.");
      return;
    }
    if (!isValidFacultyEmail(cleanEmail)) {
      setAddError("Enter a valid official email address.");
      return;
    }
    if (data.teachers.some((t) => (t.email ?? "").trim().toLowerCase() === cleanEmail)) {
      setAddError(`A faculty record with email "${cleanEmail}" already exists.`);
      return;
    }
    if (!isValidFacultyPhone(cleanPhone)) {
      setAddError("Enter a valid 10-digit Indian phone number (e.g. +919830000000).");
      return;
    }
    if (cleanBio.length < 2) {
      setAddError("Enter the faculty specialization or academic bio.");
      return;
    }
    if (addSubjectIds.length === 0) {
      setAddError("Select at least one qualified subject.");
      return;
    }

    setAddBusy(true);
    setAddError("");
    const res = await workspace.provisionTeacher({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      bio: cleanBio,
      subjectIds: addSubjectIds,
    });
    setAddBusy(false);
    if (!res.ok) {
      setAddError(res.error || "Could not provision faculty profile.");
      return;
    }
    onProvisionBanner({
      teacherName: cleanName,
      email: cleanEmail,
      code: res.data.activationToken,
      linked: res.data.alreadyExisted,
    });
    onNotice({
      type: "success",
      text: res.data.alreadyExisted
        ? `Linked existing user account and created faculty profile for ${cleanName}.`
        : `Provisioned faculty profile for ${cleanName} and issued 24-hour activation token.`,
    });
    onCloseModal();
    onReload();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Faculty Member"
      onClick={(e) => {
        if (e.target === e.currentTarget && !addBusy) onCloseModal();
      }}
      style={overlayStyle}
    >
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)" }}>
          <div>
            <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
              Add New Faculty Member
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
              Provisions a teacher profile with a single-use 24-hour password activation token.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Add Faculty modal"
            onClick={onCloseModal}
            disabled={addBusy}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {!capabilities.supportsTeacherExtendedFields && (
          <div
            role="status"
            style={{
              marginBottom: "var(--space-3)",
              padding: "8px 10px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--brand-limestone-light)",
              border: "1px solid var(--color-border)",
              color: "var(--color-primary)",
              fontSize: "11px",
              display: "flex",
              gap: "6px",
              alignItems: "flex-start",
            }}
          >
            <Lock size={14} style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />
            <span>
              Qualification, experience, address, joining date, and profile photo storage require a schema update and are omitted in Server Mode. Specialization is saved in the bio field.
            </span>
          </div>
        )}

        {addError && (
          <div
            role="alert"
            style={{
              marginBottom: "var(--space-3)",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--brand-limestone-light)",
              border: "1px solid var(--color-danger-border)",
              color: "var(--color-danger)",
              fontSize: "var(--text-xs)",
              fontWeight: 600,
            }}
          >
            {addError}
          </div>
        )}

        <form onSubmit={handleAddSubmit} style={{ display: "grid", gap: "var(--space-3)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)" }}>
            <div>
              <label style={labelStyle} htmlFor="srv-add-teacher-name">Full Name *</label>
              <input
                id="srv-add-teacher-name"
                type="text"
                required
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="e.g. Dr. Meera Bose"
                style={fieldStyle}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="srv-add-teacher-email">Official Email *</label>
              <input
                id="srv-add-teacher-email"
                type="email"
                required
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="e.g. meera.bose@aroush.academy"
                style={fieldStyle}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="srv-add-teacher-phone">Phone Number *</label>
              <input
                id="srv-add-teacher-phone"
                type="tel"
                required
                value={addPhone}
                onChange={(e) => setAddPhone(e.target.value)}
                placeholder="+91 9830012345"
                style={fieldStyle}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="srv-add-teacher-bio">Specialization / Bio *</label>
              <input
                id="srv-add-teacher-bio"
                type="text"
                required
                value={addBio}
                onChange={(e) => setAddBio(e.target.value)}
                placeholder="e.g. ICSE & CBSE Physics (IX-XII)"
                style={fieldStyle}
              />
            </div>
          </div>

          <div>
            <span style={labelStyle}>Qualified Subjects *</span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", padding: "10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
              {activeSubjects.length === 0 ? (
                <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>No active subjects configured in Academic Setup.</span>
              ) : (
                activeSubjects.map((sub) => {
                  const checked = addSubjectIds.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "var(--text-xs)",
                        padding: "4px 8px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: checked ? "var(--brand-sage-light)" : "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setAddSubjectIds((prev) => [...prev, sub.id]);
                          else setAddSubjectIds((prev) => prev.filter((id) => id !== sub.id));
                        }}
                      />
                      <span>{sub.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
            <Button type="button" variant="secondary" size="sm" disabled={addBusy} onClick={onCloseModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={addBusy}>
              {addBusy ? "Provisioning..." : "Create Faculty Account"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ServerEditFacultyDialog({
  data,
  teacher,
  hasOpenConfirm,
  onCloseModal,
  onNotice,
  onReload,
}: {
  data: WorkspaceSetupData;
  teacher: WorkspaceSetupTeacher;
  hasOpenConfirm: boolean;
  onCloseModal: () => void;
  onNotice: ServerFacultyModalsProps["onNotice"];
  onReload: () => void;
}) {
  const workspace = useWorkspace();
  const activeSubjects = useMemo(
    () => data.subjects.filter((s) => s.is_active !== false),
    [data.subjects],
  );
  const classMap = useMemo(() => new Map(data.classes.map((c) => [c.id, c.name])), [data.classes]);
  const boardMap = useMemo(() => new Map(data.boards.map((b) => [b.id, b.name])), [data.boards]);
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s.name])), [data.subjects]);

  const savedSubjectIds = useMemo(
    () =>
      data.teacherSubjects
        .filter((ts) => ts.teacher_id === teacher.id)
        .map((ts) => ts.subject_id),
    [data.teacherSubjects, teacher.id],
  );

  const [editName, setEditName] = useState(teacher.name || "");
  const [editEmail, setEditEmail] = useState(teacher.email || "");
  const [editPhone, setEditPhone] = useState(teacher.phone || "");
  const [editBio, setEditBio] = useState(teacher.bio || "");
  const [editSubjectIds, setEditSubjectIds] = useState<string[]>(savedSubjectIds);
  const [confirmSubjectRemoval, setConfirmSubjectRemoval] = useState(false);
  const [editError, setEditError] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [assignBatchId, setAssignBatchId] = useState("");
  const [reassignTargets, setReassignTargets] = useState<Record<string, string>>({});
  const [pendingTransfer, setPendingTransfer] = useState<{
    batchId: string;
    targetTeacherId: string;
    summary: string;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !hasOpenConfirm && !editBusy) onCloseModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasOpenConfirm, editBusy, onCloseModal]);

  const removedSubjectImpacts = useMemo(() => {
    const nextSet = new Set(editSubjectIds);
    const removedIds = savedSubjectIds.filter((sid) => !nextSet.has(sid));
    if (removedIds.length === 0) return [];
    const removedSet = new Set(removedIds);
    return data.batches
      .filter((b) => b.teacher_id === teacher.id && b.status === "active" && removedSet.has(b.subject_id))
      .map((b) => ({
        batchId: b.id,
        batchName: b.name,
        subjectName: subjectMap.get(b.subject_id) ?? "Subject",
        activeStudentCount: data.enrollments.filter((e) => e.batch_id === b.id && e.status === "active").length,
      }));
  }, [editSubjectIds, savedSubjectIds, data.batches, data.enrollments, teacher.id, subjectMap]);

  const teacherBatches = useMemo(
    () => data.batches.filter((b) => b.teacher_id === teacher.id),
    [data.batches, teacher.id],
  );

  const assignableBatches = useMemo(() => {
    if ((teacher.status ?? "active") !== "active") return [];
    const savedSet = new Set(savedSubjectIds);
    return data.batches.filter(
      (b) => b.teacher_id !== teacher.id && b.status === "active" && savedSet.has(b.subject_id),
    );
  }, [data.batches, teacher.id, teacher.status, savedSubjectIds]);

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace.updateTeacherProfile || editBusy) return;
    const cleanName = editName.trim();
    const cleanEmail = editEmail.trim().toLowerCase();
    const cleanPhone = editPhone.trim();
    const cleanBio = editBio.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      setEditError("Faculty full name must be between 2 and 100 characters.");
      return;
    }
    if (!isValidFacultyEmail(cleanEmail)) {
      setEditError("Enter a valid official email address.");
      return;
    }
    if (cleanPhone && !isValidFacultyPhone(cleanPhone)) {
      setEditError("Enter a valid 10-digit Indian phone number.");
      return;
    }
    if (editSubjectIds.length === 0) {
      setEditError("Select at least one qualified subject.");
      return;
    }
    if (removedSubjectImpacts.length > 0 && !confirmSubjectRemoval) {
      setEditError("Confirm the active batch impact before removing qualified subjects.");
      return;
    }

    setEditBusy(true);
    setEditError("");
    const res = await workspace.updateTeacherProfile({
      teacherId: teacher.id,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone || undefined,
      bio: cleanBio || undefined,
      subjectIds: editSubjectIds,
      confirmSubjectRemoval: removedSubjectImpacts.length > 0 && confirmSubjectRemoval,
      version: teacher.updated_at,
    });
    setEditBusy(false);
    if (!res.ok) {
      setEditError(res.error || "Could not save faculty profile changes.");
      return;
    }
    onNotice({
      type: "success",
      text: `Updated faculty profile for ${cleanName}.`,
    });
    onCloseModal();
    onReload();
  };

  const executeBatchAssignment = async (batchId: string, targetTeacherId: string) => {
    if (editBusy) return;
    const batch = data.batches.find((b) => b.id === batchId);
    const targetTeacher = data.teachers.find((t) => t.id === targetTeacherId);
    if (!batch || !targetTeacher) return;
    if ((targetTeacher.status ?? "active") !== "active") {
      setEditError(`Cannot assign batch "${batch.name}" to inactive teacher ${targetTeacher.name}.`);
      return;
    }
    setEditBusy(true);
    setEditError("");
    const res = await workspace.updateSetupItem({
      kind: "batch",
      id: batch.id,
      version: batch.updated_at,
      teacherId: targetTeacher.id,
    });
    setEditBusy(false);
    setPendingTransfer(null);
    if (!res.ok) {
      setEditError(res.error || "Could not update batch teacher assignment.");
      return;
    }
    setAssignBatchId("");
    setEditNote(`Assigned "${batch.name}" to ${targetTeacher.name}. Existing student enrollments stay intact.`);
    onReload();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit Faculty: ${teacher.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !editBusy) onCloseModal();
      }}
      style={overlayStyle}
    >
      <div style={{ ...cardStyle, maxWidth: "720px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)" }}>
          <div>
            <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
              Edit Faculty Details &amp; Assignments
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
              {teacher.name} | Status: {teacher.status ?? "active"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Edit Faculty modal"
            onClick={onCloseModal}
            disabled={editBusy}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {editError && (
          <div
            role="alert"
            style={{
              marginBottom: "var(--space-3)",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--brand-limestone-light)",
              border: "1px solid var(--color-danger-border)",
              color: "var(--color-danger)",
              fontSize: "var(--text-xs)",
              fontWeight: 600,
            }}
          >
            {editError}
          </div>
        )}

        {editNote && (
          <div
            role="status"
            style={{
              marginBottom: "var(--space-3)",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--brand-sage-light)",
              border: "1px solid var(--color-success-border)",
              color: "var(--color-primary)",
              fontSize: "var(--text-xs)",
              fontWeight: 600,
            }}
          >
            {editNote}
          </div>
        )}

        <form onSubmit={handleEditSubmit} style={{ display: "grid", gap: "var(--space-3)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)" }}>
            <div>
              <label style={labelStyle} htmlFor="srv-edit-teacher-name">Full Name *</label>
              <input
                id="srv-edit-teacher-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                style={fieldStyle}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="srv-edit-teacher-email">Official Email *</label>
              <input
                id="srv-edit-teacher-email"
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                style={fieldStyle}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="srv-edit-teacher-phone">Phone Number</label>
              <input
                id="srv-edit-teacher-phone"
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="+91 9830012345"
                style={fieldStyle}
              />
            </div>
            <div>
              <label style={labelStyle} htmlFor="srv-edit-teacher-bio">Specialization / Bio</label>
              <input
                id="srv-edit-teacher-bio"
                type="text"
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                style={fieldStyle}
              />
            </div>
          </div>

          <div>
            <span style={labelStyle}>Qualified Subjects *</span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", padding: "10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
              {activeSubjects.map((sub) => {
                const checked = editSubjectIds.includes(sub.id);
                return (
                  <label
                    key={sub.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "var(--text-xs)",
                      padding: "4px 8px",
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: checked ? "var(--brand-sage-light)" : "var(--color-surface)",
                      border: "1px solid var(--color-border)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setEditSubjectIds((prev) => [...prev, sub.id]);
                        else setEditSubjectIds((prev) => prev.filter((id) => id !== sub.id));
                        setConfirmSubjectRemoval(false);
                      }}
                    />
                    <span>{sub.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {removedSubjectImpacts.length > 0 && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--brand-limestone-light)",
                border: "1px solid var(--color-danger-border)",
                fontSize: "var(--text-xs)",
                color: "var(--color-primary)",
                display: "grid",
                gap: "6px",
              }}
            >
              <div style={{ fontWeight: 700, color: "var(--color-danger)" }}>
                Active batch impact for removed subjects
              </div>
              {removedSubjectImpacts.map((imp) => (
                <div key={imp.batchId}>
                  Batch <strong>{imp.batchName}</strong> ({imp.subjectName}) currently serves{" "}
                  <strong>{imp.activeStudentCount}</strong> active student(s). Reassign batches below or confirm removal.
                </div>
              ))}
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={confirmSubjectRemoval}
                  onChange={(e) => setConfirmSubjectRemoval(e.target.checked)}
                />
                <span>I understand this updates subject qualifications without deleting existing batch records.</span>
              </label>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
            <Button type="button" variant="secondary" size="sm" disabled={editBusy} onClick={onCloseModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
              {editBusy ? "Saving..." : "Save Faculty Profile"}
            </Button>
          </div>
        </form>

        <div style={{ marginTop: "var(--space-5)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)", display: "grid", gap: "var(--space-3)" }}>
          <h4 style={{ margin: 0, fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)" }}>
            Assigned Batches ({teacherBatches.length})
          </h4>

          {teacherBatches.length === 0 ? (
            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
              No batches assigned to this teacher yet.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "8px" }}>
              {teacherBatches.map((batch) => {
                const activeCount = data.enrollments.filter((e) => e.batch_id === batch.id && e.status === "active").length;
                const eligibleTargets = data.teachers.filter(
                  (candidate) =>
                    candidate.id !== teacher.id &&
                    (candidate.status ?? "active") === "active" &&
                    data.teacherSubjects.some(
                      (ts) => ts.teacher_id === candidate.id && ts.subject_id === batch.subject_id,
                    ),
                );
                const selectedTarget = reassignTargets[batch.id] ?? "";
                const subLabel = subjectMap.get(batch.subject_id) ?? "Subject";
                const classLabel = classMap.get(batch.class_id) ?? "Class";
                const boardLabel = batch.board_id ? boardMap.get(batch.board_id) : undefined;
                return (
                  <div
                    key={batch.id}
                    style={{
                      padding: "10px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface-muted)",
                      display: "grid",
                      gap: "8px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
                      <div>
                        <strong style={{ fontSize: "var(--text-xs)" }}>{batch.name}</strong>
                        <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginLeft: "8px" }}>
                          {classLabel}{boardLabel ? ` / ${boardLabel}` : ""} - {subLabel} ({activeCount}/{batch.capacity} enrolled)
                        </span>
                      </div>
                      <Badge variant={statusVariant(batch.status)} size="sm">{batch.status ?? "active"}</Badge>
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                      <select
                        aria-label={`Reassign batch ${batch.name}`}
                        value={selectedTarget}
                        onChange={(e) =>
                          setReassignTargets((prev) => ({ ...prev, [batch.id]: e.target.value }))
                        }
                        style={{ ...fieldStyle, flex: "1 1 200px", width: "auto" }}
                      >
                        <option value="">Reassign to eligible active faculty...</option>
                        {eligibleTargets.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={!selectedTarget || editBusy}
                        onClick={() => {
                          const target = eligibleTargets.find((t) => t.id === selectedTarget);
                          if (!target) return;
                          if (activeCount > 0) {
                            setPendingTransfer({
                              batchId: batch.id,
                              targetTeacherId: selectedTarget,
                              summary: `Reassign "${batch.name}" (${activeCount} active enrolled students) to ${target.name}? Student batch enrollments remain preserved.`,
                            });
                          } else {
                            void executeBatchAssignment(batch.id, selectedTarget);
                          }
                        }}
                      >
                        Reassign Batch
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {pendingTransfer && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--brand-limestone-light)",
                border: "1px solid var(--color-danger-border)",
                fontSize: "var(--text-xs)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
              }}
            >
              <span>{pendingTransfer.summary}</span>
              <div style={{ display: "flex", gap: "6px" }}>
                <Button type="button" size="sm" variant="secondary" disabled={editBusy} onClick={() => setPendingTransfer(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={editBusy}
                  onClick={() => {
                    void executeBatchAssignment(pendingTransfer.batchId, pendingTransfer.targetTeacherId);
                  }}
                >
                  Confirm Transfer
                </Button>
              </div>
            </div>
          )}

          {(teacher.status ?? "active") === "active" && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              <select
                aria-label="Assign compatible batch to teacher"
                value={assignBatchId}
                onChange={(e) => setAssignBatchId(e.target.value)}
                style={{ ...fieldStyle, flex: "1 1 240px", width: "auto" }}
              >
                <option value="">Assign a saved qualified batch to {teacher.name}...</option>
                {assignableBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({subjectMap.get(b.subject_id) ?? "Subject"})
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!assignBatchId || editBusy}
                onClick={() => {
                  if (!assignBatchId) return;
                  void executeBatchAssignment(assignBatchId, teacher.id);
                }}
              >
                Assign Batch
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ServerConfirmFacultyDialog({
  data,
  confirmAction,
  onCloseConfirm,
  onCloseModal,
  onOpenEdit,
  onOpenConfirm,
  onNotice,
  onReload,
}: {
  data: WorkspaceSetupData;
  confirmAction: ServerFacultyConfirmAction;
  onCloseConfirm: () => void;
  onCloseModal: () => void;
  onOpenEdit: (teacher: WorkspaceSetupTeacher) => void;
  onOpenConfirm: (action: ServerFacultyConfirmAction) => void;
  onNotice: ServerFacultyModalsProps["onNotice"];
  onReload: () => void;
}) {
  const workspace = useWorkspace();
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmBusy) onCloseConfirm();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmBusy, onCloseConfirm]);

  const confirmDependencies = useMemo(() => {
    if (confirmAction.kind !== "removeTeacher") return null;
    const teacherBatches = data.batches.filter((b) => b.teacher_id === confirmAction.teacher.id);
    const batchIds = new Set(teacherBatches.map((b) => b.id));
    const enrollmentCount = data.enrollments.filter((e) => batchIds.has(e.batch_id)).length;
    return { teacherBatches, enrollmentCount };
  }, [confirmAction, data.batches, data.enrollments]);

  const handleConfirmSubmit = async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError("");

    if (confirmAction.kind === "deactivateTeacher" || confirmAction.kind === "reactivateTeacher") {
      if (!workspace.toggleTeacherStatus) {
        setConfirmBusy(false);
        return;
      }
      const nextStatus = confirmAction.kind === "deactivateTeacher" ? "inactive" : "active";
      const res = await workspace.toggleTeacherStatus({
        teacherId: confirmAction.teacher.id,
        nextStatus,
        version: confirmAction.teacher.updated_at,
      });
      setConfirmBusy(false);
      if (!res.ok) {
        setConfirmError(res.error || "Could not update faculty status.");
        return;
      }
      onNotice({
        type: "success",
        text:
          nextStatus === "inactive"
            ? `Deactivated ${confirmAction.teacher.name} and revoked active sessions. Historical records remain preserved.`
            : `Reactivated faculty profile for ${confirmAction.teacher.name}.`,
      });
      onCloseConfirm();
      onReload();
      return;
    }

    if (!workspace.deleteTeacherSafely) {
      setConfirmBusy(false);
      return;
    }
    const res = await workspace.deleteTeacherSafely({
      teacherId: confirmAction.teacher.id,
      version: confirmAction.teacher.updated_at,
    });
    setConfirmBusy(false);
    if (!res.ok) {
      setConfirmError(res.error || "Cannot remove teacher while dependent records exist.");
      return;
    }
    if (!res.data.deleted) {
      setConfirmError(
        (res.data.blockingReasons ?? []).join("; ") ||
          "Cannot remove teacher while dependent records exist.",
      );
      return;
    }
    onCloseModal();
    onCloseConfirm();
    onNotice({
      type: "success",
      text: `Permanently removed unused faculty profile for ${confirmAction.teacher.name}.`,
    });
    onReload();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !confirmBusy) onCloseConfirm();
      }}
      style={{ ...overlayStyle, zIndex: 130 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="srv-faculty-confirm-title"
    >
      <div style={{ ...cardStyle, maxWidth: "520px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
          {confirmAction.kind === "removeTeacher" && <ShieldAlert size={18} style={{ color: "var(--color-danger)" }} aria-hidden="true" />}
          <h3
            id="srv-faculty-confirm-title"
            style={{
              fontSize: "var(--text-lg)",
              fontWeight: 700,
              margin: 0,
              color: confirmAction.kind === "reactivateTeacher" ? "var(--color-primary)" : "var(--color-danger)",
            }}
          >
            {confirmAction.kind === "deactivateTeacher"
              ? "Deactivate Faculty Account"
              : confirmAction.kind === "reactivateTeacher"
                ? "Reactivate Faculty Account"
                : "Safe Permanent Faculty Removal"}
          </h3>
        </div>

        {confirmAction.kind === "deactivateTeacher" && (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4)", lineHeight: 1.5 }}>
            Deactivate <strong>{confirmAction.teacher.name}</strong>? Portal login is immediately disabled and active sessions are revoked while all batches, student enrollments, attendance, fees, timetable, and audit logs remain preserved.
          </p>
        )}

        {confirmAction.kind === "reactivateTeacher" && (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4)", lineHeight: 1.5 }}>
            Reactivate <strong>{confirmAction.teacher.name}</strong>? Already-activated accounts regain portal access immediately; unactivated accounts remain pending password setup.
          </p>
        )}

        {confirmAction.kind === "removeTeacher" && confirmDependencies && (
          <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4)", lineHeight: 1.5, display: "grid", gap: "8px" }}>
            {confirmDependencies.teacherBatches.length > 0 || confirmDependencies.enrollmentCount > 0 ? (
              <div style={{ padding: "10px 12px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-danger-border)", color: "var(--color-primary)" }}>
                <strong>Deletion Blocked in Directory View:</strong> {confirmDependencies.teacherBatches.length} batch(es) and {confirmDependencies.enrollmentCount} enrollment(s) reference this faculty member. Reassign batches or deactivate instead.
              </div>
            ) : (
              <p style={{ margin: 0 }}>
                The server will verify all batches, enrollments, attendance, timetable, assessments, study materials, and fee tables before removing <strong>{confirmAction.teacher.name}</strong>.
              </p>
            )}
          </div>
        )}

        {confirmError && (
          <div
            role="alert"
            style={{
              marginBottom: "var(--space-3)",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--brand-limestone-light)",
              border: "1px solid var(--color-danger-border)",
              color: "var(--color-danger)",
              fontSize: "var(--text-xs)",
              fontWeight: 600,
              display: "flex",
              gap: "6px",
              alignItems: "flex-start",
            }}
          >
            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden="true" />
            <span>{confirmError}</span>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", flexWrap: "wrap" }}>
          {confirmAction.kind === "removeTeacher" &&
            (confirmError || (confirmDependencies && confirmDependencies.teacherBatches.length > 0)) && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const target = confirmAction.teacher;
                    onCloseConfirm();
                    onOpenEdit(target);
                  }}
                >
                  Reassign Batches
                </Button>
                {(confirmAction.teacher.status ?? "active") === "active" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onOpenConfirm({ kind: "deactivateTeacher", teacher: confirmAction.teacher })}
                  >
                    Deactivate Instead
                  </Button>
                )}
              </>
            )}
          <Button size="sm" variant="secondary" disabled={confirmBusy} onClick={onCloseConfirm}>
            Cancel
          </Button>
          {!(
            confirmAction.kind === "removeTeacher" &&
            confirmDependencies &&
            (confirmDependencies.teacherBatches.length > 0 || confirmDependencies.enrollmentCount > 0)
          ) && (
            <Button
              size="sm"
              variant="primary"
              disabled={confirmBusy}
              style={{
                backgroundColor: confirmAction.kind === "reactivateTeacher" ? "var(--color-primary)" : "var(--color-danger)",
                borderColor: confirmAction.kind === "reactivateTeacher" ? "var(--color-primary)" : "var(--color-danger)",
                color: "var(--brand-white)",
              }}
              onClick={() => {
                void handleConfirmSubmit();
              }}
            >
              {confirmBusy
                ? "Processing..."
                : confirmAction.kind === "removeTeacher"
                  ? "Remove Permanently"
                  : "Confirm"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ServerFacultyModals({
  data,
  accounts,
  modalAction,
  confirmAction,
  onCloseModal,
  onOpenEdit,
  onOpenConfirm,
  onCloseConfirm,
  onNotice,
  onProvisionBanner,
  onReload,
}: ServerFacultyModalsProps) {
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s.name])), [data.subjects]);

  const liveEditTeacher = useMemo(() => {
    if (modalAction?.kind !== "edit") return null;
    return data.teachers.find((t) => t.id === modalAction.teacher.id) ?? modalAction.teacher;
  }, [modalAction, data.teachers]);

  const liveInspectTeacher = useMemo(() => {
    if (modalAction?.kind !== "inspect") return null;
    return data.teachers.find((t) => t.id === modalAction.teacher.id) ?? modalAction.teacher;
  }, [modalAction, data.teachers]);

  useEffect(() => {
    if (!liveInspectTeacher || confirmAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [liveInspectTeacher, confirmAction, onCloseModal]);

  const inspectMetrics = useMemo(() => {
    if (!liveInspectTeacher) return null;
    const qualifiedSubjects = data.teacherSubjects
      .filter((ts) => ts.teacher_id === liveInspectTeacher.id)
      .map((ts) => subjectMap.get(ts.subject_id))
      .filter((n): n is string => Boolean(n));
    const assignedBatches = data.batches.filter((b) => b.teacher_id === liveInspectTeacher.id);
    const assignedBatchIds = new Set(assignedBatches.map((b) => b.id));
    const activeStudents = data.enrollments.filter(
      (e) => e.status === "active" && assignedBatchIds.has(e.batch_id),
    ).length;
    const matchedAccount = accounts.find(
      (a) =>
        (liveInspectTeacher.user_id && a.id === liveInspectTeacher.user_id) ||
        (liveInspectTeacher.email && a.identifier.toLowerCase() === liveInspectTeacher.email.toLowerCase()),
    );
    const effectiveAccountStatus = liveInspectTeacher.account_status ?? matchedAccount?.status;
    const activationLabel =
      (liveInspectTeacher.status ?? "active") === "inactive"
        ? "Account Disabled"
        : effectiveAccountStatus === "active" || effectiveAccountStatus === "activated"
          ? "Activated"
          : effectiveAccountStatus === "pending" || effectiveAccountStatus === "inactive"
            ? "Activation Pending"
            : "Account Status Unknown";

    return {
      qualifiedSubjects,
      assignedBatches,
      activeStudents,
      activationLabel,
    };
  }, [liveInspectTeacher, data.teacherSubjects, data.batches, data.enrollments, subjectMap, accounts]);

  return (
    <>
      {modalAction?.kind === "add" && (
        <ServerAddFacultyDialog
          key="add"
          data={data}
          onCloseModal={onCloseModal}
          onNotice={onNotice}
          onProvisionBanner={onProvisionBanner}
          onReload={onReload}
        />
      )}

      {liveEditTeacher && (
        <ServerEditFacultyDialog
          key={`${liveEditTeacher.id}-${liveEditTeacher.updated_at ?? ""}`}
          data={data}
          teacher={liveEditTeacher}
          hasOpenConfirm={Boolean(confirmAction)}
          onCloseModal={onCloseModal}
          onNotice={onNotice}
          onReload={onReload}
        />
      )}

      {liveInspectTeacher && inspectMetrics && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Faculty Profile: ${liveInspectTeacher.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseModal();
          }}
          style={overlayStyle}
        >
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)", gap: "12px" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                    {liveInspectTeacher.name}
                  </h3>
                  <Badge variant={statusVariant(liveInspectTeacher.status)} size="sm">
                    {(liveInspectTeacher.status ?? "active") === "active" ? "Active Staff" : "Inactive"}
                  </Badge>
                  <Badge variant={inspectMetrics.activationLabel === "Activated" ? "success" : "warning"} size="sm">
                    {inspectMetrics.activationLabel}
                  </Badge>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  {liveInspectTeacher.bio || "Academic Faculty Member"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Inspect Profile modal"
                onClick={onCloseModal}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px", marginBottom: "var(--space-4)", fontSize: "var(--text-xs)" }}>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                  <Mail size={12} aria-hidden="true" /> Official Email
                </div>
                <strong style={{ wordBreak: "break-all" }}>{liveInspectTeacher.email || "Not recorded"}</strong>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                  <Phone size={12} aria-hidden="true" /> Phone Number
                </div>
                <strong>{liveInspectTeacher.phone || "Not recorded"}</strong>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                  <Users size={12} aria-hidden="true" /> Active Enrolled Students
                </div>
                <strong>{inspectMetrics.activeStudents} students across {inspectMetrics.assignedBatches.length} batches</strong>
              </div>
            </div>

            <div style={{ marginBottom: "var(--space-3)" }}>
              <span style={{ ...labelStyle, display: "flex", alignItems: "center", gap: "6px" }}>
                <BookOpen size={13} aria-hidden="true" /> Qualified Subjects ({inspectMetrics.qualifiedSubjects.length})
              </span>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {inspectMetrics.qualifiedSubjects.length > 0 ? (
                  inspectMetrics.qualifiedSubjects.map((sub) => (
                    <Badge key={sub} variant="accent" size="sm">{sub}</Badge>
                  ))
                ) : (
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                    No subjects qualified
                  </span>
                )}
              </div>
            </div>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <span style={labelStyle}>Assigned Batches ({inspectMetrics.assignedBatches.length})</span>
              {inspectMetrics.assignedBatches.length > 0 ? (
                <div style={{ display: "grid", gap: "6px" }}>
                  {inspectMetrics.assignedBatches.map((b) => {
                    const count = data.enrollments.filter((e) => e.batch_id === b.id && e.status === "active").length;
                    return (
                      <div key={b.id} style={{ padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                        <span><strong>{b.name}</strong> ({subjectMap.get(b.subject_id) ?? "Subject"})</span>
                        <span style={{ color: "var(--color-neutral-dark)" }}>{count}/{b.capacity} active seats</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                  No batches assigned
                </span>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <Button variant="primary" size="sm" onClick={() => onOpenEdit(liveInspectTeacher)}>
                  <Edit size={12} aria-hidden="true" /> Edit Details
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onOpenConfirm({
                      kind: (liveInspectTeacher.status ?? "active") === "active" ? "deactivateTeacher" : "reactivateTeacher",
                      teacher: liveInspectTeacher,
                    })
                  }
                >
                  {(liveInspectTeacher.status ?? "active") === "active" ? "Deactivate" : "Activate"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenConfirm({ kind: "removeTeacher", teacher: liveInspectTeacher })}
                >
                  <Trash2 size={12} aria-hidden="true" /> Remove
                </Button>
              </div>
              <Button variant="secondary" size="sm" onClick={onCloseModal}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <ServerConfirmFacultyDialog
          key={`${confirmAction.kind}-${confirmAction.teacher.id}`}
          data={data}
          confirmAction={confirmAction}
          onCloseConfirm={onCloseConfirm}
          onCloseModal={onCloseModal}
          onOpenEdit={onOpenEdit}
          onOpenConfirm={onOpenConfirm}
          onNotice={onNotice}
          onReload={onReload}
        />
      )}
    </>
  );
}