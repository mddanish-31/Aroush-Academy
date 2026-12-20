"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { BookOpen, Calendar, CheckCircle2, Edit, Mail, MapPin, Phone, ShieldAlert, Trash2, UserCheck, UserMinus, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SAMPLE_CLASSROOM_SESSIONS } from "@/data/classroomData";
import { SAMPLE_ASSESSMENTS, SAMPLE_ATTENDANCE, SAMPLE_AUDIT_LOGS, SAMPLE_MATERIALS, SAMPLE_TIMETABLE } from "@/data/dashboardModulesData";
import { SAMPLE_FEE_ADJUSTMENTS, SAMPLE_OBLIGATIONS, SAMPLE_PAYMENT_DESTINATIONS, SAMPLE_PAYMENT_SUBMISSIONS, SAMPLE_PAYMENTS, SAMPLE_TEACHERS } from "@/data/enrollmentFeeData";
import { SAMPLE_MOCK_EXAMS } from "@/data/mockExamData";
import type { AcademicSubject } from "@/data/academicMasterData";
import { recordUpdate } from "@/lib/auditService";
import { useAuth } from "@/lib/auth/AuthContext";
import { countBatchOccupiedSeats, reassignDemoBatchTeacher } from "@/lib/batchScheduleUtils";
import { DEMO_STORAGE_KEYS, useDemoStorage } from "@/lib/demoStorage";
import {
  computeTeacherDependencies,
  findRemovedSubjectsWithActiveBatches,
  isSafeAvatarUrl,
} from "@/lib/facultyUtils";
import { useWorkspace } from "@/lib/workspace";
import type {
  AssessmentRecord,
  AttendanceRecord,
  AuditLogEntry,
  BatchDefinition,
  ClassroomSession,
  FeeAdjustment,
  MockExam,
  MonthlyFeeObligation,
  PaymentDestination,
  PaymentSubmission,
  PaymentTransaction,
  StudyMaterialItem,
  SubjectEnrollment,
  TeacherProfile,
  TimetableSlot,
} from "@/types";

export type FacultyConfirmAction =
  | { kind: "deactivate"; teacher: TeacherProfile }
  | { kind: "reactivate"; teacher: TeacherProfile }
  | { kind: "remove"; teacher: TeacherProfile };

export interface DemoFacultyModalsProps {
  faculty: TeacherProfile[];
  setFaculty: React.Dispatch<React.SetStateAction<TeacherProfile[]>>;
  batches: BatchDefinition[];
  setBatches: React.Dispatch<React.SetStateAction<BatchDefinition[]>>;
  enrollments: SubjectEnrollment[];
  academicSubjects: AcademicSubject[];
  isAddOpen: boolean;
  onCloseAdd: () => void;
  editingTeacher: TeacherProfile | null;
  onCloseEdit: () => void;
  selectedTeacher: TeacherProfile | null;
  onCloseProfile: () => void;
  onOpenEdit: (teacher: TeacherProfile) => void;
  confirmAction: FacultyConfirmAction | null;
  onCloseConfirm: () => void;
  onOpenConfirm: (action: FacultyConfirmAction) => void;
  onActionAlert: (alert: { type: "success" | "info" | "warning"; message: string } | null) => void;
  onProvisionBanner: (banner: { teacherName: string; email: string; code?: string; linked?: boolean } | null) => void;
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  fontSize: "var(--text-xs)",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-primary)",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: 600,
  display: "block",
  marginBottom: "4px",
  color: "var(--color-primary)",
};

