"use client";

import React, { useEffect } from "react";
import {
  AlertCircle,
  Archive,
  BookOpen,
  Calendar,
  Download,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { UserRole } from "@/types";
import type { WorkspacePostItem } from "@/lib/workspace";
import {
  formatDueSummary,
  SUBMISSION_MODE_LABELS,
  type AssignmentLifecycleStatus,
  type HomeworkAssignmentViewModel,
  type HomeworkSubmissionViewModel,
} from "@/lib/homeworkUiTypes";
import { AssignmentStatusBadge } from "./AssignmentStatusBadge";
import { SubmissionTimeline } from "./SubmissionTimeline";
import { SubmissionUpload } from "./SubmissionUpload";
import { TeacherReviewPanel } from "./TeacherReviewPanel";

interface AssignmentDetailPanelProps {
  role: UserRole;
  assignment: HomeworkAssignmentViewModel;
  displayStatus: AssignmentLifecycleStatus;
  submissions: HomeworkSubmissionViewModel[];
  studentSubmission?: HomeworkSubmissionViewModel;
  roster: { id: string; name: string; admissionNumber: string }[];
  linkedMaterials: WorkspacePostItem[];
  persistsToServer: boolean;
  supportsMarks?: boolean;
  supportsUnderReview?: boolean;
  supportsExtendedFields?: boolean;
  isUpcomingBatch?: boolean;
  busy?: boolean;
  downloadError?: string | null;
  onClose: () => void;
  onEdit?: () => void;
  onTogglePublish?: () => void;
  onToggleArchive?: () => void;
  onDelete?: () => void;
  onDownloadResource: (input: {
    id: string;
    downloadUrl?: string | null;
    fileName?: string | null;
    mimeType?: string | null;
    title: string;
    inline: boolean;
    scope?: "material" | "submission";
  }) => void;
  onDraftTyping: () => void;
  onSubmitWork: (payload: {
    postId: string;
    answerText: string;
    file: File | null;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onMarkUnderReview: (submissionId: string) => void;
  onSaveReview: (input: {
    submissionId: string;
    feedback: string;
    marksAwarded: number | null;
    version?: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string; conflict?: boolean }>;
}

export function AssignmentDetailPanel({
  role,
  assignment,
  displayStatus,
  submissions,
  studentSubmission,
  roster,
  linkedMaterials,
  persistsToServer,
  supportsMarks = true,
  supportsUnderReview = true,
  supportsExtendedFields = true,
  isUpcomingBatch = false,
  busy = false,
  downloadError = null,
  onClose,
  onEdit,
  onTogglePublish,
  onToggleArchive,
  onDelete,
  onDownloadResource,
  onDraftTyping,
  onSubmitWork,
  onMarkUnderReview,
  onSaveReview,
}: AssignmentDetailPanelProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const canManage = (role === "academy-admin" || role === "teacher") && assignment.canManage;

  const renderAttachmentBar = (
    label: string,
    fileName: string,
    resourceId: string,
    downloadUrl: string,
    mimeType: string | null | undefined,
    title: string,
    scope: "material" | "submission"
  ) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", padding: "10px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }}>
      <span style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--color-primary)", display: "inline-flex", alignItems: "center", gap: "6px" }}>
        <FileText size={14} aria-hidden="true" />
        <span>{label}: {fileName}</span>
      </span>
      <div style={{ display: "flex", gap: "6px" }}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label={`Preview ${fileName}`}
          onClick={() =>
            onDownloadResource({
              id: resourceId,
              downloadUrl,
              fileName,
              mimeType,
              title,
              inline: true,
              scope,
            })
          }
        >
          <Eye size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
          Preview
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          aria-label={`Download ${fileName}`}
          onClick={() =>
            onDownloadResource({
              id: resourceId,
              downloadUrl,
              fileName,
              mimeType,
              title,
              inline: false,
              scope,
            })
          }
        >
          <Download size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
          Download
        </Button>
      </div>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hw-detail-dialog-title"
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
          maxWidth: "820px",
          width: "100%",
          padding: "var(--space-6)",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--color-border)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-3)" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
              <AssignmentStatusBadge status={displayStatus} size="md" />
              {supportsExtendedFields && (
                <>
                  <Badge variant="neutral" size="sm">Max {assignment.maxMarks} Marks</Badge>
                  <Badge variant="neutral" size="sm">{SUBMISSION_MODE_LABELS[assignment.submissionType]}</Badge>
                </>
              )}
              {assignment.archived && <Badge variant="warning" size="sm">Archived</Badge>}
              {assignment.isPrototypeOnly && <Badge variant="accent" size="sm">UI Design Prototype</Badge>}
            </div>
            <h3 id="hw-detail-dialog-title" style={{ margin: "0 0 4px", fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)" }}>
              {assignment.title}
            </h3>
            <div style={{ fontSize: "var(--text-xs)", lineHeight: 1.5, color: "var(--color-neutral-dark)", display: "flex", flexWrap: "wrap", gap: "12px", paddingBottom: "2px" }}>
              <span><strong>{assignment.subjectName}</strong>{assignment.className ? ` - ${assignment.className}` : ""} - {assignment.batchName}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <GraduationCap size={13} aria-hidden="true" />
                <span>{assignment.teacherName}</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Calendar size={13} aria-hidden="true" />
                <span>Due: {formatDueSummary(assignment.dueOn, assignment.dueTime)}</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close assignment detail dialog"
            style={{ background: "transparent", border: "none", color: "var(--color-primary)", cursor: "pointer", padding: "4px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {canManage && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", padding: "8px 12px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-surface-muted)", border: "1px solid var(--color-border-subtle)" }}>
            {onEdit && (
              <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onEdit}>
                <Edit3 size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
                Edit Assignment
              </Button>
            )}
            {onTogglePublish && (
              <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onTogglePublish}>
                {assignment.publicationStatus === "draft" ? "Publish Assignment" : "Move to Draft"}
              </Button>
            )}
            {onToggleArchive && (
              <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onToggleArchive}>
                <Archive size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
                {assignment.archived ? "Restore" : "Archive"}
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={onDelete}
                style={{ color: "var(--color-danger)", borderColor: "var(--color-danger-border)" }}
              >
                <Trash2 size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
                Delete Assignment
              </Button>
            )}
          </div>
        )}

        {downloadError && (
          <div role="alert" style={{ padding: "8px 12px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)", display: "flex", alignItems: "center", gap: "6px" }}>
            <AlertCircle size={14} aria-hidden="true" />
            <span>{downloadError}</span>
          </div>
        )}

        <div style={{ padding: "var(--space-3) var(--space-4)", borderRadius: "var(--radius-sm)", backgroundColor: "var(--brand-limestone-subtle)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", color: "var(--color-primary)", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
          <div style={{ fontWeight: 700, marginBottom: "4px" }}>Assignment Instructions</div>
          {assignment.instructions || "No additional text instructions provided."}
        </div>

        {assignment.hasFile && assignment.downloadUrl &&
          renderAttachmentBar(
            "Assignment Sheet",
            assignment.fileName ?? "Worksheet Attachment",
            assignment.id,
            assignment.downloadUrl,
            assignment.mimeType,
            assignment.title,
            "material"
          )}

        {linkedMaterials.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <h4 style={{ margin: 0, fontSize: "var(--text-xs)", lineHeight: 1.5, fontWeight: 700, color: "var(--color-primary)", display: "flex", alignItems: "center", gap: "6px" }}>
              <BookOpen size={14} aria-hidden="true" />
              <span>Attached Batch Learning Materials ({linkedMaterials.length})</span>
            </h4>
            <div style={{ display: "grid", gap: "6px" }}>
              {linkedMaterials.map((mat) => (
                <div key={mat.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-surface-muted)", border: "1px solid var(--color-border-subtle)", fontSize: "11px" }}>
                  <span>
                    <strong>{mat.title}</strong> ({mat.resourceType})
                  </span>
                  {mat.hasFile && mat.downloadUrl && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onDownloadResource({
                          id: mat.id,
                          downloadUrl: mat.downloadUrl,
                          fileName: mat.fileName,
                          mimeType: mat.mimeType,
                          title: mat.title,
                          inline: false,
                        })
                      }
                    >
                      <Download size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                      Download Material
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {(role === "academy-admin" || role === "teacher") && (
          <TeacherReviewPanel
            assignment={assignment}
            submissions={submissions}
            roster={roster}
            persistsReview={persistsToServer && !assignment.isPrototypeOnly}
            supportsMarks={supportsMarks}
            supportsUnderReview={supportsUnderReview}
            isUpcomingBatch={isUpcomingBatch}
            onDownloadSubmissionFile={(sub, inline) =>
              onDownloadResource({
                id: sub.id,
                downloadUrl: sub.downloadUrl,
                fileName: sub.fileName,
                mimeType: sub.mimeType,
                title: `${sub.studentName} - ${assignment.title}`,
                inline,
                scope: "submission",
              })
            }
            onMarkUnderReview={onMarkUnderReview}
            onSaveReview={onSaveReview}
          />
        )}

        {role === "student" && (
          <>
            {isUpcomingBatch ? (
              <div
                role="note"
                style={{
                  padding: "var(--space-3) var(--space-4)",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-surface-muted)",
                  border: "1px solid var(--color-border)",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-primary)",
                }}
              >
                Submissions and downloads are closed while this batch is marked Upcoming.
              </div>
            ) : (
              <SubmissionUpload
                assignment={assignment}
                existingSubmission={studentSubmission}
                persistsToServer={persistsToServer && !assignment.isPrototypeOnly}
                onDraftTyping={onDraftTyping}
                onSubmitWork={onSubmitWork}
              />
            )}
            {studentSubmission && studentSubmission.hasFile && studentSubmission.downloadUrl &&
              renderAttachmentBar(
                "Submitted File",
                studentSubmission.fileName ?? "Submission Attachment",
                studentSubmission.id,
                studentSubmission.downloadUrl,
                studentSubmission.mimeType,
                `${studentSubmission.studentName} - ${assignment.title}`,
                "submission"
              )}
            {studentSubmission?.workflowStatus === "reviewed" && (
              <div style={{ padding: "var(--space-3) var(--space-4)", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-success-bg)", border: "1px solid var(--color-success-border)", fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                <strong>Faculty Evaluation:</strong>{" "}
                {studentSubmission.marksAwarded !== null && studentSubmission.marksAwarded !== undefined
                  ? `${studentSubmission.marksAwarded} / ${assignment.maxMarks} Marks - `
                  : ""}
                {studentSubmission.feedback ?? "Reviewed"}
              </div>
            )}
            <SubmissionTimeline
              entries={
                studentSubmission?.timeline ?? [
                  {
                    id: `${assignment.id}-assigned`,
                    label: "Assignment Published",
                    status: "published",
                    timestamp: assignment.publishedAt.slice(0, 16).replace("T", " "),
                    actorName: assignment.teacherName,
                    note: assignment.dueOn
                      ? `Due ${formatDueSummary(assignment.dueOn, assignment.dueTime)}`
                      : undefined,
                  },
                ]
              }
            />
          </>
        )}

        {role === "parent" && (
          <>
            <div style={{ padding: "var(--space-3) var(--space-4)", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-surface-muted)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
              <strong>Guardian Progress View (Read-Only):</strong>{" "}
              Parents can review homework details, submission status, marks, and faculty remarks. Homework submissions are made from the student portal.
              {studentSubmission ? (
                <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px solid var(--color-border-subtle)" }}>
                  <div>
                    <strong>Latest Submission:</strong> {studentSubmission.submittedAt.slice(0, 16).replace("T", " ")}
                    {studentSubmission.marksAwarded !== null && studentSubmission.marksAwarded !== undefined
                      ? ` - Score: ${studentSubmission.marksAwarded} / ${assignment.maxMarks} Marks`
                      : ""}
                  </div>
                  <p style={{ margin: "4px 0 0" }}>{studentSubmission.answerText}</p>
                  {studentSubmission.hasFile && studentSubmission.downloadUrl && (
                    <div style={{ marginTop: "8px" }}>
                      {renderAttachmentBar(
                        "Submitted File",
                        studentSubmission.fileName ?? "Submission Attachment",
                        studentSubmission.id,
                        studentSubmission.downloadUrl,
                        studentSubmission.mimeType,
                        `${studentSubmission.studentName} - ${assignment.title}`,
                        "submission"
                      )}
                    </div>
                  )}
                  {studentSubmission.feedback && (
                    <div style={{ marginTop: "4px", color: "var(--color-success)" }}>
                      <strong>Teacher Feedback:</strong> {studentSubmission.feedback}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ marginTop: "6px", color: "var(--color-neutral-dark)" }}>
                  No submission recorded yet for this assignment.
                </div>
              )}
            </div>
            <SubmissionTimeline
              entries={
                studentSubmission?.timeline ?? [
                  {
                    id: `${assignment.id}-assigned`,
                    label: "Assignment Published",
                    status: "published",
                    timestamp: assignment.publishedAt.slice(0, 16).replace("T", " "),
                    actorName: assignment.teacherName,
                  },
                ]
              }
            />
          </>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        </div>
      </div>
    </div>
  );
}
