"use client";

import { useEffect, useState } from "react";
import { Card } from "../ui/Card";

type AuditItem = {
  id: string;
  performedByName: string;
  actorRole: string;
  action: string;
  actionType: string;
  category: string;
  target: string;
  details: string;
  sourcePortal: string;
  timestamp: string;
};

const fieldStyle = {
  padding: "var(--space-2)",
  border: "1px solid var(--color-input-border)",
  borderRadius: "var(--radius-sm)",
  background: "var(--color-surface)",
  color: "var(--color-primary)",
};

export function ServerAuditLogs() {
  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams();
    if (category !== "all") qs.set("category", category);
    if (search.trim()) qs.set("search", search.trim());
    fetch(`/api/admin/audit-logs?${qs}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) throw new Error(data?.error ?? "Could not load audit logs.");
        if (!controller.signal.aborted) {
          setLogs(Array.isArray(data.logs) ? data.logs : []);
          setError("");
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load audit logs.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [category, search]);

  return (
    <Card>
      <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>Immutable system audit log</h2>
      <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
        <label>
          Category{" "}
          <select value={category} onChange={(e) => setCategory(e.target.value)} style={fieldStyle}>
            <option value="all">All categories</option>
            <option value="academic">Academic</option>
            <option value="finance">Finance</option>
            <option value="admissions">Admissions</option>
            <option value="auth">Authentication</option>
            <option value="cms">CMS</option>
          </select>
        </label>
        <label>
          Search{" "}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Actor, action, target..." style={fieldStyle} />
        </label>
      </div>
      {loading && <p role="status">Loading audit records...</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && logs.length === 0 && <p role="status">No audit records match this filter.</p>}
      {!loading && !error && logs.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "var(--space-2)" }}>
          {logs.map((row) => (
            <li key={row.id} style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-2)", overflowWrap: "anywhere" }}>
              <strong>{row.action}</strong> ({row.actionType} / {row.category}) - {row.performedByName} [{row.actorRole}]
              <p style={{ margin: "2px 0", fontSize: "var(--text-xs)" }}>{row.target}: {row.details}</p>
              <span style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>
                {new Date(row.timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} ({row.sourcePortal})
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
