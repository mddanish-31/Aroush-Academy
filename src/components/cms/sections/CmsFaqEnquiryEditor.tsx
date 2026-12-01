"use client";

import React from "react";
import { Copy } from "lucide-react";
import type { CustomSectionBlock, FaqItem, OpeningHourRow, ReviewItem } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_OPENING_HOURS, DEFAULT_SECTION_HEADERS, DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY } from "@/lib/cms/defaults";
import {
  arrayMove,
  CmsAddButton,
  CmsCard,
  CmsField,
  CmsOrderButtons,
  CmsSectionHeaderFields,
  CmsToggle,
  cmsInputStyle,
  cmsSubCardStyle,
  updateAt,
} from "../CmsPrimitives";

export function CmsFaqEnquiryEditor({
  mode,
  draft,
  onUpdateDraft,
  onJumpSection,
}: {
  mode: "faqs" | "enquiry" | "reviews" | "custom";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  onJumpSection: (group: string, sub?: string) => void;
}) {
  const headers = draft.landing.sectionHeaders ?? DEFAULT_SECTION_HEADERS;

  function setLanding(patch: Partial<CmsContent["landing"]>) {
    onUpdateDraft({ ...draft, landing: { ...draft.landing, ...patch } });
  }

  function setHeaders(patch: Partial<typeof headers>) {
    setLanding({ sectionHeaders: { ...headers, ...patch } });
  }

  if (mode === "faqs") {
    const faqs = draft.landing.faqs;
    const setFaqs = (next: FaqItem[]) => setLanding({ faqs: next });

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard
          title="FAQ Section Headings"
          subtitle="Manage heading copy and link to the full /faq directory."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsSectionHeaderFields
              eyebrow={headers.faqPreview.eyebrow}
              heading={headers.faqPreview.heading}
              subtitle={headers.faqPreview.subtitle}
              onChange={(patch) => setHeaders({ faqPreview: { ...headers.faqPreview, ...patch } })}
            />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "var(--space-3)" }}>
              <CmsField label="All FAQs Button Label">
                <input
                  value={headers.faqPreview.ctaLabel}
                  onChange={(e) => setHeaders({ faqPreview: { ...headers.faqPreview, ctaLabel: e.target.value } })}
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="All FAQs Destination URL">
                <input
                  value={headers.faqPreview.ctaHref}
                  onChange={(e) => setHeaders({ faqPreview: { ...headers.faqPreview, ctaHref: e.target.value } })}
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>
          </div>
        </CmsCard>

        <CmsCard
          title="FAQ Questions & Answers"
          subtitle="Choose which entries appear inside the Homepage Accordion and on /faq."
          action={
            <CmsAddButton
              label="Add FAQ"
              onClick={() =>
                setFaqs([
                  ...faqs,
                  {
                    id: `faq-${Date.now()}`,
                    category: "Admissions",
                    question: "New Question?",
                    answer: "Clear answer for parents and students.",
                    visible: true,
                    showOnHomepage: true,
                  },
                ])
              }
            />
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {faqs.map((faq, idx) => (
              <div key={faq.id} style={cmsSubCardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <strong>FAQ #{idx + 1} ({faq.category})</strong>
                  <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                    <label style={{ fontSize: "12px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={faq.visible !== false}
                        onChange={(e) => setFaqs(updateAt(faqs, idx, { visible: e.target.checked }))}
                      />{" "}
                      Show on /faq
                    </label>
                    <label style={{ fontSize: "12px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={faq.showOnHomepage !== false}
                        onChange={(e) => setFaqs(updateAt(faqs, idx, { showOnHomepage: e.target.checked }))}
                      />{" "}
                      Show on Homepage
                    </label>
                    <CmsOrderButtons
                      index={idx}
                      total={faqs.length}
                      canRemove={faqs.length > 1}
                      onMoveUp={() => setFaqs(arrayMove(faqs, idx, idx - 1))}
                      onMoveDown={() => setFaqs(arrayMove(faqs, idx, idx + 1))}
                      onRemove={() => setFaqs(faqs.filter((_, i) => i !== idx))}
                    />
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "var(--space-3)" }}>
                  <CmsField label="Category">
                    <input value={faq.category} onChange={(e) => setFaqs(updateAt(faqs, idx, { category: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Question">
                    <input value={faq.question} onChange={(e) => setFaqs(updateAt(faqs, idx, { question: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                </div>
                <CmsField label="Answer">
                  <textarea rows={3} value={faq.answer} onChange={(e) => setFaqs(updateAt(faqs, idx, { answer: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
              </div>
            ))}
          </div>
        </CmsCard>
      </div>
    );
  }

  if (mode === "enquiry") {
    const hours = draft.site.openingHours ?? DEFAULT_OPENING_HOURS;
    const setOpeningHours = (patch: Partial<typeof hours>) =>
      onUpdateDraft({ ...draft, site: { ...draft.site, openingHours: { ...hours, ...patch } } });

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard
          title="Admissions Enquiry Section Content"
          subtitle="Edit heading and consultation invitation copy beside the admissions form."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsSectionHeaderFields
              eyebrow={headers.enquiry.eyebrow}
              heading={headers.enquiry.heading}
              onChange={(patch) => setHeaders({ enquiry: { ...headers.enquiry, ...patch } })}
            />
            <CmsField label="Consultation Intro Paragraph">
              <textarea
                rows={3}
                value={headers.enquiry.introText}
                onChange={(e) => setHeaders({ enquiry: { ...headers.enquiry, introText: e.target.value } })}
                style={cmsInputStyle}
              />
            </CmsField>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onJumpSection("enquiries", "settings")}
                style={{ fontSize: "var(--text-xs)" }}
              >
                Configure Form Fields &amp; Pause Status
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onJumpSection("seo", "contact")}
                style={{ fontSize: "var(--text-xs)" }}
              >
                Edit Phone, Address, WhatsApp &amp; Maps
              </button>
            </div>
          </div>
        </CmsCard>

        <CmsCard
          title="Center Opening Hours"
          subtitle="Optionally display center timings inside the Admissions Campus card and Footer."
          action={
            <CmsAddButton
              label="Add Schedule Row"
              onClick={() => {
                const row: OpeningHourRow = {
                  id: `row-${Date.now()}`,
                  dayLabel: "Extra Doubt Session",
                  hours: "By Appointment",
                  closed: false,
                };
                setOpeningHours({ items: [...hours.items, row] });
              }}
            />
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsToggle
              label="Display Opening Hours on Website (Enquiry Card & Footer)"
              checked={hours.enabled}
              onChange={(checked) => setOpeningHours({ enabled: checked })}
            />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
              <CmsField label="Schedule Heading">
                <input value={hours.heading} onChange={(e) => setOpeningHours({ heading: e.target.value })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="Schedule Note">
                <input value={hours.note} onChange={(e) => setOpeningHours({ note: e.target.value })} style={cmsInputStyle} />
              </CmsField>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {hours.items.map((row, idx) => (
                <div key={row.id} style={{ ...cmsSubCardStyle, padding: "10px 12px" }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <input
                      value={row.dayLabel}
                      aria-label="Day label"
                      onChange={(e) => setOpeningHours({ items: updateAt(hours.items, idx, { dayLabel: e.target.value }) })}
                      style={{ ...cmsInputStyle, flex: 1, minWidth: "150px" }}
                    />
                    <input
                      value={row.hours}
                      aria-label="Hours"
                      disabled={row.closed}
                      onChange={(e) => setOpeningHours({ items: updateAt(hours.items, idx, { hours: e.target.value }) })}
                      style={{ ...cmsInputStyle, flex: 1, minWidth: "140px", opacity: row.closed ? 0.5 : 1 }}
                    />
                    <label style={{ fontSize: "12px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={row.closed}
                        onChange={(e) => setOpeningHours({ items: updateAt(hours.items, idx, { closed: e.target.checked }) })}
                      />{" "}
                      Closed
                    </label>
                    <CmsOrderButtons
                      index={idx}
                      total={hours.items.length}
                      onMoveUp={() => setOpeningHours({ items: arrayMove(hours.items, idx, idx - 1) })}
                      onMoveDown={() => setOpeningHours({ items: arrayMove(hours.items, idx, idx + 1) })}
                      onRemove={() => setOpeningHours({ items: hours.items.filter((_, i) => i !== idx) })}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CmsCard>
      </div>
    );
  }

  if (mode === "reviews") {
    const reviews = draft.landing.reviews ?? [];
    const setReviews = (next: ReviewItem[]) => setLanding({ reviews: next });

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard
          title="Reviews Section Header & Visibility"
          subtitle="Reviews only appear on the homepage when verified testimonials are added and enabled."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsToggle
              label="Show Student & Parent Reviews on Public Homepage"
              checked={draft.site.featureFlags.showSampleReviews}
              onChange={(checked) =>
                onUpdateDraft({
                  ...draft,
                  site: { ...draft.site, featureFlags: { ...draft.site.featureFlags, showSampleReviews: checked } },
                })
              }
            />
            <CmsSectionHeaderFields
              eyebrow={headers.reviews.eyebrow}
              heading={headers.reviews.heading}
              subtitle={headers.reviews.subtitle}
              onChange={(patch) => setHeaders({ reviews: { ...headers.reviews, ...patch } })}
            />
          </div>
        </CmsCard>

        <CmsCard
          title="Verified Testimonials"
          subtitle="Manage parent and student feedback entries."
          action={
            <CmsAddButton
              label="Add Review"
              onClick={() =>
                setReviews([
                  ...reviews,
                  {
                    id: `review-${Date.now()}`,
                    authorName: "Parent / Student Name",
                    authorRole: "Parent of Class X Student",
                    batchLabel: "ICSE Batch",
                    rating: 5,
                    quote: "Structured concept teaching and regular monthly mock testing made board preparation steady and calm.",
                    featured: false,
                    visible: true,
                  },
                ])
              }
            />
          }
        >
          {reviews.length === 0 ? (
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
              No reviews added yet. Add verified reviews only when available from real families.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              {reviews.map((review, idx) => (
                <div key={review.id} style={cmsSubCardStyle}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                    <strong>{review.authorName}</strong>
                    <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                      <label style={{ fontSize: "12px", fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={review.visible !== false}
                          onChange={(e) => setReviews(updateAt(reviews, idx, { visible: e.target.checked }))}
                        />{" "}
                        Visible
                      </label>
                      <label style={{ fontSize: "12px", fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={review.featured === true}
                          onChange={(e) => setReviews(updateAt(reviews, idx, { featured: e.target.checked }))}
                        />{" "}
                        Featured
                      </label>
                      <CmsOrderButtons
                        index={idx}
                        total={reviews.length}
                        onMoveUp={() => setReviews(arrayMove(reviews, idx, idx - 1))}
                        onMoveDown={() => setReviews(arrayMove(reviews, idx, idx + 1))}
                        onRemove={() => setReviews(reviews.filter((_, i) => i !== idx))}
                      />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "var(--space-3)" }}>
                    <CmsField label="Author Name">
                      <input value={review.authorName} onChange={(e) => setReviews(updateAt(reviews, idx, { authorName: e.target.value }))} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Role">
                      <input value={review.authorRole} onChange={(e) => setReviews(updateAt(reviews, idx, { authorRole: e.target.value }))} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Batch / Board">
                      <input value={review.batchLabel} onChange={(e) => setReviews(updateAt(reviews, idx, { batchLabel: e.target.value }))} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Rating (1-5)">
                      <select
                        value={review.rating}
                        onChange={(e) => setReviews(updateAt(reviews, idx, { rating: Number(e.target.value) }))}
                        style={cmsInputStyle}
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} Stars
                          </option>
                        ))}
                      </select>
                    </CmsField>
                  </div>
                  <CmsField label="Feedback Quote">
                    <textarea rows={2} value={review.quote} onChange={(e) => setReviews(updateAt(reviews, idx, { quote: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      </div>
    );
  }

  const customSections = draft.landing.customSections ?? [];
  const sectionOrder = draft.landing.sectionOrder ?? DEFAULT_SECTION_ORDER;
  const visibility = draft.landing.sectionVisibility ?? DEFAULT_SECTION_VISIBILITY;

  function addCustomBlock() {
    const id = `custom-block-${Date.now()}`;
    const block: CustomSectionBlock = {
      id,
      eyebrow: "Announcement",
      heading: "New Homepage Section",
      body: "Add admissions schedule notices, workshop invitations, or academic dates.",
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
  }

  function duplicateCustomBlock(block: CustomSectionBlock) {
    const id = `custom-block-${crypto.randomUUID().slice(0, 8)}`;
    const clone: CustomSectionBlock = {
      ...structuredClone(block),
      id,
      heading: `${block.heading} (Copy)`,
    };
    const key = `custom:${id}`;
    setLanding({
      customSections: [...customSections, clone],
      sectionOrder: [...sectionOrder, key],
      sectionVisibility: { ...visibility, [key]: true },
    });
  }

  function removeCustomBlock(blockId: string) {
    const key = `custom:${blockId}`;
    setLanding({
      customSections: customSections.filter((c) => c.id !== blockId),
      sectionOrder: sectionOrder.filter((k) => k !== key),
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Custom Homepage Blocks"
        subtitle="Optional custom editorial blocks that render cleanly in your active theme palette."
        action={<CmsAddButton label="Add Custom Block" onClick={addCustomBlock} />}
      >
        {customSections.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
            No custom sections created yet. Click Add Custom Block above to insert an extra homepage band.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {customSections.map((block, idx) => {
              const updateBlock = (patch: Partial<CustomSectionBlock>) =>
                setLanding({ customSections: updateAt(customSections, idx, patch) });
              return (
                <div key={block.id} style={cmsSubCardStyle}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                    <strong>{block.heading}</strong>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <button type="button" className="btn-secondary" onClick={() => duplicateCustomBlock(block)} style={{ fontSize: "11px", padding: "5px 10px" }}>
                        <Copy size={12} /> Duplicate
                      </button>
                      <button type="button" className="btn-secondary" onClick={() => removeCustomBlock(block.id)} style={{ fontSize: "11px", padding: "5px 10px", color: "var(--color-danger)" }}>
                        Delete
                      </button>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "var(--space-3)" }}>
                    <CmsField label="Eyebrow">
                      <input value={block.eyebrow} onChange={(e) => updateBlock({ eyebrow: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Heading">
                      <input value={block.heading} onChange={(e) => updateBlock({ heading: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                  </div>
                  <CmsField label="Body Text">
                    <textarea rows={3} value={block.body} onChange={(e) => updateBlock({ body: e.target.value })} style={cmsInputStyle} />
                  </CmsField>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "var(--space-3)" }}>
                    <CmsField label="Button Label">
                      <input value={block.ctaLabel} onChange={(e) => updateBlock({ ctaLabel: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Button Link">
                      <input value={block.ctaHref} onChange={(e) => updateBlock({ ctaHref: e.target.value })} style={cmsInputStyle} />
                    </CmsField>
                    <CmsField label="Surface Tone">
                      <select value={block.tone} onChange={(e) => updateBlock({ tone: e.target.value as CustomSectionBlock["tone"] })} style={cmsInputStyle}>
                        <option value="surface">Warm Ivory Surface</option>
                        <option value="limestone">Warm Limestone</option>
                        <option value="sage">Dusty Sage Light</option>
                      </select>
                    </CmsField>
                  </div>
                  <CmsToggle label="Visible" checked={block.visible} onChange={(checked) => updateBlock({ visible: checked })} />
                </div>
              );
            })}
          </div>
        )}
      </CmsCard>

      <CmsCard title="Optional Legacy Closing Banner & Portal Showcase" subtitle="Extra toggles preserved for backward compatibility.">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <CmsToggle
            label="Show Portal Tiers Preview Card on Homepage"
            checked={draft.site.featureFlags.showPricing}
            onChange={(checked) =>
              onUpdateDraft({
                ...draft,
                site: { ...draft.site, featureFlags: { ...draft.site.featureFlags, showPricing: checked } },
              })
            }
          />
          <CmsToggle
            label="Show Standalone Closing CTA Banner Above Footer"
            checked={visibility["final-cta"] === true}
            onChange={(checked) => setLanding({ sectionVisibility: { ...visibility, "final-cta": checked } })}
          />
          {visibility["final-cta"] === true && (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <CmsField label="Banner Heading">
                <input value={headers.finalCta.heading} onChange={(e) => setHeaders({ finalCta: { ...headers.finalCta, heading: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="Supporting Text">
                <textarea rows={2} value={headers.finalCta.description} onChange={(e) => setHeaders({ finalCta: { ...headers.finalCta, description: e.target.value } })} style={cmsInputStyle} />
              </CmsField>
            </div>
          )}
        </div>
      </CmsCard>
    </div>
  );
}
