"use client";

import { useEffect, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

type Batch = {
  id: string;
  name: string;
  status: string;
  className: string;
  boardName: string | null;
  subjectName: string;
  teacherName?: string;
  enrollmentStatus?: string;
};
type Student = { id: string; name: string; admissionNumber: string; batchId: string };

export function ServerAssignments({ role, studentId }: { role: "teacher" | "student" | "parent"; studentId?: string }) {
  const [state, setState] = useState<{ batches: Batch[]; students: Student[] } | null>(null);
  const [error, setError] = useState("");
  const [selectedBatch, setSelectedBatch] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (role === "parent" && studentId) params.set("studentId", studentId);
    void fetch(`/api/assignments?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || result.ok !== true) {
          throw new Error(
            response.status === 401
              ? "Sign in to view assignments."
              : response.status === 403
                ? "This assignment is not available to your account."
                : response.status === 409
                  ? "Your account setup is incomplete."
                  : "Could not load assignments."
          );
        }
        if (!controller.signal.aborted) setState({ batches: result.batches, students: result.students ?? [] });
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load assignments.");
      });
    return () => controller.abort();
  }, [role, studentId, revision]);

  return (
    <Card padding="md">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
        <h2 style={{ fontSize: "var(--text-xl)", margin: 0 }}>
          {role === "teacher" ? "Assigned batches and students" : "Enrolled subjects and batches"}
        </h2>
        {role === "teacher" && (
          <label className="server-label" style={{ minWidth: "220px" }}>
            Filter by batch
            <select value={selectedBatch} onChange={(event) => setSelectedBatch(event.target.value)} className="server-field">
              <option value="">All assigned batches</option>
              {state?.batches.map((batch) => (
                <option key={batch.id} value={batch.id}>{batch.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!state && !error && <p role="status">Loading assignments...</p>}
      {error && (
        <p role="alert" style={{ color: "var(--color-danger)" }}>
          {error}{" "}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setState(null);
              setError("");
              setRevision((value) => value + 1);
            }}
          >
            Retry
          </Button>
        </p>
      )}
      {state && !state.batches.length && <p role="status">No assignments available.</p>}
      {state?.batches
        .filter((batch) => role !== "teacher" || !selectedBatch || batch.id === selectedBatch)
        .map((batch) => {
          const students = state.students.filter((student) => student.batchId === batch.id);
          return (
            <section key={batch.id} className="server-list-row" style={{ flexDirection: "column", gap: "var(--space-2)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", flexWrap: "wrap", gap: "var(--space-2)" }}>
                <div>
                  <h3 style={{ fontSize: "var(--text-lg)", margin: 0 }}>{batch.name}</h3>
                  <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)" }}>
                    {batch.className} | {batch.boardName ?? "Board not recorded"} | {batch.subjectName}
                  </p>
                </div>
                <Badge variant={batch.status === "active" ? "success" : "neutral"} size="sm">
                  {batch.status}
                </Badge>
              </div>
              {role !== "teacher" && (
                <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>
                  Teacher: <strong>{batch.teacherName}</strong> | Enrollment: {batch.enrollmentStatus}
                </p>
              )}
              {role === "teacher" &&
                (students.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>No active students enrolled.</p>
                ) : (
                  <div className="server-table-wrap">
                    <table className="server-table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Admission No</th>
                        </tr>
                      </thead>
                      <tbody>
                        {students.map((student) => (
                          <tr key={student.id}>
                            <td><strong>{student.name}</strong></td>
                            <td>{student.admissionNumber}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
            </section>
          );
        })}
    </Card>
  );
}
