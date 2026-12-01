"use client";

import React, { useState } from "react";
import { Copy } from "lucide-react";
import type { CustomSectionBlock, ProcessStep, TeachingPillar } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_SECTION_HEADERS, DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY } from "@/lib/cms/defaults";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import {
  arrayMove,
  CmsAddButton,
  CmsCard,
  CmsField,
  CmsMediaPickerField,
  CmsOrderButtons,
  CmsToggle,
  cmsInputStyle,
  updateAt,
} from "../CmsPrimitives";

const SECTION_LABELS: Record<string, string> = {
  hero: "Hero & Carousel",
  "what-we-teach": "What We Teach (Subject Directory)",
  about: "Campus & Ethos (Pillars)",
  courses: "Class Divisions Preview",
  method: "Academic Framework (Features)",
  faculty: "Academic Faculty",
  "mock-tests": "Four-Stage Progression",
  reviews: "Student & Parent Reviews",
  enquiry: "Admissions Enquiry",
  "faq-preview": "FAQ Preview",
  pricing: "Portal Tiers (Optional)",
  "final-cta": "Final Call to Action",
};

const FEATURE_ICONS = ["BookOpen", "Users", "Compass", "CheckCircle2", "HelpCircle", "ClipboardCheck"];

function SectionHeaderFields({
  eyebrow,
  heading,
  subtitle,
  onChange,
}: {
  eyebrow: string;
  heading: string;
  subtitle?: string;
  onChange: (patch: { eyebrow?: string; heading?: string; subtitle?: string }) => void;
}) {
  return (
    <>
      <CmsField label="Eyebrow Label">
        <input value={eyebrow} onChange={(e) => onChange({ eyebrow: e.target.value })} style={cmsInputStyle} />
      </CmsField>
      <CmsField label="Section Heading">
        <input value={heading} onChange={(e) => onChange({ heading: e.target.value })} style={cmsInputStyle} />
      </CmsField>
      {subtitle !== undefined && (
        <CmsField label="Subtitle">
          <input value={subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} style={cmsInputStyle} />
        </CmsField>
      )}
    </>
  );
}

