"use client";

import React, { useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { WorkspaceSectionTransition } from "@/components/common/WorkspaceSectionTransition";
import type { CmsPageData, LegalSection } from "@/content/types";
import { arrayMove, CmsAddButton, CmsCard, CmsField, CmsOrderButtons, CmsToggle, cmsInputStyle, updateAt } from "../CmsPrimitives";

export function CmsPagesManager({
  pages,
  onSavePage,
  onDeletePage,
  onJumpSection,
}: {
  pages: CmsPageData[];
  onSavePage: (page: CmsPageData) => Promise<boolean>;
  onDeletePage: (slug: string) => Promise<boolean>;
  onJumpSection: (group: string, sub?: string) => void;
}) {
  const [selectedSlug, setSelectedSlug] = useState<string>(pages[0]?.slug ?? "faq");
  const [editingPage, setEditingPage] = useState<CmsPageData | null>(null);
  const [pageStatusMsg, setPageStatusMsg] = useState("");
  const [savingPage, setSavingPage] = useState(false);

  const activePage = editingPage ?? pages.find((p) => p.slug === selectedSlug) ?? pages[0];

  function selectPageToEdit(slug: string) {
    setSelectedSlug(slug);
    const match = pages.find((p) => p.slug === slug);
    setEditingPage(match ? structuredClone(match) : null);
    setPageStatusMsg("");
  }

  function startNewCustomPage() {
    const fresh: CmsPageData = {
      id: `custom-${Date.now()}`,
      slug: `page-${Math.floor(Math.random() * 900 + 100)}`,
      title: "New Information Page",
      eyebrow: "ArousH Academy",
      summary: "Summary description for this page.",
      sections: [
        {
          id: "overview",
          heading: "Overview",
          paragraphs: ["Enter the page text here."],
        },
      ],
      seo: {
        title: "New Information Page",
        description: "Information page for ArousH Academy.",
        ogImageUrl: "",
        noIndex: false,
      },
      status: "published",
      isSystem: false,
      showInNav: false,
      navGroupId: "about",
      lastUpdatedLabel: "2026",
    };
    setEditingPage(fresh);
    setSelectedSlug(fresh.slug);
    setPageStatusMsg("");
  }

  async function submitPage(e: React.FormEvent) {
    e.preventDefault();
    if (!activePage) return;
    setSavingPage(true);
    setPageStatusMsg("");
    const ok = await onSavePage(activePage);
    setSavingPage(false);
    if (ok) {
      setPageStatusMsg("Page saved and published.");
      setSelectedSlug(activePage.slug);
      setEditingPage(null);
    } else {
      setPageStatusMsg("Could not save page. Check slug formatting and required fields.");
    }
  }

  function patchSection(sIdx: number, patch: Partial<LegalSection>) {
    if (!activePage) return;
    setEditingPage({ ...activePage, sections: updateAt(activePage.sections, sIdx, patch) });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Pages Manager"
        subtitle="Manage FAQ, Privacy, Terms, and custom public pages (/slug)."
        action={<CmsAddButton label="New Custom Page" onClick={startNewCustomPage} />}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "var(--space-4)" }}>
          {pages.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => selectPageToEdit(p.slug)}
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-md)",
                border: activePage?.slug === p.slug ? "2px solid var(--brand-brick)" : "1px solid var(--color-border)",
                backgroundColor: activePage?.slug === p.slug ? "var(--brand-limestone-light)" : "var(--color-surface)",
                color: "var(--brand-ink)",
                fontSize: "var(--text-xs)",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              /{p.slug} ({p.status})
            </button>
          ))}
        </div>

        {activePage && (
          <WorkspaceSectionTransition transitionKey={activePage.slug}>
            <form onSubmit={submitPage} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Page Title">
                <input required value={activePage.title} onChange={(e) => setEditingPage({ ...activePage, title: e.target.value })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="URL Slug" hint={activePage.isSystem ? "System page slug is fixed." : "Lowercase letters, numbers, and hyphens."}>
                <input
                  required
                  disabled={activePage.isSystem}
                  value={activePage.slug}
                  onChange={(e) => setEditingPage({ ...activePage, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                  style={{ ...cmsInputStyle, opacity: activePage.isSystem ? 0.65 : 1 }}
                />
              </CmsField>
              <CmsField label="Eyebrow Label">
                <input value={activePage.eyebrow} onChange={(e) => setEditingPage({ ...activePage, eyebrow: e.target.value })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="Status">
                <select
                  disabled={activePage.isSystem}
                  value={activePage.status}
                  onChange={(e) => setEditingPage({ ...activePage, status: e.target.value as "draft" | "published" })}
                  style={cmsInputStyle}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft (Hidden)</option>
                </select>
              </CmsField>
            </div>

            <CmsField label="Summary / Intro">
              <textarea rows={2} value={activePage.summary} onChange={(e) => setEditingPage({ ...activePage, summary: e.target.value })} style={cmsInputStyle} />
            </CmsField>

            <CmsField label="Last Updated Label">
              <input value={activePage.lastUpdatedLabel} onChange={(e) => setEditingPage({ ...activePage, lastUpdatedLabel: e.target.value })} style={cmsInputStyle} />
            </CmsField>

            {activePage.slug === "faq" ? (
              <div style={{ padding: "12px", borderRadius: "var(--radius-md)", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-border)", fontSize: "var(--text-sm)" }}>
                <p style={{ margin: "0 0 8px 0" }}>FAQ questions and categories are managed inside Homepage CMS &rarr; FAQ.</p>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("homepage", "faqs")} style={{ fontSize: "var(--text-xs)" }}>
                  Open FAQ Manager
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ margin: 0, fontSize: "var(--text-base)" }}>Page Content Sections</h3>
                  <CmsAddButton
                    label="Add Section"
                    onClick={() =>
                      setEditingPage({
                        ...activePage,
                        sections: [
                          ...activePage.sections,
                          { id: `section-${Date.now()}`, heading: "New Section Heading", paragraphs: ["Enter section paragraph content."] },
                        ],
                      })
                    }
                  />
                </div>
                {activePage.sections.map((sec, sIdx) => (
                  <div
                    key={sec.id}
                    style={{
                      border: "1px solid var(--color-border)",
                      borderRadius: "var(--radius-md)",
                      padding: "var(--space-4)",
                      backgroundColor: "var(--brand-limestone-light)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-3)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                      <strong style={{ fontSize: "var(--text-sm)" }}>Section {sIdx + 1}</strong>
                      <CmsOrderButtons
                        index={sIdx}
                        total={activePage.sections.length}
                        onMoveUp={() => setEditingPage({ ...activePage, sections: arrayMove(activePage.sections, sIdx, sIdx - 1) })}
                        onMoveDown={() => setEditingPage({ ...activePage, sections: arrayMove(activePage.sections, sIdx, sIdx + 1) })}
                        onRemove={() => setEditingPage({ ...activePage, sections: activePage.sections.filter((_, idx) => idx !== sIdx) })}
                      />
                    </div>
                    <CmsField label="Heading">
                      <input value={sec.heading} onChange={(e) => patchSection(sIdx, { heading: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Paragraphs (one paragraph per blank-separated line)">
                      <textarea
                        rows={4}
                        value={sec.paragraphs.join("\n\n")}
                        onChange={(e) => patchSection(sIdx, { paragraphs: e.target.value.split(/\n{2,}/).filter((p) => p.trim().length > 0) })}
                        style={cmsInputStyle}
                      />
                    </CmsField>
                    <CmsField label="Optional Bullet Points (one per line)">
                      <textarea
                        rows={2}
                        value={(sec.listItems ?? []).join("\n")}
                        onChange={(e) => {
                          const list = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
                          patchSection(sIdx, { listItems: list.length > 0 ? list : undefined });
                        }}
                        style={cmsInputStyle}
                      />
                    </CmsField>
                  </div>
                ))}
              </div>
            )}

            <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="SEO Title">
                <input value={activePage.seo.title} onChange={(e) => setEditingPage({ ...activePage, seo: { ...activePage.seo, title: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="SEO Description">
                <input value={activePage.seo.description} onChange={(e) => setEditingPage({ ...activePage, seo: { ...activePage.seo, description: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
            </div>
            <CmsToggle
              label="Hide from Search Engines (noindex)"
              checked={Boolean(activePage.seo.noIndex)}
              onChange={(checked) => setEditingPage({ ...activePage, seo: { ...activePage.seo, noIndex: checked } })}
            />

            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
              <button type="submit" className="btn-primary" disabled={savingPage}>
                {savingPage ? "Saving Page..." : "Save & Publish Page"}
              </button>
              <a href={`/${activePage.slug}`} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <span>View Live Page</span>
                <ExternalLink size={14} />
              </a>
              {!activePage.isSystem && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ color: "var(--color-danger)" }}
                  onClick={async () => {
                    const deleted = await onDeletePage(activePage.slug);
                    if (deleted) {
                      setEditingPage(null);
                      setSelectedSlug("faq");
                      setPageStatusMsg("Custom page deleted.");
                    }
                  }}
                >
                  <Trash2 size={14} />
                  <span>Delete Page</span>
                </button>
              )}
            </div>
            {pageStatusMsg && <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--brand-ink)" }}>{pageStatusMsg}</p>}
          </form>
          </WorkspaceSectionTransition>
        )}
      </CmsCard>
    </div>
  );
}
