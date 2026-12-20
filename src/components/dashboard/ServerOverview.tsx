"use client";

import { useEffect, useState } from "react";
import { BookOpen, Calendar, CreditCard } from "lucide-react";
import { getStudentAccountStatusBadge } from "@/lib/auth/profileTypes";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { MetricCard } from "./MetricCard";
import { ServerReceiptsCard } from "./ServerReceiptsCard";
import { rupees, type FeeData } from "./feeTypes";

type PortalRole = "teacher" | "student" | "parent";

type AcademicOverviewPayload = {
  ok: boolean;
  batches: { id: string; name: string; subjectName?: string; className?: string; teacherName?: string }[];
  posts: { id: string; kind: string; title: string; batchName: string | null; authorName: string; publishedAt: string }[];
  events: { id: string; batchId: string; title: string; startsAt: string; endsAt: string }[];
  assessments: { id: string; batchId: string; title: string; maxMarks: number; status: string }[];
  marks: { assessmentId: string; studentId: string; marks: number }[];
  remarks: { id: string; body: string }[];
};

type AssignmentOverviewPayload = {
  ok: boolean;
  batches: { id: string; name: string; status: string; className: string; boardName: string | null; subjectName: string; teacherName?: string; enrollmentStatus?: string }[];
  students?: { id: string; name: string; admissionNumber: string; batchId: string }[];
};

type AttendanceOverviewPayload = {
  ok: boolean;
  summary: { totalClasses: number; attendedClasses: number; percentage: number };
};

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

