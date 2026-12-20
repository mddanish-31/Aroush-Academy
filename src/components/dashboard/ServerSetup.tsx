"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { MetricCard } from "./MetricCard";

type Named = { id: string; name: string; is_active?: boolean; code?: string; status?: string };
type Batch = Named & { class_id: string; board_id: string | null; subject_id: string; teacher_id: string; capacity: number; updated_at: string };
type Student = Named & { admission_number: string; class_id: string; board_id: string; updated_at: string };
type Enrollment = { id: string; student_id: string; batch_id: string; status: string; updated_at: string };
type Setup = {
  classes: Named[];
  boards: Named[];
  subjects: Named[];
  teachers: Named[];
  students: Student[];
  teacherSubjects: { teacher_id: string; subject_id: string }[];
  batches: Batch[];
  enrollments: Enrollment[];
};

type SetupTab = "batches" | "class" | "board" | "subject" | "qualifications";

export function ServerSetup({ view = "setup" }: { view?: "directory" | "setup" }) {
  const [data, setData] = useState<Setup | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [directoryTab, setDirectoryTab] = useState<"students" | "faculty">("students");
  const [setupTab, setSetupTab] = useState<SetupTab>("batches");
  const pending = useRef(false);
  const latest = useRef(0);
  const [classId, setClassId] = useState("");
  const [boardId, setBoardId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [batchId, setBatchId] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const current = ++latest.current;
    try {
      const response = await fetch("/api/admin/setup", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        throw new Error(
          response.status === 401
            ? "Sign in to manage academy setup."
            : response.status === 403
              ? "You cannot manage academy setup."
              : "Could not load academy setup."
        );
      }
      if (current === latest.current && !signal?.aborted) {
        setData(result);
        setError("");
      }
    } catch (cause) {
      if (current === latest.current && !signal?.aborted) {
        setError(cause instanceof Error ? cause.message : "Could not load academy setup.");
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  async function save(payload: Record<string, unknown>, method: "POST" | "PATCH" = "POST") {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/setup", {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        throw new Error(
          response.status === 409
            ? "This record changed or already exists. Reload before editing."
            : response.status === 400
              ? "Check the selected records and required fields."
              : response.status === 401
                ? "Sign in before saving."
                : response.status === 403
                  ? "You cannot change academy setup."
                  : "Could not save. Try again later."
        );
      }
      setNotice("Saved to the academy database.");
      await load();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const options = (items: Named[], placeholder: string) => (
    <>
      <option value="">{placeholder}</option>
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
          {item.status === "inactive" || item.is_active === false ? " (inactive)" : ""}
        </option>
      ))}
    </>
  );
  const active = (items: Named[]) => items.filter((item) => item.is_active !== false && item.status !== "inactive");
  const selectedStudent = data?.students.find((item) => item.id === studentId);
  const eligibleBatches =
    data?.batches.filter(
      (item) =>
        item.status === "active" &&
        item.class_id === selectedStudent?.class_id &&
        item.board_id === selectedStudent?.board_id
    ) ?? [];
  const teacherOptions =
    data?.teachers.filter(
      (item) =>
        item.status === "active" &&
        data.teacherSubjects.some((entry) => entry.teacher_id === item.id && entry.subject_id === subjectId)
    ) ?? [];
  const q = search.trim().toLowerCase();
  const filteredStudents =
    data?.students.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.admission_number.toLowerCase().includes(q)
    ) ?? [];
  const filteredTeachers =
    data?.teachers.filter((t) => !q || t.name.toLowerCase().includes(q)) ?? [];

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      {data && (
        <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
          <MetricCard metric={{ id: "st-students", label: "Students", value: String(data.students.length), delta: `${active(data.students).length} Active`, deltaType: "positive" }} />
          <MetricCard metric={{ id: "st-teachers", label: "Faculty", value: String(data.teachers.length), delta: `${active(data.teachers).length} Active`, deltaType: "positive" }} />
          <MetricCard metric={{ id: "st-batches", label: "Batches", value: String(data.batches.length), delta: `${data.batches.filter((b) => b.status === "active").length} Active`, deltaType: "neutral" }} />
          <MetricCard metric={{ id: "st-enrol", label: "Active Enrollments", value: String(data.enrollments.filter((e) => e.status === "active").length), delta: `${data.subjects.filter((s) => s.is_active).length} Subjects`, deltaType: "neutral" }} />
        </div>
      )}

      <Card padding="md" style={{ borderLeft: "4px solid var(--color-accent)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div>
            <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
              {view === "directory" ? "Students & Faculty Directory" : "Academic Setup & Batches"}
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              {view === "directory"
                ? "Browse student and faculty records, update class or board placement, and enroll students into batches."
                : "Configure academic classes, boards, subjects, teacher qualifications, and active batches."}
            </p>
          </div>
          {view === "directory" && (
            <input
              type="search"
              aria-label="Search students and faculty"
              placeholder="Search name or admission no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="server-field"
              style={{ maxWidth: "260px" }}
            />
          )}
        </div>

        {data && view === "directory" && (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "var(--space-4)" }}>
            <button type="button" className={`server-subtab-btn ${directoryTab === "students" ? "is-active" : ""}`} onClick={() => setDirectoryTab("students")}>
              Students Directory ({filteredStudents.length})
            </button>
            <button type="button" className={`server-subtab-btn ${directoryTab === "faculty" ? "is-active" : ""}`} onClick={() => setDirectoryTab("faculty")}>
              Faculty Directory ({filteredTeachers.length})
            </button>
          </div>
        )}

        {data && view === "setup" && (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "var(--space-4)" }}>
            <button type="button" className={`server-subtab-btn ${setupTab === "batches" ? "is-active" : ""}`} onClick={() => setSetupTab("batches")}>
              Batches ({data.batches.length})
            </button>
            <button type="button" className={`server-subtab-btn ${setupTab === "class" ? "is-active" : ""}`} onClick={() => setSetupTab("class")}>
              Classes ({data.classes.length})
            </button>
            <button type="button" className={`server-subtab-btn ${setupTab === "board" ? "is-active" : ""}`} onClick={() => setSetupTab("board")}>
              Boards ({data.boards.length})
            </button>
            <button type="button" className={`server-subtab-btn ${setupTab === "subject" ? "is-active" : ""}`} onClick={() => setSetupTab("subject")}>
              Subjects ({data.subjects.length})
            </button>
            <button type="button" className={`server-subtab-btn ${setupTab === "qualifications" ? "is-active" : ""}`} onClick={() => setSetupTab("qualifications")}>
              Faculty Qualifications ({data.teacherSubjects.length})
            </button>
          </div>
        )}

        {error && (
          <div role="alert" style={{ marginTop: "var(--space-3)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
            {error}{" "}
            <Button size="sm" variant="secondary" onClick={() => { void load(); }}>
              Retry
            </Button>
          </div>
        )}
        {notice && (
          <p role="status" style={{ marginTop: "var(--space-3)", marginBottom: 0, color: "var(--color-success)", fontSize: "var(--text-xs)" }}>
            {notice}
          </p>
        )}
        {!data && !error && (
          <p role="status" style={{ marginTop: "var(--space-3)", marginBottom: 0, fontSize: "var(--text-xs)" }}>
            Loading academy records...
          </p>
        )}
      </Card>

      {data && view === "directory" && directoryTab === "faculty" && (
        <Card padding="lg">
          <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>
            Faculty ({filteredTeachers.length})
          </h3>
          {filteredTeachers.length === 0 ? (
            <p style={{ fontSize: "var(--text-sm)", margin: 0 }}>No matching teacher profiles.</p>
          ) : (
            <div className="server-table-wrap">
              <table className="server-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Qualified Subjects</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeachers.map((teacher) => {
                    const subjects = data.teacherSubjects
                      .filter((row) => row.teacher_id === teacher.id)
                      .map((row) => data.subjects.find((s) => s.id === row.subject_id)?.name)
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <tr key={teacher.id}>
                        <td><strong>{teacher.name}</strong></td>
                        <td style={{ fontSize: "var(--text-xs)" }}>{subjects || "None assigned"}</td>
                        <td>
                          <Badge variant={teacher.status === "active" ? "success" : "neutral"} size="sm">
                            {teacher.status ?? "unknown"}
                          </Badge>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {teacher.status === "active" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busy}
                              onClick={() => {
                                void save({ kind: "teacher", id: teacher.id, version: "active", status: "inactive" }, "PATCH");
                              }}
                            >
                              Deactivate
                            </Button>
                          )}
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

      {data && view === "directory" && directoryTab === "students" && (
        <>
          <Card padding="lg">
            <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>
              Students ({filteredStudents.length})
            </h3>
            {filteredStudents.length === 0 ? (
              <p style={{ fontSize: "var(--text-sm)", margin: 0 }}>No matching student records.</p>
            ) : (
              <div className="server-table-wrap">
                <table className="server-table">
                  <thead>
                    <tr>
                      <th>Admission No</th>
                      <th>Student</th>
                      <th>Class / Board</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((student) => (
                      <tr key={student.id}>
                        <td style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-xs)", fontWeight: 600 }}>
                          {student.admission_number}
                        </td>
                        <td><strong>{student.name}</strong></td>
                        <td style={{ fontSize: "var(--text-xs)" }}>
                          {data.classes.find((c) => c.id === student.class_id)?.name ?? "-"} /{" "}
                          {data.boards.find((b) => b.id === student.board_id)?.name ?? "-"}
                        </td>
                        <td>
                          <Badge variant={student.status === "active" ? "success" : "neutral"} size="sm">
                            {student.status ?? "unknown"}
                          </Badge>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <Button
                            size="sm"
                            variant={studentId === student.id ? "primary" : "secondary"}
                            onClick={() => {
                              setStudentId(student.id);
                              setBatchId("");
                            }}
                          >
                            {studentId === student.id ? "Selected" : "Manage"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card padding="lg">
            <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>
              Manage student placement &amp; enrollments
            </h3>
            <label className="server-label" style={{ maxWidth: "420px" }}>
              Select student
              <select
                name="studentId"
                className="server-field"
                value={studentId}
                onChange={(event) => {
                  setStudentId(event.target.value);
                  setBatchId("");
                }}
              >
                {options(
                  data.students.map((item) => ({ ...item, name: `${item.name} (${item.admission_number})` })),
                  "Select student"
                )}
              </select>
            </label>
            {selectedStudent && (
              <div style={{ marginTop: "var(--space-4)", display: "grid", gap: "var(--space-4)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <Badge variant={selectedStudent.status === "active" ? "success" : "neutral"} size="sm">
                    {selectedStudent.status}
                  </Badge>
                  <span style={{ fontSize: "var(--text-xs)" }}>
                    Enrollments:{" "}
                    {data.enrollments
                      .filter((entry) => entry.student_id === selectedStudent.id)
                      .map((entry) => `${data.batches.find((item) => item.id === entry.batch_id)?.name ?? "Unknown batch"} (${entry.status})`)
                      .join(", ") || "None"}
                  </span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                  {data.enrollments
                    .filter((entry) => entry.student_id === selectedStudent.id && entry.status === "active")
                    .map((entry) => (
                      <Button
                        key={entry.id}
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          void save({ kind: "enrollment", id: entry.id, version: entry.updated_at, status: "paused" }, "PATCH");
                        }}
                      >
                        Pause {data.batches.find((item) => item.id === entry.batch_id)?.name ?? "enrollment"}
                      </Button>
                    ))}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = Object.fromEntries(new FormData(event.currentTarget));
                    void save(
                      {
                        kind: "student",
                        id: selectedStudent.id,
                        version: selectedStudent.updated_at,
                        classId: fields.classId,
                        boardId: fields.boardId,
                      },
                      "PATCH"
                    ).then((ok) => {
                      if (ok) setBatchId("");
                    });
                  }}
                  className="server-form-grid"
                >
                  <label className="server-label">
                    Class
                    <select className="server-field" required name="classId" defaultValue={selectedStudent.class_id} key={`${selectedStudent.id}:class`}>
                      {options(active(data.classes), "Select class")}
                    </select>
                  </label>
                  <label className="server-label">
                    Board
                    <select className="server-field" required name="boardId" defaultValue={selectedStudent.board_id} key={`${selectedStudent.id}:board`}>
                      {options(active(data.boards), "Select board")}
                    </select>
                  </label>
                  <div>
                    <Button type="submit" size="sm" disabled={busy}>Update placement</Button>
                  </div>
                </form>
                {selectedStudent.status === "active" && (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        void save(
                          {
                            kind: "student",
                            id: selectedStudent.id,
                            version: selectedStudent.updated_at,
                            classId: selectedStudent.class_id,
                            boardId: selectedStudent.board_id,
                            status: "inactive",
                          },
                          "PATCH"
                        );
                      }}
                    >
                      Deactivate student
                    </Button>
                  </div>
                )}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = Object.fromEntries(new FormData(event.currentTarget));
                    void save({
                      kind: "enrollment",
                      studentId: selectedStudent.id,
                      batchId,
                      monthlyFeePaise: Math.round(Number(fields.monthlyFee) * 100),
                    }).then((ok) => {
                      if (ok) setBatchId("");
                    });
                  }}
                  className="server-form-grid"
                >
                  <label className="server-label">
                    Batch matching class and board
                    <select name="batchId" className="server-field" value={batchId} required onChange={(event) => setBatchId(event.target.value)}>
                      {options(eligibleBatches, "Select batch")}
                    </select>
                  </label>
                  <label className="server-label">
                    Monthly fee in rupees
                    <input className="server-field" required type="number" min={0} step="0.01" name="monthlyFee" />
                  </label>
                  <div>
                    <Button type="submit" size="sm" disabled={busy || selectedStudent.status !== "active"}>
                      Enroll student
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </Card>
        </>
      )}

      {data && view === "setup" && (setupTab === "class" || setupTab === "board" || setupTab === "subject") && (
        <Card padding="lg">
          {(() => {
            const kind = setupTab;
            const list = kind === "class" ? data.classes : kind === "board" ? data.boards : data.subjects;
            return (
              <>
                <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-2)" }}>
                  Academic {kind} catalog
                </h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
                  {list.length === 0 ? (
                    <span style={{ fontSize: "var(--text-sm)" }}>No {kind} records yet.</span>
                  ) : (
                    list.map((item) => (
                      <div key={item.id} style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 10px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)" }}>
                        <strong>{item.name}</strong>
                        <Badge variant={item.is_active ? "success" : "neutral"} size="sm">
                          {item.is_active ? "Active" : "Inactive"}
                        </Badge>
                        {item.is_active && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => {
                              void save({ kind, id: item.id, version: "active", status: "inactive" }, "PATCH");
                            }}
                          >
                            Archive
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    void save({ kind, ...Object.fromEntries(new FormData(form)) }).then((ok) => {
                      if (ok) form.reset();
                    });
                  }}
                  className="server-form-grid"
                >
                  <label className="server-label">
                    Name
                    <input className="server-field" required minLength={2} maxLength={100} name="name" />
                  </label>
                  <label className="server-label">
                    Code
                    <input className="server-field" required minLength={2} maxLength={50} name="code" />
                  </label>
                  <div>
                    <Button type="submit" size="sm" disabled={busy}>Add {kind}</Button>
                  </div>
                </form>
              </>
            );
          })()}
        </Card>
      )}

      {data && view === "setup" && setupTab === "qualifications" && (
        <Card padding="lg">
          <h3 style={{ fontSize: "var(--text-base)", marginBottom: "4px" }}>
            Teacher subject qualifications
          </h3>
          <p style={{ fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
            Provision teacher accounts in Account before assigning subjects here.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save({ kind: "teacherSubject", ...Object.fromEntries(new FormData(event.currentTarget)) });
            }}
            className="server-form-grid"
          >
            <label className="server-label">
              Teacher
              <select required name="teacherId" className="server-field" defaultValue="">
                {options(active(data.teachers), "Select teacher")}
              </select>
            </label>
            <label className="server-label">
              Subject
              <select required name="subjectId" className="server-field" defaultValue="">
                {options(active(data.subjects), "Select subject")}
              </select>
            </label>
            <div>
              <Button type="submit" size="sm" disabled={busy}>Add qualification</Button>
            </div>
          </form>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", marginTop: "var(--space-4)" }}>
            {data.teacherSubjects.map((row) => {
              const assigned = data.batches.some(
                (batch) =>
                  batch.teacher_id === row.teacher_id &&
                  batch.subject_id === row.subject_id &&
                  (batch.status === "active" || batch.status === "upcoming")
              );
              const teacher = data.teachers.find((item) => item.id === row.teacher_id)?.name ?? "Teacher";
              const subject = data.subjects.find((item) => item.id === row.subject_id)?.name ?? "Subject";
              return (
                <Button
                  key={`${row.teacher_id}:${row.subject_id}`}
                  size="sm"
                  variant="secondary"
                  disabled={busy || assigned}
                  title={assigned ? "Reassign or archive active batches first" : undefined}
                  onClick={() => {
                    void save(
                      {
                        kind: "teacherSubject",
                        teacherId: row.teacher_id,
                        subjectId: row.subject_id,
                        version: "present",
                        status: "removed",
                      },
                      "PATCH"
                    );
                  }}
                >
                  Remove {teacher} - {subject}
                </Button>
              );
            })}
          </div>
        </Card>
      )}

      {data && view === "setup" && setupTab === "batches" && (
        <Card padding="lg">
          <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>
            Batches ({data.batches.length})
          </h3>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const fields = Object.fromEntries(new FormData(form));
              void save({ kind: "batch", ...fields, capacity: Number(fields.capacity) }).then((ok) => {
                if (ok) form.reset();
              });
            }}
            className="server-form-grid"
            style={{ marginBottom: "var(--space-5)" }}
          >
            <label className="server-label">
              Name
              <input className="server-field" required minLength={2} maxLength={255} name="name" />
            </label>
            <label className="server-label">
              Class
              <select
                required
                name="classId"
                className="server-field"
                value={classId}
                onChange={(event) => {
                  setClassId(event.target.value);
                  setBoardId("");
                }}
              >
                {options(active(data.classes), "Select class")}
              </select>
            </label>
            <label className="server-label">
              Board
              <select required name="boardId" className="server-field" value={boardId} onChange={(event) => setBoardId(event.target.value)} disabled={!classId}>
                {options(active(data.boards), "Select board")}
              </select>
            </label>
            <label className="server-label">
              Subject
              <select required name="subjectId" className="server-field" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
                {options(active(data.subjects), "Select subject")}
              </select>
            </label>
            <label className="server-label">
              Teacher
              <select required name="teacherId" className="server-field" defaultValue="" key={subjectId} disabled={!subjectId}>
                {options(teacherOptions, "Select qualified teacher")}
              </select>
            </label>
            <label className="server-label">
              Capacity
              <input className="server-field" type="number" min={1} max={500} required name="capacity" />
            </label>
            <div>
              <Button type="submit" size="sm" disabled={busy}>Create batch</Button>
            </div>
          </form>

          <div className="server-table-wrap">
            <table className="server-table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Subject</th>
                  <th>Instructor</th>
                  <th>Capacity</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.batches.map((batch) => (
                  <tr key={batch.id}>
                    <td><strong>{batch.name}</strong></td>
                    <td style={{ fontSize: "var(--text-xs)" }}>{data.subjects.find((s) => s.id === batch.subject_id)?.name ?? "-"}</td>
                    <td style={{ fontSize: "var(--text-xs)" }}>{data.teachers.find((t) => t.id === batch.teacher_id)?.name ?? "-"}</td>
                    <td style={{ fontSize: "var(--text-xs)" }}>{batch.capacity} seats</td>
                    <td>
                      <Badge variant={batch.status === "active" ? "success" : "neutral"} size="sm">
                        {batch.status}
                      </Badge>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {batch.status !== "archived" && (
                        <div style={{ display: "inline-flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
                          <select
                            aria-label={`Reassign ${batch.name}`}
                            className="server-field"
                            style={{ maxWidth: "180px" }}
                            defaultValue={batch.teacher_id}
                            key={`${batch.id}:${batch.teacher_id}`}
                            onChange={(event) => {
                              if (event.target.value !== batch.teacher_id) {
                                void save({ kind: "batch", id: batch.id, version: batch.updated_at, teacherId: event.target.value }, "PATCH");
                              }
                            }}
                          >
                            {options(
                              data.teachers.filter(
                                (teacher) =>
                                  teacher.id === batch.teacher_id ||
                                  (teacher.status === "active" &&
                                    data.teacherSubjects.some(
                                      (row) => row.teacher_id === teacher.id && row.subject_id === batch.subject_id
                                    ))
                              ),
                              "Select teacher"
                            )}
                          </select>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => {
                              void save({ kind: "batch", id: batch.id, version: batch.updated_at, status: "archived" }, "PATCH");
                            }}
                          >
                            Archive
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
