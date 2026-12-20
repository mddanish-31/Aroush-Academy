"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Download, Info, Lock, RefreshCw, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { AuditLogEntry, UserRole } from "@/types";

export interface AuditLogsModuleProps {
  role: UserRole;
  onResetDemoLogs?: () => void;
}

type UnifiedAuditRow = {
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
  outcome?: AuditLogEntry["outcome"];
  entityType?: string;
  entityId?: string;
  diff?: AuditLogEntry["diff"];
};

const PAGE_SIZE = 25;

function renderCategoryBadge(category: string) {
  switch (category.toLowerCase()) {
    case "financial":
    case "finance":
      return <Badge variant="accent" size="sm">Financial</Badge>;
    case "enrollment":
    case "academic":
    case "admissions":
      return <Badge variant="neutral" size="sm">{category}</Badge>;
    case "security":
    case "auth":
      return <Badge variant="warning" size="sm">{category}</Badge>;
    default:
      return <Badge variant="default" size="sm">{category}</Badge>;
  }
}

function renderActionTypeBadge(actionType?: string) {
  const upper = actionType?.toUpperCase();
  if (!upper) return null;
  const styles: Record<string, { bg: string; fg: string }> = {
    CREATE: { bg: "var(--color-success-bg)", fg: "var(--color-success)" },
    APPROVE: { bg: "var(--color-success-bg)", fg: "var(--color-success)" },
    UPDATE: { bg: "var(--brand-limestone-subtle)", fg: "var(--color-primary)" },
    DELETE: { bg: "var(--color-danger-bg)", fg: "var(--color-danger)" },
    REJECT: { bg: "var(--color-warning-bg)", fg: "var(--color-warning)" },
    CANCEL: { bg: "var(--color-warning-bg)", fg: "var(--color-warning)" },
    EXPORT: { bg: "var(--color-surface-muted)", fg: "var(--color-neutral-dark)" },
  };
  const chosen = styles[upper] ?? { bg: "var(--color-surface-muted)", fg: "var(--color-neutral-dark)" };
  return (
    <span
      style={{
        fontSize: "10px",
        padding: "2px 6px",
        borderRadius: "var(--radius-sm)",
        backgroundColor: chosen.bg,
        color: chosen.fg,
        fontWeight: 700,
      }}
    >
      {upper}
    </span>
  );
}

function formatTimestamp(ts: string, serverMode: boolean): string {
  if (!ts) return "-";
  if (serverMode) {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    }
  }
  return ts.includes("T") ? ts.replace("T", " ").slice(0, 19) : ts;
}