export function ServerOverview({
  role,
  userName,
  profile,
  onNavigateTab,
}: {
  role: PortalRole;
  userName: string;
  profile: { id: string; name: string; admissionNumber?: string; status?: string } | null;
  onNavigateTab: (tab: string) => void;
}) {
  const [academic, setAcademic] = useState<AcademicOverviewPayload | null>(null);
  const [assignments, setAssignments] = useState<AssignmentOverviewPayload | null>(null);
  const [fees, setFees] = useState<FeeData | null>(null);
  const [attendance, setAttendance] = useState<AttendanceOverviewPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const studentQuery = role === "parent" && profile?.id ? `?studentId=${encodeURIComponent(profile.id)}` : "";

    const requests: Promise<void>[] = [
      fetch(`/api/academic${studentQuery}`, { cache: "no-store", signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((body) => {
          if (body?.ok) setAcademic(body);
          else if (!signal.aborted) setError("Some workspace records could not be loaded.");
        }),
      fetch(`/api/assignments${studentQuery}`, { cache: "no-store", signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((body) => {
          if (body?.ok) setAssignments(body);
        }),
    ];

    if (role !== "teacher" && profile?.id) {
      const feeParams = new URLSearchParams({ page: "0", pendingPage: "0", enrollmentPage: "0", studentId: profile.id });
      const attParams = new URLSearchParams({ studentId: profile.id, limit: "20" });
      requests.push(
        fetch(`/api/fees?${feeParams}`, { cache: "no-store", signal })
          .then((res) => (res.ok ? res.json() : null))
          .then((body) => {
            if (body && Array.isArray(body.obligations)) setFees(body);
          }),
        fetch(`/api/attendance?${attParams}`, { cache: "no-store", signal })
          .then((res) => (res.ok ? res.json() : null))
          .then((body) => {
            if (body?.ok && body.summary) setAttendance(body);
          })
      );
    }

    void Promise.allSettled(requests).finally(() => {
      if (!signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [role, profile?.id]);

  if (loading && !academic && !assignments) {
    return (
      <Card padding="lg">
        <p role="status" style={{ margin: 0 }}>Loading workspace overview...</p>
      </Card>
    );
  }

  const notices = academic?.posts.filter((p) => p.kind === "notice") ?? [];
  const studyCount = academic?.posts.filter((p) => p.kind === "material" || p.kind === "homework").length ?? 0;

  if (role === "teacher") {
    const teacherBatches = assignments?.batches ?? [];
    const roster = assignments?.students ?? [];
    const uniqueStudentCount = new Set(roster.map((s) => s.id)).size;

    return (
      <>
        {error && (
          <Card padding="md" style={{ marginBottom: "var(--space-5)" }}>
            <p role="alert" style={{ margin: 0, color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>{error}</p>
          </Card>
        )}

        <div className="server-kpi-grid">
          <MetricCard metric={{ id: "t-stu", label: "Assigned Students", value: `${uniqueStudentCount} Students`, delta: `${roster.length} Enrollments`, deltaType: "positive" }} />
          <MetricCard metric={{ id: "t-bat", label: "Active Batches & Classes", value: `${teacherBatches.length} Batches`, delta: `${academic?.events.length ?? 0} Scheduled Sessions`, deltaType: "neutral" }} />
          <MetricCard metric={{ id: "t-tests", label: "Assessments & Remarks", value: `${academic?.assessments.length ?? 0} Tests`, delta: `${academic?.remarks.length ?? 0} Remarks`, deltaType: "positive" }} />
          <MetricCard metric={{ id: "t-res", label: "Materials & Notices", value: `${studyCount} Materials`, delta: `${notices.length} Notices`, deltaType: "neutral" }} />
        </div>

        <Card padding="lg" style={{ marginBottom: "var(--space-6)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <div>
              <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>Teaching Workspace &amp; Assigned Students</h2>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                Assigned teaching roster: only students enrolled in your active batches are shown.
              </p>
            </div>
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Online Classroom")}>Online Classroom</Button>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Attendance")}>Attendance</Button>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Test Series & Marks")}>Test Series &amp; Marks</Button>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab("My Students")}>My Students</Button>
            </div>
          </div>

          {roster.length === 0 ? (
            <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>No active student enrollments found in your assigned batches.</p>
          ) : (
            <div tabIndex={0} role="region" aria-label="Assigned students academic overview table" className="server-table-wrap">
              <table className="server-table">
                <thead>
                  <tr>
                    <th>Student &amp; Admission No</th>
                    <th>Batch &amp; Subject</th>
                    <th>Class / Board</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Teaching Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.slice(0, 12).map((student) => {
                    const batch = teacherBatches.find((b) => b.id === student.batchId);
                    return (
                      <tr key={`${student.batchId}:${student.id}`}>
                        <td>
                          <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{student.name}</div>
                          <span style={{ fontSize: "11px", color: "var(--color-text-secondary)", fontFamily: "var(--font-mono)" }}>
                            {student.admissionNumber}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>{batch?.subjectName ?? "-"}</div>
                          <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>{batch?.name ?? "-"}</div>
                        </td>
                        <td style={{ fontSize: "var(--text-xs)" }}>
                          {batch?.className ?? "-"}{batch?.boardName ? ` (${batch.boardName})` : ""}
                        </td>
                        <td>
                          <Badge variant="success" size="sm">Active</Badge>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                            <Button variant="ghost" size="sm" onClick={() => onNavigateTab("Student Remarks")}>Remarks</Button>
                            <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Attendance")}>Attendance</Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-6)" }}>
          <Card padding="lg">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Calendar size={18} style={{ color: "var(--brand-brick)" }} aria-hidden="true" />
                <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  Scheduled Sessions ({academic?.events.length ?? 0})
                </h3>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Timetable & Batches")}>Full Timetable</Button>
            </div>
            {(academic?.events.length ?? 0) === 0 ? (
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                No upcoming timetable sessions scheduled for your batches yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {academic!.events.slice(0, 4).map((slot) => (
                  <div
                    key={slot.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: "var(--color-surface-muted)",
                      border: "1px solid var(--color-border-subtle)",
                      fontSize: "var(--text-xs)",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{slot.title}</div>
                      <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>{formatIst(slot.startsAt)} IST</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card padding="lg">
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "var(--space-3)" }}>
              <BookOpen size={18} style={{ color: "var(--brand-brick)" }} aria-hidden="true" />
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Academic Modules &amp; Quick Tools</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "var(--text-xs)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                <div>
                  <strong style={{ color: "var(--color-primary)" }}>Test Series &amp; Evaluation</strong>
                  <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>{academic?.assessments.length ?? 0} assigned assessments</div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Test Series & Marks")}>Open Tests</Button>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                <div>
                  <strong style={{ color: "var(--color-primary)" }}>Study Materials Library</strong>
                  <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>{studyCount} uploaded resources</div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Study Materials")}>Open Materials</Button>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                <div>
                  <strong style={{ color: "var(--color-primary)" }}>Faculty Notices &amp; Circulars</strong>
                  <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>{notices.length} active notices</div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Notices")}>View Notices</Button>
              </div>
            </div>
          </Card>
        </div>
      </>
    );
  }

  const enrolledBatches = assignments?.batches ?? [];
  const activeEnrollmentsCount = enrolledBatches.filter((b) => (b.enrollmentStatus ?? b.status) === "active").length;
  const pausedEnrollmentsCount = enrolledBatches.filter((b) => b.enrollmentStatus === "paused").length;
  const nonActiveEnrollmentsCount = enrolledBatches.filter((b) => b.enrollmentStatus && b.enrollmentStatus !== "active").length;
  const studentStatusBadge = profile
    ? getStudentAccountStatusBadge(profile.status, role === "parent" ? "ward" : "student")
    : {
        label: role === "parent" ? "Ward: Unlinked" : "Status Unavailable",
        variant: "neutral" as const,
      };
  const enrollmentStatusBadge =
    enrolledBatches.length > 0 && pausedEnrollmentsCount > 0
      ? { label: `${pausedEnrollmentsCount} Paused`, variant: "warning" as const }
      : enrolledBatches.length > 0 && activeEnrollmentsCount === 0 && nonActiveEnrollmentsCount > 0
        ? { label: `${nonActiveEnrollmentsCount} Non-Active Enrollment`, variant: "neutral" as const }
        : null;
  const obligations = fees?.obligations ?? [];
  const totalFeePaise = obligations.reduce((sum, o) => sum + o.amountPaise, 0);
  const balancePaise = obligations.reduce((sum, o) => sum + o.balancePaise, 0);
  const initials = (profile?.name || userName)
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {error && (
        <Card padding="md">
          <p role="alert" style={{ margin: 0, color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>{error}</p>
        </Card>
      )}

      <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
        {role === "parent" ? (
          <MetricCard
            metric={{
              id: "p-ward",
              label: "Linked Ward",
              value: profile?.name ?? "Unlinked",
              delta: profile?.admissionNumber ?? "Student Record",
              deltaType:
                profile?.status === "active"
                  ? "positive"
                  : profile?.status === "inactive"
                    ? "negative"
                    : "neutral",
            }}
          />
        ) : (
          <MetricCard
            metric={{
              id: "s-subs",
              label: "Enrolled Subjects",
              value: `${enrolledBatches.length} Subjects`,
              delta:
                enrolledBatches.length === 0
                  ? "None"
                  : nonActiveEnrollmentsCount > 0
                    ? `${activeEnrollmentsCount} Active / ${enrolledBatches.length} Total`
                    : enrolledBatches.map((b) => b.subjectName).slice(0, 2).join(" & "),
              deltaType: activeEnrollmentsCount > 0 ? "positive" : "neutral",
            }}
          />
        )}
        <MetricCard metric={{ id: "sp-fee", label: "Fee Obligations (Page 1)", value: rupees(totalFeePaise), delta: `${obligations.length} Bills Loaded`, deltaType: "neutral" }} />
        <MetricCard metric={{ id: "sp-bal", label: "Outstanding Balance (Page 1)", value: rupees(balancePaise), delta: balancePaise === 0 ? "Cleared" : "Payment Pending", deltaType: balancePaise === 0 ? "positive" : "negative" }} />
        <MetricCard
          metric={{
            id: "sp-att",
            label: "Academic Attendance",
            value: attendance && attendance.summary.totalClasses > 0 ? `${attendance.summary.percentage}%` : "N/A",
            delta: attendance && attendance.summary.totalClasses > 0 ? `${attendance.summary.attendedClasses}/${attendance.summary.totalClasses} Sessions` : "No Sessions Logged",
            deltaType: attendance && attendance.summary.percentage >= 80 ? "positive" : "neutral",
          }}
        />
      </div>

      <Card padding="md" style={{ borderLeft: `4px solid ${role === "parent" ? "var(--color-accent)" : "var(--color-primary)"}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "var(--radius-full)",
                backgroundColor: "var(--color-surface-muted)",
                color: "var(--color-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: "18px",
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                  {role === "parent" ? `${userName} - Guardian of ${profile?.name ?? "Ward"}` : (profile?.name ?? userName)}
                </h2>
                {role === "parent" && (
                  <Badge variant="accent" size="sm">Guardian Account</Badge>
                )}
                <Badge variant={studentStatusBadge.variant} size="sm">
                  {studentStatusBadge.label}
                </Badge>
                {enrollmentStatusBadge && (
                  <Badge variant={enrollmentStatusBadge.variant} size="sm">
                    {enrollmentStatusBadge.label}
                  </Badge>
                )}
              </div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                {profile?.admissionNumber && (
                  <>
                    Admission No: <strong style={{ color: "var(--color-primary)" }}>{profile.admissionNumber}</strong> |{" "}
                  </>
                )}
                {activeEnrollmentsCount} Active Subject Enrollments | {academic?.remarks.length ?? 0} Teacher Remarks
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <Button variant="primary" size="sm" onClick={() => onNavigateTab(role === "parent" ? "Fee Receipts & Ledger" : "Fee Receipts & History")}>
              Fee Ledger &amp; Pay
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Study Materials")}>
              Study Materials
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Digital Student ID")}>
              Digital Student ID
            </Button>
          </div>
        </div>
      </Card>

      <Card padding="lg">
        <div style={{ marginBottom: "var(--space-4)" }}>
          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
            {role === "parent" ? `${profile?.name ?? "Ward"}'s Enrolled Subjects` : "Enrolled Subjects & Batches"} ({enrolledBatches.length})
          </h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
            Each subject enrollment is managed with its assigned instructor and class cohort.
          </p>
        </div>
        {enrolledBatches.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>No subject enrollments recorded yet.</p>
        ) : (
          <div className="server-table-wrap">
            <table className="server-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Faculty &amp; Batch</th>
                  <th>Class &amp; Board</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Resources</th>
                </tr>
              </thead>
              <tbody>
                {enrolledBatches.map((batch) => (
                  <tr key={batch.id}>
                    <td style={{ fontWeight: 700 }}>{batch.subjectName}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{batch.teacherName ?? "-"}</div>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>{batch.name}</div>
                    </td>
                    <td style={{ fontSize: "var(--text-xs)" }}>
                      {batch.className}{batch.boardName ? ` (${batch.boardName})` : ""}
                    </td>
                    <td>
                      <Badge
                        variant={
                          (batch.enrollmentStatus ?? batch.status) === "active"
                            ? "success"
                            : (batch.enrollmentStatus ?? batch.status) === "paused"
                              ? "warning"
                              : "neutral"
                        }
                        size="sm"
                      >
                        {batch.enrollmentStatus ?? batch.status}
                      </Badge>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Button variant="secondary" size="sm" onClick={() => onNavigateTab("Study Materials")}>
                        Study Materials
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {fees && <ServerReceiptsCard receipts={fees.receipts} />}

      <Card padding="lg">
        <div style={{ textAlign: "center", padding: "24px 16px" }}>
          <CreditCard size={36} style={{ margin: "0 auto 12px", color: "var(--color-primary)" }} aria-hidden="true" />
          <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 6px" }}>
            Digital Student ID Issuance Pending Schema
          </h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", maxWidth: "480px", margin: "0 auto 12px" }}>
            Verified identity: <strong>{profile?.name ?? userName}</strong>
            {profile?.admissionNumber ? ` (${profile.admissionNumber})` : ""}. Official QR credential cards require database tables not yet provisioned.
          </p>
          <Badge variant="warning" size="sm">Schema Pending</Badge>
        </div>
      </Card>
    </div>
  );
}
