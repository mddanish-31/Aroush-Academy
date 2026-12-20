"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ServerMaterialsView, type ServerBatch, type ServerPost, type ServerSubmission } from "./ServerMaterialsView";

type Role = "academy-admin" | "teacher" | "student" | "parent";
type View = "attendance" | "timetable" | "materials" | "notices" | "results" | "remarks";
type AcademicData = {
  batches: ServerBatch[];
  posts: ServerPost[];
  submissions: ServerSubmission[];
  events: { id: string; batchId: string; title: string; startsAt: string; endsAt: string; version: string }[];
  assessments: { id: string; batchId: string; title: string; maxMarks: number; status: string }[];
  marks: { assessmentId: string; studentId: string; marks: number }[];
  remarks: { id: string; batchId?: string; studentName?: string; body: string; createdAt: string }[];
  roster: { id: string; name: string; admissionNumber: string }[];
  dayMarks: { id: string; studentId: string; status: string; version: string }[];
  selectedBatch: string | null;
  date: string;
};

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

function istLocalToIso(value: string) {
  if (!value) return "";
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(value)) return new Date(value).toISOString();
  const normalized = value.length === 16 ? `${value}:00+05:30` : `${value}+05:30`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date(value).toISOString() : parsed.toISOString();
}

export function ServerAcademic({ role, studentId, view = "materials" }: { role: Role; studentId?: string; view?: View }) {
  const [data, setData] = useState<AcademicData | null>(null);
  const [batchId, setBatchId] = useState("");
  const [filterBatch, setFilterBatch] = useState<string>(view === "materials" || view === "notices" ? "" : "__selected__");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("Loading academic records...");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [audience, setAudience] = useState("all");
  const [noticeScope, setNoticeScope] = useState<"global" | "batch">("global");
  const [eventTitle, setEventTitle] = useState("");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [cancellingEventId, setCancellingEventId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [assessmentTitle, setAssessmentTitle] = useState("");
  const [maxMarks, setMaxMarks] = useState(100);
  const [markDrafts, setMarkDrafts] = useState<Record<string, string>>({});
  const [remarkBody, setRemarkBody] = useState("");
  const [remarkStudentId, setRemarkStudentId] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (studentId) params.set("studentId", studentId);
    if (batchId) params.set("batchId", batchId);
    if (date) params.set("date", date);
    fetch(`/api/academic?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => ({ response, body: await response.json() }))
      .then(({ response, body }) => {
        if (!response.ok || body.ok !== true) throw new Error(body.reason ?? "server_error");
        setData(body);
        setStatus("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setData(null);
          setStatus(
            error.message === "forbidden"
              ? "You cannot access these academic records."
              : "Academic records could not be loaded. Please try again."
          );
        }
      });
    return () => controller.abort();
  }, [studentId, batchId, date, revision]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  const submit = useCallback(
    async (method: "POST" | "PATCH", payload: Record<string, unknown>) => {
      if (busy) return false;
      setBusy(true);
      setStatus("Saving...");
      try {
        const response = await fetch("/api/academic", {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok || body.ok !== true) {
          setStatus(
            body.reason === "conflict"
              ? "This record changed or conflicts with another entry. Reload and try again."
              : body.reason === "forbidden"
                ? "Your assignment no longer permits this action."
                : "Save failed. Check the fields and try again."
          );
          return false;
        }
        setStatus("Saved.");
        reload();
        return true;
      } catch {
        setStatus("Save failed. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, reload]
  );

  const currentBatch = batchId || data?.selectedBatch || "";
  const activeFilterBatch =
    view === "materials" || view === "notices"
      ? filterBatch === "__selected__"
        ? currentBatch
        : filterBatch
      : currentBatch;
  const isWriter = role === "teacher" || role === "academy-admin";
  const allNotices = data?.posts.filter((p) => p.kind === "notice") ?? [];
  const notices = activeFilterBatch
    ? allNotices.filter((p) => !p.batchId || p.batchId === activeFilterBatch)
    : allNotices;

  return (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      {(status || (data && (data.batches.length === 0 || data.batches.length > 0))) && (
        <Card padding="md">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
            <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>Academic records</h2>
            {status && (
              <p role="status" aria-live="polite" style={{ margin: 0, fontSize: "var(--text-xs)", color: status === "Saved." ? "var(--color-success)" : "var(--color-text-secondary)" }}>
                {status}
              </p>
            )}
          </div>
          {data && data.batches.length === 0 && (
            <p style={{ marginTop: "var(--space-2)", marginBottom: 0 }}>No active batches are available.</p>
          )}
          {data && data.batches.length > 0 && (
            <div className="server-label" style={{ marginTop: "var(--space-3)", maxWidth: "420px" }}>
              <label htmlFor="academic-batch">Batch</label>
              <select
                id="academic-batch"
                value={view === "materials" || view === "notices" ? activeFilterBatch : currentBatch}
                onChange={(event) => {
                  const next = event.target.value;
                  if (view === "materials" || view === "notices") {
                    setFilterBatch(next);
                    if (next) setBatchId(next);
                  } else {
                    setStatus("Loading academic records...");
                    setBatchId(next);
                  }
                }}
                className="server-field"
              >
                {(view === "materials" || view === "notices") && (
                  <option value="">All active batches</option>
                )}
                {data.batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                    {batch.subjectName ? ` (${batch.subjectName})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
        </Card>
      )}

      {data && view === "attendance" && (role === "teacher" || role === "academy-admin") && (
        <Card padding="md">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
            <h3 style={{ fontSize: "var(--text-lg)", margin: 0 }}>
              {role === "teacher" ? "Mark attendance" : "Attendance oversight"}
            </h3>
            <div className="server-label" style={{ minWidth: "200px" }}>
              <label htmlFor="academic-date">Date</label>
              <input
                id="academic-date"
                type="date"
                value={date || data.date}
                onChange={(event) => {
                  setStatus("Loading academic records...");
                  setDate(event.target.value);
                }}
                className="server-field"
              />
            </div>
          </div>

          {data.roster.length === 0 ? (
            <p style={{ margin: 0 }}>No active students are enrolled in this batch.</p>
          ) : (
            <div className="server-table-wrap">
              <table className="server-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Admission No</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.roster.map((student) => {
                    const mark = data.dayMarks.find((row) => row.studentId === student.id);
                    return (
                      <tr key={student.id}>
                        <td><strong>{student.name}</strong></td>
                        <td>{student.admissionNumber}</td>
                        <td>
                          {role === "teacher" ? (
                            <select
                              id={`mark-${student.id}`}
                              aria-label={`Attendance status for ${student.name}`}
                              value={mark?.status ?? ""}
                              className="server-field"
                              style={{ maxWidth: "180px" }}
                              onChange={(event) => {
                                const next = event.target.value;
                                if (!next) return;
                                void submit("POST", {
                                  action: "attendance",
                                  batchId: currentBatch,
                                  studentId: student.id,
                                  date: date || data.date,
                                  status: next,
                                  version: mark?.version,
                                  reason: mark ? correctionReason : undefined,
                                });
                              }}
                              disabled={busy}
                            >
                              <option value="">Choose status</option>
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="late">Late</option>
                              <option value="excused">Excused</option>
                            </select>
                          ) : (
                            <Badge variant={mark?.status === "present" ? "success" : mark?.status === "absent" ? "danger" : "neutral"} size="sm">
                              {mark?.status ?? "Not marked"}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {role === "teacher" && (
            <div className="server-label" style={{ marginTop: "var(--space-4)", maxWidth: "520px" }}>
              <label htmlFor="correction-reason">Correction reason when changing an existing mark</label>
              <input
                id="correction-reason"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                maxLength={500}
                placeholder="Required when updating an already recorded mark"
                className="server-field"
              />
            </div>
          )}
        </Card>
      )}

      {data && view === "timetable" && (
        <Card padding="md">
          <h3 style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Timetable</h3>
          {data.events.filter((event) => event.batchId === currentBatch).length === 0 ? (
            <p style={{ marginBottom: "var(--space-4)" }}>No scheduled events.</p>
          ) : (
            <div style={{ marginBottom: "var(--space-5)" }}>
              {data.events
                .filter((event) => event.batchId === currentBatch)
                .map((event) => {
                  const isCancelling = cancellingEventId === event.id;
                  return (
                    <div key={event.id} className="server-list-row">
                      <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                        <strong>{event.title}</strong>
                        <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)" }}>
                          {formatIst(event.startsAt)} to {formatIst(event.endsAt)} IST
                        </p>
                      </div>
                      {isWriter && !isCancelling && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setCancellingEventId(event.id);
                            setCancelReason("");
                          }}
                        >
                          Cancel session
                        </Button>
                      )}
                      {isWriter && isCancelling && (
                        <form
                          style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center", width: "100%" }}
                          onSubmit={(formEvent) => {
                            formEvent.preventDefault();
                            const trimmed = cancelReason.trim();
                            if (trimmed.length < 3) return;
                            void submit("PATCH", {
                              action: "cancelTimetable",
                              id: event.id,
                              version: event.version,
                              reason: trimmed,
                            }).then((ok) => {
                              if (ok) {
                                setCancellingEventId(null);
                                setCancelReason("");
                              }
                            });
                          }}
                        >
                          <input
                            aria-label="Cancellation reason"
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Reason for cancellation (min 3 characters)"
                            required
                            minLength={3}
                            maxLength={500}
                            className="server-field"
                            style={{ flex: "1 1 240px" }}
                          />
                          <Button type="submit" size="sm" disabled={busy}>Confirm cancel</Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setCancellingEventId(null);
                              setCancelReason("");
                            }}
                          >
                            Keep session
                          </Button>
                        </form>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {isWriter && currentBatch && (
            <form
              style={{ display: "grid", gap: "var(--space-3)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}
              onSubmit={(event) => {
                event.preventDefault();
                void submit("POST", {
                  action: "timetable",
                  batchId: currentBatch,
                  title: eventTitle,
                  startsAt: istLocalToIso(eventStart),
                  endsAt: istLocalToIso(eventEnd),
                }).then((ok) => {
                  if (ok) {
                    setEventTitle("");
                    setEventStart("");
                    setEventEnd("");
                  }
                });
              }}
            >
              <h4 style={{ fontSize: "var(--text-base)", margin: 0 }}>Schedule new session (IST)</h4>
              <div className="server-form-grid">
                <label className="server-label">
                  Event title
                  <input
                    id="event-title"
                    value={eventTitle}
                    onChange={(event) => setEventTitle(event.target.value)}
                    required
                    maxLength={160}
                    className="server-field"
                  />
                </label>
                <label className="server-label">
                  Starts (IST)
                  <input
                    id="event-start"
                    type="datetime-local"
                    value={eventStart}
                    onChange={(event) => setEventStart(event.target.value)}
                    required
                    className="server-field"
                  />
                </label>
                <label className="server-label">
                  Ends (IST)
                  <input
                    id="event-end"
                    type="datetime-local"
                    value={eventEnd}
                    onChange={(event) => setEventEnd(event.target.value)}
                    required
                    className="server-field"
                  />
                </label>
              </div>
              <div>
                <Button type="submit" disabled={busy}>Schedule session</Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {data && view === "materials" && (
        <ServerMaterialsView
          role={role}
          batches={data.batches}
          posts={data.posts}
          submissions={data.submissions ?? []}
          currentBatch={currentBatch}
          filterBatch={activeFilterBatch}
          onReload={reload}
        />
      )}

      {data && view === "notices" && (
        <Card padding="md">
          <h3 style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Notices and circulars</h3>
          {notices.length === 0 ? (
            <p style={{ marginBottom: "var(--space-4)" }}>No notices published yet.</p>
          ) : (
            <div style={{ marginBottom: "var(--space-5)" }}>
              {notices.map((post) => (
                <article key={post.id} className="server-list-row" style={{ flexDirection: "column", gap: "4px", overflowWrap: "anywhere" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", flexWrap: "wrap", gap: "var(--space-2)" }}>
                    <strong>{post.title}</strong>
                    <Badge variant="neutral" size="sm">{post.batchName ?? "Academy-wide"}</Badge>
                  </div>
                  <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
                    Audience: {post.audience} | By {post.authorName} | {formatIst(post.publishedAt)} IST
                  </p>
                  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{post.body}</p>
                </article>
              ))}
            </div>
          )}

          {isWriter && (
            <form
              style={{ display: "grid", gap: "var(--space-3)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}
              onSubmit={(event) => {
                event.preventDefault();
                const targetBatchId =
                  role === "teacher" ? currentBatch : noticeScope === "batch" ? currentBatch : undefined;
                void submit("POST", {
                  action: "post",
                  kind: "notice",
                  title: postTitle,
                  body: postBody,
                  audience: role === "academy-admin" ? audience : "all",
                  batchId: targetBatchId || undefined,
                }).then((ok) => {
                  if (ok) {
                    setPostTitle("");
                    setPostBody("");
                  }
                });
              }}
            >
              <h4 style={{ fontSize: "var(--text-base)", margin: 0 }}>Publish notice</h4>
              {role === "academy-admin" && (
                <div className="server-form-grid">
                  <label className="server-label">
                    Notice scope
                    <select
                      id="notice-scope"
                      value={noticeScope}
                      onChange={(e) => setNoticeScope(e.target.value as "global" | "batch")}
                      className="server-field"
                    >
                      <option value="global">Academy-wide notice</option>
                      <option value="batch">Selected batch only</option>
                    </select>
                  </label>
                  <label className="server-label">
                    Audience
                    <select
                      id="post-audience"
                      value={audience}
                      onChange={(event) => setAudience(event.target.value)}
                      className="server-field"
                    >
                      <option value="all">All</option>
                      <option value="students">Students</option>
                      <option value="parents">Parents</option>
                      <option value="teachers">Teachers</option>
                    </select>
                  </label>
                </div>
              )}
              <label className="server-label">
                Title
                <input
                  id="post-title"
                  value={postTitle}
                  onChange={(event) => setPostTitle(event.target.value)}
                  required
                  maxLength={160}
                  className="server-field"
                />
              </label>
              <label className="server-label">
                Notice text
                <textarea
                  id="post-body"
                  value={postBody}
                  onChange={(event) => setPostBody(event.target.value)}
                  required
                  maxLength={10000}
                  rows={4}
                  className="server-field"
                />
              </label>
              <div>
                <Button type="submit" disabled={busy || (role === "teacher" && !currentBatch)}>
                  Publish notice
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {data && view === "results" && (
        <Card padding="md">
          <h3 style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Tests and marks</h3>
          {data.assessments.filter((item) => item.batchId === currentBatch).length === 0 ? (
            <p style={{ marginBottom: "var(--space-4)" }}>No assessments or results are available for this batch.</p>
          ) : (
            <div style={{ marginBottom: "var(--space-5)" }}>
              {data.assessments
                .filter((item) => item.batchId === currentBatch)
                .map((item) => (
                  <div key={item.id} className="server-list-row" style={{ flexDirection: "column", gap: "var(--space-3)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", flexWrap: "wrap", gap: "var(--space-2)" }}>
                      <div>
                        <strong>{item.title}</strong>
                        <p style={{ margin: "2px 0 0", fontSize: "var(--text-xs)" }}>Maximum marks: {item.maxMarks}</p>
                      </div>
                      <Badge variant={item.status === "published" ? "success" : "warning"} size="sm">
                        {item.status === "draft" ? "Draft" : "Published"}
                      </Badge>
                    </div>

                    {role === "teacher" && item.status === "draft" && (
                      <div style={{ width: "100%", display: "grid", gap: "var(--space-2)" }}>
                        {data.roster.map((student) => {
                          const key = `${item.id}:${student.id}`;
                          const saved = data.marks.find(
                            (mark) => mark.assessmentId === item.id && mark.studentId === student.id
                          )?.marks;
                          const value = markDrafts[key] ?? (saved !== undefined ? String(saved) : "");
                          return (
                            <div key={student.id} style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
                              <span style={{ flex: "1 1 200px", fontSize: "var(--text-sm)" }}>
                                {student.name} ({student.admissionNumber})
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={item.maxMarks}
                                aria-label={`Marks for ${student.name}`}
                                value={value}
                                onChange={(e) => setMarkDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                                className="server-field"
                                style={{ width: "120px" }}
                                disabled={busy}
                              />
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy || value === ""}
                                onClick={() => {
                                  void submit("POST", {
                                    action: "mark",
                                    assessmentId: item.id,
                                    studentId: student.id,
                                    marks: Number(value),
                                  });
                                }}
                              >
                                Save mark
                              </Button>
                            </div>
                          );
                        })}
                        <div style={{ marginTop: "var(--space-2)" }}>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              void submit("PATCH", { action: "publishAssessment", id: item.id, confirm: true });
                            }}
                          >
                            Publish complete results
                          </Button>
                        </div>
                      </div>
                    )}

                    {(role === "student" || role === "parent") && (
                      <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>
                        Marks:{" "}
                        <strong>
                          {data.marks.find((mark) => mark.assessmentId === item.id)?.marks ?? "Not recorded"} / {item.maxMarks}
                        </strong>
                      </p>
                    )}

                    {role === "academy-admin" && (
                      <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>
                        Recorded student marks: <strong>{data.marks.filter((mark) => mark.assessmentId === item.id).length}</strong>
                      </p>
                    )}
                  </div>
                ))}
            </div>
          )}

          {role === "teacher" && currentBatch && (
            <form
              style={{ display: "grid", gap: "var(--space-3)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}
              onSubmit={(event) => {
                event.preventDefault();
                void submit("POST", {
                  action: "assessment",
                  batchId: currentBatch,
                  title: assessmentTitle,
                  maxMarks,
                }).then((ok) => {
                  if (ok) setAssessmentTitle("");
                });
              }}
            >
              <h4 style={{ fontSize: "var(--text-base)", margin: 0 }}>Create assessment draft</h4>
              <div className="server-form-grid">
                <label className="server-label">
                  Assessment title
                  <input
                    id="assessment-title"
                    value={assessmentTitle}
                    onChange={(event) => setAssessmentTitle(event.target.value)}
                    required
                    maxLength={160}
                    className="server-field"
                  />
                </label>
                <label className="server-label">
                  Maximum marks
                  <input
                    id="assessment-max"
                    type="number"
                    min={1}
                    max={1000}
                    value={maxMarks}
                    onChange={(event) => setMaxMarks(Number(event.target.value))}
                    className="server-field"
                  />
                </label>
              </div>
              <div>
                <Button type="submit" disabled={busy}>Create draft</Button>
              </div>
            </form>
          )}
          <p style={{ marginTop: "var(--space-4)", marginBottom: 0, fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
            Online MCQ exam attempts require additional database tables and are not currently enabled in server mode.
          </p>
        </Card>
      )}

      {data && view === "remarks" && (
        <Card padding="md">
          <h3 style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Student remarks</h3>
          {data.remarks.length === 0 ? (
            <p style={{ marginBottom: "var(--space-4)" }}>No remarks are available.</p>
          ) : (
            <div style={{ marginBottom: "var(--space-5)" }}>
              {data.remarks.map((remark) => (
                <div key={remark.id} className="server-list-row" style={{ flexDirection: "column", gap: "4px", overflowWrap: "anywhere" }}>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
                    {remark.studentName ? <strong>{remark.studentName} | </strong> : null}
                    {formatIst(remark.createdAt)} IST
                  </div>
                  <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{remark.body}</p>
                </div>
              ))}
            </div>
          )}

          {role === "teacher" && currentBatch && (
            <form
              style={{ display: "grid", gap: "var(--space-3)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}
              onSubmit={(event) => {
                event.preventDefault();
                void submit("POST", {
                  action: "remark",
                  batchId: currentBatch,
                  studentId: remarkStudentId,
                  body: remarkBody,
                }).then((ok) => {
                  if (ok) setRemarkBody("");
                });
              }}
            >
              <h4 style={{ fontSize: "var(--text-base)", margin: 0 }}>Record remark</h4>
              <label className="server-label" style={{ maxWidth: "360px" }}>
                Student
                <select
                  id="remark-student"
                  value={remarkStudentId}
                  onChange={(event) => setRemarkStudentId(event.target.value)}
                  required
                  className="server-field"
                >
                  <option value="">Choose student</option>
                  {data.roster.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} ({student.admissionNumber})
                    </option>
                  ))}
                </select>
              </label>
              <label className="server-label">
                Remark
                <textarea
                  id="remark-body"
                  value={remarkBody}
                  onChange={(event) => setRemarkBody(event.target.value)}
                  required
                  maxLength={2000}
                  rows={3}
                  className="server-field"
                />
              </label>
              <div>
                <Button type="submit" disabled={busy}>Record remark</Button>
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}
