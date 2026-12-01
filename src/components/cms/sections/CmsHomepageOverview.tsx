"use client";

import React from "react";
import { ArrowRight, Lock, RotateCcw } from "lucide-react";
import type { CustomSectionBlock } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY } from "@/lib/cms/defaults";
import { arrayMove, CmsAddButton, CmsCard, CmsOrderButtons } from "../CmsPrimitives";

interface SectionMeta {
  title: string;
  description: string;
  editorSubTab: string;
  locked?: boolean;
}

const SECTION_META: Record<string, SectionMeta> = {
  hero: {
    title: "Hero & Carousel",
    description: "Locked redesign specification - only copy or carousel photos can be adjusted separately.",
    editorSubTab: "hero-protected",
    locked: true,
  },
  courses: {
    title: "A. Academic Programs / Divisions",
    description: "Foundation Years (V-VIII), Board Intensive (IX-X), and Higher Secondary (XI-XII).",
    editorSubTab: "courses",
  },
  "what-we-teach": {
    title: "B. What We Teach - Subject Directory",
    description: "Interactive subject discovery matrix grouped across divisions and boards.",
    editorSubTab: "what-we-teach",
  },
  "mock-tests": {
    title: "C. Teaching Methodology / Learning Journey",
    description: "Four-stage induction to board preparation progression cards.",
    editorSubTab: "methodology",
  },
  method: {
    title: "D. Why Choose Aroush Academy",
    description: "Structured institutional differentiators and specialist routine highlights.",
    editorSubTab: "why-choose",
  },
  faculty: {
    title: "E. Academic Faculty",
    description: "Teacher portraits, monograms, roles, qualifications, and bio cards.",
    editorSubTab: "faculty",
  },
  about: {
    title: "F. Academy Experience / Visual Showcase",
    description: "Park Circus campus showcase photograph, caption, and academic ethos pillars.",
    editorSubTab: "experience",
  },
  reviews: {
    title: "Optional: Student & Parent Reviews",
    description: "Verified community feedback (renders when enabled with visible reviews).",
    editorSubTab: "reviews",
  },
  "faq-preview": {
    title: "G. Frequently Asked Questions",
    description: "Homepage FAQ accordion plus link to the complete /faq directory.",
    editorSubTab: "faqs",
  },
  enquiry: {
    title: "H. Admissions Enquiry",
    description: "Come and observe a lecture consultation info, campus hours, and enquiry form.",
    editorSubTab: "enquiry",
  },
  pricing: {
    title: "Optional: Portal Plans",
    description: "Institutional portal overview tiers (kept hidden by default).",
    editorSubTab: "overview",
  },
  "final-cta": {
    title: "Optional: Closing CTA Banner",
    description: "Standalone CTA strip between Enquiry and Footer (hidden by default).",
    editorSubTab: "custom",
  },
};

