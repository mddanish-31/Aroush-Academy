"use client";

import React from "react";
import { Lock } from "lucide-react";
import type { FacultyItem, MediaItem, TeachingPillar } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import {
  arrayMove,
  CmsAddButton,
  CmsCard,
  CmsField,
  CmsMediaPickerField,
  CmsOrderButtons,
  CmsSectionHeaderFields,
  CmsToggle,
  cmsInputStyle,
  cmsSubCardStyle,
  updateAt,
} from "../CmsPrimitives";

export function CmsFacultyExperienceEditor({
  mode,
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
}: {
  mode: "faculty" | "experience" | "hero-protected";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
}) {
  const headers = draft.landing.sectionHeaders ?? DEFAULT_SECTION_HEADERS;

  function setLanding(patch: Partial<CmsContent["landing"]>) {
    onUpdateDraft({ ...draft, landing: { ...draft.landing, ...patch } });
  }

  function setHeaders(patch: Partial<typeof headers>) {
    setLanding({ sectionHeaders: { ...headers, ...patch } });
  }

  if (mode === "hero-protected") {
    const gallery = draft.hero.gallery;
    const setGallery = (next: MediaItem[]) =>
      onUpdateDraft({
        ...draft,
        hero: { ...draft.hero, gallery: next },
        media: { ...draft.media, heroGallery: next },
      });

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <div
          role="note"
          style={{
            backgroundColor: "var(--brand-sage-light)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-lg)",
            padding: "16px 20px",
            display: "flex",
            alignItems: "flex-start",
            gap: "12px",
          }}
        >
          <Lock size={18} style={{ color: "var(--brand-brick-dark)", flexShrink: 0, marginTop: "2px" }} />
          <div>
            <strong style={{ display: "block", fontSize: "14px", color: "var(--brand-ink)", marginBottom: "4px" }}>
              Protected Hero Design Specification
            </strong>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--color-text-secondary)", lineHeight: 1.55 }}>
              The Hero visual structure, spacing, typography hierarchy, and carousel behavior remain intentionally protected.
              Update only verified headline copy, action URLs, or carousel imagery below when needed.
            </p>
          </div>
        </div>

        <CmsCard title="Hero Copy & Action Links" subtitle="Headline, subheadline, buttons, and verified subject summary bar.">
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
                  onChange={(e) =>
                    onUpdateDraft({ ...draft, hero: { ...draft.hero, primaryCta: { ...draft.hero.primaryCta, label: e.target.value } } })
                  }
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Primary Button Link">
                <input
                  value={draft.hero.primaryCta.href}
                  onChange={(e) =>
                    onUpdateDraft({ ...draft, hero: { ...draft.hero, primaryCta: { ...draft.hero.primaryCta, href: e.target.value } } })
                  }
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Secondary Link Text">
                <input
                  value={draft.hero.secondaryCta.label}
                  onChange={(e) =>
                    onUpdateDraft({ ...draft, hero: { ...draft.hero, secondaryCta: { ...draft.hero.secondaryCta, label: e.target.value } } })
                  }
                  style={cmsInputStyle}
                />
              </CmsField>
              <CmsField label="Secondary Link URL">
                <input
                  value={draft.hero.secondaryCta.href}
                  onChange={(e) =>
                    onUpdateDraft({ ...draft, hero: { ...draft.hero, secondaryCta: { ...draft.hero.secondaryCta, href: e.target.value } } })
                  }
                  style={cmsInputStyle}
                />
              </CmsField>
            </div>
            <CmsToggle
              label="Show verified subject list beneath hero buttons"
              checked={draft.hero.showSubjectSummary !== false}
              onChange={(checked) => onUpdateDraft({ ...draft, hero: { ...draft.hero, showSubjectSummary: checked } })}
            />
          </div>
        </CmsCard>

        <CmsCard
          title="Hero Carousel Gallery Images"
          subtitle="Manage the classroom and study reel photographs rendered beneath the Hero headline."
          action={
            <CmsAddButton
              label="Add Gallery Photo"
              onClick={() =>
                setGallery([
                  ...gallery,
                  {
                    id: `gallery-${Date.now()}`,
                    kind: "image",
                    url: draft.media.campus[0].url,
                    alt: "ArousH Academy classroom environment",
                    caption: "Focused classroom instruction",
                    width: 1200,
                    height: 800,
                    isStock: false,
                  },
                ])
              }
            />
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {gallery.map((item, idx) => (
              <div key={item.id} style={cmsSubCardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>Photo {idx + 1}</strong>
                  <CmsOrderButtons
                    index={idx}
                    total={gallery.length}
                    canRemove={gallery.length > 1}
                    onMoveUp={() => setGallery(arrayMove(gallery, idx, idx - 1))}
                    onMoveDown={() => setGallery(arrayMove(gallery, idx, idx + 1))}
                    onRemove={() => setGallery(gallery.filter((_, i) => i !== idx))}
                  />
                </div>
                <CmsMediaPickerField
                  label="Image Source"
                  value={item.url}
                  onChange={(url) => setGallery(updateAt(gallery, idx, { url }))}
                  mediaAssets={mediaAssets}
                  stockGallery={draft.media.heroGallery}
                  onUploadFile={onUploadFile}
                  folder="hero"
                />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "var(--space-3)" }}>
                  <CmsField label="Caption">
                    <input value={item.caption ?? ""} onChange={(e) => setGallery(updateAt(gallery, idx, { caption: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Alt Text">
                    <input value={item.alt} onChange={(e) => setGallery(updateAt(gallery, idx, { alt: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Credit (Optional)">
                    <input value={item.credit ?? ""} onChange={(e) => setGallery(updateAt(gallery, idx, { credit: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                </div>
              </div>
            ))}
          </div>
        </CmsCard>
      </div>
    );
  }

  if (mode === "faculty") {
    const faculty = draft.landing.faculty;
    const setFaculty = (next: FacultyItem[]) => setLanding({ faculty: next });

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard
          title="Faculty Section Header"
          subtitle="Edit headings displayed above the faculty specialist profiles."
        >
          <CmsSectionHeaderFields
            eyebrow={headers.faculty.eyebrow}
            heading={headers.faculty.heading}
            subtitle={headers.faculty.subtitle ?? DEFAULT_SECTION_HEADERS.faculty.subtitle}
            onChange={(patch) => setHeaders({ faculty: { ...headers.faculty, ...patch } })}
          />
        </CmsCard>

        <CmsCard
          title="Teachers & Subject Specialists"
          subtitle="Manage faculty portraits, credentials, assigned subjects, and display order."
          action={
            <CmsAddButton
              label="Add Faculty Member"
              onClick={() =>
                setFaculty([
                  ...faculty,
                  {
                    id: `faculty-${Date.now()}`,
                    name: "Faculty Member",
                    role: "Subject Specialist",
                    qualifications: "",
                    subjects: "Mathematics",
                    bio: "Describe teaching background and focus.",
                    initials: "FM",
                    photoUrl: "",
                    visible: true,
                  },
                ])
              }
            />
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {faculty.map((member, idx) => (
              <div key={member.id} style={cmsSubCardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <strong>{member.name}</strong>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={member.visible !== false}
                        onChange={(e) => setFaculty(updateAt(faculty, idx, { visible: e.target.checked }))}
                      />
                      Visible
                    </label>
                    <CmsOrderButtons
                      index={idx}
                      total={faculty.length}
                      canRemove={faculty.length > 1}
                      onMoveUp={() => setFaculty(arrayMove(faculty, idx, idx - 1))}
                      onMoveDown={() => setFaculty(arrayMove(faculty, idx, idx + 1))}
                      onRemove={() => setFaculty(faculty.filter((_, i) => i !== idx))}
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)" }}>
                  <CmsField label="Full Name">
                    <input value={member.name} onChange={(e) => setFaculty(updateAt(faculty, idx, { name: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Role / Title">
                    <input value={member.role} onChange={(e) => setFaculty(updateAt(faculty, idx, { role: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Qualifications (Optional)">
                    <input
                      value={member.qualifications ?? ""}
                      placeholder="Leave blank if unverified"
                      onChange={(e) => setFaculty(updateAt(faculty, idx, { qualifications: e.target.value }))}
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Subjects Taught">
                    <input value={member.subjects} onChange={(e) => setFaculty(updateAt(faculty, idx, { subjects: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Fallback Monogram Initials">
                    <input
                      maxLength={4}
                      value={member.initials}
                      onChange={(e) => setFaculty(updateAt(faculty, idx, { initials: e.target.value.toUpperCase() }))}
                      style={cmsInputStyle}
                    />
                  </CmsField>
                </div>

                <CmsMediaPickerField
                  label="Portrait Photo (Optional - displays monogram if empty)"
                  value={member.photoUrl ?? ""}
                  onChange={(url) => setFaculty(updateAt(faculty, idx, { photoUrl: url }))}
                  mediaAssets={mediaAssets}
                  stockGallery={draft.media.heroGallery}
                  onUploadFile={onUploadFile}
                  folder="faculty"
                />

                <CmsField label="Short Bio">
                  <textarea rows={2} value={member.bio} onChange={(e) => setFaculty(updateAt(faculty, idx, { bio: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
              </div>
            ))}
          </div>
        </CmsCard>
      </div>
    );
  }

  const pillars = draft.landing.pillars;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Academy Experience - Campus Visual Showcase"
        subtitle="Manage section copy, Park Circus campus photograph, and caption."
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <CmsSectionHeaderFields
            eyebrow={headers.about.eyebrow}
            heading={headers.about.heading}
            subtitle={headers.about.subtitle ?? DEFAULT_SECTION_HEADERS.about.subtitle}
            onChange={(patch) => setHeaders({ about: { ...headers.about, ...patch } })}
          />
          <CmsMediaPickerField
            label="Campus Showcase Photograph"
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
        </div>
      </CmsCard>

      <CmsCard
        title="Academic Ethos Pillars"
        subtitle="Numbered guiding principles displayed beside the campus visual."
        action={
          <CmsAddButton
            label="Add Ethos Pillar"
            onClick={() => {
              const nextPillar: TeachingPillar = {
                id: `pillar-${Date.now()}`,
                number: String(pillars.length + 1).padStart(2, "0"),
                title: "New Pillar",
                summary: "Describe this guiding academic principle.",
                visible: true,
              };
              setLanding({ pillars: [...pillars, nextPillar] });
            }}
          />
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {pillars.map((pillar, idx) => (
            <div key={pillar.id} style={cmsSubCardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <strong>Pillar {pillar.number}: {pillar.title}</strong>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={pillar.visible !== false}
                      onChange={(e) => setLanding({ pillars: updateAt(pillars, idx, { visible: e.target.checked }) })}
                    />
                    Visible
                  </label>
                  <CmsOrderButtons
                    index={idx}
                    total={pillars.length}
                    canRemove={pillars.length > 1}
                    onMoveUp={() => setLanding({ pillars: arrayMove(pillars, idx, idx - 1) })}
                    onMoveDown={() => setLanding({ pillars: arrayMove(pillars, idx, idx + 1) })}
                    onRemove={() => setLanding({ pillars: pillars.filter((_, i) => i !== idx) })}
                  />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: "var(--space-3)" }}>
                <CmsField label="Number">
                  <input value={pillar.number} onChange={(e) => setLanding({ pillars: updateAt(pillars, idx, { number: e.target.value }) })} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Title">
                  <input value={pillar.title} onChange={(e) => setLanding({ pillars: updateAt(pillars, idx, { title: e.target.value }) })} style={cmsInputStyle} />
                </CmsField>
              </div>
              <CmsField label="Summary">
                <textarea rows={2} value={pillar.summary} onChange={(e) => setLanding({ pillars: updateAt(pillars, idx, { summary: e.target.value }) })} style={cmsInputStyle} />
              </CmsField>
            </div>
          ))}
        </div>
      </CmsCard>
    </div>
  );
}
