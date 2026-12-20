"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Paperclip, Send, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatFileSize, validateStudyMaterialFile } from "@/lib/studyMaterialUtils";
import {
  SUBMISSION_MODE_LABELS,
  type HomeworkAssignmentViewModel,
  type HomeworkSubmissionViewModel,
} from "@/lib/homeworkUiTypes";

interface SubmissionUploadProps {
  assignment: HomeworkAssignmentViewModel;
  existingSubmission?: HomeworkSubmissionViewModel;
  persistsToServer: boolean;
  onDraftTyping: () => void;
  onSubmitWork: (payload: {
    postId: string;
    answerText: string;
    file: File | null;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
}

export function SubmissionUpload({
  assignment,
  existingSubmission,
  persistsToServer,
  onDraftTyping,
  onSubmitWork,
}: SubmissionUploadProps) {
  const [answerText, setAnswerText] = useState(existingSubmission?.answerText ?? "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allowText = assignment.submissionType !== "file_only";
  const allowFile = assignment.submissionType !== "text_only";

  const handleFileChange = (file?: File | null) => {
    if (!file) return;
    const validation = validateStudyMaterialFile(file);
    if (!validation.isValid) {
      setError(validation.error ?? "Invalid file selection.");
      setSelectedFile(null);
      return;
    }
    setError(null);
    setSelectedFile(file);
    onDraftTyping();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmation(null);

    const trimmed = answerText.trim();
    if (assignment.submissionType === "file_only" && !selectedFile && !existingSubmission?.fileName) {
      setError("This assignment requires a file attachment before submitting.");
      return;
    }
    if (assignment.submissionType === "text_only" && !trimmed) {
      setError("Enter your written response before submitting.");
      return;
    }
    if (!trimmed && !selectedFile) {
      setError("Provide a written answer or attach your work file before submitting.");
      return;
    }

    setSubmitting(true);
    const result = await onSubmitWork({
      postId: assignment.id,
      answerText: trimmed || `Uploaded file: ${selectedFile?.name ?? ""}`,
      file: selectedFile,
    });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? "Unable to submit homework.");
      return;
    }
    setSelectedFile(null);
    setConfirmation(
      result.message ??
        (persistsToServer
          ? "Homework submission uploaded and saved to the academy server."
          : "Homework submission saved to Demo storage across reloads and tabs.")
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        padding: "var(--space-4)",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--color-border)",
        backgroundColor: "var(--color-surface)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-3)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
        <h4 style={{ margin: 0, fontSize: "var(--text-xs)", fontWeight: 700, color: "var(--color-primary)" }}>
          {existingSubmission ? "Update Homework Submission" : "Submit Your Assignment"}
        </h4>
        <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
          Mode: {SUBMISSION_MODE_LABELS[assignment.submissionType]}
        </span>
      </div>

      {!persistsToServer && (
        <div
          style={{
            padding: "8px 10px",
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--brand-limestone-subtle)",
            border: "1px solid var(--color-border)",
            fontSize: "11px",
            color: "var(--color-primary)",
          }}
        >
          Demo Mode Persistence: Submissions and attachments save locally across reloads and browser tabs.
        </div>
      )}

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

      {confirmation && (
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
          <span>{confirmation}</span>
        </div>
      )}

      {allowText && (
        <div>
          <label
            htmlFor={`submission-answer-${assignment.id}`}
            style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px", color: "var(--color-primary)" }}
          >
            Written Answer / Notes {assignment.submissionType === "text_only" ? "*" : "(Optional if file attached)"}
          </label>
          <textarea
            id={`submission-answer-${assignment.id}`}
            rows={4}
            value={answerText}
            onChange={(e) => {
              setAnswerText(e.target.value);
              onDraftTyping();
            }}
            placeholder="Write your answers, reasoning steps, or notes for your teacher..."
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border)",
              fontSize: "var(--text-xs)",
              backgroundColor: "var(--color-surface)",
              color: "var(--color-primary)",
              lineHeight: 1.5,
            }}
          />
        </div>
      )}

      {allowFile && (
        <div>
          <label
            htmlFor={`submission-file-${assignment.id}`}
            style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px", color: "var(--color-primary)" }}
          >
            Attachment (PDF, DOCX, PPTX, JPG, PNG up to 15 MB) {assignment.submissionType === "file_only" ? "*" : ""}
          </label>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              padding: "8px 10px",
              borderRadius: "var(--radius-sm)",
              border: "1px dashed var(--color-border)",
              backgroundColor: "var(--color-surface-muted)",
            }}
          >
            <span style={{ fontSize: "11px", color: "var(--color-primary)", display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Paperclip size={13} aria-hidden="true" />
              <span>
                {selectedFile
                  ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                  : existingSubmission?.fileName
                    ? `Previously uploaded: ${existingSubmission.fileName}`
                    : "No file selected"}
              </span>
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <label
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "var(--color-accent)",
                  cursor: "pointer",
                  padding: "4px 8px",
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-surface)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <Upload size={12} aria-hidden="true" />
                <span>Choose File</span>
                <input
                  id={`submission-file-${assignment.id}`}
                  type="file"
                  accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                  style={{ display: "none" }}
                />
              </label>
              {selectedFile && (
                <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedFile(null)}>
                  Clear
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
          <Send size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
          {submitting ? "Submitting..." : existingSubmission ? "Resubmit Homework" : "Submit Homework"}
        </Button>
      </div>
    </form>
  );
}
