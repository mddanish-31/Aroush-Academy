"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import type { FooterColumn, NavGroup } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_COPYRIGHT_TEXT, DEFAULT_FOOTER_COLUMNS, DEFAULT_FOOTER_DESCRIPTION } from "@/lib/cms/defaults";
import { arrayMove, CmsAddButton, CmsCard, CmsField, CmsOrderButtons, CmsToggle, cmsInputStyle, updateAt } from "../CmsPrimitives";

const NAV_ICON_OPTIONS = [
  "BookOpen",
  "Building2",
  "GraduationCap",
  "Award",
  "BookMarked",
  "Compass",
  "CheckCircle2",
  "Users",
  "Send",
  "MapPin",
  "HelpCircle",
  "FileText",
  "Clock",
  "Phone",
  "Mail",
  "Star",
  "Shield",
  "Layers",
];

export function CmsNavigationManager({
  draft,
  onUpdateDraft,
}: {
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
}) {
  const navGroups = draft.site.navGroups;
  const footerCols = draft.site.footerColumns && draft.site.footerColumns.length > 0 ? draft.site.footerColumns : DEFAULT_FOOTER_COLUMNS;

  function setSite(patch: Partial<CmsContent["site"]>) {
    onUpdateDraft({ ...draft, site: { ...draft.site, ...patch } });
  }

  function updateNavGroups(next: NavGroup[]) {
    setSite({ navGroups: next });
  }

  function updateFooterColumns(next: FooterColumn[]) {
    setSite({ footerColumns: next });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Header Navigation Menu"
        subtitle="Edit top-bar dropdown groups and navigation items."
        action={
          <CmsAddButton
            label="Add Nav Group"
            onClick={() =>
              updateNavGroups([
                ...navGroups,
                {
                  id: `group-${Date.now()}`,
                  title: "Resources",
                  items: [{ title: "FAQ", description: "Common answers", href: "/faq", icon: "HelpCircle" }],
                },
              ])
            }
          />
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {navGroups.map((group, gIdx) => (
            <div
              key={group.id}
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <input
                  aria-label="Nav group title"
                  value={group.title}
                  onChange={(e) => updateNavGroups(updateAt(navGroups, gIdx, { title: e.target.value }))}
                  style={{ ...cmsInputStyle, maxWidth: "240px", fontWeight: 700 }}
                />
                <CmsOrderButtons
                  index={gIdx}
                  total={navGroups.length}
                  canRemove={navGroups.length > 1}
                  onMoveUp={() => updateNavGroups(arrayMove(navGroups, gIdx, gIdx - 1))}
                  onMoveDown={() => updateNavGroups(arrayMove(navGroups, gIdx, gIdx + 1))}
                  onRemove={() => updateNavGroups(navGroups.filter((_, i) => i !== gIdx))}
                />
              </div>

              {group.items.map((item, iIdx) => (
                <div
                  key={`${group.id}-${iIdx}`}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: "8px",
                    padding: "10px",
                    backgroundColor: "var(--color-surface)",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border-subtle)",
                  }}
                >
                  <CmsField label="Label">
                    <input
                      value={item.title}
                      onChange={(e) => updateNavGroups(updateAt(navGroups, gIdx, { items: updateAt(group.items, iIdx, { title: e.target.value }) }))}
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Link URL / #section">
                    <input
                      value={item.href}
                      onChange={(e) => updateNavGroups(updateAt(navGroups, gIdx, { items: updateAt(group.items, iIdx, { href: e.target.value }) }))}
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Icon">
                    <select
                      value={item.icon}
                      onChange={(e) => updateNavGroups(updateAt(navGroups, gIdx, { items: updateAt(group.items, iIdx, { icon: e.target.value }) }))}
                      style={cmsInputStyle}
                    >
                      {NAV_ICON_OPTIONS.map((ic) => (
                        <option key={ic} value={ic}>
                          {ic}
                        </option>
                      ))}
                    </select>
                  </CmsField>
                  <CmsField label="Dropdown Description">
                    <input
                      value={item.description}
                      onChange={(e) => updateNavGroups(updateAt(navGroups, gIdx, { items: updateAt(group.items, iIdx, { description: e.target.value }) }))}
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    <CmsOrderButtons
                      index={iIdx}
                      total={group.items.length}
                      canRemove={group.items.length > 1}
                      onMoveUp={() => updateNavGroups(updateAt(navGroups, gIdx, { items: arrayMove(group.items, iIdx, iIdx - 1) }))}
                      onMoveDown={() => updateNavGroups(updateAt(navGroups, gIdx, { items: arrayMove(group.items, iIdx, iIdx + 1) }))}
                      onRemove={() => updateNavGroups(updateAt(navGroups, gIdx, { items: group.items.filter((_, idx) => idx !== iIdx) }))}
                    />
                  </div>
                </div>
              ))}

              <div>
                <CmsAddButton
                  label="Add Link Item"
                  onClick={() =>
                    updateNavGroups(
                      updateAt(navGroups, gIdx, {
                        items: [...group.items, { title: "New Link", description: "Link description", href: "/#enquiry", icon: "BookOpen" }],
                      })
                    )
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </CmsCard>

      <CmsCard title="Footer Content & Columns" subtitle="Control footer intro text, link columns, social links, and copyright notice.">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <CmsField label="Footer Academy Summary">
            <textarea
              rows={3}
              value={draft.site.footerDescription ?? DEFAULT_FOOTER_DESCRIPTION}
              onChange={(e) => setSite({ footerDescription: e.target.value })}
              style={cmsInputStyle}
            />
          </CmsField>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Copyright Line">
              <input
                value={draft.site.copyrightText ?? DEFAULT_COPYRIGHT_TEXT}
                onChange={(e) => setSite({ copyrightText: e.target.value })}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsToggle
              label="Show Stock Photo Credits in Footer"
              checked={draft.site.showPhotoCredits !== false}
              onChange={(checked) => setSite({ showPhotoCredits: checked })}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-4)" }}>
            {footerCols.map((col, cIdx) => (
              <div
                key={col.id}
                style={{
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-4)",
                  backgroundColor: "var(--brand-limestone-light)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <CmsField label={`Footer Column ${cIdx + 1} Heading`}>
                  <input value={col.title} onChange={(e) => updateFooterColumns(updateAt(footerCols, cIdx, { title: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                {col.links.map((ln, lIdx) => (
                  <div key={ln.id} style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    <input
                      aria-label="Footer link label"
                      value={ln.label}
                      onChange={(e) => updateFooterColumns(updateAt(footerCols, cIdx, { links: updateAt(col.links, lIdx, { label: e.target.value }) }))}
                      style={{ ...cmsInputStyle, flex: 1 }}
                    />
                    <input
                      aria-label="Footer link URL"
                      value={ln.href}
                      onChange={(e) => updateFooterColumns(updateAt(footerCols, cIdx, { links: updateAt(col.links, lIdx, { href: e.target.value }) }))}
                      style={{ ...cmsInputStyle, flex: 1 }}
                    />
                    <button
                      type="button"
                      aria-label="Delete link"
                      onClick={() => updateFooterColumns(updateAt(footerCols, cIdx, { links: col.links.filter((_, idx) => idx !== lIdx) }))}
                      style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", padding: "4px" }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <CmsAddButton
                  label="Add Footer Link"
                  onClick={() =>
                    updateFooterColumns(
                      updateAt(footerCols, cIdx, { links: [...col.links, { id: `fl-${Date.now()}`, label: "New Link", href: "/#enquiry" }] })
                    )
                  }
                />
              </div>
            ))}
          </div>

          <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
              <strong style={{ fontSize: "var(--text-sm)" }}>Social Media Links (Display in Footer when enabled)</strong>
              <CmsAddButton
                label="Add Social Link"
                onClick={() =>
                  setSite({
                    socialLinks: [
                      ...draft.site.socialLinks,
                      { platform: "WhatsApp", url: "https://wa.me/919883005641", label: "Contact on WhatsApp", enabled: true },
                    ],
                  })
                }
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {draft.site.socialLinks.map((social, idx) => (
                <div key={`${social.platform}-${idx}`} style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={social.enabled === true}
                      onChange={(e) => setSite({ socialLinks: updateAt(draft.site.socialLinks, idx, { enabled: e.target.checked }) })}
                    />
                    Show
                  </label>
                  <input
                    value={social.platform}
                    aria-label="Platform name"
                    onChange={(e) => setSite({ socialLinks: updateAt(draft.site.socialLinks, idx, { platform: e.target.value }) })}
                    style={{ ...cmsInputStyle, maxWidth: "140px" }}
                  />
                  <input
                    value={social.url}
                    aria-label="Social URL"
                    onChange={(e) => setSite({ socialLinks: updateAt(draft.site.socialLinks, idx, { url: e.target.value }) })}
                    style={{ ...cmsInputStyle, flex: 1, minWidth: "200px" }}
                  />
                  <button
                    type="button"
                    aria-label="Remove social link"
                    onClick={() => setSite({ socialLinks: draft.site.socialLinks.filter((_, i) => i !== idx) })}
                    style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", padding: "6px" }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CmsCard>
    </div>
  );
}
