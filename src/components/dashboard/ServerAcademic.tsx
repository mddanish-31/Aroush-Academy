"use client";

import { useCallback, useEffect, useState } from "react";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { ServerMaterialsView, type ServerBatch, type ServerPost, type ServerSubmission } from "./ServerMaterialsView";

type Role = "academy-admin" | "teacher" | "student" | "parent";
type View = "overview" | "attendance" | "timetable" | "materials" | "notices" | "results" | "remarks";
type AcademicData = {
  batches: ServerBatch[];
  posts: ServerPost[];
  submissions: ServerSubmission[];
  events: { id: string; batchId: string; title: string; startsAt: string; endsAt: string; version: string }[];
  assessments: { id: string; batchId: string; title: string; maxMarks: number; status: string }[];
  marks: { assessmentId: string; studentId: string; marks: number }[];
  remarks: { id: string; body: string; createdAt: string }[];
  roster: { id: string; name: string; admissionNumber: string }[];
  dayMarks: { id: string; studentId: string; status: string; version: string }[];
  selectedBatch: string | null;
  date: string;
};

const field = { width: "100%", padding: "var(--space-3)", border: "1px solid var(--color-input-border)", borderRadius: "var(--radius-md)", background: "var(--color-surface)", color: "var(--color-primary)" };
const group = { display: "grid", gap: "var(--space-3)", marginBottom: "var(--space-6)" };

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

