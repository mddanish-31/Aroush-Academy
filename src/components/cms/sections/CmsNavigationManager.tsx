"use client";

import React from "react";
import type { NavGroup } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { arrayMove, CmsAddButton, CmsCard, CmsField, CmsOrderButtons, cmsInputStyle, updateAt } from "../CmsPrimitives";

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

  function updateNavGroups(next: NavGroup[]) {
    onUpdateDraft({ ...draft, site: { ...draft.site, navGroups: next } });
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
    </div>
  );
}
