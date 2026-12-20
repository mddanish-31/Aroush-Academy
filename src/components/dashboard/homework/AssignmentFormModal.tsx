"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, FileText, Paperclip, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { WorkspaceBatchSummary } from "@/lib/workspace";
import { formatFileSize, validateStudyMaterialFile } from "@/lib/studyMaterialUtils";
import {
  SUBMISSION_MODE_LABELS,
  type HomeworkAssignmentViewModel,
  type SubmissionModeOption,
} from "@/lib/homeworkUiTypes";
import { kolkataToday } from "@/lib/workspace/money";

interface AssignmentFormModalProps {
  mode: "create" | "edit";
  initial?: HomeworkAssignmentViewModel | null;
  batches: WorkspaceBatchSummary[];
  persistsToServer: boolean;
  supportsExtendedFields?: boolean;
  onClose: () => void;
  onSave: (input: {
    id?: string;
    version?: string;
    title: string;
    instructions: string;
    batchId: string;
    dueOn: string;
    dueTime: string;
    maxMarks: number;
    submissionType: SubmissionModeOption;
    status: "draft" | "published";
    file: File | null;
    removeFile: boolean;
  }) => Promise<{ ok: boolean; error?: string; conflict?: boolean }>;
}

export function AssignmentFormModal({
  mode,
  initial,
  batches,
  persistsToServer,
  supportsExtendedFields = true,
  onClose,
  onSave,
}: AssignmentFormModalProps) {
  const initialBatch =
    batches.find((b) => b.id === initial?.batchId) ?? batches[0] ?? null;

  const [subjectFilter, setSubjectFilter] = useState(
    initial?.subjectName ?? initialBatch?.subjectName ?? ""
  );
  const [classFilter, setClassFilter] = useState(
    initial?.className ?? initialBatch?.className ?? ""
  );
  const [batchId, setBatchId] = useState(initialBatch?.id ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [dueOn, setDueOn] = useState(initial?.dueOn ?? kolkataToday());
  const [dueTime, setDueTime] = useState(initial?.dueTime ?? "18:00");
  const [maxMarksInput, setMaxMarksInput] = useState(
    String(initial?.maxMarks ?? 25)
  );
  const [submissionType, setSubmissionType] = useState<SubmissionModeOption>(
    initial?.submissionType ?? "text_and_file"
  );
  const [status, setStatus] = useState<"draft" | "published">(
    initial?.publicationStatus ?? "published"
  );
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const subjects = Array.from(new Set(batches.map((b) => b.subjectName).filter(Boolean)));
  const classes = Array.from(new Set(batches.map((b) => b.className).filter(Boolean)));
  const matchingBatches = batches.filter((b) => {
    if (subjectFilter && b.subjectName !== subjectFilter) return false;
    if (classFilter && b.className !== classFilter) return false;
    return true;
  });

  const activeBatchOptions = matchingBatches.length > 0 ? matchingBatches : batches;
  const resolvedBatch =
    activeBatchOptions.find((b) => b.id === batchId) ?? activeBatchOptions[0] ?? null;

  const handleSubjectChange = (nextSub: string) => {
    setSubjectFilter(nextSub);
    const matched = batches.filter(
      (b) => (!nextSub || b.subjectName === nextSub) && (!classFilter || b.className === classFilter)
    );
    if (matched[0]) {
      setBatchId(matched[0].id);
    } else {
      const anyForSub = batches.filter((b) => !nextSub || b.subjectName === nextSub);
      if (anyForSub[0]) {
        setClassFilter(anyForSub[0].className);
        setBatchId(anyForSub[0].id);
      }
    }
  };

  const handleClassChange = (nextCls: string) => {
    setClassFilter(nextCls);
    const matched = batches.filter(
      (b) => (!subjectFilter || b.subjectName === subjectFilter) && (!nextCls || b.className === nextCls)
    );
    if (matched[0]) setBatchId(matched[0].id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Assignment title is required.");
      return;
    }
    if (!resolvedBatch) {
      setError("An active batch is required before creating an assignment.");
      return;
    }
    if (!dueOn) {
      setError("Due date is required.");
      return;
    }
    if (!instructions.trim() && !file && !(initial?.hasFile && !removeFile)) {
      setError("Enter assignment instructions or attach a worksheet file.");
      return;
    }
    const maxMarks = Number(maxMarksInput);
    if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 500) {
      setError("Maximum marks must be between 1 and 500.");
      return;
    }

    setSaving(true);
    const res = await onSave({
      id: initial?.id,
      version: initial?.version,
      title: title.trim(),
      instructions: instructions.trim(),
      batchId: resolvedBatch.id,
      dueOn,
      dueTime,
      maxMarks: Math.round(maxMarks),
      submissionType,
      status,
      file,
      removeFile,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "Unable to save assignment.");
      return;
    }
    onClose();
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "8px 10px",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--color-border)",
    fontSize: "var(--text-xs)",
    backgroundColor: "var(--color-surface)",
    color: "var(--color-primary)",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hw-form-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--color-overlay)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 200,
        padding: "var(--space-4)",
      }}
    >
      <div
        style={{
          backgroundColor: "var(--color-surface)",
          borderRadius: "var(--radius-lg)",
          maxWidth: "660px",
          width: "100%",
          padding: "var(--space-6)",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--color-border)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)" }}>
          <div>
            <h3 id="hw-form-modal-title" style={{ margin: "0 0 2px", fontSize: "var(--text-base)", fontWeight: 700, color: "var(--color-primary)" }}>
              {mode === "edit" ? "Edit Homework Assignment" : "Create Homework Assignment"}
            </h3>
            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              {persistsToServer
                ? "Title, instructions, batch, due date, publication status, and worksheet attachments save to the academy server."
                : "Assignment details, deadline, marks, submission mode, and worksheet attachment persist in Demo storage across reloads and tabs."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assignment modal"
            style={{ background: "transparent", border: "none", color: "var(--color-primary)", cursor: "pointer", padding: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          {error && (
            <div
              role="alert"
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                color: "var(--color-danger)",
                fontSize: "var(--text-xs)",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <AlertCircle size={14} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="hw-modal-title" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Assignment Title *
            </label>
            <input
              id="hw-modal-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Quadratic Equations & Discriminant Practice Set"
              style={inputStyle}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "var(--space-3)" }}>
            <div>
              <label htmlFor="hw-modal-subject" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Subject
              </label>
              <select
                id="hw-modal-subject"
                value={subjectFilter}
                onChange={(e) => handleSubjectChange(e.target.value)}
                style={inputStyle}
              >
                <option value="">All Assigned Subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="hw-modal-class" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Class
              </label>
              <select
                id="hw-modal-class"
                value={classFilter}
                onChange={(e) => handleClassChange(e.target.value)}
                style={inputStyle}
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="hw-modal-batch" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Assigned Batch *
              </label>
              <select
                id="hw-modal-batch"
                value={resolvedBatch?.id ?? ""}
                onChange={(e) => setBatchId(e.target.value)}
                style={inputStyle}
              >
                {activeBatchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.subjectName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "var(--space-3)" }}>
            <div>
              <label htmlFor="hw-modal-due-date" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Due Date *
              </label>
              <input
                id="hw-modal-due-date"
                type="date"
                required
                value={dueOn}
                onChange={(e) => setDueOn(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="hw-modal-due-time" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Due Time{supportsExtendedFields ? "" : " (Deferred in Server Mode)"}
              </label>
              <input
                id="hw-modal-due-time"
                type="time"
                value={dueTime}
                disabled={!supportsExtendedFields}
                onChange={(e) => setDueTime(e.target.value)}
                style={{ ...inputStyle, opacity: supportsExtendedFields ? 1 : 0.6 }}
              />
            </div>
            <div>
              <label htmlFor="hw-modal-max-marks" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Maximum Marks{supportsExtendedFields ? "" : " (Deferred in Server Mode)"}
              </label>
              <input
                id="hw-modal-max-marks"
                type="number"
                min={1}
                max={500}
                value={maxMarksInput}
                disabled={!supportsExtendedFields}
                onChange={(e) => setMaxMarksInput(e.target.value)}
                style={{ ...inputStyle, opacity: supportsExtendedFields ? 1 : 0.6 }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="hw-modal-submission-type" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Student Submission Type{supportsExtendedFields ? "" : " (Deferred in Server Mode)"}
            </label>
            <select
              id="hw-modal-submission-type"
              value={submissionType}
              disabled={!supportsExtendedFields}
              onChange={(e) => setSubmissionType(e.target.value as SubmissionModeOption)}
              style={{ ...inputStyle, opacity: supportsExtendedFields ? 1 : 0.6 }}
            >
              {(Object.keys(SUBMISSION_MODE_LABELS) as SubmissionModeOption[]).map((key) => (
                <option key={key} value={key}>{SUBMISSION_MODE_LABELS[key]}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="hw-modal-instructions" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Instructions &amp; Description *
            </label>
            <textarea
              id="hw-modal-instructions"
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Detail required textbook exercises, formatting instructions, or marking rubric..."
              style={inputStyle}
            />
          </div>

          <div>
            <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Worksheet / Resource Attachment (Optional, Max 15 MB)
            </span>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", padding: "8px 10px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", border: "1px dashed var(--color-border)", fontSize: "11px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                {file ? <Paperclip size={13} aria-hidden="true" /> : <FileText size={13} aria-hidden="true" />}
                <span>
                  {file
                    ? `${file.name} (${formatFileSize(file.size)})`
                    : removeFile
                      ? "Attachment marked for removal"
                      : initial?.fileName
                        ? `Existing: ${initial.fileName}`
                        : "No worksheet file attached"}
                </span>
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                <label style={{ cursor: "pointer", fontWeight: 600, color: "var(--color-accent)", padding: "3px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Upload size={12} aria-hidden="true" />
                  <span>{file ? "Change" : "Attach File"}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const v = validateStudyMaterialFile(f);
                      if (!v.isValid) {
                        setError(v.error ?? "Invalid file selection.");
                        return;
                      }
                      setError(null);
                      setRemoveFile(false);
                      setFile(f);
                    }}
                  />
                </label>
                {(file || (initial?.hasFile && !removeFile)) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFile(null);
                      if (initial?.hasFile) setRemoveFile(true);
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "var(--space-4)", fontSize: "var(--text-xs)" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
              <input
                type="radio"
                name="hw-modal-status"
                checked={status === "published"}
                onChange={() => setStatus("published")}
              />
              <span><strong>Publish Now</strong> (Visible to assigned batch learners)</span>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
              <input
                type="radio"
                name="hw-modal-status"
                checked={status === "draft"}
                onChange={() => setStatus("draft")}
              />
              <span><strong>Save as Draft</strong> (Hidden from students &amp; parents)</span>
            </label>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
            <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? "Saving..." : mode === "edit" ? "Save Assignment" : status === "published" ? "Publish Assignment" : "Save Draft"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