export function ServerAcademic({ role, studentId, view = "materials" }: { role: Role; studentId?: string; view?: View }) {
  const [data, setData] = useState<AcademicData | null>(null);
  const [batchId, setBatchId] = useState("");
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
  const [assessmentTitle, setAssessmentTitle] = useState("");
  const [maxMarks, setMaxMarks] = useState(100);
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
      .catch((error) => { if (!controller.signal.aborted) { setData(null); setStatus(error.message === "forbidden" ? "You cannot access these academic records." : "Academic records could not be loaded. Please try again."); } });
    return () => controller.abort();
  }, [studentId, batchId, date, revision]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  const submit = useCallback(async (method: "POST" | "PATCH", payload: Record<string, unknown>) => {
    if (busy) return false;
    setBusy(true);
    setStatus("Saving...");
    try {
      const response = await fetch("/api/academic", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
      const body = await response.json();
      if (!response.ok || body.ok !== true) {
        setStatus(body.reason === "conflict" ? "This record changed or conflicts with another entry. Reload and try again." : body.reason === "forbidden" ? "Your assignment no longer permits this action." : "Save failed. Check the fields and try again.");
        return false;
      }
      setStatus("Saved.");
      reload();
      return true;
    } catch {
      setStatus("Save failed. Please try again.");
      return false;
    } finally { setBusy(false); }
  }, [busy, reload]);

  const currentBatch = batchId || data?.selectedBatch || "";
  const isWriter = role === "teacher" || role === "academy-admin";
  const notices = data?.posts.filter((p) => p.kind === "notice") ?? [];
  const studyCount = data?.posts.filter((p) => p.kind === "material" || p.kind === "homework").length ?? 0;

  return <div style={{ display: "grid", gap: "var(--space-6)" }}>
    <Card>
      <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>Academic records</h2>
      <p role="status" aria-live="polite">{status}</p>
      {data && data.batches.length === 0 && <p>No current batches are available.</p>}
      {data && data.batches.length > 0 && view !== "overview" && <div style={group}>
        <label htmlFor="academic-batch">Batch</label>
        <select id="academic-batch" value={currentBatch} onChange={(event) => { setStatus("Loading academic records..."); setBatchId(event.target.value); }} style={field}>
          {data.batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
        </select>
      </div>}
    </Card>

    {data && view === "overview" && <Card>
      <h3>Workspace summary</h3>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "var(--space-2)" }}>
        <li>Active batches: <strong>{data.batches.length}</strong></li>
        <li>Study materials and homework items: <strong>{studyCount}</strong></li>
        <li>Scheduled timetable events (recent and upcoming): <strong>{data.events.length}</strong></li>
        <li>Assessments: <strong>{data.assessments.length}</strong></li>
        <li>Notices: <strong>{notices.length}</strong></li>
        {(role === "student" || role === "parent") && <li>Teacher remarks: <strong>{data.remarks.length}</strong></li>}
      </ul>
    </Card>}

    {data && view === "attendance" && (role === "teacher" || role === "academy-admin") && <Card>
      <h3>{role === "teacher" ? "Mark attendance" : "Attendance oversight"}</h3>
      <div style={group}><label htmlFor="academic-date">Date</label><input id="academic-date" type="date" value={date || data.date} onChange={(event) => { setStatus("Loading academic records..."); setDate(event.target.value); }} style={field} /></div>
      {data.roster.length === 0 ? <p>No active students are enrolled in this batch.</p> : data.roster.map((student) => {
        const mark = data.dayMarks.find((row) => row.studentId === student.id);
        return <div key={student.id} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)", padding: "var(--space-3) 0", borderBottom: "1px solid var(--color-border)" }}>
          <span style={{ flex: "1 1 180px", overflowWrap: "anywhere" }}>{student.name} ({student.admissionNumber})</span>
          {role === "teacher" ? (
            <>
              <label htmlFor={`mark-${student.id}`}>Status</label>
              <select id={`mark-${student.id}`} value={mark?.status ?? ""} style={{ ...field, width: "auto" }} onChange={(event) => {
                const next = event.target.value;
                if (!next) return;
                void submit("POST", { action: "attendance", batchId: currentBatch, studentId: student.id, date: date || data.date, status: next, version: mark?.version, reason: mark ? correctionReason : undefined });
              }} disabled={busy}>
                <option value="">Choose status</option><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="excused">Excused</option>
              </select>
            </>
          ) : (
            <strong>{mark?.status ?? "Not marked"}</strong>
          )}
        </div>;
      })}
      {role === "teacher" && <div style={group}><label htmlFor="correction-reason">Correction reason when changing an existing mark</label><input id="correction-reason" value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} maxLength={500} style={field} /></div>}
    </Card>}

    {data && view === "timetable" && <Card>
      <h3>Timetable</h3>
      {data.events.filter((event) => event.batchId === currentBatch).length === 0 ? <p>No scheduled events.</p> : data.events.filter((event) => event.batchId === currentBatch).map((event) => <div key={event.id} style={{ padding: "var(--space-3) 0", borderBottom: "1px solid var(--color-border)" }}>
        <strong>{event.title}</strong><p>{formatIst(event.startsAt)} to {formatIst(event.endsAt)} IST</p>
        {isWriter && <Button variant="secondary" disabled={busy} onClick={() => { const reason = window.prompt("Reason for cancellation"); if (reason) void submit("PATCH", { action: "cancelTimetable", id: event.id, version: event.version, reason }); }}>Cancel</Button>}
      </div>)}
      {isWriter && currentBatch && <form style={group} onSubmit={(event) => { event.preventDefault(); void submit("POST", { action: "timetable", batchId: currentBatch, title: eventTitle, startsAt: new Date(eventStart).toISOString(), endsAt: new Date(eventEnd).toISOString() }).then((ok) => { if (ok) { setEventTitle(""); setEventStart(""); setEventEnd(""); } }); }}>
        <label htmlFor="event-title">Event title</label><input id="event-title" value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} required maxLength={160} style={field} />
        <label htmlFor="event-start">Starts</label><input id="event-start" type="datetime-local" value={eventStart} onChange={(event) => setEventStart(event.target.value)} required style={field} />
        <label htmlFor="event-end">Ends</label><input id="event-end" type="datetime-local" value={eventEnd} onChange={(event) => setEventEnd(event.target.value)} required style={field} />
        <Button type="submit" disabled={busy}>Schedule</Button>
      </form>}
    </Card>}

    {data && view === "materials" && (
      <ServerMaterialsView
        role={role}
        batches={data.batches}
        posts={data.posts}
        submissions={data.submissions ?? []}
        currentBatch={currentBatch}
        onReload={reload}
      />
    )}

    {data && view === "notices" && <Card>
      <h3>Notices and circulars</h3>
      {notices.length === 0 ? <p>No notices published yet.</p> : notices.map((post) => <article key={post.id} style={{ padding: "var(--space-3) 0", borderBottom: "1px solid var(--color-border)", overflowWrap: "anywhere" }}>
        <strong>{post.title}</strong>
        <p style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
          Audience: {post.audience}{post.batchName ? ` | Batch: ${post.batchName}` : " | Academy-wide"}
        </p>
        <p style={{ whiteSpace: "pre-wrap" }}>{post.body}</p>
      </article>)}
      {isWriter && <form style={group} onSubmit={(event) => {
        event.preventDefault();
        const targetBatchId = role === "teacher" ? currentBatch : noticeScope === "batch" ? currentBatch : undefined;
        void submit("POST", { action: "post", kind: "notice", title: postTitle, body: postBody, audience: role === "academy-admin" ? audience : "all", batchId: targetBatchId || undefined }).then((ok) => { if (ok) { setPostTitle(""); setPostBody(""); } });
      }}>
        {role === "academy-admin" && (
          <>
            <label htmlFor="notice-scope">Notice scope</label>
            <select id="notice-scope" value={noticeScope} onChange={(e) => setNoticeScope(e.target.value as "global" | "batch")} style={field}>
              <option value="global">Academy-wide notice</option>
              <option value="batch">Selected batch only</option>
            </select>
            <label htmlFor="post-audience">Audience</label>
            <select id="post-audience" value={audience} onChange={(event) => setAudience(event.target.value)} style={field}>
              <option value="all">All</option><option value="students">Students</option><option value="parents">Parents</option><option value="teachers">Teachers</option>
            </select>
          </>
        )}
        <label htmlFor="post-title">Title</label><input id="post-title" value={postTitle} onChange={(event) => setPostTitle(event.target.value)} required maxLength={160} style={field} />
        <label htmlFor="post-body">Notice text</label><textarea id="post-body" value={postBody} onChange={(event) => setPostBody(event.target.value)} required maxLength={10000} rows={4} style={field} />
        <Button type="submit" disabled={busy || (role === "teacher" && !currentBatch)}>Publish notice</Button>
      </form>}
    </Card>}

    {data && view === "results" && <Card>
      <h3>Tests and marks</h3>
      {data.assessments.filter((item) => item.batchId === currentBatch).length === 0 ? <p>No results are available.</p> : data.assessments.filter((item) => item.batchId === currentBatch).map((item) => <div key={item.id} style={{ padding: "var(--space-3) 0", borderBottom: "1px solid var(--color-border)" }}>
        <strong>{item.title}</strong><p>{item.status === "draft" ? "Draft" : "Published"} - Maximum {item.maxMarks}</p>
        {role === "teacher" && item.status === "draft" && <><div style={group}>{data.roster.map((student) => <label key={student.id}>{student.name}<input type="number" min={0} max={item.maxMarks} defaultValue={data.marks.find((mark) => mark.assessmentId === item.id && mark.studentId === student.id)?.marks ?? ""} onBlur={(event) => { if (event.target.value !== "") void submit("POST", { action: "mark", assessmentId: item.id, studentId: student.id, marks: Number(event.target.value) }); }} style={field} disabled={busy} /></label>)}</div><Button variant="secondary" disabled={busy} onClick={() => { void submit("PATCH", { action: "publishAssessment", id: item.id, confirm: true }); }}>Publish complete results</Button></>}
        {(role === "student" || role === "parent") && <p>Marks: {data.marks.find((mark) => mark.assessmentId === item.id)?.marks ?? "Not recorded"}</p>}
        {role === "academy-admin" && <p>Recorded student marks: {data.marks.filter((mark) => mark.assessmentId === item.id).length}</p>}
      </div>)}
      {role === "teacher" && currentBatch && <form style={group} onSubmit={(event) => { event.preventDefault(); void submit("POST", { action: "assessment", batchId: currentBatch, title: assessmentTitle, maxMarks }).then((ok) => { if (ok) setAssessmentTitle(""); }); }}><label htmlFor="assessment-title">Assessment title</label><input id="assessment-title" value={assessmentTitle} onChange={(event) => setAssessmentTitle(event.target.value)} required maxLength={160} style={field} /><label htmlFor="assessment-max">Maximum marks</label><input id="assessment-max" type="number" min={1} max={1000} value={maxMarks} onChange={(event) => setMaxMarks(Number(event.target.value))} style={field} /><Button type="submit" disabled={busy}>Create draft</Button></form>}
      <p>Online exam attempts are currently unavailable.</p>
    </Card>}

    {data && view === "remarks" && <Card>
      <h3>Student remarks</h3>
      {data.remarks.length === 0 ? <p>No remarks are available.</p> : data.remarks.map((remark) => <p key={remark.id} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{remark.body}</p>)}
      {role === "teacher" && currentBatch && <form style={group} onSubmit={(event) => { event.preventDefault(); void submit("POST", { action: "remark", batchId: currentBatch, studentId: remarkStudentId, body: remarkBody }).then((ok) => { if (ok) setRemarkBody(""); }); }}><label htmlFor="remark-student">Student</label><select id="remark-student" value={remarkStudentId} onChange={(event) => setRemarkStudentId(event.target.value)} required style={field}><option value="">Choose student</option>{data.roster.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}</select><label htmlFor="remark-body">Remark</label><textarea id="remark-body" value={remarkBody} onChange={(event) => setRemarkBody(event.target.value)} required maxLength={2000} style={field} /><Button type="submit" disabled={busy}>Record remark</Button></form>}
    </Card>}
  </div>;
}
