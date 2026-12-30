"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Database, HardDrive, Image as ImageIcon, RefreshCw } from "lucide-react";
import type { CmsSyncReport, CmsSyncStatusCode } from "@/lib/cms/sync/types";
import { CmsCard } from "../CmsPrimitives";

const STATUS_META: Record<
  CmsSyncStatusCode,
  { label: string; toneColor: string; background: string; border: string }
> = {
  synced: {
    label: "Synced",
    toneColor: "var(--brand-ink)",
    background: "var(--brand-limestone-light)",
    border: "var(--brand-sage-dark)",
  },
  readonly_skipped: {
    label: "Database Live (Source Sync Skipped)",
    toneColor: "var(--brand-ink)",
    background: "var(--brand-limestone-light)",
    border: "var(--brand-brick)",
  },
  sync_pending: {
    label: "Sync Pending",
    toneColor: "var(--brand-ink)",
    background: "var(--brand-sage-light)",
    border: "var(--brand-sage-dark)",
  },
  sync_failed: {
    label: "Sync Failed",
    toneColor: "var(--color-danger)",
    background: "var(--brand-limestone-light)",
    border: "var(--color-danger)",
  },
  db_unavailable: {
    label: "Database Unavailable",
    toneColor: "var(--color-danger)",
    background: "var(--brand-limestone-light)",
    border: "var(--color-danger)",
  },
  snapshot_fallback: {
    label: "Snapshot Fallback Active",
    toneColor: "var(--brand-ink)",
    background: "var(--brand-sage-light)",
    border: "var(--brand-sage-dark)",
  },
};

function formatSourceLabel(source: CmsSyncReport["activeContentSource"]): string {
  if (source === "database") return "PostgreSQL Database";
  if (source === "snapshot_fallback") return "Generated Source Snapshot";
  return "Initial Defaults";
}

function formatMediaStatus(report: CmsSyncReport): string {
  if (report.mediaMissingCount > 0) {
    return `${report.mediaVerifiedCount} verified, ${report.mediaMissingCount} missing`;
  }
  if (report.mediaVerifiedCount === 0) {
    return "No uploaded assets referenced";
  }
  return `${report.mediaVerifiedCount} referenced asset${report.mediaVerifiedCount === 1 ? "" : "s"} verified`;
}