export function CmsHomepageOverview({
  draft,
  onUpdateDraft,
  onSelectSubTab,
}: {
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  onSelectSubTab: (subTab: string) => void;
}) {
  const sectionOrder =
    draft.landing.sectionOrder && draft.landing.sectionOrder.length > 0
      ? draft.landing.sectionOrder
      : DEFAULT_SECTION_ORDER;
  const visibility = draft.landing.sectionVisibility ?? DEFAULT_SECTION_VISIBILITY;
  const customSections = draft.landing.customSections ?? [];

  function setLanding(patch: Partial<CmsContent["landing"]>) {
    onUpdateDraft({ ...draft, landing: { ...draft.landing, ...patch } });
  }

  function toggleVisibility(key: string, visible: boolean) {
    setLanding({ sectionVisibility: { ...visibility, [key]: visible } });
  }

  function getItemCountLabel(key: string): string {
    switch (key) {
      case "hero":
        return `${draft.hero.gallery.length} gallery photos`;
      case "courses":
        return `${draft.landing.courses.filter((c) => c.visible !== false).length} visible divisions`;
      case "what-we-teach": {
        const count = draft.landing.courses
          .filter((c) => c.visible !== false)
          .reduce((acc, c) => acc + c.subjects.filter((s) => s.verified).length, 0);
        return `${count} published subjects`;
      }
      case "mock-tests":
        return `${draft.landing.timeline.filter((t) => t.visible !== false).length} journey stages`;
      case "method":
        return `${draft.landing.features.filter((f) => f.visible !== false).length} highlights`;
      case "faculty":
        return `${draft.landing.faculty.filter((f) => f.visible !== false).length} faculty cards`;
      case "about":
        return `${draft.landing.pillars.filter((p) => p.visible !== false).length} ethos pillars`;
      case "reviews":
        return draft.site.featureFlags.showSampleReviews
          ? `${(draft.landing.reviews ?? []).filter((r) => r.visible !== false).length} reviews`
          : "Disabled in flags";
      case "faq-preview":
        return `${draft.landing.faqs.filter((f) => f.visible !== false && f.showOnHomepage !== false).length} on homepage`;
      case "enquiry":
        return draft.landing.enquiryForm?.enabled === false ? "Form paused" : "Form active";
      default:
        return "Section block";
    }
  }

  function addCustomBlock() {
    const id = `custom-block-${Date.now()}`;
    const block: CustomSectionBlock = {
      id,
      eyebrow: "Notice",
      heading: "New Homepage Announcement",
      body: "Add important admissions dates, seminar details, or batch announcements.",
      ctaLabel: "Inquire now",
      ctaHref: "#enquiry",
      tone: "surface",
      visible: true,
    };
    const key = `custom:${id}`;
    setLanding({
      customSections: [...customSections, block],
      sectionOrder: [...sectionOrder, key],
      sectionVisibility: { ...visibility, [key]: true },
    });
    onSelectSubTab("custom");
  }

  function removeCustomBlock(blockId: string) {
    const key = `custom:${blockId}`;
    setLanding({
      customSections: customSections.filter((c) => c.id !== blockId),
      sectionOrder: sectionOrder.filter((k) => k !== key),
    });
  }

  function resetRecommendedOrder() {
    setLanding({
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Homepage Structure & Section Order"
        subtitle="Manage visibility, display sequence, and direct editing for every section on the redesigned homepage."
        action={
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={resetRecommendedOrder}
              style={{ fontSize: "var(--text-xs)", padding: "8px 12px" }}
            >
              <RotateCcw size={13} />
              <span>Restore Redesigned Order</span>
            </button>
            <CmsAddButton label="Add Custom Block" onClick={addCustomBlock} />
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {sectionOrder.map((key, idx) => {
            const custom = key.startsWith("custom:")
              ? customSections.find((c) => `custom:${c.id}` === key)
              : undefined;
            const meta = SECTION_META[key];
            const title = custom ? `Custom Block: ${custom.heading}` : meta?.title ?? key;
            const desc = custom ? custom.body : meta?.description ?? "";
            const isVisible = visibility[key] !== false;
            const targetSub = custom ? "custom" : meta?.editorSubTab ?? "overview";

            return (
              <div
                key={key}
                style={{
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "14px 16px",
                  backgroundColor: isVisible
                    ? "var(--brand-limestone-light)"
                    : "var(--color-surface)",
                  opacity: isVisible ? 1 : 0.72,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: "240px", flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "2px 7px",
                        borderRadius: "4px",
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        color: "var(--color-text-secondary)",
                      }}
                    >
                      #{idx + 1}
                    </span>
                    <strong style={{ fontSize: "14px", color: "var(--brand-ink)" }}>
                      {title}
                    </strong>
                    {meta?.locked && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          fontSize: "11px",
                          fontWeight: 700,
                          color: "var(--brand-brick-dark)",
                          backgroundColor: "var(--color-surface)",
                          border: "1px solid var(--color-border)",
                          borderRadius: "4px",
                          padding: "2px 7px",
                        }}
                      >
                        <Lock size={11} />
                        Layout Locked
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "var(--brand-sage-dark)",
                      }}
                    >
                      {getItemCountLabel(key)}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12.5px", color: "var(--color-text-secondary)", lineHeight: 1.45 }}>
                    {desc}
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--brand-ink)",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={(e) => toggleVisibility(key, e.target.checked)}
                      style={{ accentColor: "var(--brand-brick)" }}
                    />
                    Visible
                  </label>

                  <CmsOrderButtons
                    index={idx}
                    total={sectionOrder.length}
                    onMoveUp={() => setLanding({ sectionOrder: arrayMove(sectionOrder, idx, idx - 1) })}
                    onMoveDown={() => setLanding({ sectionOrder: arrayMove(sectionOrder, idx, idx + 1) })}
                    onRemove={custom ? () => removeCustomBlock(custom.id) : undefined}
                  />

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onSelectSubTab(targetSub)}
                    style={{ fontSize: "12px", padding: "6px 12px" }}
                  >
                    <span>Edit</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            );
          })}

          <div
            style={{
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              padding: "14px 16px",
              backgroundColor: "var(--brand-sage-light)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            <div>
              <strong style={{ fontSize: "14px", color: "var(--brand-ink)", display: "block", marginBottom: "2px" }}>
                I. Footer &amp; Top Header Navigation
              </strong>
              <span style={{ fontSize: "12.5px", color: "var(--color-text-secondary)" }}>
                Persistent footer columns, social links, copyright notice, photo credits toggle, and dropdown navigation.
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onSelectSubTab("footer")}
              style={{ fontSize: "12px", padding: "6px 12px" }}
            >
              <span>Edit Footer &amp; Nav</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </CmsCard>
    </div>
  );
}
