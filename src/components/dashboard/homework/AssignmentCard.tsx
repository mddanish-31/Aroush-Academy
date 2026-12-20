"use client";

import React from "react";
import {
  Archive,
  Calendar,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  formatDueSummary,
  SUBMISSION_MODE_LABELS,
  type AssignmentLifecycleStatus,
  type HomeworkAssignmentViewModel,
  type HomeworkSubmissionViewModel,
} from "@/lib/homeworkUiTypes";
import type { UserRole } from "@/types";
import { AssignmentStatusBadge } from "./AssignmentStatusBadge";

interface AssignmentCardProps {
  role: UserRole;
  assignment: HomeworkAssignmentViewModel;
  displayStatus: AssignmentLifecycleStatus;
  studentSubmission?: HomeworkSubmissionViewModel;
  totalSubmissionsCount?: number;
  pendingReviewsCount?: number;
  busy?: boolean;
  showMaxMarks?: boolean;
  onInspect: () => void;
  onEdit?: () => void;
  onTogglePublish?: () => void;
  onToggleArchive?: () => void;
  onDelete?: () => void;
}

export function AssignmentCard({
  role,
  assignment,
  displayStatus,
  studentSubmission,
  totalSubmissionsCount = 0,
  pendingReviewsCount = 0,
  busy = false,
  showMaxMarks = true,
  onInspect,
  onEdit,
  onTogglePublish,
  onToggleArchive,
  onDelete,
}: AssignmentCardProps) {
  const canManage = (role === "academy-admin" || role === "teacher") && assignment.canManage;

  return (
    <article
      style={{
        backgroundColor: "var(--color-surface)",
        border: assignment.archived
          ? "1px dashed var(--color-border)"
          : "1px solid var(--color-border)",
        borderRadius: "var(--radius-md)",
        padding: "var(--space-4)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: "var(--space-3)",
        boxShadow: "var(--shadow-sm)",
        opacity: assignment.archived ? 0.78 : 1,
      }}
    >
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "8px",
            marginBottom: "8px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
            <AssignmentStatusBadge status={displayStatus} />
            {showMaxMarks && (
              <Badge variant="neutral" size="sm">
                Max {assignment.maxMarks} Marks
              </Badge>
            )}
            {assignment.archived && (
              <Badge variant="warning" size="sm">
                Archived
              </Badge>
            )}
            {assignment.isPrototypeOnly && (
              <Badge variant="accent" size="sm">
                UI Preview
              </Badge>
            )}
          </div>

          {canManage && (
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              {onTogglePublish && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onTogglePublish}
                  aria-label={
                    assignment.publicationStatus === "draft"
                      ? `Publish ${assignment.title}`
                      : `Unpublish ${assignment.title}`
                  }
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    color: "var(--color-primary)",
                    backgroundColor: "var(--color-surface-muted)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "2px 6px",
                    cursor: "pointer",
                  }}
                >
                  {assignment.publicationStatus === "draft" ? "Publish" : "Unpublish"}
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEdit}
                  aria-label={`Edit ${assignment.title}`}
                  style={{
                    backgroundColor: "var(--color-surface-muted)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "4px",
                    cursor: "pointer",
                    color: "var(--color-primary)",
                  }}
                >
                  <Edit3 size={12} aria-hidden="true" />
                </button>
              )}
              {onToggleArchive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onToggleArchive}
                  aria-label={
                    assignment.archived
                      ? `Restore ${assignment.title}`
                      : `Archive ${assignment.title}`
                  }
                  style={{
                    backgroundColor: "var(--color-surface-muted)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "4px",
                    cursor: "pointer",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  <Archive size={12} aria-hidden="true" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onDelete}
                  aria-label={`Delete ${assignment.title}`}
                  style={{
                    backgroundColor: "var(--color-danger-bg)",
                    border: "1px solid var(--color-danger-border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "4px",
                    cursor: busy ? "not-allowed" : "pointer",
                    color: "var(--color-danger)",
                  }}
                >
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <h3
          style={{
            margin: "0 0 4px",
            fontSize: "var(--text-sm)",
            fontWeight: 700,
            color: "var(--color-primary)",
            lineHeight: 1.4,
            overflowWrap: "break-word",
          }}
        >
          {assignment.title}
        </h3>

        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginBottom: "6px" }}>
          <strong>{assignment.subjectName}</strong>
          {assignment.className ? ` - ${assignment.className}` : ""} - {assignment.batchName}
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            fontSize: "11px",
            color: "var(--color-neutral-dark)",
            marginBottom: "8px",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <GraduationCap size={12} aria-hidden="true" />
            <span>{assignment.teacherName}</span>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Calendar size={12} aria-hidden="true" />
            <span>{formatDueSummary(assignment.dueOn, assignment.dueTime)}</span>
          </span>
        </div>

        <p
          style={{
            margin: "0 0 8px",
            fontSize: "11px",
            color: "var(--color-primary)",
            lineHeight: 1.45,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {assignment.instructions || "Review assignment prompt and submit before deadline."}
        </p>

        {studentSubmission && (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--color-surface-muted)",
              border: "1px solid var(--color-border-subtle)",
              fontSize: "11px",
              color: "var(--color-primary)",
            }}
          >
            <div>
              <strong>Submission:</strong>{" "}
              {studentSubmission.submittedAt.slice(0, 16).replace("T", " ")}
              {studentSubmission.marksAwarded !== null && studentSubmission.marksAwarded !== undefined
                ? ` - Score: ${studentSubmission.marksAwarded}/${assignment.maxMarks}`
                : ""}
            </div>
            {studentSubmission.feedback && (
              <div style={{ marginTop: "3px", color: "var(--brand-sage-deep)" }}>
                <strong>Faculty Feedback:</strong> {studentSubmission.feedback}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        style={{
          borderTop: "1px solid var(--color-border-subtle)",
          paddingTop: "var(--space-2)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {role === "academy-admin" || role === "teacher" ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Users size={12} aria-hidden="true" />
              <span>{totalSubmissionsCount} submitted ({pendingReviewsCount} pending review)</span>
            </span>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <FileText size={12} aria-hidden="true" />
              <span>{SUBMISSION_MODE_LABELS[assignment.submissionType]}</span>
            </span>
          )}
        </div>

        <Button
          type="button"
          variant={role === "student" && !studentSubmission ? "primary" : "secondary"}
          size="sm"
          onClick={onInspect}
          aria-label={
            role === "student" && !studentSubmission
              ? `Open & Submit ${assignment.title}`
              : `Inspect Details for ${assignment.title}`
          }
        >
          {role === "student" && !studentSubmission ? (
            <>
              <Send size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
              Open &amp; Submit
            </>
          ) : (
            <>
              <Eye size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
              Inspect Details
            </>
          )}
        </Button>
      </div>
    </article>
  );
}
