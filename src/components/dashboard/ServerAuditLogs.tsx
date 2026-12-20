"use client";

import { useEffect, useState } from "react";
import { Badge } from "../ui/Badge";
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
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div
        style={{
          padding: "10px 16px",
          backgroundColor: "var(--brand-sage-light)",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
          fontSize: "var(--text-xs)",
          color: "var(--color-primary)",
        }}
      >
        <strong>Server Audit Ledger:</strong> Security, admission, fee, academic, and CMS mutations recorded directly in PostgreSQL (latest 120 entries).
      </div>

      <Card padding="lg">
        <h2 style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Immutable system audit log</h2>
        <div className="server-form-grid" style={{ marginBottom: "var(--space-4)" }}>
          <label className="server-label">
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="server-field">
              <option value="all">All categories</option>
              <option value="academic">Academic</option>
              <option value="finance">Finance</option>
              <option value="admissions">Admissions</option>
              <option value="auth">Authentication</option>
              <option value="cms">CMS</option>
            </select>
          </label>
          <label className="server-label">
            Search
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Actor, action, target..." className="server-field" />
          </label>
        </div>
        {loading && <p role="status">Loading audit records...</p>}
        {error && <p role="alert" style={{ color: "var(--color-danger)" }}>{error}</p>}
        {!loading && !error && logs.length === 0 && <p role="status">No audit records match this filter.</p>}
        {!loading && !error && logs.length > 0 && (
          <div className="server-table-wrap">
            <table className="server-table">
              <thead>
                <tr>
                  <th>Time (IST)</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Category</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: "nowrap", fontSize: "var(--text-xs)" }}>
                      {new Date(row.timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td>
                      <strong>{row.action}</strong>
                      <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{row.actionType}</div>
                    </td>
                    <td>
                      {row.performedByName}
                      <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{row.actorRole} ({row.sourcePortal})</div>
                    </td>
                    <td>
                      <Badge variant="neutral" size="sm">{row.category}</Badge>
                    </td>
                    <td style={{ overflowWrap: "anywhere", fontSize: "var(--text-xs)" }}>
                      <strong>{row.target}:</strong> {row.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
