"use client";

import React from "react";
import { ArrowRight, ExternalLink, FileText, Globe, HelpCircle, Image as ImageIcon, Inbox, Layers, Users } from "lucide-react";
import type { CmsPageData } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import {
  ENQUIRY_STATUS_OPTIONS,
  type EnquiryCounts,
  type EnquiryRecord,
  type EnquiryStatus,
} from "@/lib/cms/enquiryStatus";
import type { CmsSyncReport } from "@/lib/cms/sync/types";
import { CmsCard } from "../CmsPrimitives";
import { CmsSyncPanel } from "./CmsSyncPanel";

export function CmsDashboardTab({
  draft,
  hasUnpublishedChanges,
  version,
  publishedVersion,
  enquiryCounts,
  recentEnquiries,
  pagesCount,
  pages,
  mediaCount,
  onNavigate,
  onQuickStatusChange,
  onPublish,
  busy,
  canManageEnquiries = true,
  syncReport = null,
  syncBusy = false,
  serverMode = false,
  onRetrySync,
}: {
  draft: CmsContent;
  hasUnpublishedChanges: boolean;
  version: number;
  publishedVersion: number;
  enquiryCounts: EnquiryCounts;
  recentEnquiries: EnquiryRecord[];
  pagesCount: number;
  pages: CmsPageData[];
  mediaCount: number;
  onNavigate: (group: string, sub?: string) => void;
  onQuickStatusChange: (id: string, status: EnquiryStatus) => Promise<void>;
  onPublish: () => Promise<void>;
  busy: boolean;
  canManageEnquiries?: boolean;
  syncReport?: CmsSyncReport | null;
  syncBusy?: boolean;
  serverMode?: boolean;
  onRetrySync?: () => Promise<void>;
}) {
  const visibleCourses = draft.landing.courses.filter((c) => c.visible !== false).length;
  const visibleFaculty = draft.landing.faculty.filter((f) => f.visible !== false).length;
  const visibleFaqs = draft.landing.faqs.filter((f) => f.visible !== false).length;
  const publishedPages = pages.filter((p) => p.status === "published").length;

  const statCards = [
    {
      label: "Total Enquiries",
      value: String(enquiryCounts.total),
      detail: `${enquiryCounts.enrolledCount} enrolled, ${enquiryCounts.closedCount} closed`,
      icon: Inbox,
    },
    {
      label: "New Enquiries",
      value: String(enquiryCounts.newCount),
      detail: `${enquiryCounts.contactedCount + enquiryCounts.followUpCount} in follow-up`,
      icon: Users,
    },
    {
      label: "Published Status",
      value: hasUnpublishedChanges ? "Draft Pending" : "Live Synced",
      detail: `Draft v${version} / Live v${publishedVersion}`,
      icon: Globe,
    },
    {
      label: "Published Pages",
      value: `${publishedPages} of ${pagesCount}`,
      detail: `${visibleCourses} classes, ${visibleFaqs} FAQs`,
      icon: FileText,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4)" }}>
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              style={{
                backgroundColor: "var(--color-surface)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-lg)",
                padding: "var(--space-5)",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--color-text-secondary)" }}>{card.label}</span>
                <Icon size={16} style={{ color: "var(--brand-brick)" }} />
              </div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: "1.6rem", fontWeight: 700, color: "var(--brand-ink)" }}>
                {card.value}
              </div>
              <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", marginTop: "4px" }}>
                {card.detail}
              </div>
            </div>
          );
        })}
      </div>

      <CmsCard title="Quick Actions" subtitle="Jump directly to the sections you update most often.">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <button type="button" className="btn-primary" onClick={() => onNavigate("homepage", "overview")}>
            <Layers size={15} />
            <span>Homepage Structure</span>
          </button>
          {canManageEnquiries && (
            <button type="button" className="btn-secondary" onClick={() => onNavigate("enquiries", "inbox")}>
              <Inbox size={15} />
              <span>View Enquiries ({enquiryCounts.newCount} new)</span>
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => onNavigate("homepage", "courses")}>
            <Users size={15} />
            <span>Academic Programs &amp; Subjects</span>
          </button>
          <button type="button" className="btn-secondary" onClick={() => onNavigate("homepage", "faqs")}>
            <HelpCircle size={15} />
            <span>Manage FAQs</span>
          </button>
          <button type="button" className="btn-secondary" onClick={() => onNavigate("design", "media")}>
            <ImageIcon size={15} />
            <span>Upload Images</span>
          </button>
          <a href="/" target="_blank" rel="noopener noreferrer" className="btn-soft" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span>View Live Site</span>
            <ExternalLink size={14} />
          </a>
          {hasUnpublishedChanges && (
            <button type="button" className="btn-accent" disabled={busy} onClick={() => { void onPublish(); }}>
              <span>Publish Pending Changes</span>
            </button>
          )}
        </div>
      </CmsCard>

      <CmsSyncPanel
        report={syncReport}
        serverMode={serverMode}
        busy={syncBusy}
        onRetrySync={onRetrySync ?? (async () => {})}
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--space-6)" }}>
        {canManageEnquiries && (
          <CmsCard
            title="Recent Enquiries"
          subtitle="Latest admissions requests submitted from the website."
          action={
            <button type="button" onClick={() => onNavigate("enquiries", "inbox")} className="btn-ghost" style={{ fontSize: "12px" }}>
              <span>Manage all</span>
              <ArrowRight size={14} />
            </button>
          }
        >
          {recentEnquiries.length === 0 ? (
            <p style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)", margin: 0 }}>
              No enquiries recorded yet. Submissions from the public website will appear here.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {recentEnquiries.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    padding: "10px 12px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--color-border-subtle)",
                    backgroundColor: "var(--brand-limestone-light)",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: "var(--text-sm)", color: "var(--brand-ink)" }}>
                      {item.studentName}
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
                      {item.targetClass} - {item.targetBoard} - {item.contactNumber}
                    </div>
                  </div>
                  <select
                    aria-label={`Status for ${item.studentName}`}
                    value={item.status}
                    onChange={(e) => { void onQuickStatusChange(item.id, e.target.value as EnquiryStatus); }}
                    style={{
                      padding: "6px 8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-input-border)",
                      backgroundColor: "var(--color-surface)",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--brand-ink)",
                    }}
                  >
                    {ENQUIRY_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
          </CmsCard>
        )}

        <CmsCard title="Website Overview" subtitle="Summary of currently configured public content.">
          <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "10px 16px", margin: 0, fontSize: "var(--text-sm)" }}>
            <dt style={{ color: "var(--color-text-secondary)" }}>Website Name</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-ink)" }}>{draft.site.siteName}</dd>

            <dt style={{ color: "var(--color-text-secondary)" }}>Academic Divisions / Classes</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-ink)" }}>{visibleCourses} visible</dd>

            <dt style={{ color: "var(--color-text-secondary)" }}>Faculty Members</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-ink)" }}>{visibleFaculty} visible</dd>

            <dt style={{ color: "var(--color-text-secondary)" }}>FAQs Published</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-ink)" }}>{visibleFaqs} items</dd>

            <dt style={{ color: "var(--color-text-secondary)" }}>Uploaded Media Library</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-ink)" }}>{mediaCount} files</dd>

            <dt style={{ color: "var(--color-text-secondary)" }}>Reviews Section</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: "var(--brand-ink)" }}>
              {draft.site.featureFlags.showSampleReviews ? "Enabled" : "Hidden"} ({(draft.landing.reviews ?? []).length})
            </dd>

            <dt style={{ color: "var(--color-text-secondary)" }}>Maintenance Mode</dt>
            <dd style={{ margin: 0, fontWeight: 600, color: draft.site.general?.maintenanceEnabled ? "var(--color-warning)" : "var(--brand-ink)" }}>
              {draft.site.general?.maintenanceEnabled ? "Active" : "Off"}
            </dd>
          </dl>
        </CmsCard>
      </div>
    </div>
  );
}
