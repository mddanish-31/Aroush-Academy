"use client";

import React, { useEffect, useMemo, useState } from "react";
import { MessageSquarePlus, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type {
  WorkspaceBatchSummary,
  WorkspaceRemarkItem,
} from "@/lib/workspace";
import type { UserRole } from "@/types";

export interface StudentRemarksModuleProps {
  role: UserRole;
  studentId?: string;
}

function formatIstDateTime(value: string): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StudentRemarksModule({ role, studentId }: StudentRemarksModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isTeacher = role === "teacher";
  const isParent = role === "parent";
  const isStudent = role === "student";
  const isAdmin = role === "academy-admin";

  const [batches, setBatches] = useState<WorkspaceBatchSummary[]>([]);
  const [rosters, setRosters] = useState<
    { batchId: string; id: string; name: string; admissionNumber: string }[]
  >([]);
  const [remarks, setRemarks] = useState<WorkspaceRemarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [body, setBody] = useState("");
  const [filterBatchId, setFilterBatchId] = useState("all");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!caps.supportsStudentRemarks) return;
    const controller = new AbortController();
    let active = true;

    void Promise.resolve().then(() => {
      if (!active || controller.signal.aborted) return;
      if ((isStudent || isParent) && !studentId) {
        setLoading(false);
        setError(null);
        setRemarks([]);
        return;
      }

      setLoading(true);
      setError(null);

      void workspace
        .readAcademic({
          studentId: isParent ? studentId : undefined,
          signal: controller.signal,
        })
        .then((res) => {
          if (!active || controller.signal.aborted) return;
          if (!res.ok) {
            setError(res.error || "Unable to load student remarks.");
            setLoading(false);
            return;
          }
          setBatches(res.data.batches);
          const nextRosters =
            res.data.batchRosters && res.data.batchRosters.length > 0
              ? res.data.batchRosters
              : res.data.selectedBatch
                ? res.data.roster.map((r) => ({
                    ...r,
                    batchId: res.data.selectedBatch as string,
                  }))
                : [];
          setRosters(nextRosters);
          setRemarks(res.data.remarks);
          setLoading(false);
        })
        .catch(() => {
          if (!active || controller.signal.aborted) return;
          setError("Unable to load student remarks.");
          setLoading(false);
        });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [caps.supportsStudentRemarks, isParent, isStudent, studentId, workspace, revision]);

  const activeTeacherBatches = useMemo(
    () => batches.filter((b) => b.status === "active"),
    [batches]
  );

  const effectiveBatchId = useMemo(() => {
    if (selectedBatchId && activeTeacherBatches.some((b) => b.id === selectedBatchId)) {
      return selectedBatchId;
    }
    return activeTeacherBatches[0]?.id ?? "";
  }, [activeTeacherBatches, selectedBatchId]);

  const studentsForBatch = useMemo(
    () => rosters.filter((row) => row.batchId === effectiveBatchId),
    [rosters, effectiveBatchId]
  );

  const effectiveStudentId = useMemo(() => {
    if (selectedStudentId && studentsForBatch.some((s) => s.id === selectedStudentId)) {
      return selectedStudentId;
    }
    return studentsForBatch[0]?.id ?? "";
  }, [studentsForBatch, selectedStudentId]);

  const batchById = useMemo(
    () => new Map(batches.map((b) => [b.id, b])),
    [batches]
  );

  const filteredRemarks = useMemo(() => {
    if (filterBatchId === "all") return remarks;
    return remarks.filter((item) => item.batchId === filterBatchId);
  }, [remarks, filterBatchId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isTeacher || submitting) return;
    const trimmed = body.trim();
    if (!effectiveBatchId) {
      setNotice({ type: "error", text: "Select an active batch first." });
      return;
    }
    if (!effectiveStudentId) {
      setNotice({ type: "error", text: "Select an actively enrolled student." });
      return;
    }
    if (trimmed.length === 0 || trimmed.length > 2000) {
      setNotice({ type: "error", text: "Remark text must be between 1 and 2000 characters." });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      const res = await workspace.createRemark({
        batchId: effectiveBatchId,
        studentId: effectiveStudentId,
        body: trimmed,
      });
      if (!res.ok) {
        setNotice({ type: "error", text: res.error || "Unable to save student remark." });
        return;
      }
      setBody("");
      setNotice({ type: "success", text: "Student remark saved." });
      setRevision((r) => r + 1);
    } catch {
      setNotice({ type: "error", text: "Unable to save student remark right now." });
    } finally {
      setSubmitting(false);
    }
  };

  if (!caps.supportsStudentRemarks) {
    return (
      <Card padding="lg">
        <h2 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 6px" }}>
          Student Remarks Unavailable
        </h2>
        <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
          Student remarks are enabled when connected to the academy database.
        </p>
      </Card>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                {isParent
                  ? "Ward Progress Remarks"
                  : isStudent
                    ? "Faculty Remarks & Feedback"
                    : isTeacher
                      ? "Student Remarks & Observations"
                      : "Student Remarks Oversight"}
              </h2>
              <Badge variant="accent" size="sm">
                {filteredRemarks.length} Recorded
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              {isTeacher
                ? "Record concise academic and classroom observations visible to the student, linked parent, and administration."
                : isAdmin
                  ? "Read-only oversight of faculty remarks across active and upcoming batches."
                  : "Chronological feedback shared by assigned subject faculty."}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRevision((r) => r + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} style={{ marginRight: "6px" }} />
            Refresh
          </Button>
        </div>
      </Card>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          style={{
            padding: "10px 14px",
            borderRadius: "var(--radius-sm)",
            fontSize: "var(--text-xs)",
            fontWeight: 600,
            border:
              notice.type === "error"
                ? "1px solid var(--color-error-border)"
                : "1px solid var(--color-success-border)",
            backgroundColor:
              notice.type === "error"
                ? "var(--color-error-bg)"
                : "var(--color-success-bg)",
            color:
              notice.type === "error"
                ? "var(--color-error)"
                : "var(--color-success)",
          }}
        >
          {notice.text}
        </div>
      )}

      {isTeacher && (
        <Card padding="md">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "var(--space-3)" }}>
            <MessageSquarePlus size={16} style={{ color: "var(--color-accent)", flexShrink: 0 }} aria-hidden="true" />
            <h3 style={{ fontSize: "var(--text-sm)", fontWeight: 700, margin: 0 }}>
              Post New Student Remark
            </h3>
          </div>
          {activeTeacherBatches.length === 0 ? (
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              No active batches are currently assigned to your faculty profile.
            </p>
          ) : (
            <form onSubmit={(e) => { void handleSubmit(e); }} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)" }}>
                <div>
                  <label htmlFor="remark-batch" className="server-label">
                    Assigned Batch
                  </label>
                  <select
                    id="remark-batch"
                    className="server-field"
                    value={effectiveBatchId}
                    onChange={(e) => {
                      setSelectedBatchId(e.target.value);
                      setSelectedStudentId("");
                    }}
                  >
                    {activeTeacherBatches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.name}
                        {batch.subjectName ? ` (${batch.subjectName})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="remark-student" className="server-label">
                    Enrolled Student
                  </label>
                  <select
                    id="remark-student"
                    className="server-field"
                    value={effectiveStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    disabled={studentsForBatch.length === 0}
                  >
                    {studentsForBatch.length === 0 ? (
                      <option value="">No active students enrolled</option>
                    ) : (
                      studentsForBatch.map((student) => (
                        <option key={student.id} value={student.id}>
                          {student.name} ({student.admissionNumber})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="remark-body" className="server-label">
                  Remark Note
                </label>
                <textarea
                  id="remark-body"
                  className="server-field"
                  rows={3}
                  maxLength={2000}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Share specific progress, classroom participation, or focus areas..."
                  style={{ resize: "vertical" }}
                />
                <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textAlign: "right", marginTop: "4px" }}>
                  {body.trim().length} / 2000 characters
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={submitting || !effectiveBatchId || !effectiveStudentId}
                >
                  {submitting ? "Saving..." : "Save Remark"}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-2)",
            marginBottom: "var(--space-3)",
          }}
        >
          <h3 style={{ fontSize: "var(--text-sm)", fontWeight: 700, margin: 0 }}>
            Recorded Remarks
          </h3>
          {batches.length > 1 && (
            <div style={{ minWidth: "200px" }}>
              <select
                aria-label="Filter remarks by batch"
                className="server-field"
                value={filterBatchId}
                onChange={(e) => setFilterBatchId(e.target.value)}
              >
                <option value="all">All Batches</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
            Loading remarks...
          </p>
        ) : error ? (
          <p role="alert" style={{ fontSize: "var(--text-xs)", color: "var(--color-error)", margin: 0 }}>
            {error}
          </p>
        ) : filteredRemarks.length === 0 ? (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
            No remarks have been recorded for this view yet.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            {filteredRemarks.map((item) => {
              const batch = item.batchId ? batchById.get(item.batchId) : undefined;
              return (
                <div
                  key={item.id}
                  style={{
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-md)",
                    backgroundColor: "var(--color-surface-muted)",
                    padding: "var(--space-3)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                        {item.studentName || "Student"}
                      </strong>
                      {batch && (
                        <Badge variant="neutral" size="sm">
                          {batch.name}
                          {batch.subjectName ? ` - ${batch.subjectName}` : ""}
                        </Badge>
                      )}
                    </div>
                    <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                      {formatIstDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p style={{ fontSize: "var(--text-xs)", color: "var(--color-primary)", margin: 0, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
