"use client";

import React, { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Eye, FileText, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type {
  HomeworkAssignmentViewModel,
  HomeworkSubmissionViewModel,
} from "@/lib/homeworkUiTypes";
import { formatMaterialBytes } from "@/lib/studyMaterialUtils";
import { AssignmentStatusBadge } from "./AssignmentStatusBadge";

interface TeacherReviewPanelProps {
  assignment: HomeworkAssignmentViewModel;
  submissions: HomeworkSubmissionViewModel[];
  roster: { id: string; name: string; admissionNumber: string }[];
  persistsReview: boolean;
  supportsMarks?: boolean;
  supportsUnderReview?: boolean;
  isUpcomingBatch?: boolean;
  onDownloadSubmissionFile: (sub: HomeworkSubmissionViewModel, inline: boolean) => void;
  onMarkUnderReview: (submissionId: string) => void;
  onSaveReview: (input: {
    submissionId: string;
    feedback: string;
    marksAwarded: number | null;
    version?: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string; conflict?: boolean }>;
}

export function TeacherReviewPanel({
  assignment,
  submissions,
  roster,
  persistsReview,
  supportsMarks = true,
  supportsUnderReview = true,
  isUpcomingBatch = false,
  onDownloadSubmissionFile,
  onMarkUnderReview,
  onSaveReview,
}: TeacherReviewPanelProps) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [marksMap, setMarksMap] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submittedStudentIds = useMemo(
    () => new Set(submissions.map((s) => s.studentId)),
    [submissions]
  );

  const missingStudents = useMemo(
    () => roster.filter((r) => !submittedStudentIds.has(r.id)),
    [roster, submittedStudentIds]
  );

  const filteredSubmissions = useMemo(() => {
    if (statusFilter === "ALL") return submissions;
    return submissions.filter((s) => s.workflowStatus === statusFilter);
  }, [submissions, statusFilter]);

  const handleReviewSubmit = async (sub: HomeworkSubmissionViewModel) => {
    setError(null);
    setNotice(null);
    if (isUpcomingBatch) {
      setError("Reviews are closed while this batch is marked Upcoming.");
      return;
    }
    const feedback = (feedbackMap[sub.id] ?? sub.feedback ?? "").trim();
    if (!feedback) {
      setError(`Enter evaluation feedback for ${sub.studentName} before saving.`);
      return;
    }
    const rawMarks = marksMap[sub.id] ?? (sub.marksAwarded !== null && sub.marksAwarded !== undefined ? String(sub.marksAwarded) : "");
    let parsedMarks: number | null = null;
    if (supportsMarks && rawMarks.trim() !== "") {
      const n = Number(rawMarks);
      if (!Number.isFinite(n) || n < 0 || n > assignment.maxMarks) {
        setError(`Awarded marks for ${sub.studentName} must be between 0 and ${assignment.maxMarks}.`);
        return;
      }
      parsedMarks = Math.round(n * 10) / 10;
    }
    setSavingId(sub.id);
    const res = await onSaveReview({
      submissionId: sub.id,
      feedback,
      marksAwarded: parsedMarks,
      version: sub.version,
    });
    setSavingId(null);
    if (!res.ok) {
      setError(res.error ?? "Unable to save evaluation.");
      return;
    }
    setNotice(res.message ?? `Saved review for ${sub.studentName}.`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
        <div>
          <h4 style={{ margin: 0, fontSize: "var(--text-xs)", lineHeight: 1.5, fontWeight: 700, color: "var(--color-primary)", display: "flex", alignItems: "center", gap: "6px" }}>
            <Users size={14} aria-hidden="true" />
            <span>Student Submissions ({submissions.length}) &amp; Pending Roster ({missingStudents.length})</span>
          </h4>
          <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
            {persistsReview
              ? supportsMarks
                ? "Written feedback, marks, and review status persist to the academy server."
                : "Written review feedback persists to PostgreSQL. Marks and under-review status require a future database migration."
              : "Marks, feedback, and review status transitions persist in Demo storage across reloads and tabs."}
          </span>
        </div>

        <select
          aria-label="Filter submissions by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: "6px 10px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--color-border)",
            fontSize: "var(--text-xs)",
            backgroundColor: "var(--color-surface)",
          }}
        >
          <option value="ALL">All Submissions ({submissions.length})</option>
          <option value="submitted">Submitted</option>
          <option value="submitted-late">Submitted Late</option>
          <option value="under-review">Under Review</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: "8px 10px",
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

      {notice && (
        <div
          role="status"
          style={{
            padding: "8px 10px",
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--color-success-bg)",
            border: "1px solid var(--color-success-border)",
            color: "var(--color-success)",
            fontSize: "var(--text-xs)",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {filteredSubmissions.length === 0 ? (
        <div
          style={{
            padding: "var(--space-4)",
            borderRadius: "var(--radius-sm)",
            border: "1px dashed var(--color-border)",
            backgroundColor: "var(--color-surface-muted)",
            fontSize: "var(--text-xs)",
            color: "var(--color-neutral-dark)",
            textAlign: "center",
          }}
        >
          No student submissions match the selected filter yet.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          {filteredSubmissions.map((sub) => (
            <div
              key={sub.id}
              style={{
                padding: "var(--space-3)",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface-muted)",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                    {sub.studentName} ({sub.admissionNumber})
                  </strong>
                  <AssignmentStatusBadge status={sub.workflowStatus} />
                  {sub.marksAwarded !== null && sub.marksAwarded !== undefined && (
                    <Badge variant="success" size="sm">
                      {sub.marksAwarded} / {assignment.maxMarks} Marks
                    </Badge>
                  )}
                </div>
                <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                  Submitted {sub.submittedAt.slice(0, 16).replace("T", " ")}
                </span>
              </div>

              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-primary)", lineHeight: 1.5 }}>
                {sub.answerText}
              </p>

              {sub.hasFile && sub.downloadUrl && (
                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <FileText size={12} aria-hidden="true" />
                    <span>{sub.fileName ?? "Submission file"} ({formatMaterialBytes(sub.fileSizeBytes)})</span>
                  </span>
                  <Button type="button" variant="secondary" size="sm" onClick={() => onDownloadSubmissionFile(sub, true)}>
                    <Eye size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                    Preview
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => onDownloadSubmissionFile(sub, false)}>
                    <Download size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                    Download
                  </Button>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "minmax(90px, 120px) 1fr", gap: "8px", alignItems: "start" }}>
                <div>
                  <label htmlFor={`grade-marks-${sub.id}`} style={{ display: "block", fontSize: "10px", fontWeight: 600, marginBottom: "2px", color: "var(--color-neutral-dark)" }}>
                    Marks (/ {assignment.maxMarks}){supportsMarks ? "" : " (Deferred)"}
                  </label>
                  <input
                    id={`grade-marks-${sub.id}`}
                    type="number"
                    min={0}
                    max={assignment.maxMarks}
                    step={0.5}
                    disabled={!supportsMarks}
                    placeholder={supportsMarks ? "Optional" : "Deferred"}
                    value={marksMap[sub.id] ?? (sub.marksAwarded !== null && sub.marksAwarded !== undefined ? String(sub.marksAwarded) : "")}
                    onChange={(e) => setMarksMap((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      fontSize: "var(--text-xs)",
                      backgroundColor: "var(--color-surface)",
                      opacity: supportsMarks ? 1 : 0.6,
                    }}
                  />
                </div>
                <div>
                  <label htmlFor={`grade-feedback-${sub.id}`} style={{ display: "block", fontSize: "10px", fontWeight: 600, marginBottom: "2px", color: "var(--color-neutral-dark)" }}>
                    Evaluation Feedback *
                  </label>
                  <input
                    id={`grade-feedback-${sub.id}`}
                    type="text"
                    placeholder="Enter constructive review comments..."
                    value={feedbackMap[sub.id] ?? sub.feedback ?? ""}
                    onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      fontSize: "var(--text-xs)",
                      backgroundColor: "var(--color-surface)",
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px", flexWrap: "wrap" }}>
                {isUpcomingBatch && (
                  <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", alignSelf: "center" }}>
                    Reviews locked until batch becomes Active.
                  </span>
                )}
                {supportsUnderReview && sub.workflowStatus !== "reviewed" && sub.workflowStatus !== "under-review" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isUpcomingBatch}
                    onClick={() => onMarkUnderReview(sub.id)}
                  >
                    Mark Under Review
                  </Button>
                )}
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={savingId === sub.id || isUpcomingBatch}
                  onClick={() => handleReviewSubmit(sub)}
                >
                  {savingId === sub.id ? "Saving..." : sub.workflowStatus === "reviewed" ? "Update Review" : "Save Evaluation"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {missingStudents.length > 0 && (
        <div
          style={{
            padding: "8px 10px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--color-border-subtle)",
            backgroundColor: "var(--color-surface)",
            fontSize: "11px",
            color: "var(--color-neutral-dark)",
          }}
        >
          <strong>Awaiting Submission ({missingStudents.length}):</strong>{" "}
          {missingStudents.map((m) => `${m.name} (${m.admissionNumber})`).join(", ")}
        </div>
      )}
    </div>
  );
}