export function AuditLogsModule({ role, onResetDemoLogs }: AuditLogsModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;

  const [rows, setRows] = useState<UnifiedAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const [filterType, setFilterType] = useState<string>("all");
  const [filterActionType, setFilterActionType] = useState<string>("all");
  const [filterRole, setFilterRole] = useState<string>("all");
  const [filterDateRange, setFilterDateRange] = useState<string>("all");
  const [filterOutcome, setFilterOutcome] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedLog, setSelectedLog] = useState<UnifiedAuditRow | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedLog(null);
        setIsResetConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (isServerMode || typeof window === "undefined") return;
    const handleStorageChange = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || detail.key === "aroush_audit_logs") {
        setRevision((r) => r + 1);
      }
    };
    window.addEventListener("aroush-demo-storage-change", handleStorageChange);
    return () => window.removeEventListener("aroush-demo-storage-change", handleStorageChange);
  }, [isServerMode]);

  useEffect(() => {
    if (role !== "academy-admin") return;

    const controller = new AbortController();
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setLoading(true);
        setLoadError(null);
      }
    });

    const params = isServerMode
      ? {
          category: filterType !== "all" ? filterType : undefined,
          search: searchQuery.trim() || undefined,
        }
      : {};

    void workspace
      .readAuditLogs(params, controller.signal)
      .then((res) => {
        if (!active || controller.signal.aborted) return;
        if (!res.ok) {
          setRows([]);
          setLoadError(
            res.reason === "forbidden"
              ? "Access to institutional audit logs is strictly reserved for Academy Administrators."
              : res.reason === "unauthorized"
                ? "Sign in again as Academy Administrator to inspect audit logs."
                : res.error || "Could not load audit logs."
          );
          return;
        }

        const snapshotRes = !isServerMode ? workspace.readDemoSnapshot?.() : undefined;
        const snapshotLogs = snapshotRes?.ok ? snapshotRes.data.auditLogs : [];
        const byId = new Map<string, AuditLogEntry>(snapshotLogs.map((item) => [item.id, item]));

        const merged: UnifiedAuditRow[] = res.data.map((item) => {
          const extra = byId.get(item.id);
          return {
            ...item,
            outcome: extra?.outcome ?? "SUCCESS",
            entityType: extra?.entityType,
            entityId: extra?.entityId,
            diff: extra?.diff,
          };
        });
        setRows(merged);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setLoadError("Could not load audit logs. Please try again.");
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, role, isServerMode, filterType, searchQuery, revision]);

  const filteredLogs = useMemo(() => {
    if (isServerMode) return rows;
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    return rows.filter((log) => {
      if (filterType !== "all" && log.category !== filterType) return false;
      if (filterActionType !== "all" && log.actionType !== filterActionType) return false;
      if (filterRole !== "all" && log.actorRole !== filterRole) return false;
      if (filterOutcome !== "all" && log.outcome !== filterOutcome) return false;

      if (filterDateRange !== "all") {
        const logDate = log.timestamp.slice(0, 10);
        if (filterDateRange === "today" && logDate !== todayStr) return false;
        if (filterDateRange === "week") {
          const logTime = new Date(log.timestamp).getTime();
          if (now.getTime() - logTime > 7 * 24 * 60 * 60 * 1000) return false;
        }
        if (filterDateRange === "month" && !logDate.startsWith(todayStr.slice(0, 7))) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${log.action} ${log.performedByName} ${log.target} ${log.details} ${log.entityId ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, isServerMode, filterType, filterActionType, filterRole, filterOutcome, filterDateRange, searchQuery]);

  const metrics = useMemo(() => {
    const total = rows.length;
    if (isServerMode) {
      return {
        firstLabel: "Loaded Events",
        firstValue: total,
        secondLabel: "Academic & Admissions",
        secondValue: rows.filter((r) => ["academic", "admissions"].includes(r.category.toLowerCase())).length,
        thirdLabel: "Finance Events",
        thirdValue: rows.filter((r) => ["finance", "financial"].includes(r.category.toLowerCase())).length,
        fourthLabel: "Auth & CMS",
        fourthValue: rows.filter((r) => ["auth", "security", "cms"].includes(r.category.toLowerCase())).length,
        fifthLabel: "Unique Actors",
        fifthValue: new Set(rows.map((r) => r.performedByName)).size,
      };
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    return {
      firstLabel: "Total Events",
      firstValue: total,
      secondLabel: "Events Today",
      secondValue: rows.filter((l) => l.timestamp.startsWith(todayStr)).length,
      thirdLabel: "Successful Changes",
      thirdValue: rows.filter((l) => l.outcome !== "FAILURE").length,
      fourthLabel: "Failed Actions",
      fourthValue: rows.filter((l) => l.outcome === "FAILURE").length,
      fifthLabel: "Financial Events",
      fifthValue: rows.filter((l) => l.category === "financial").length,
    };
  }, [rows, isServerMode]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLogs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLogs.slice(start, start + PAGE_SIZE);
  }, [filteredLogs, safePage]);

  if (role !== "academy-admin") {
    return (
      <Card padding="lg" style={{ textAlign: "center", margin: "var(--space-6) 0" }}>
        <div style={{ marginBottom: "var(--space-2)" }}>
          <Lock size={40} style={{ margin: "0 auto" }} aria-hidden="true" />
        </div>
        <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 var(--space-2)" }}>
          Access Restricted: Institutional Audit Logs
        </h3>
        <p
          role="alert"
          style={{
            fontSize: "var(--text-sm)",
            color: "var(--color-neutral-dark)",
            maxWidth: "540px",
            margin: "0 auto var(--space-4)",
            lineHeight: 1.5,
          }}
        >
          Access to institutional activity ledgers and security audit logs is strictly reserved for Academy Administrators. Your current session ({role}) is not authorized to inspect administrative audit records.
        </p>
      </Card>
    );
  }

  const isFiltered =
    filterType !== "all" ||
    filterActionType !== "all" ||
    filterRole !== "all" ||
    filterDateRange !== "all" ||
    filterOutcome !== "all" ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setFilterType("all");
    setFilterActionType("all");
    setFilterRole("all");
    setFilterDateRange("all");
    setFilterOutcome("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const handleExportLogs = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(filteredLogs, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `aroush-audit-log-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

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
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "var(--space-2)",
        }}
      >
        <span>
          <Info size={13} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
          {isServerMode ? (
            <>
              <strong>Server Audit Ledger:</strong> Security, admission, fee, academic, and CMS mutations recorded directly in PostgreSQL (latest 120 matching entries).
            </>
          ) : (
            <>
              <strong>Client-Side Demo Storage Notice:</strong> Audit entries are persisted in browser demo session storage for preview only. This frontend demo is not a server-authoritative audit database.
            </>
          )}
        </span>
        {!isServerMode && caps.supportsDemoReset && onResetDemoLogs && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsResetConfirmOpen(true)}
            style={{ fontSize: "11px", height: "24px", padding: "0 8px" }}
          >
            Reset Logs
          </Button>
        )}
      </div>

      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-4)",
            marginBottom: "var(--space-4)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                Institutional Activity &amp; Audit Log
              </h2>
              <Badge variant="accent" size="sm">
                {isServerMode ? "PostgreSQL Ledger" : "System Activity"}
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              Record of academic, financial, admissions, credential, CMS, and administrative actions.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRevision((r) => r + 1)}
              disabled={loading}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleExportLogs}
              disabled={filteredLogs.length === 0}
            >
              <Download size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" /> Export Audit Log
            </Button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
            gap: "var(--space-3)",
          }}
        >
          {[
            { label: metrics.firstLabel, value: metrics.firstValue, color: "var(--color-primary)" },
            { label: metrics.secondLabel, value: metrics.secondValue, color: "var(--color-accent)" },
            { label: metrics.thirdLabel, value: metrics.thirdValue, color: "var(--color-success)" },
            {
              label: metrics.fourthLabel,
              value: metrics.fourthValue,
              color: !isServerMode && metrics.fourthValue > 0 ? "var(--color-danger)" : "var(--color-neutral-dark)",
            },
            { label: metrics.fifthLabel, value: metrics.fifthValue, color: "var(--color-accent)" },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                backgroundColor: "var(--color-surface-muted)",
                padding: "10px 14px",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--color-border)",
              }}
            >
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginBottom: "2px" }}>
                {stat.label}
              </div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: stat.color }}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card padding="sm">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
            <div style={{ position: "relative", flex: 1 }}>
              <input
                type="text"
                aria-label="Search audit log records"
                placeholder="Search by action, actor, target, or details..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  width: "100%",
                  padding: "8px 30px 8px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-surface)",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-primary)",
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  style={{
                    position: "absolute",
                    right: "8px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    color: "var(--color-neutral-dark)",
                    padding: "2px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            {isFiltered && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                style={{ padding: "4px 10px", height: "32px", fontSize: "11px" }}
              >
                Reset Filters
              </Button>
            )}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isServerMode ? "minmax(180px, 240px)" : "repeat(auto-fit, minmax(140px, 1fr))",
              gap: "var(--space-2)",
            }}
          >
            <div>
              <label htmlFor="audit-category-filter" style={{ display: "block", fontSize: "10px", color: "var(--color-neutral-dark)", marginBottom: "2px" }}>
                Category:
              </label>
              <select
                id="audit-category-filter"
                aria-label="Filter by category"
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  width: "100%",
                  fontSize: "var(--text-xs)",
                  padding: "6px 8px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-surface)",
                  color: "var(--color-primary)",
                }}
              >
                {isServerMode ? (
                  <>
                    <option value="all">All Categories</option>
                    <option value="academic">Academic</option>
                    <option value="finance">Finance</option>
                    <option value="admissions">Admissions</option>
                    <option value="auth">Authentication</option>
                    <option value="cms">CMS</option>
                  </>
                ) : (
                  <>
                    <option value="all">All Categories</option>
                    <option value="financial">Financial</option>
                    <option value="enrollment">Academic &amp; Attendance</option>
                    <option value="system">Administrative &amp; System</option>
                    <option value="security">Security &amp; Credentials</option>
                  </>
                )}
              </select>
            </div>

            {!isServerMode && (
              <>
                <div>
                  <label htmlFor="audit-action-filter" style={{ display: "block", fontSize: "10px", color: "var(--color-neutral-dark)", marginBottom: "2px" }}>
                    Action Type:
                  </label>
                  <select
                    id="audit-action-filter"
                    aria-label="Filter by action type"
                    value={filterActionType}
                    onChange={(e) => {
                      setFilterActionType(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      width: "100%",
                      fontSize: "var(--text-xs)",
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface)",
                      color: "var(--color-primary)",
                    }}
                  >
                    <option value="all">All Action Types</option>
                    <option value="CREATE">CREATE</option>
                    <option value="UPDATE">UPDATE</option>
                    <option value="DELETE">DELETE</option>
                    <option value="APPROVE">APPROVE</option>
                    <option value="REJECT">REJECT</option>
                    <option value="CANCEL">CANCEL</option>
                    <option value="EXPORT">EXPORT</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="audit-role-filter" style={{ display: "block", fontSize: "10px", color: "var(--color-neutral-dark)", marginBottom: "2px" }}>
                    Actor Role:
                  </label>
                  <select
                    id="audit-role-filter"
                    aria-label="Filter by actor role"
                    value={filterRole}
                    onChange={(e) => {
                      setFilterRole(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      width: "100%",
                      fontSize: "var(--text-xs)",
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface)",
                      color: "var(--color-primary)",
                    }}
                  >
                    <option value="all">All Roles</option>
                    <option value="academy-admin">Academy Admin</option>
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                    <option value="parent">Parent</option>
                    <option value="system">System</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="audit-date-filter" style={{ display: "block", fontSize: "10px", color: "var(--color-neutral-dark)", marginBottom: "2px" }}>
                    Date Range:
                  </label>
                  <select
                    id="audit-date-filter"
                    aria-label="Filter by date range"
                    value={filterDateRange}
                    onChange={(e) => {
                      setFilterDateRange(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      width: "100%",
                      fontSize: "var(--text-xs)",
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface)",
                      color: "var(--color-primary)",
                    }}
                  >
                    <option value="all">All Time</option>
                    <option value="today">Today</option>
                    <option value="week">Past 7 Days</option>
                    <option value="month">This Month</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="audit-outcome-filter" style={{ display: "block", fontSize: "10px", color: "var(--color-neutral-dark)", marginBottom: "2px" }}>
                    Outcome:
                  </label>
                  <select
                    id="audit-outcome-filter"
                    aria-label="Filter by outcome"
                    value={filterOutcome}
                    onChange={(e) => {
                      setFilterOutcome(e.target.value);
                      setCurrentPage(1);
                    }}
                    style={{
                      width: "100%",
                      fontSize: "var(--text-xs)",
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface)",
                      color: "var(--color-primary)",
                    }}
                  >
                    <option value="all">All Outcomes</option>
                    <option value="SUCCESS">Success Only</option>
                    <option value="FAILURE">Failures Only</option>
                  </select>
                </div>
              </>
            )}
          </div>
        </div>
      </Card>

      {loading ? (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading institutional audit records...
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div role="alert" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--color-danger)", fontWeight: 600, fontSize: "var(--text-sm)" }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setRevision((r) => r + 1)}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <div
          style={{
            backgroundColor: "var(--color-surface)",
            borderRadius: "var(--radius-lg)",
            border: "1px solid var(--color-border)",
            boxShadow: "var(--shadow-sm)",
            overflow: "hidden",
          }}
        >
          <div tabIndex={0} role="region" aria-label="Audit log entries table" style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                minWidth: "860px",
                borderCollapse: "collapse",
                textAlign: "left",
                fontSize: "var(--text-xs)",
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--color-surface-muted)",
                    borderBottom: "1px solid var(--color-border)",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, width: "160px" }}>
                    {isServerMode ? "Time (IST)" : "Timestamp"}
                  </th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, width: "150px" }}>Actor &amp; Role</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, width: "170px" }}>Action</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, width: "160px" }}>Target Entity</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, minWidth: "220px" }}>Event Details</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, width: "110px", textAlign: "right" }}>Category</th>
                </tr>
              </thead>
              <tbody>
                {paginatedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: "var(--space-10) var(--space-4)", textAlign: "center" }}>
                      <div style={{ color: "var(--color-neutral-dark)" }}>
                        <div style={{ marginBottom: "var(--space-2)" }}>
                          <Search size={24} style={{ margin: "0 auto" }} aria-hidden="true" />
                        </div>
                        <h4 style={{ fontSize: "var(--text-sm)", fontWeight: 600, margin: "0 0 4px", color: "var(--color-primary)" }}>
                          No audit records found
                        </h4>
                        <p role="status" style={{ fontSize: "var(--text-xs)", margin: "0 0 var(--space-3)" }}>
                          {searchQuery
                            ? `No activity entries matched "${searchQuery}".`
                            : "No activity entries match the selected filter."}
                        </p>
                        {isFiltered && (
                          <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
                            Clear Filters
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedLogs.map((log) => (
                    <tr
                      key={log.id}
                      tabIndex={0}
                      onClick={() => setSelectedLog(log)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedLog(log);
                        }
                      }}
                      style={{
                        borderBottom: "1px solid var(--color-border-subtle)",
                        cursor: "pointer",
                        transition: "background-color var(--transition-fast)",
                      }}
                    >
                      <td
                        style={{
                          padding: "10px 14px",
                          fontFamily: "var(--font-mono)",
                          fontSize: "11px",
                          whiteSpace: "nowrap",
                          color: "var(--color-neutral-dark)",
                        }}
                      >
                        {formatTimestamp(log.timestamp, isServerMode)}
                      </td>

                      <td style={{ padding: "10px 14px" }}>
                        <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                          {log.performedByName}
                        </div>
                        {log.actorRole && (
                          <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "capitalize" }}>
                            {log.actorRole.replace("-", " ")}
                          </span>
                        )}
                      </td>

                      <td style={{ padding: "10px 14px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          {renderActionTypeBadge(log.actionType)}
                          <span style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                            {log.action}
                          </span>
                        </div>
                        {log.outcome === "FAILURE" && (
                          <span style={{ fontSize: "10px", color: "var(--color-danger)", fontWeight: 700 }}>
                            Failed
                          </span>
                        )}
                      </td>

                      <td style={{ padding: "10px 14px", fontSize: "11px" }}>
                        <code
                          style={{
                            backgroundColor: "var(--color-surface-muted)",
                            padding: "2px 6px",
                            borderRadius: "var(--radius-sm)",
                            border: "1px solid var(--color-border-subtle)",
                            fontFamily: "var(--font-mono)",
                            fontSize: "11px",
                            color: "var(--color-primary)",
                          }}
                        >
                          {log.target}
                        </code>
                      </td>

                      <td style={{ padding: "10px 14px", color: "var(--color-neutral-dark)", lineHeight: 1.4, overflowWrap: "anywhere" }}>
                        <div>{log.details}</div>
                        {log.diff && log.diff.length > 0 && (
                          <span style={{ display: "inline-block", marginTop: "2px", fontSize: "10px", color: "var(--color-accent)", fontWeight: 600 }}>
                            Diff available ({log.diff.length} fields)
                          </span>
                        )}
                      </td>

                      <td style={{ padding: "10px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        {renderCategoryBadge(log.category)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "10px 16px",
              borderTop: "1px solid var(--color-border)",
              backgroundColor: "var(--color-surface-muted)",
              fontSize: "var(--text-xs)",
              color: "var(--color-neutral-dark)",
              flexWrap: "wrap",
              gap: "var(--space-2)",
            }}
          >
            <div>
              Showing <strong>{filteredLogs.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}</strong>-
              <strong>{Math.min(safePage * PAGE_SIZE, filteredLogs.length)}</strong> of <strong>{filteredLogs.length}</strong> events
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, Math.min(totalPages, p) - 1))}
                style={{ height: "28px", padding: "0 10px", fontSize: "11px" }}
              >
                Previous
              </Button>
              <span>
                Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.max(1, p) + 1))}
                style={{ height: "28px", padding: "0 10px", fontSize: "11px" }}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectedLog && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLog(null);
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1100,
            padding: "var(--space-4)",
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-details-title"
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "600px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
              <div>
                <h3 id="audit-details-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 4px" }}>
                  {selectedLog.action}
                </h3>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  <span>{formatTimestamp(selectedLog.timestamp, isServerMode)}</span>
                  {renderActionTypeBadge(selectedLog.actionType)}
                  {renderCategoryBadge(selectedLog.category)}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close audit detail dialog"
                onClick={() => setSelectedLog(null)}
                style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)", padding: "4px" }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-2)", fontSize: "var(--text-xs)", marginBottom: "var(--space-4)" }}>
              <div>
                <span style={{ color: "var(--color-neutral-dark)" }}>Actor:</span>{" "}
                <strong>{selectedLog.performedByName}</strong> ({selectedLog.actorRole})
              </div>
              <div>
                <span style={{ color: "var(--color-neutral-dark)" }}>Source Portal:</span>{" "}
                <strong style={{ textTransform: "capitalize" }}>{selectedLog.sourcePortal.replace("-", " ")}</strong>
              </div>
              <div>
                <span style={{ color: "var(--color-neutral-dark)" }}>Target:</span>{" "}
                <code>{selectedLog.target}</code>
              </div>
              {selectedLog.entityType && (
                <div>
                  <span style={{ color: "var(--color-neutral-dark)" }}>Entity Type:</span>{" "}
                  <strong>{selectedLog.entityType}</strong>
                </div>
              )}
              {selectedLog.entityId && (
                <div>
                  <span style={{ color: "var(--color-neutral-dark)" }}>Entity ID:</span>{" "}
                  <code>{selectedLog.entityId}</code>
                </div>
              )}
            </div>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <h4 style={{ fontSize: "var(--text-xs)", fontWeight: 700, margin: "0 0 4px", color: "var(--color-primary)" }}>
                Event Description
              </h4>
              <p
                style={{
                  fontSize: "var(--text-xs)",
                  color: "var(--color-primary)",
                  backgroundColor: "var(--color-surface-muted)",
                  padding: "10px 12px",
                  borderRadius: "var(--radius-sm)",
                  margin: 0,
                  lineHeight: 1.5,
                  overflowWrap: "anywhere",
                }}
              >
                {selectedLog.details}
              </p>
            </div>

            {selectedLog.diff && selectedLog.diff.length > 0 && (
              <div style={{ marginBottom: "var(--space-4)" }}>
                <h4 style={{ fontSize: "var(--text-xs)", fontWeight: 700, margin: "0 0 6px", color: "var(--color-primary)" }}>
                  Field Changes &amp; Before/After Diff
                </h4>
                <div tabIndex={0} role="region" aria-label="Field diff table" style={{ border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                    <thead>
                      <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                        <th scope="col" style={{ padding: "6px 10px", textAlign: "left", width: "30%" }}>Field</th>
                        <th scope="col" style={{ padding: "6px 10px", textAlign: "left", width: "35%" }}>Before</th>
                        <th scope="col" style={{ padding: "6px 10px", textAlign: "left", width: "35%" }}>After</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedLog.diff.map((change, idx) => (
                        <tr key={idx} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={{ padding: "6px 10px", fontWeight: 600 }}>{change.fieldName}</td>
                          <td style={{ padding: "6px 10px", color: "var(--color-neutral-dark)", fontFamily: "var(--font-mono)" }}>
                            {change.before !== undefined ? String(change.before) : "-"}
                          </td>
                          <td style={{ padding: "6px 10px", color: "var(--color-primary)", fontWeight: 600, fontFamily: "var(--font-mono)" }}>
                            {change.after !== undefined ? String(change.after) : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "var(--space-4)" }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {isResetConfirmOpen && !isServerMode && onResetDemoLogs && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsResetConfirmOpen(false);
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1200,
            padding: "var(--space-4)",
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-audit-modal-title"
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "420px",
              width: "100%",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <h3 id="reset-audit-modal-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 var(--space-2)" }}>
              Reset Demo Audit Logs?
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4)", lineHeight: 1.5 }}>
              This will reset the client session audit trail back to the baseline sample records. All newly recorded demo events in this browser session will be cleared.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setIsResetConfirmOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  onResetDemoLogs();
                  setIsResetConfirmOpen(false);
                  setRevision((r) => r + 1);
                }}
                style={{
                  backgroundColor: "var(--color-danger)",
                  borderColor: "var(--color-danger)",
                  color: "var(--brand-white)",
                }}
              >
                Confirm Reset
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