function handlePhotoUploadFile(
  file: File | undefined,
  setter: (val: string) => void,
  errSetter: (msg: string) => void,
) {
  if (!file) return;
  if (file.size > 350000) {
    errSetter("Profile photo file must be 350 KB or smaller.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const result = typeof reader.result === "string" ? reader.result : "";
    if (!isSafeAvatarUrl(result)) {
      errSetter("Unsupported image format. Use PNG, JPEG, or WebP.");
      return;
    }
    errSetter("");
    setter(result);
  };
  reader.readAsDataURL(file);
}

function DemoAddFacultyDialog({
  activeCatalogSubjects,
  onCloseAdd,
  onActionAlert,
  onProvisionBanner,
}: {
  activeCatalogSubjects: AcademicSubject[];
  onCloseAdd: () => void;
  onActionAlert: DemoFacultyModalsProps["onActionAlert"];
  onProvisionBanner: DemoFacultyModalsProps["onProvisionBanner"];
}) {
  const workspace = useWorkspace();
  const { refreshInvitations } = useAuth();

  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addSpecialization, setAddSpecialization] = useState("");
  const [addQualification, setAddQualification] = useState("");
  const [addExperience, setAddExperience] = useState("");
  const [addAddress, setAddAddress] = useState("");
  const [addJoiningDate, setAddJoiningDate] = useState("2026-10-12");
  const [addAvatarUrl, setAddAvatarUrl] = useState("");
  const [addSubjects, setAddSubjects] = useState<string[]>([]);
  const [addError, setAddError] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !addBusy) onCloseAdd();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addBusy, onCloseAdd]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addBusy) return;
    setAddBusy(true);
    setAddError("");
    const res = await workspace.provisionTeacher({
      name: addName,
      email: addEmail,
      phone: addPhone,
      specialization: addSpecialization,
      bio: addSpecialization,
      qualification: addQualification,
      experience: addExperience,
      address: addAddress,
      avatarUrl: addAvatarUrl,
      joiningDate: addJoiningDate,
      assignedSubjects: addSubjects,
    });
    setAddBusy(false);
    if (!res.ok) {
      setAddError(res.error || "Could not register faculty profile.");
      return;
    }
    refreshInvitations();
    onProvisionBanner({
      teacherName: addName.trim(),
      email: addEmail.trim().toLowerCase(),
      code: res.data.activationToken,
      linked: res.data.alreadyExisted,
    });
    onActionAlert({
      type: "success",
      message: res.data.alreadyExisted
        ? `Linked existing account and created faculty profile for ${addName.trim()}.`
        : `Registered faculty member ${addName.trim()} and issued activation invitation.`,
    });
    onCloseAdd();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Faculty Member"
      onClick={(e) => {
        if (e.target === e.currentTarget && !addBusy) onCloseAdd();
      }}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--color-overlay)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 115,
        padding: "var(--space-4)",
      }}
    >
      <div
        style={{
          backgroundColor: "var(--color-surface)",
          borderRadius: "var(--radius-xl)",
          maxWidth: "660px",
          width: "100%",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "var(--shadow-xl)",
          border: "1px solid var(--color-border)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "var(--space-4) var(--space-6)",
            borderBottom: "1px solid var(--color-border)",
            backgroundColor: "var(--color-surface-muted)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
              Add Faculty Member
            </h3>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Provisions a verified teacher profile and single-use account activation code.
            </span>
          </div>
          <button
            type="button"
            aria-label="Close add faculty modal"
            disabled={addBusy}
            onClick={onCloseAdd}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary)", padding: "4px" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => { void handleAddSubmit(e); }}
          style={{ padding: "var(--space-6)", overflowY: "auto", display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
        >
          {addError && (
            <div
              role="alert"
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                color: "var(--color-danger)",
                fontSize: "var(--text-xs)",
              }}
            >
              {addError}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)" }}>
            <div>
              <label style={labelStyle}>Full Name *</label>
              <input
                aria-label="Full Name *"
                type="text"
                required
                placeholder="e.g. Prof. S. Chatterjee"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Official Email *</label>
              <input
                aria-label="Official Email *"
                type="email"
                required
                placeholder="e.g. s.chatterjee@aroush.academy"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Phone Number *</label>
              <input
                aria-label="Phone Number *"
                type="tel"
                required
                placeholder="e.g. 9830011223"
                value={addPhone}
                onChange={(e) => setAddPhone(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Specialization *</label>
              <input
                aria-label="Specialization *"
                type="text"
                required
                placeholder="e.g. Organic Chemistry & Olympiad"
                value={addSpecialization}
                onChange={(e) => setAddSpecialization(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Qualification</label>
              <input
                aria-label="Qualification"
                type="text"
                placeholder="e.g. M.Sc. Mathematics (CU)"
                value={addQualification}
                onChange={(e) => setAddQualification(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Experience</label>
              <input
                aria-label="Experience"
                type="text"
                placeholder="e.g. 9 Years Teaching"
                value={addExperience}
                onChange={(e) => setAddExperience(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Joining Date</label>
              <input
                aria-label="Joining Date"
                type="date"
                value={addJoiningDate}
                onChange={(e) => setAddJoiningDate(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Address</label>
              <input
                aria-label="Address"
                type="text"
                placeholder="e.g. Park Circus, Kolkata"
                value={addAddress}
                onChange={(e) => setAddAddress(e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "var(--space-3)", alignItems: "end" }}>
            <div>
              <label style={labelStyle}>Profile Photo URL or Upload</label>
              <input
                aria-label="Profile Photo URL"
                type="text"
                placeholder="https://... or /images/..."
                value={addAvatarUrl}
                onChange={(e) => setAddAvatarUrl(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Upload Image</label>
              <input
                aria-label="Upload Faculty Profile Photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handlePhotoUploadFile(e.target.files?.[0], setAddAvatarUrl, setAddError)}
                style={{ fontSize: "11px" }}
              />
            </div>
          </div>

          <div>
            <span style={labelStyle}>Assigned Subjects *</span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", padding: "10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
              {activeCatalogSubjects.map((sub) => {
                const checked = addSubjects.includes(sub.name);
                return (
                  <label key={sub.id} style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", padding: "4px 8px", borderRadius: "var(--radius-sm)", backgroundColor: checked ? "var(--brand-sage-light)" : "var(--color-surface)", border: "1px solid var(--color-border)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setAddSubjects((prev) => [...prev, sub.name]);
                        else setAddSubjects((prev) => prev.filter((name) => name !== sub.name));
                      }}
                    />
                    <span>{sub.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
            <Button type="button" variant="secondary" size="sm" disabled={addBusy} onClick={onCloseAdd}>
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

function DemoEditFacultyDialog({
  teacher,
  faculty,
  setFaculty,
  batches,
  setBatches,
  timetableSlots,
  setTimetableSlots,
  enrollments,
  activeCatalogSubjects,
  hasOpenConfirm,
  onCloseEdit,
  onActionAlert,
}: {
  teacher: TeacherProfile;
  faculty: TeacherProfile[];
  setFaculty: DemoFacultyModalsProps["setFaculty"];
  batches: BatchDefinition[];
  setBatches: DemoFacultyModalsProps["setBatches"];
  timetableSlots: TimetableSlot[];
  setTimetableSlots: React.Dispatch<React.SetStateAction<TimetableSlot[]>>;
  enrollments: SubjectEnrollment[];
  activeCatalogSubjects: AcademicSubject[];
  hasOpenConfirm: boolean;
  onCloseEdit: () => void;
  onActionAlert: DemoFacultyModalsProps["onActionAlert"];
}) {
  const workspace = useWorkspace();
  const { refreshInvitations } = useAuth();

  const [editName, setEditName] = useState(teacher.name || "");
  const [editEmail, setEditEmail] = useState(teacher.email || "");
  const [editPhone, setEditPhone] = useState(teacher.phone || "");
  const [editSpecialization, setEditSpecialization] = useState(teacher.specialization || teacher.bio || "");
  const [editQualification, setEditQualification] = useState(teacher.qualification || "");
  const [editExperience, setEditExperience] = useState(teacher.experience || "");
  const [editAddress, setEditAddress] = useState(teacher.address || "");
  const [editJoiningDate, setEditJoiningDate] = useState(teacher.joiningDate || "");
  const [editAvatarUrl, setEditAvatarUrl] = useState(teacher.avatarUrl || "");
  const [editSubjects, setEditSubjects] = useState<string[]>(teacher.assignedSubjects ? [...teacher.assignedSubjects] : []);
  const [confirmSubjectRemoval, setConfirmSubjectRemoval] = useState(false);
  const [editError, setEditError] = useState("");
  const [editNotice, setEditNotice] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [assignBatchId, setAssignBatchId] = useState("");
  const [reassignTargets, setReassignTargets] = useState<Record<string, string>>({});
  const [pendingTransferConfirm, setPendingTransferConfirm] = useState<{
    batchId: string;
    targetTeacherId: string;
    summary: string;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !hasOpenConfirm && !editBusy) onCloseEdit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasOpenConfirm, editBusy, onCloseEdit]);

  const removedSubjectImpacts = useMemo(() => {
    return findRemovedSubjectsWithActiveBatches({
      previousSubjects: teacher.assignedSubjects || [],
      nextSubjects: editSubjects,
      teacherId: teacher.id,
      batches,
      enrollments,
    });
  }, [teacher.assignedSubjects, teacher.id, editSubjects, batches, enrollments]);

  const teacherAssignedBatchesForEdit = useMemo(
    () => batches.filter((b) => b.teacherId === teacher.id),
    [batches, teacher.id],
  );

  const assignableBatchesForEdit = useMemo(() => {
    if ((teacher.status || "active") === "inactive") return [];
    return batches.filter((b) => {
      if (b.teacherId === teacher.id) return false;
      if (b.status !== "active") return false;
      return editSubjects.some(
        (sub) =>
          b.subject.toLowerCase().includes(sub.toLowerCase()) ||
          sub.toLowerCase().includes(b.subject.toLowerCase()),
      );
    });
  }, [batches, teacher.id, teacher.status, editSubjects]);

  const executeBatchReassignment = (batchId: string, targetTeacherId: string) => {
    const res = reassignDemoBatchTeacher({
      batchId,
      targetTeacherId,
      batches,
      faculty,
      timetableSlots,
    });
    if (!res.ok) {
      setPendingTransferConfirm(null);
      setEditError(res.error);
      return;
    }
    setBatches(res.batches);
    setFaculty(res.faculty);
    if (res.transferredCount > 0) {
      setTimetableSlots(res.timetableSlots);
    }
    recordUpdate({
      action: "Reassign Batch Faculty",
      type: "enrollment",
      target: `${res.batch.name} (${res.batch.subject})`,
      details: `Reassigned batch ${res.batch.name} from ${res.previousTeacher?.name || res.batch.teacherName} to ${res.targetTeacher.name}. Preserved enrollments and transferred ${res.transferredCount} active timetable session${res.transferredCount === 1 ? "" : "s"}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "batch",
      entityId: res.batch.id,
      outcome: "SUCCESS",
      changedFields: res.transferredCount > 0 ? ["teacherId", "teacherName", "timetable"] : ["teacherId", "teacherName"],
      diff: [
        {
          fieldName: "teacherId",
          before: res.previousTeacher?.name || res.batch.teacherName,
          after: res.targetTeacher.name,
        },
      ],
      sourcePortal: "academy-admin",
    });
    setPendingTransferConfirm(null);
    setAssignBatchId("");
    setEditNotice(
      `Assigned batch "${res.batch.name}" to ${res.targetTeacher.name}. Existing student enrollments remain preserved${res.transferredCount > 0 ? ` and ${res.transferredCount} timetable session${res.transferredCount === 1 ? "" : "s"} transferred` : ""}.`,
    );
  };

  const handleRequestBatchReassign = (batch: BatchDefinition, targetTeacherId: string) => {
    setEditError("");
    const res = reassignDemoBatchTeacher({
      batchId: batch.id,
      targetTeacherId,
      batches,
      faculty,
      timetableSlots,
    });
    if (!res.ok) {
      setPendingTransferConfirm(null);
      setEditError(res.error);
      return;
    }
    const targetTeacher = res.targetTeacher;
    const activeEnrCount = enrollments.filter(
      (e) =>
        e.status === "active" &&
        ((e.batchId && e.batchId === batch.id) ||
          (!e.batchId && e.batchName.trim().toLowerCase() === batch.name.trim().toLowerCase())),
    ).length;
    if (activeEnrCount > 0 || (batch.teacherId && batch.teacherId !== targetTeacherId)) {
      setPendingTransferConfirm({
        batchId: batch.id,
        targetTeacherId,
        summary: `Reassign "${batch.name}" (${batch.classGrade} - ${batch.subject}) from ${batch.teacherName} to ${targetTeacher.name}? ${activeEnrCount} active enrolled student${activeEnrCount === 1 ? "" : "s"} will remain intact.`,
      });
      return;
    }
    executeBatchReassignment(batch.id, targetTeacherId);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editBusy || !workspace.updateTeacherProfile) return;
    setEditBusy(true);
    setEditError("");
    const res = await workspace.updateTeacherProfile({
      teacherId: teacher.id,
      name: editName,
      email: editEmail,
      phone: editPhone,
      specialization: editSpecialization,
      bio: editSpecialization,
      qualification: editQualification,
      experience: editExperience,
      address: editAddress,
      avatarUrl: editAvatarUrl,
      joiningDate: editJoiningDate,
      assignedSubjects: editSubjects,
      confirmSubjectRemoval: removedSubjectImpacts.length > 0 ? confirmSubjectRemoval : true,
    });
    setEditBusy(false);
    if (!res.ok) {
      setEditError(res.error || "Could not update faculty details.");
      return;
    }
    refreshInvitations();
    onActionAlert({
      type: "success",
      message: `Updated faculty profile for ${editName.trim()} (${teacher.id.toUpperCase()}).`,
    });
    onCloseEdit();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit Faculty: ${teacher.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !editBusy) onCloseEdit();
      }}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--color-overlay)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 115,
        padding: "var(--space-4)",
      }}
    >
      <div
        style={{
          backgroundColor: "var(--color-surface)",
          borderRadius: "var(--radius-xl)",
          maxWidth: "740px",
          width: "100%",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "var(--shadow-xl)",
          border: "1px solid var(--color-border)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "var(--space-4) var(--space-6)",
            borderBottom: "1px solid var(--color-border)",
            backgroundColor: "var(--color-surface-muted)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
              Edit Faculty Details - {teacher.id.toUpperCase()}
            </h3>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Preserves Faculty ID, User ID, student enrollments, fees, attendance, and audit trail.
            </span>
          </div>
          <button
            type="button"
            aria-label="Close edit faculty dialog"
            disabled={editBusy}
            onClick={onCloseEdit}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary)", padding: "4px" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => { void handleEditSubmit(e); }}
          style={{ padding: "var(--space-6)", overflowY: "auto", display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
        >
          {editError && (
            <div role="alert" style={{ padding: "8px 12px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
              {editError}
            </div>
          )}
          {editNotice && (
            <div role="status" style={{ padding: "8px 12px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-success-bg)", border: "1px solid var(--color-success-border)", color: "var(--color-positive)", fontSize: "var(--text-xs)" }}>
              {editNotice}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)" }}>
            <div>
              <label style={labelStyle}>Full Name *</label>
              <input aria-label="Edit Faculty Full Name *" type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Official Email *</label>
              <input aria-label="Edit Faculty Official Email *" type="email" required value={editEmail} onChange={(e) => setEditEmail(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Phone Number</label>
              <input aria-label="Edit Faculty Phone Number" type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Specialization</label>
              <input aria-label="Edit Faculty Specialization" type="text" value={editSpecialization} onChange={(e) => setEditSpecialization(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Qualification</label>
              <input aria-label="Edit Faculty Qualification" type="text" value={editQualification} onChange={(e) => setEditQualification(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Experience</label>
              <input aria-label="Edit Faculty Experience" type="text" value={editExperience} onChange={(e) => setEditExperience(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Joining Date</label>
              <input aria-label="Edit Faculty Joining Date" type="date" value={editJoiningDate} onChange={(e) => setEditJoiningDate(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Address</label>
              <input aria-label="Edit Faculty Address" type="text" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} style={inputStyle} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "var(--space-3)", alignItems: "end" }}>
            <div>
              <label style={labelStyle}>Profile Photo URL</label>
              <input
                aria-label="Edit Faculty Photo URL"
                type="text"
                placeholder="https://... or /images/..."
                value={editAvatarUrl}
                onChange={(e) => setEditAvatarUrl(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Upload Photo</label>
              <input
                aria-label="Upload Updated Faculty Photo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handlePhotoUploadFile(e.target.files?.[0], setEditAvatarUrl, setEditError)}
                style={{ fontSize: "11px" }}
              />
            </div>
          </div>

          <div>
            <span style={labelStyle}>Assigned Subjects</span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", padding: "10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
              {activeCatalogSubjects.map((sub) => {
                const checked = editSubjects.includes(sub.name);
                return (
                  <label key={sub.id} style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", padding: "4px 8px", borderRadius: "var(--radius-sm)", backgroundColor: checked ? "var(--brand-sage-light)" : "var(--color-surface)", border: "1px solid var(--color-border)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setConfirmSubjectRemoval(false);
                        if (e.target.checked) setEditSubjects((prev) => [...prev, sub.name]);
                        else setEditSubjects((prev) => prev.filter((name) => name !== sub.name));
                      }}
                    />
                    <span>{sub.name}</span>
                  </label>
                );
              })}
            </div>
            {removedSubjectImpacts.length > 0 && (
              <div role="alert" style={{ marginTop: "var(--space-2)", padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-danger-border)", fontSize: "11px", color: "var(--color-danger)" }}>
                <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                  Subject Removal Impact Detected:
                </div>
                <ul style={{ margin: "0 0 6px 16px", padding: 0 }}>
                  {removedSubjectImpacts.map((imp) => (
                    <li key={imp.batchId}>
                      {imp.batchName} ({imp.subject}) - {imp.activeStudentCount} active student{imp.activeStudentCount === 1 ? "" : "s"}
                    </li>
                  ))}
                </ul>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 600, cursor: "pointer", color: "var(--color-primary)" }}>
                  <input
                    type="checkbox"
                    checked={confirmSubjectRemoval}
                    onChange={(e) => setConfirmSubjectRemoval(e.target.checked)}
                  />
                  Confirm subject removal while keeping assigned batches intact for manual reassignment
                </label>
              </div>
            )}
          </div>

          <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
            <span style={labelStyle}>
              Faculty Batch Assignments &amp; Reassignment ({teacherAssignedBatchesForEdit.length} assigned)
            </span>
            {teacherAssignedBatchesForEdit.length === 0 ? (
              <p style={{ margin: "0 0 var(--space-2)", fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                No batches currently assigned to {teacher.name}.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "var(--space-3)" }}>
                {teacherAssignedBatchesForEdit.map((b) => {
                  const occupied = countBatchOccupiedSeats(b, enrollments);
                  const eligibleRecipients = faculty.filter(
                    (t) =>
                      t.id !== teacher.id &&
                      (t.status || "active") === "active" &&
                      t.assignedSubjects.some(
                        (sub) =>
                          b.subject.toLowerCase().includes(sub.toLowerCase()) ||
                          sub.toLowerCase().includes(b.subject.toLowerCase()),
                      ),
                  );
                  const chosenTarget = reassignTargets[b.id] || "";
                  return (
                    <div key={b.id} style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr auto", gap: "8px", alignItems: "center", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)", fontSize: "11px" }}>
                      <div>
                        <strong style={{ color: "var(--color-primary)" }}>{b.name}</strong>
                        <div style={{ color: "var(--color-neutral-dark)" }}>
                          {b.subject} | {b.classGrade} | {occupied}/{b.capacity} seats
                        </div>
                      </div>
                      <select
                        aria-label={`Reassign batch ${b.name} to`}
                        value={chosenTarget}
                        onChange={(e) =>
                          setReassignTargets((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        style={inputStyle}
                      >
                        <option value="">Keep with {teacher.name}</option>
                        {eligibleRecipients.map((t) => (
                          <option key={t.id} value={t.id}>
                            Reassign to {t.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={!chosenTarget}
                        onClick={() => handleRequestBatchReassign(b, chosenTarget)}
                      >
                        Reassign
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <select
                aria-label="Assign compatible batch to teacher"
                value={assignBatchId}
                disabled={(teacher.status || "active") === "inactive"}
                onChange={(e) => setAssignBatchId(e.target.value)}
                style={{ ...inputStyle, flex: "1 1 240px" }}
              >
                <option value="">
                  {(teacher.status || "active") === "inactive"
                    ? "Reactivate faculty to assign new batches"
                    : "Select compatible batch to assign..."}
                </option>
                {assignableBatchesForEdit.map((b) => {
                  const occupied = countBatchOccupiedSeats(b, enrollments);
                  return (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.subject}, {b.classGrade}, currently {b.teacherName}, {occupied}/{b.capacity} seats)
                    </option>
                  );
                })}
              </select>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!assignBatchId || (teacher.status || "active") === "inactive"}
                onClick={() => {
                  const batch = batches.find((b) => b.id === assignBatchId);
                  if (batch) handleRequestBatchReassign(batch, teacher.id);
                }}
              >
                Assign Batch
              </Button>
            </div>

            {pendingTransferConfirm && (
              <div role="status" style={{ marginTop: "var(--space-2)", padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-border)", fontSize: "11px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <span style={{ color: "var(--color-primary)", fontWeight: 600 }}>
                  {pendingTransferConfirm.summary}
                </span>
                <div style={{ display: "flex", gap: "6px" }}>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setPendingTransferConfirm(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      executeBatchReassignment(
                        pendingTransferConfirm.batchId,
                        pendingTransferConfirm.targetTeacherId,
                      )
                    }
                  >
                    Confirm Transfer
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
            <Button type="button" variant="secondary" size="sm" disabled={editBusy} onClick={onCloseEdit}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
              {editBusy ? "Saving..." : "Save Faculty Changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DemoConfirmFacultyDialog({
  confirmAction,
  batches,
  enrollments,
  selectedTeacherId,
  onCloseConfirm,
  onCloseProfile,
  onOpenEdit,
  onOpenConfirm,
  onActionAlert,
}: {
  confirmAction: FacultyConfirmAction;
  batches: BatchDefinition[];
  enrollments: SubjectEnrollment[];
  selectedTeacherId?: string;
  onCloseConfirm: () => void;
  onCloseProfile: () => void;
  onOpenEdit: (teacher: TeacherProfile) => void;
  onOpenConfirm: (action: FacultyConfirmAction) => void;
  onActionAlert: DemoFacultyModalsProps["onActionAlert"];
}) {
  const workspace = useWorkspace();
  const { refreshInvitations } = useAuth();

  const [attendanceRecords] = useDemoStorage<AttendanceRecord[]>(DEMO_STORAGE_KEYS.ATTENDANCE, SAMPLE_ATTENDANCE);
  const [timetableSlots] = useDemoStorage<TimetableSlot[]>(DEMO_STORAGE_KEYS.TIMETABLE, SAMPLE_TIMETABLE);
  const [assessments] = useDemoStorage<AssessmentRecord[]>(DEMO_STORAGE_KEYS.ASSESSMENTS, SAMPLE_ASSESSMENTS);
  const [mockExams] = useDemoStorage<MockExam[]>(DEMO_STORAGE_KEYS.MOCK_EXAMS, SAMPLE_MOCK_EXAMS);
  const [studyMaterials] = useDemoStorage<StudyMaterialItem[]>(DEMO_STORAGE_KEYS.STUDY_MATERIALS, SAMPLE_MATERIALS);
  const [classroomSessions] = useDemoStorage<ClassroomSession[]>(DEMO_STORAGE_KEYS.CLASSROOM_SESSIONS, SAMPLE_CLASSROOM_SESSIONS);
  const [obligations] = useDemoStorage<MonthlyFeeObligation[]>(DEMO_STORAGE_KEYS.OBLIGATIONS, SAMPLE_OBLIGATIONS);
  const [payments] = useDemoStorage<PaymentTransaction[]>(DEMO_STORAGE_KEYS.PAYMENTS, SAMPLE_PAYMENTS);
  const [feeAdjustments] = useDemoStorage<FeeAdjustment[]>(DEMO_STORAGE_KEYS.FEE_ADJUSTMENTS, SAMPLE_FEE_ADJUSTMENTS);
  const [paymentDestinations] = useDemoStorage<PaymentDestination[]>(DEMO_STORAGE_KEYS.PAYMENT_DESTINATIONS, SAMPLE_PAYMENT_DESTINATIONS);
  const [paymentSubmissions] = useDemoStorage<PaymentSubmission[]>(DEMO_STORAGE_KEYS.PAYMENT_SUBMISSIONS, SAMPLE_PAYMENT_SUBMISSIONS);
  const [auditLogs] = useDemoStorage<AuditLogEntry[]>(DEMO_STORAGE_KEYS.AUDIT_LOGS, SAMPLE_AUDIT_LOGS);

  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmBusy) onCloseConfirm();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmBusy, onCloseConfirm]);

  const dependencyReport = useMemo(() => {
    if (confirmAction.kind !== "remove") return null;
    return computeTeacherDependencies({
      teacher: confirmAction.teacher,
      batches,
      enrollments,
      attendance: attendanceRecords,
      timetable: timetableSlots,
      assessments,
      mockExams,
      materials: studyMaterials,
      classroomSessions,
      obligations,
      payments,
      adjustments: feeAdjustments,
      destinations: paymentDestinations,
      submissions: paymentSubmissions,
      auditLogs,
    });
  }, [
    confirmAction,
    batches,
    enrollments,
    attendanceRecords,
    timetableSlots,
    assessments,
    mockExams,
    studyMaterials,
    classroomSessions,
    obligations,
    payments,
    feeAdjustments,
    paymentDestinations,
    paymentSubmissions,
    auditLogs,
  ]);

  const handleExecuteConfirm = async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError("");

    if (confirmAction.kind === "deactivate" || confirmAction.kind === "reactivate") {
      if (!workspace.toggleTeacherStatus) {
        setConfirmBusy(false);
        return;
      }
      const nextStatus = confirmAction.kind === "deactivate" ? "inactive" : "active";
      const res = await workspace.toggleTeacherStatus({
        teacherId: confirmAction.teacher.id,
        nextStatus,
      });
      setConfirmBusy(false);
      if (!res.ok) {
        setConfirmError(res.error || "Could not update faculty status.");
        return;
      }
      onActionAlert({
        type: "success",
        message:
          nextStatus === "inactive"
            ? `${confirmAction.teacher.name} deactivated. Portal login disabled while all historical records remain preserved.`
            : `${confirmAction.teacher.name} reactivated. Permitted portal access restored.`,
      });
      onCloseConfirm();
      return;
    }

    if (!workspace.deleteTeacherSafely) {
      setConfirmBusy(false);
      return;
    }
    const res = await workspace.deleteTeacherSafely({
      teacherId: confirmAction.teacher.id,
    });
    setConfirmBusy(false);
    if (!res.ok) {
      setConfirmError(res.error || "Hard deletion blocked due to active or historical dependencies.");
      return;
    }
    refreshInvitations();
    if (selectedTeacherId === confirmAction.teacher.id) {
      onCloseProfile();
    }
    onActionAlert({
      type: "success",
      message: `Removed unused faculty record for ${confirmAction.teacher.name}.`,
    });
    onCloseConfirm();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Confirm faculty ${confirmAction.kind}: ${confirmAction.teacher.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !confirmBusy) onCloseConfirm();
      }}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--color-overlay)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 120,
        padding: "var(--space-4)",
      }}
    >
      <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-xl)", maxWidth: "520px", width: "100%", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-xl)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {confirmAction.kind === "remove" ? (
              <ShieldAlert size={18} style={{ color: "var(--color-danger)" }} aria-hidden="true" />
            ) : confirmAction.kind === "deactivate" ? (
              <UserMinus size={18} style={{ color: "var(--color-danger)" }} aria-hidden="true" />
            ) : (
              <UserCheck size={18} style={{ color: "var(--color-positive)" }} aria-hidden="true" />
            )}
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
              {confirmAction.kind === "deactivate"
                ? `Deactivate ${confirmAction.teacher.name}`
                : confirmAction.kind === "reactivate"
                  ? `Reactivate ${confirmAction.teacher.name}`
                  : `Remove Faculty Record: ${confirmAction.teacher.name}`}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close confirmation dialog"
            disabled={confirmBusy}
            onClick={onCloseConfirm}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary)", padding: "4px" }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {confirmError && (
          <div role="alert" style={{ marginBottom: "var(--space-3)", padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
            {confirmError}
          </div>
        )}

        {confirmAction.kind === "deactivate" && (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.6, margin: "0 0 var(--space-4)" }}>
            Deactivating this faculty account will disable portal login immediately, block new batch assignments, and preserve all historical batches, student enrollments, attendance, fees, and audit records.
          </p>
        )}

        {confirmAction.kind === "reactivate" && (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.6, margin: "0 0 var(--space-4)" }}>
            Reactivating this faculty profile restores active eligibility and permits login for verified accounts while keeping existing academic history intact.
          </p>
        )}

        {confirmAction.kind === "remove" && dependencyReport && (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", padding: "10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)", fontSize: "11px", marginBottom: "var(--space-3)" }}>
              <div>Assigned Batches: <strong>{dependencyReport.batches}</strong></div>
              <div>Enrollments: <strong>{dependencyReport.enrollments}</strong></div>
              <div>Attendance: <strong>{dependencyReport.attendance}</strong></div>
              <div>Timetable Sessions: <strong>{dependencyReport.timetable}</strong></div>
              <div>Assessments / Exams: <strong>{dependencyReport.assessments}</strong></div>
              <div>Materials / Classes: <strong>{dependencyReport.materials + dependencyReport.classroomSessions}</strong></div>
              <div>Fees / Destinations: <strong>{dependencyReport.fees}</strong></div>
              <div>Audit Records: <strong>{dependencyReport.auditEvents}</strong></div>
            </div>

            {!dependencyReport.canHardDelete ? (
              <div role="alert" style={{ padding: "10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
                <strong>Hard deletion blocked:</strong> Cannot permanently remove this teacher because dependent records exist ({dependencyReport.blockingReasons.join(", ")}). Reassign batches first or deactivate the account instead.
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                Zero protected dependencies detected. Confirming will permanently remove this unused faculty profile and pending invitation while preserving the administrative audit log.
              </p>
            )}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", flexWrap: "wrap" }}>
          <Button type="button" variant="secondary" size="sm" disabled={confirmBusy} onClick={onCloseConfirm}>
            Cancel
          </Button>
          {confirmAction.kind === "remove" && dependencyReport && !dependencyReport.canHardDelete ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const t = confirmAction.teacher;
                  onCloseConfirm();
                  onOpenEdit(t);
                }}
              >
                Reassign Batches
              </Button>
              {(confirmAction.teacher.status || "active") === "active" && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    onOpenConfirm({ kind: "deactivate", teacher: confirmAction.teacher })
                  }
                >
                  Deactivate Instead
                </Button>
              )}
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={confirmBusy}
              onClick={() => { void handleExecuteConfirm(); }}
              style={
                confirmAction.kind === "deactivate" || confirmAction.kind === "remove"
                  ? { backgroundColor: "var(--color-danger)", color: "var(--brand-white)" }
                  : undefined
              }
            >
              {confirmBusy
                ? "Processing..."
                : confirmAction.kind === "deactivate"
                  ? "Confirm Deactivation"
                  : confirmAction.kind === "reactivate"
                    ? "Confirm Reactivation"
                    : "Remove Faculty Permanently"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DemoFacultyModals({
  faculty,
  setFaculty,
  batches,
  setBatches,
  enrollments,
  academicSubjects,
  isAddOpen,
  onCloseAdd,
  editingTeacher,
  onCloseEdit,
  selectedTeacher,
  onCloseProfile,
  onOpenEdit,
  confirmAction,
  onCloseConfirm,
  onOpenConfirm,
  onActionAlert,
  onProvisionBanner,
}: DemoFacultyModalsProps) {
  const { invitations, createInvitation } = useAuth();
  const [attendanceRecords] = useDemoStorage<AttendanceRecord[]>(DEMO_STORAGE_KEYS.ATTENDANCE, SAMPLE_ATTENDANCE);
  const [timetableSlots, setTimetableSlots] = useDemoStorage<TimetableSlot[]>(DEMO_STORAGE_KEYS.TIMETABLE, SAMPLE_TIMETABLE);
  const [assessments] = useDemoStorage<AssessmentRecord[]>(DEMO_STORAGE_KEYS.ASSESSMENTS, SAMPLE_ASSESSMENTS);
  const [studyMaterials] = useDemoStorage<StudyMaterialItem[]>(DEMO_STORAGE_KEYS.STUDY_MATERIALS, SAMPLE_MATERIALS);
  const [profileReissueBusy, setProfileReissueBusy] = useState(false);

  const activeCatalogSubjects = useMemo(
    () => academicSubjects.filter((s) => s.isActive),
    [academicSubjects],
  );

  const liveEditingTeacher = useMemo(
    () => (editingTeacher ? faculty.find((t) => t.id === editingTeacher.id) ?? editingTeacher : null),
    [editingTeacher, faculty],
  );

  const liveSelectedTeacher = useMemo(
    () => (selectedTeacher ? faculty.find((t) => t.id === selectedTeacher.id) ?? selectedTeacher : null),
    [selectedTeacher, faculty],
  );

  const selectedProfileMetrics = useMemo(() => {
    if (!liveSelectedTeacher) return null;
    const assignedBatches = batches.filter((b) => b.teacherId === liveSelectedTeacher.id);
    const activeStudentCount = enrollments.filter(
      (e) =>
        e.status === "active" &&
        assignedBatches.some(
          (b) =>
            (e.batchId && e.batchId === b.id) ||
            (!e.batchId && e.batchName.trim().toLowerCase() === b.name.trim().toLowerCase()),
        ),
    ).length;
    const teacherTimetable = timetableSlots.filter(
      (s) => s.teacherId === liveSelectedTeacher.id && s.status !== "cancelled",
    );
    const attendanceCount = attendanceRecords.filter(
      (a) =>
        assignedBatches.some((b) => b.id === a.batch || b.name.trim().toLowerCase() === a.batch.trim().toLowerCase()) ||
        (a.recordedBy ?? "").toLowerCase().includes(liveSelectedTeacher.name.toLowerCase()),
    ).length;
    const assessCount = assessments.filter((a) => a.teacherId === liveSelectedTeacher.id).length;
    const materialCount = studyMaterials.filter((m) => m.teacherId === liveSelectedTeacher.id).length;
    const teacherInv = invitations.find(
      (i) =>
        i.targetRole === "teacher" &&
        (i.teacherId === liveSelectedTeacher.id ||
          i.recipientIdentifier.toLowerCase() === liveSelectedTeacher.email.toLowerCase()),
    );
    const isSeededDemoTeacher = SAMPLE_TEACHERS.some((s) => s.id === liveSelectedTeacher.id);
    const activationLabel =
      (liveSelectedTeacher.status || "active") === "inactive"
        ? "Account Disabled"
        : isSeededDemoTeacher ||
            liveSelectedTeacher.accountLinkStatus === "activated" ||
            teacherInv?.activationStatus === "activated"
          ? "Activated"
          : "Activation Pending";

    return {
      assignedBatches,
      activeStudentCount,
      teacherTimetable,
      attendanceCount,
      assessCount,
      materialCount,
      teacherInv,
      activationLabel,
    };
  }, [liveSelectedTeacher, batches, enrollments, timetableSlots, attendanceRecords, assessments, studyMaterials, invitations]);

  const handleReissueTeacherInvite = async () => {
    if (!liveSelectedTeacher || profileReissueBusy) return;
    setProfileReissueBusy(true);
    try {
      const inv = await createInvitation({
        studentId: "",
        teacherId: liveSelectedTeacher.id,
        studentName: liveSelectedTeacher.name,
        targetRole: "teacher",
        identifier: liveSelectedTeacher.email,
      });
      onProvisionBanner({
        teacherName: liveSelectedTeacher.name,
        email: liveSelectedTeacher.email,
        code: inv.invitationCode,
        linked: true,
      });
      onActionAlert({
        type: "info",
        message: `Issued new activation invitation code for ${liveSelectedTeacher.name}.`,
      });
    } finally {
      setProfileReissueBusy(false);
    }
  };

  return (
    <>
      {isAddOpen && (
        <DemoAddFacultyDialog
          key="add-faculty"
          activeCatalogSubjects={activeCatalogSubjects}
          onCloseAdd={onCloseAdd}
          onActionAlert={onActionAlert}
          onProvisionBanner={onProvisionBanner}
        />
      )}

      {liveEditingTeacher && (
        <DemoEditFacultyDialog
          key={`${liveEditingTeacher.id}-${liveEditingTeacher.updatedAt ?? ""}`}
          teacher={liveEditingTeacher}
          faculty={faculty}
          setFaculty={setFaculty}
          batches={batches}
          setBatches={setBatches}
          timetableSlots={timetableSlots}
          setTimetableSlots={setTimetableSlots}
          enrollments={enrollments}
          activeCatalogSubjects={activeCatalogSubjects}
          hasOpenConfirm={Boolean(confirmAction)}
          onCloseEdit={onCloseEdit}
          onActionAlert={onActionAlert}
        />
      )}

      {confirmAction && (
        <DemoConfirmFacultyDialog
          key={`${confirmAction.kind}-${confirmAction.teacher.id}`}
          confirmAction={confirmAction}
          batches={batches}
          enrollments={enrollments}
          selectedTeacherId={selectedTeacher?.id}
          onCloseConfirm={onCloseConfirm}
          onCloseProfile={onCloseProfile}
          onOpenEdit={onOpenEdit}
          onOpenConfirm={onOpenConfirm}
          onActionAlert={onActionAlert}
        />
      )}

      {liveSelectedTeacher && selectedProfileMetrics && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseProfile();
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: "var(--space-4)",
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Faculty Profile: ${liveSelectedTeacher.name}`}
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-xl)",
              maxWidth: "660px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-xl)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
              <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
                {liveSelectedTeacher.avatarUrl ? (
                  <Image
                    src={liveSelectedTeacher.avatarUrl}
                    alt={`${liveSelectedTeacher.name} photo`}
                    width={52}
                    height={52}
                    unoptimized
                    style={{ width: "52px", height: "52px", borderRadius: "var(--radius-md)", objectFit: "cover", border: "1px solid var(--color-border)" }}
                  />
                ) : (
                  <div style={{ width: "52px", height: "52px", borderRadius: "var(--radius-md)", backgroundColor: "var(--brand-sage-light)", border: "1px solid var(--color-border)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, color: "var(--color-primary)" }}>
                    {liveSelectedTeacher.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                    <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                      {liveSelectedTeacher.name}
                    </h3>
                    <Badge variant={(liveSelectedTeacher.status || "active") === "active" ? "success" : "neutral"} size="sm">
                      {(liveSelectedTeacher.status || "active") === "active" ? "Active Staff" : "Inactive"}
                    </Badge>
                    <Badge variant={selectedProfileMetrics.activationLabel === "Activated" ? "accent" : "neutral"} size="sm">
                      {selectedProfileMetrics.activationLabel}
                    </Badge>
                  </div>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", display: "block", marginTop: "2px" }}>
                    Faculty ID: {liveSelectedTeacher.id.toUpperCase()}
                    {liveSelectedTeacher.userId ? ` | Account: ${liveSelectedTeacher.userId}` : ""}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close faculty profile dialog"
                onClick={onCloseProfile}
                style={{ color: "var(--color-primary)", cursor: "pointer", background: "none", border: "none", padding: "4px" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-2)", padding: "var(--space-3)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)", fontSize: "var(--text-xs)", marginBottom: "var(--space-4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Mail size={13} aria-hidden="true" /> <span>{liveSelectedTeacher.email}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Phone size={13} aria-hidden="true" /> <span>{liveSelectedTeacher.phone || "Not recorded"}</span>
              </div>
              <div>
                <strong>Specialization:</strong> {liveSelectedTeacher.specialization || liveSelectedTeacher.bio || "Not specified"}
              </div>
              <div>
                <strong>Qualification:</strong> {liveSelectedTeacher.qualification || "Not specified"}
              </div>
              <div>
                <strong>Experience:</strong> {liveSelectedTeacher.experience || "Not specified"}
              </div>
              <div>
                <strong>Joining Date:</strong> {liveSelectedTeacher.joiningDate || "Not recorded"}
              </div>
              {liveSelectedTeacher.address && (
                <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: "6px" }}>
                  <MapPin size={13} aria-hidden="true" /> <span>{liveSelectedTeacher.address}</span>
                </div>
              )}
            </div>

            {selectedProfileMetrics.teacherInv && selectedProfileMetrics.activationLabel === "Activation Pending" && (
              <div style={{ marginBottom: "var(--space-4)", padding: "10px 12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--brand-limestone-light)", fontSize: "var(--text-xs)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <div>
                  <strong style={{ color: "var(--color-primary)" }}>Activation Pending:</strong>{" "}
                  <span>Code <code>{selectedProfileMetrics.teacherInv.invitationCode}</code> (redeem on /activate; no default password stored)</span>
                </div>
                <Button type="button" size="sm" variant="secondary" disabled={profileReissueBusy} onClick={() => { void handleReissueTeacherInvite(); }}>
                  {profileReissueBusy ? "Generating..." : "Reissue Code"}
                </Button>
              </div>
            )}

            <div style={{ marginBottom: "var(--space-3)" }}>
              <span style={labelStyle}>Assigned Subjects ({liveSelectedTeacher.assignedSubjects?.length ?? 0})</span>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {liveSelectedTeacher.assignedSubjects && liveSelectedTeacher.assignedSubjects.length > 0 ? (
                  liveSelectedTeacher.assignedSubjects.map((sub) => (
                    <Badge key={sub} variant="accent" size="sm">
                      {sub}
                    </Badge>
                  ))
                ) : (
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                    No subjects assigned
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "11px" }}>
                <div style={{ color: "var(--color-neutral-dark)" }}>Assigned Batches</div>
                <strong style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>{selectedProfileMetrics.assignedBatches.length}</strong>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "11px" }}>
                <div style={{ color: "var(--color-neutral-dark)" }}>Active Students</div>
                <strong style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>{selectedProfileMetrics.activeStudentCount}</strong>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "11px" }}>
                <div style={{ color: "var(--color-neutral-dark)" }}>Attendance Records</div>
                <strong style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>{selectedProfileMetrics.attendanceCount}</strong>
              </div>
              <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "11px" }}>
                <div style={{ color: "var(--color-neutral-dark)" }}>Assessments &amp; Materials</div>
                <strong style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>
                  {selectedProfileMetrics.assessCount} / {selectedProfileMetrics.materialCount}
                </strong>
              </div>
            </div>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <span style={labelStyle}>
                <BookOpen size={12} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
                Assigned Batches &amp; Seat Standing
              </span>
              {selectedProfileMetrics.assignedBatches.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {selectedProfileMetrics.assignedBatches.map((b) => (
                    <div key={b.id} style={{ padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "11px", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                      <span>
                        <strong>{b.name}</strong> ({b.subject}, {b.classGrade})
                      </span>
                      <span style={{ color: "var(--color-neutral-dark)" }}>
                        {countBatchOccupiedSeats(b, enrollments)} / {b.capacity} seats | {b.schedule}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                  No batches assigned
                </span>
              )}
            </div>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <span style={labelStyle}>
                <Calendar size={12} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
                Timetable Responsibilities ({selectedProfileMetrics.teacherTimetable.length} active slots)
              </span>
              {selectedProfileMetrics.teacherTimetable.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "11px", color: "var(--color-neutral-dark)", lineHeight: 1.6 }}>
                  {selectedProfileMetrics.teacherTimetable.map((slot) => (
                    <li key={slot.id}>
                      <strong>{slot.dayOfWeek}</strong> {slot.time} - {slot.batch} ({slot.subject})
                    </li>
                  ))}
                </ul>
              ) : (
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                  No active timetable sessions scheduled
                </span>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const target = liveSelectedTeacher;
                    onCloseProfile();
                    onOpenEdit(target);
                  }}
                >
                  <Edit size={12} aria-hidden="true" /> Edit Details
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onOpenConfirm({
                      kind: (liveSelectedTeacher.status || "active") === "active" ? "deactivate" : "reactivate",
                      teacher: liveSelectedTeacher,
                    })
                  }
                >
                  {(liveSelectedTeacher.status || "active") === "active" ? "Deactivate" : "Activate"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenConfirm({ kind: "remove", teacher: liveSelectedTeacher })}
                >
                  <Trash2 size={12} aria-hidden="true" /> Remove
                </Button>
              </div>
              <Button variant="secondary" size="sm" onClick={onCloseProfile}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function FacultyProvisionBanner({
  banner,
  onDismiss,
}: {
  banner: { teacherName: string; email: string; code?: string; linked?: boolean } | null;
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
        border: "1px solid var(--color-border)",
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
            ? `provisioned. Share single-use activation code "${banner.code}" manually for password setup at /activate.`
            : banner.linked
              ? "linked to existing verified faculty account."
              : "added to Faculty Directory."}
        </span>
      </div>
      <Button type="button" size="sm" variant="secondary" onClick={onDismiss}>
        Dismiss
      </Button>
    </div>
  );
}