function formatTimestamp(value: string | null): string {
  if (!value) return "Not yet exported";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

export function CmsSyncPanel({
  report,
  serverMode,
  busy,
  onRetrySync,
}: {
  report: CmsSyncReport | null;
  serverMode: boolean;
  busy: boolean;
  onRetrySync: () => Promise<void>;
}) {
  if (!serverMode) {
    return (
      <CmsCard
        title="Synchronization Status"
        subtitle="Browser-only preview mode (localStorage). Database persistence and source snapshot sync require server mode."
      >
        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
          Demo preview mode is currently active. Edits made here are stored only in this browser&apos;s localStorage and are not written to PostgreSQL or repository source files. Set NEXT_PUBLIC_AUTH_MODE=server with a configured DATABASE_URL to persist changes in PostgreSQL and synchronize generated snapshots.
        </p>
      </CmsCard>
    );
  }

  if (!report) {
    return (
      <CmsCard title="Synchronization Status" subtitle="Checking database and source snapshot state...">
        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
          Loading synchronization status...
        </p>
      </CmsCard>
    );
  }

  const meta = STATUS_META[report.status];
  const needsAttention = report.status === "sync_failed" || report.status === "sync_pending" || report.status === "db_unavailable";

  return (
    <CmsCard
      title="Synchronization Status"
      subtitle="Live health of PostgreSQL published content, generated source snapshots, and local media backups."
      action={
        <button
          type="button"
          className={needsAttention ? "btn-primary" : "btn-secondary"}
          disabled={busy}
          onClick={() => {
            void onRetrySync();
          }}
        >
          <RefreshCw size={14} />
          <span>{busy ? "Synchronizing..." : "Retry Synchronization"}</span>
        </button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            padding: "12px 14px",
            borderRadius: "var(--radius-md)",
            border: `1px solid ${meta.border}`,
            backgroundColor: meta.background,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {report.status === "synced" ? (
              <CheckCircle2 size={18} style={{ color: meta.toneColor }} />
            ) : (
              <AlertTriangle size={18} style={{ color: meta.toneColor }} />
            )}
            <div>
              <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", fontWeight: 600 }}>
                Current Synchronization State
              </div>
              <div
                data-testid="cms-sync-status-label"
                style={{ fontSize: "var(--text-base)", fontWeight: 700, color: meta.toneColor }}
              >
                {meta.label}
              </div>
            </div>
          </div>

          <div style={{ fontSize: "12px", color: "var(--brand-ink)", fontWeight: 600 }}>
            Snapshot Up To Date: {report.isSnapshotUpToDate ? "Yes" : "No"}
          </div>
        </div>

        {report.status === "readonly_skipped" && (
          <div
            role="status"
            style={{
              padding: "10px 12px",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--brand-brick)",
              backgroundColor: "var(--color-surface)",
              color: "var(--brand-ink)",
              fontSize: "var(--text-xs)",
              lineHeight: 1.5,
            }}
          >
            Published CMS changes are permanently stored in PostgreSQL and live for all visitors. Source snapshot export was skipped because this deployment uses a read-only filesystem; run <code>npm run cms:sync</code> in a writable checkout if you want generated source snapshots updated in Git.
          </div>
        )}

        {report.lastError && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: "var(--radius-md)",
              border: "1px solid #8C2D19",
              backgroundColor: "#FFFFFF",
              color: "#8C2D19",
              fontSize: "var(--text-xs)",
              fontWeight: 600,
            }}
          >
            {report.lastError}
          </div>
        )}

        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "12px 20px",
            margin: 0,
            fontSize: "var(--text-sm)",
          }}
        >
          <div style={{ padding: "10px 12px", border: "1px solid var(--color-border-subtle)", borderRadius: "var(--radius-md)", backgroundColor: "#FFFFFF" }}>
            <dt style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-text-secondary)", fontSize: "12px", marginBottom: "4px" }}>
              <Database size={14} />
              <span>Latest Published Version</span>
            </dt>
            <dd style={{ margin: 0, fontWeight: 700, color: "var(--brand-ink)" }}>
              {report.dbPublishedVersion !== null ? `v${report.dbPublishedVersion}` : report.dbAvailable ? "None" : "Unavailable"}
            </dd>
          </div>

          <div style={{ padding: "10px 12px", border: "1px solid var(--color-border-subtle)", borderRadius: "var(--radius-md)", backgroundColor: "#FFFFFF" }}>
            <dt style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-text-secondary)", fontSize: "12px", marginBottom: "4px" }}>
              <HardDrive size={14} />
              <span>Last Source Export</span>
            </dt>
            <dd style={{ margin: 0, fontWeight: 700, color: "var(--brand-ink)" }}>
              {report.exportedVersion !== null ? `v${report.exportedVersion}` : "None"}
            </dd>
            <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginTop: "2px" }}>
              {formatTimestamp(report.lastExportedAt)}
            </div>
          </div>

          <div style={{ padding: "10px 12px", border: "1px solid var(--color-border-subtle)", borderRadius: "var(--radius-md)", backgroundColor: "#FFFFFF" }}>
            <dt style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-text-secondary)", fontSize: "12px", marginBottom: "4px" }}>
              <ImageIcon size={14} />
              <span>Media Verification</span>
            </dt>
            <dd style={{ margin: 0, fontWeight: 700, color: "var(--brand-ink)" }}>
              {formatMediaStatus(report)}
            </dd>
          </div>

          <div style={{ padding: "10px 12px", border: "1px solid var(--color-border-subtle)", borderRadius: "var(--radius-md)", backgroundColor: "#FFFFFF" }}>
            <dt style={{ color: "var(--color-text-secondary)", fontSize: "12px", marginBottom: "4px" }}>
              Generated Content Source
            </dt>
            <dd style={{ margin: 0, fontWeight: 700, color: "var(--brand-ink)" }}>
              {report.sourceUpToDate
                ? `Synced (v${report.sourceExportedVersion ?? report.exportedVersion ?? 0})`
                : report.sourceGeneratedValid
                  ? `Out of sync (v${report.sourceExportedVersion ?? 0})`
                  : "Missing"}
            </dd>
          </div>

          <div style={{ padding: "10px 12px", border: "1px solid var(--color-border-subtle)", borderRadius: "var(--radius-md)", backgroundColor: "#FFFFFF" }}>
            <dt style={{ color: "var(--color-text-secondary)", fontSize: "12px", marginBottom: "4px" }}>
              Active Content Source
            </dt>
            <dd style={{ margin: 0, fontWeight: 700, color: "var(--brand-ink)" }}>
              {formatSourceLabel(report.activeContentSource)}
            </dd>
          </div>
        </dl>
      </div>
    </CmsCard>
  );
}