export function CmsHomepageManager({
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
  onJumpSection,
}: {
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
  onJumpSection: (group: string, sub?: string) => void;
}) {
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("hero");

  const sectionOrder = draft.landing.sectionOrder && draft.landing.sectionOrder.length > 0 ? draft.landing.sectionOrder : DEFAULT_SECTION_ORDER;
  const visibility = draft.landing.sectionVisibility ?? DEFAULT_SECTION_VISIBILITY;
  const headers = draft.landing.sectionHeaders ?? DEFAULT_SECTION_HEADERS;
  const customSections = draft.landing.customSections ?? [];

  function setLanding(patch: Partial<CmsContent["landing"]>) {
    onUpdateDraft({ ...draft, landing: { ...draft.landing, ...patch } });
  }

  function setHeaders(patch: Partial<typeof headers>) {
    setLanding({ sectionHeaders: { ...headers, ...patch } });
  }

  function toggleSectionVisibility(key: string, visible: boolean) {
    setLanding({ sectionVisibility: { ...visibility, [key]: visible } });
  }

  function addCustomBlock() {
    const id = `custom-block-${Date.now()}`;
    const block: CustomSectionBlock = {
      id,
      eyebrow: "Announcement",
      heading: "New Homepage Section",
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
    setSelectedSectionKey(key);
  }

  function duplicateCustomBlock(blockId: string) {
    const found = customSections.find((c) => c.id === blockId);
    if (!found) return;
    const newId = `custom-block-${crypto.randomUUID().slice(0, 8)}`;
    const clone: CustomSectionBlock = {
      ...structuredClone(found),
      id: newId,
      heading: `${found.heading} (Copy)`,
    };
    const key = `custom:${newId}`;
    setLanding({
      customSections: [...customSections, clone],
      sectionOrder: [...sectionOrder, key],
      sectionVisibility: { ...visibility, [key]: true },
    });
    setSelectedSectionKey(key);
  }

  function removeCustomBlock(blockId: string) {
    const key = `custom:${blockId}`;
    setLanding({
      customSections: customSections.filter((c) => c.id !== blockId),
      sectionOrder: sectionOrder.filter((k) => k !== key),
    });
    if (selectedSectionKey === key) setSelectedSectionKey("hero");
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 320px) 1fr", gap: "var(--space-6)", alignItems: "start" }} className="cms-homepage-grid">
      <CmsCard
        title="Homepage Sections"
        subtitle="Toggle visibility and change display order."
        action={<CmsAddButton label="Custom Block" onClick={addCustomBlock} />}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {sectionOrder.map((key, idx) => {
            const custom = key.startsWith("custom:") ? customSections.find((c) => `custom:${c.id}` === key) : undefined;
            const title = custom ? custom.heading : SECTION_LABELS[key] ?? key;
            const isSelected = selectedSectionKey === key;
            const isVisible = visibility[key] !== false;

            return (
              <div
                key={key}
                style={{
                  border: isSelected ? "1.5px solid var(--brand-brick)" : "1px solid var(--color-border)",
                  backgroundColor: isSelected ? "var(--brand-limestone-light)" : "var(--color-surface)",
                  borderRadius: "var(--radius-md)",
                  padding: "8px 10px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
                  <button
                    type="button"
                    onClick={() => setSelectedSectionKey(key)}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      textAlign: "left",
                      fontSize: "13px",
                      fontWeight: isSelected ? 700 : 600,
                      color: "var(--brand-ink)",
                      cursor: "pointer",
                      flex: 1,
                    }}
                  >
                    {title}
                  </button>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", color: "var(--color-text-secondary)" }}>
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={(e) => toggleSectionVisibility(key, e.target.checked)}
                      style={{ accentColor: "var(--brand-brick)" }}
                    />
                    Show
                  </label>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <CmsOrderButtons
                    index={idx}
                    total={sectionOrder.length}
                    onMoveUp={() => setLanding({ sectionOrder: arrayMove(sectionOrder, idx, idx - 1) })}
                    onMoveDown={() => setLanding({ sectionOrder: arrayMove(sectionOrder, idx, idx + 1) })}
                    onDuplicate={custom ? () => duplicateCustomBlock(custom.id) : undefined}
                    onRemove={custom ? () => removeCustomBlock(custom.id) : undefined}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </CmsCard>

      <div style={{ minWidth: 0 }}>
        {selectedSectionKey === "hero" && (
          <CmsCard title="Hero Section" subtitle="Main headline, subtitle, call-to-action buttons, and subject bar.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <CmsField label="Main Headline (H1)">
                <input
                  value={draft.hero.headline}
                  onChange={(e) => onUpdateDraft({ ...draft, hero: { ...draft.hero, headline: e.target.value } })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Subheadline">
                <textarea
                  rows={2}
                  value={draft.hero.subheadline}
                  onChange={(e) => onUpdateDraft({ ...draft, hero: { ...draft.hero, subheadline: e.target.value } })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4)" }}>
                <CmsField label="Primary Button Text">
                  <input
                    value={draft.hero.primaryCta.label}
                    onChange={(e) => onUpdateDraft({ ...draft, hero: { ...draft.hero, primaryCta: { ...draft.hero.primaryCta, label: e.target.value } } })}
                    style={cmsInputStyle}
                  />
                </CmsField>
                <CmsField label="Primary Button Link">
                  <input
                    value={draft.hero.primaryCta.href}
                    onChange={(e) => onUpdateDraft({ ...draft, hero: { ...draft.hero, primaryCta: { ...draft.hero.primaryCta, href: e.target.value } } })}
                    style={cmsInputStyle}
                  />
                </CmsField>
                <CmsField label="Secondary Link Text">
                  <input
                    value={draft.hero.secondaryCta.label}
                    onChange={(e) => onUpdateDraft({ ...draft, hero: { ...draft.hero, secondaryCta: { ...draft.hero.secondaryCta, label: e.target.value } } })}
                    style={cmsInputStyle}
                  />
                </CmsField>
                <CmsField label="Secondary Link URL">
                  <input
                    value={draft.hero.secondaryCta.href}
                    onChange={(e) => onUpdateDraft({ ...draft, hero: { ...draft.hero, secondaryCta: { ...draft.hero.secondaryCta, href: e.target.value } } })}
                    style={cmsInputStyle}
                  />
                </CmsField>
              </div>
              <CmsToggle
                label="Show verified subject list beneath hero buttons"
                checked={draft.hero.showSubjectSummary !== false}
                onChange={(checked) => onUpdateDraft({ ...draft, hero: { ...draft.hero, showSubjectSummary: checked } })}
              />
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("academy", "gallery")} style={{ fontSize: "var(--text-xs)" }}>
                  Edit Hero Carousel Photos in Academy &rarr; Gallery
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "what-we-teach" && (
          <CmsCard title="Subject Directory Section" subtitle="Edit section heading above class subject tables.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields
                eyebrow={headers.whatWeTeach.eyebrow}
                heading={headers.whatWeTeach.heading}
                onChange={(patch) => setHeaders({ whatWeTeach: { ...headers.whatWeTeach, ...patch } })}
              />
              <CmsField label="Unlisted Subjects Enquiry Link Label">
                <input
                  value={headers.whatWeTeach.emptySubjectLinkLabel}
                  onChange={(e) => setHeaders({ whatWeTeach: { ...headers.whatWeTeach, emptySubjectLinkLabel: e.target.value } })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("academy", "classes")} style={{ fontSize: "var(--text-xs)" }}>
                  Edit Classes & Subjects in Academy &rarr; Classes
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "about" && (
          <CmsCard title="Campus & Academic Ethos" subtitle="Edit campus showcase photo, caption, and numbered ethos pillars.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields
                eyebrow={headers.about.eyebrow}
                heading={headers.about.heading}
                onChange={(patch) => setHeaders({ about: { ...headers.about, ...patch } })}
              />
              <CmsMediaPickerField
                label="Campus Showcase Image"
                value={headers.about.campusMediaUrl}
                onChange={(url) => setHeaders({ about: { ...headers.about, campusMediaUrl: url } })}
                mediaAssets={mediaAssets}
                stockGallery={[...draft.media.campus, ...draft.media.heroGallery]}
                onUploadFile={onUploadFile}
                folder="campus"
              />
              <CmsField label="Campus Photo Caption">
                <input
                  value={headers.about.campusCaption}
                  onChange={(e) => setHeaders({ about: { ...headers.about, campusCaption: e.target.value } })}
                  style={cmsInputStyle}
                />
              </CmsField>

              <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <strong style={{ fontSize: "var(--text-sm)" }}>Teaching Pillars</strong>
                  <CmsAddButton
                    label="Add Pillar"
                    onClick={() => {
                      const nextPillar: TeachingPillar = {
                        id: `pillar-${Date.now()}`,
                        number: String(draft.landing.pillars.length + 1).padStart(2, "0"),
                        title: "New Pillar",
                        summary: "Describe this teaching pillar.",
                      };
                      setLanding({ pillars: [...draft.landing.pillars, nextPillar] });
                    }}
                  />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {draft.landing.pillars.map((pillar, idx) => (
                    <div key={pillar.id} style={{ padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--brand-limestone-light)", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "13px" }}>Pillar {pillar.number}</strong>
                        <CmsOrderButtons
                          index={idx}
                          total={draft.landing.pillars.length}
                          canRemove={draft.landing.pillars.length > 1}
                          onMoveUp={() => setLanding({ pillars: arrayMove(draft.landing.pillars, idx, idx - 1) })}
                          onMoveDown={() => setLanding({ pillars: arrayMove(draft.landing.pillars, idx, idx + 1) })}
                          onRemove={() => setLanding({ pillars: draft.landing.pillars.filter((_, i) => i !== idx) })}
                        />
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: "8px" }}>
                        <input aria-label="Pillar number" value={pillar.number} onChange={(e) => setLanding({ pillars: updateAt(draft.landing.pillars, idx, { number: e.target.value }) })} style={cmsInputStyle} />
                        <input aria-label="Pillar title" value={pillar.title} onChange={(e) => setLanding({ pillars: updateAt(draft.landing.pillars, idx, { title: e.target.value }) })} style={cmsInputStyle} />
                      </div>
                      <textarea rows={2} aria-label="Pillar summary" value={pillar.summary} onChange={(e) => setLanding({ pillars: updateAt(draft.landing.pillars, idx, { summary: e.target.value }) })} style={cmsInputStyle} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "courses" && (
          <CmsCard title="Class Divisions Preview Section" subtitle="Edit section heading above course cards.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields eyebrow={headers.courses.eyebrow} heading={headers.courses.heading} onChange={(patch) => setHeaders({ courses: { ...headers.courses, ...patch } })} />
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("academy", "classes")} style={{ fontSize: "var(--text-xs)" }}>
                  Manage Individual Class Divisions in Academy &rarr; Classes
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "method" && (
          <CmsCard title="Academic Framework (Features)" subtitle="Edit heading and methodology highlights.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields eyebrow={headers.method.eyebrow} heading={headers.method.heading} onChange={(patch) => setHeaders({ method: { ...headers.method, ...patch } })} />
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {draft.landing.features.map((feat, idx) => (
                  <div key={feat.id} style={{ padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--brand-limestone-light)", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: "13px" }}>{feat.title}</strong>
                      <CmsOrderButtons
                        index={idx}
                        total={draft.landing.features.length}
                        canRemove={draft.landing.features.length > 1}
                        onMoveUp={() => setLanding({ features: arrayMove(draft.landing.features, idx, idx - 1) })}
                        onMoveDown={() => setLanding({ features: arrayMove(draft.landing.features, idx, idx + 1) })}
                        onRemove={() => setLanding({ features: draft.landing.features.filter((_, i) => i !== idx) })}
                      />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: "8px" }}>
                      <input value={feat.title} onChange={(e) => setLanding({ features: updateAt(draft.landing.features, idx, { title: e.target.value }) })} style={cmsInputStyle} />
                      <select value={feat.icon} onChange={(e) => setLanding({ features: updateAt(draft.landing.features, idx, { icon: e.target.value }) })} style={cmsInputStyle}>
                        {FEATURE_ICONS.map((ic) => (
                          <option key={ic} value={ic}>{ic}</option>
                        ))}
                      </select>
                    </div>
                    <textarea rows={2} value={feat.description} onChange={(e) => setLanding({ features: updateAt(draft.landing.features, idx, { description: e.target.value }) })} style={cmsInputStyle} />
                  </div>
                ))}
                <CmsAddButton
                  label="Add Feature"
                  onClick={() =>
                    setLanding({
                      features: [...draft.landing.features, { id: `feat-${Date.now()}`, title: "New Academic Pillar", description: "Description", icon: "BookOpen" }],
                    })
                  }
                />
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "faculty" && (
          <CmsCard title="Faculty Section Header" subtitle="Edit section heading above faculty specialist cards.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields eyebrow={headers.faculty.eyebrow} heading={headers.faculty.heading} onChange={(patch) => setHeaders({ faculty: { ...headers.faculty, ...patch } })} />
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("academy", "teachers")} style={{ fontSize: "var(--text-xs)" }}>
                  Edit Faculty Members & Photos in Academy &rarr; Teachers
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "mock-tests" && (
          <CmsCard title="Academic Trajectory (4-Stage Timeline)" subtitle="Edit section heading and step progression.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields eyebrow={headers.mockTests.eyebrow} heading={headers.mockTests.heading} onChange={(patch) => setHeaders({ mockTests: { ...headers.mockTests, ...patch } })} />
              {draft.landing.timeline.map((step, idx) => (
                <div key={idx} style={{ padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--brand-limestone-light)", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: "8px" }}>
                    <input value={step.number} onChange={(e) => setLanding({ timeline: updateAt(draft.landing.timeline, idx, { number: e.target.value }) })} style={cmsInputStyle} />
                    <input value={step.title} onChange={(e) => setLanding({ timeline: updateAt(draft.landing.timeline, idx, { title: e.target.value }) })} style={cmsInputStyle} />
                  </div>
                  <textarea rows={2} value={step.description} onChange={(e) => setLanding({ timeline: updateAt(draft.landing.timeline, idx, { description: e.target.value }) })} style={cmsInputStyle} />
                </div>
              ))}
              <CmsAddButton
                label="Add Stage"
                onClick={() => {
                  const s: ProcessStep = { number: String(draft.landing.timeline.length + 1).padStart(2, "0"), title: "Next Step", description: "Step details" };
                  setLanding({ timeline: [...draft.landing.timeline, s] });
                }}
              />
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "reviews" && (
          <CmsCard title="Reviews Section Header" subtitle="Control visibility and section wording for student/parent reviews.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <CmsToggle
                label="Enable Student & Parent Reviews on Public Homepage"
                checked={draft.site.featureFlags.showSampleReviews}
                description="Reviews render only when this is turned on and at least one visible review exists."
                onChange={(checked) => onUpdateDraft({ ...draft, site: { ...draft.site, featureFlags: { ...draft.site.featureFlags, showSampleReviews: checked } } })}
              />
              <SectionHeaderFields
                eyebrow={headers.reviews.eyebrow}
                heading={headers.reviews.heading}
                subtitle={headers.reviews.subtitle}
                onChange={(patch) => setHeaders({ reviews: { ...headers.reviews, ...patch } })}
              />
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("academy", "reviews")} style={{ fontSize: "var(--text-xs)" }}>
                  Add or Edit Individual Reviews in Academy &rarr; Reviews
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "enquiry" && (
          <CmsCard title="Admissions Enquiry Section Header" subtitle="Edit heading and consultation summary above the enquiry form.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields eyebrow={headers.enquiry.eyebrow} heading={headers.enquiry.heading} onChange={(patch) => setHeaders({ enquiry: { ...headers.enquiry, ...patch } })} />
              <CmsField label="Consultation Intro Paragraph">
                <textarea rows={3} value={headers.enquiry.introText} onChange={(e) => setHeaders({ enquiry: { ...headers.enquiry, introText: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("enquiries", "settings")} style={{ fontSize: "var(--text-xs)" }}>
                  Configure Enquiry Form Fields in Enquiries &amp; Forms
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "faq-preview" && (
          <CmsCard title="FAQ Preview Section" subtitle="Edit section heading and button to the full /faq page.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <SectionHeaderFields
                eyebrow={headers.faqPreview.eyebrow}
                heading={headers.faqPreview.heading}
                subtitle={headers.faqPreview.subtitle}
                onChange={(patch) => setHeaders({ faqPreview: { ...headers.faqPreview, ...patch } })}
              />
              <CmsField label="Bottom Link Label">
                <input value={headers.faqPreview.ctaLabel} onChange={(e) => setHeaders({ faqPreview: { ...headers.faqPreview, ctaLabel: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
              <div>
                <button type="button" className="btn-secondary" onClick={() => onJumpSection("academy", "faqs")} style={{ fontSize: "var(--text-xs)" }}>
                  Edit FAQ Questions in Academy &rarr; FAQs
                </button>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey === "pricing" && (
          <CmsCard title="Portal Plans Section" subtitle="Optional illustrative portal pricing display.">
            <CmsToggle
              label="Show Illustrative Portal Plans on Homepage"
              checked={draft.site.featureFlags.showPricing}
              description="Kept hidden by default unless needed for institutional portal demonstrations."
              onChange={(checked) => onUpdateDraft({ ...draft, site: { ...draft.site, featureFlags: { ...draft.site.featureFlags, showPricing: checked } } })}
            />
          </CmsCard>
        )}

        {selectedSectionKey === "final-cta" && (
          <CmsCard title="Final Call to Action Section" subtitle="Bottom banner above the footer.">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <CmsField label="Heading">
                <input value={headers.finalCta.heading} onChange={(e) => setHeaders({ finalCta: { ...headers.finalCta, heading: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="Supporting Text">
                <textarea rows={2} value={headers.finalCta.description} onChange={(e) => setHeaders({ finalCta: { ...headers.finalCta, description: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
                <CmsField label="Button Label">
                  <input value={headers.finalCta.ctaLabel} onChange={(e) => setHeaders({ finalCta: { ...headers.finalCta, ctaLabel: e.target.value } })} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Button Link">
                  <input value={headers.finalCta.ctaHref} onChange={(e) => setHeaders({ finalCta: { ...headers.finalCta, ctaHref: e.target.value } })} style={cmsInputStyle} />
                </CmsField>
              </div>
            </div>
          </CmsCard>
        )}

        {selectedSectionKey.startsWith("custom:") &&
          customSections
            .filter((c) => `custom:${c.id}` === selectedSectionKey)
            .map((block) => {
              const updateBlock = (patch: Partial<CustomSectionBlock>) =>
                setLanding({ customSections: customSections.map((c) => (c.id === block.id ? { ...c, ...patch } : c)) });
              return (
                <CmsCard
                  key={block.id}
                  title={`Custom Block: ${block.heading}`}
                  subtitle="Rendered seamlessly in your chosen palette surface tone."
                  action={
                    <button type="button" className="btn-secondary" onClick={() => duplicateCustomBlock(block.id)} style={{ fontSize: "12px" }}>
                      <Copy size={13} />
                      <span>Duplicate Block</span>
                    </button>
                  }
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                    <CmsField label="Eyebrow">
                      <input value={block.eyebrow} onChange={(e) => updateBlock({ eyebrow: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Heading">
                      <input value={block.heading} onChange={(e) => updateBlock({ heading: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Body Text">
                      <textarea rows={4} value={block.body} onChange={(e) => updateBlock({ body: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "var(--space-3)" }}>
                      <CmsField label="Button Label">
                        <input value={block.ctaLabel} onChange={(e) => updateBlock({ ctaLabel: e.target.value })} style={cmsInputStyle} />
                      </CmsField>
                      <CmsField label="Button Link">
                        <input value={block.ctaHref} onChange={(e) => updateBlock({ ctaHref: e.target.value })} style={cmsInputStyle} />
                      </CmsField>
                      <CmsField label="Surface Tone">
                        <select value={block.tone} onChange={(e) => updateBlock({ tone: e.target.value as CustomSectionBlock["tone"] })} style={cmsInputStyle}>
                          <option value="surface">Warm Surface (White)</option>
                          <option value="limestone">Warm Limestone</option>
                          <option value="sage">Dusty Sage Light</option>
                        </select>
                      </CmsField>
                    </div>
                    <CmsToggle label="Visible" checked={block.visible} onChange={(checked) => updateBlock({ visible: checked })} />
                  </div>
                </CmsCard>
              );
            })}
      </div>

      <style jsx>{`
        @media (max-width: 900px) {
          .cms-homepage-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
