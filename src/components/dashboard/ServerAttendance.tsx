"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AttendanceReadRecord } from "@/lib/attendance/attendanceTypes";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { MetricCard } from "./MetricCard";

type Page = {
  records: AttendanceReadRecord[];
  summary: { totalClasses: number; attendedClasses: number; percentage: number };
  nextCursor: string | null;
};

export function ServerAttendance({ studentId }: { studentId: string }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filters, setFilters] = useState({ from: "", to: "" });
  const [cursors, setCursors] = useState<string[]>([""]);
  const [result, setResult] = useState<{ key: string; page: Page } | null>(null);
  const [status, setStatus] = useState("loading");
  const index = cursors.length - 1;
  const key = `${studentId}:${filters.from}:${filters.to}:${cursors[index]}`;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ studentId, limit: "20" });
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (cursors[index]) params.set("cursor", cursors[index]);
    fetch(`/api/attendance?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          setStatus(response.status === 401 ? "expired" : response.status === 409 ? "setup" : "error");
          return;
        }
        const page = (await response.json()) as Page & { ok: boolean; summaryScope: string };
        if (!page.ok || page.summaryScope !== "page" || !Array.isArray(page.records)) {
          throw new Error("Invalid attendance response");
        }
        setResult({ key, page });
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [studentId, filters, cursors, index, key]);

  const page = result?.key === key && status === "ready" ? result.page : null;

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <Card padding="md">
        <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>Attendance</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setResult(null);
            setStatus("loading");
            setCursors([""]);
            setFilters({ from, to });
          }}
          className="server-form-grid"
        >
          <label className="server-label">
            From
            <input className="server-field" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="server-label">
            To
            <input className="server-field" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
          <div>
            <Button type="submit">Apply dates</Button>
          </div>
        </form>
        {!page && status === "loading" && <p role="status" style={{ marginTop: "var(--space-3)", marginBottom: 0 }}>Loading attendance...</p>}
        {status === "expired" && <p role="alert" style={{ marginTop: "var(--space-3)", marginBottom: 0 }}>Session expired. <Link href="/login">Sign in again</Link>.</p>}
        {status === "setup" && <p role="alert" style={{ marginTop: "var(--space-3)", marginBottom: 0 }}>Your account setup is incomplete. Contact the academy.</p>}
        {status === "error" && <p role="alert" style={{ marginTop: "var(--space-3)", marginBottom: 0, color: "var(--color-danger)" }}>Attendance could not be loaded. Try again.</p>}
      </Card>

      {page && (
        <>
          <div className="server-kpi-grid">
            <MetricCard metric={{ id: "att-pct", label: "Attendance (This Page)", value: `${page.summary.percentage}%`, delta: `Page ${index + 1}`, deltaType: page.summary.percentage >= 75 ? "positive" : "negative" }} />
            <MetricCard metric={{ id: "att-cnt", label: "Classes Attended", value: `${page.summary.attendedClasses} / ${page.summary.totalClasses}`, delta: "Page Summary", deltaType: "neutral" }} />
          </div>

          <Card padding="md">
            {page.records.length === 0 ? (
              <p style={{ margin: 0 }}>No attendance marks in this date range.</p>
            ) : (
              <div className="server-table-wrap">
                <table className="server-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Subject</th>
                      <th>Batch</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.records.map((record) => (
                      <tr key={record.id}>
                        <td><strong>{record.date}</strong></td>
                        <td>{record.subject}</td>
                        <td>{record.batch}</td>
                        <td>
                          <Badge variant={record.status === "present" ? "success" : record.status === "absent" ? "danger" : "warning"} size="sm">
                            {record.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ display: "flex", gap: "var(--space-3)", marginTop: "var(--space-4)" }}>
              {index > 0 && (
                <Button variant="secondary" size="sm" onClick={() => { setStatus("loading"); setCursors((previous) => previous.slice(0, -1)); }}>
                  Previous page
                </Button>
              )}
              {page.nextCursor && (
                <Button size="sm" onClick={() => { setStatus("loading"); setCursors((previous) => [...previous, page.nextCursor!]); }}>
                  Next page
                </Button>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
