"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { CourseDivision } from "@/content/types";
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
  cmsInputStyle,
  cmsSubCardStyle,
  updateAt,
} from "../CmsPrimitives";

export function CmsProgramsSubjectsEditor({
  mode,
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
}: {
  mode: "courses" | "what-we-teach";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
}) {
  const headers = draft.landing.sectionHeaders ?? DEFAULT_SECTION_HEADERS;
  const courses = draft.landing.courses;
  const stockChoices = [...Object.values(draft.media.courses), ...draft.media.campus];

  const setCourses = (next: CourseDivision[]) =>
    onUpdateDraft({ ...draft, landing: { ...draft.landing, courses: next } });

  const setHeaders = (patch: Partial<typeof headers>) =>
    onUpdateDraft({
      ...draft,
      landing: { ...draft.landing, sectionHeaders: { ...headers, ...patch } },
    });

  if (mode === "what-we-teach") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <CmsCard
          title="What We Teach - Directory Headings"
          subtitle="Control the Subject Directory section title, intro copy, and unlisted division prompt."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsSectionHeaderFields
              eyebrow={headers.whatWeTeach.eyebrow}
              heading={headers.whatWeTeach.heading}
              subtitle={headers.whatWeTeach.subtitle ?? DEFAULT_SECTION_HEADERS.whatWeTeach.subtitle}
              onChange={(patch) =>
                setHeaders({ whatWeTeach: { ...headers.whatWeTeach, ...patch } })
              }
            />
            <CmsField label="Foundation / Unlisted Subjects Prompt Link Label">
              <input
                value={headers.whatWeTeach.emptySubjectLinkLabel}
                onChange={(e) =>
                  setHeaders({
                    whatWeTeach: {
                      ...headers.whatWeTeach,
                      emptySubjectLinkLabel: e.target.value,
                    },
                  })
                }
                style={cmsInputStyle}
              />
            </CmsField>
          </div>
        </CmsCard>

        <CmsCard
          title="Subject Catalog Matrix Across Divisions"
          subtitle="Checked subjects appear publicly on the Subject Directory cards and the protected Hero bar."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            {courses.map((course, idx) => (
              <div key={course.id} style={cmsSubCardStyle}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <div>
                    <strong style={{ fontSize: "14px", color: "var(--brand-ink)" }}>
                      {course.title} ({course.classes})
                    </strong>
                    <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
                      {course.boards}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-soft"
                    style={{ fontSize: "12px", padding: "6px 12px" }}
                    onClick={() =>
                      setCourses(
                        updateAt(courses, idx, {
                          subjects: [
                            ...course.subjects,
                            { name: "New Subject", verified: true, focus: "" },
                          ],
                        }),
                      )
                    }
                  >
                    <Plus size={12} /> Add Subject
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {course.subjects.map((subj, sIdx) => (
                    <div
                      key={`${course.id}-subj-${sIdx}`}
                      style={{
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-md)",
                        padding: "10px 12px",
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
                        gap: "10px",
                        alignItems: "center",
                      }}
                    >
                      <label
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          fontSize: "12px",
                          fontWeight: 600,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={subj.verified}
                          aria-label={`Publish ${subj.name}`}
                          onChange={(e) =>
                            setCourses(
                              updateAt(courses, idx, {
                                subjects: updateAt(course.subjects, sIdx, {
                                  verified: e.target.checked,
                                }),
                              }),
                            )
                          }
                        />
                        Publish
                      </label>
                      <input
                        value={subj.name}
                        aria-label="Subject name"
                        placeholder="Subject name"
                        onChange={(e) =>
                          setCourses(
                            updateAt(courses, idx, {
                              subjects: updateAt(course.subjects, sIdx, {
                                name: e.target.value,
                              }),
                            }),
                          )
                        }
                        style={cmsInputStyle}
                      />
                      <input
                        value={subj.focus ?? ""}
                        aria-label="Subject curriculum scope"
                        placeholder="Short curriculum focus for Subject Directory card"
                        onChange={(e) =>
                          setCourses(
                            updateAt(courses, idx, {
                              subjects: updateAt(course.subjects, sIdx, {
                                focus: e.target.value,
                              }),
                            }),
                          )
                        }
                        style={cmsInputStyle}
                      />
                      <button
                        type="button"
                        aria-label="Remove subject"
                        onClick={() =>
                          setCourses(
                            updateAt(courses, idx, {
                              subjects: course.subjects.filter((_, i) => i !== sIdx),
                            }),
                          )
                        }
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--color-danger)",
                          cursor: "pointer",
                          padding: "4px",
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CmsCard>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <CmsCard
        title="Academic Programs - Section Header"
        subtitle="Edit the heading and overview description for the Academic Programs division cards."
      >
        <CmsSectionHeaderFields
          eyebrow={headers.courses.eyebrow}
          heading={headers.courses.heading}
          subtitle={headers.courses.subtitle ?? DEFAULT_SECTION_HEADERS.courses.subtitle}
          onChange={(patch) => setHeaders({ courses: { ...headers.courses, ...patch } })}
        />
      </CmsCard>

      <CmsCard
        title="Program Divisions"
        subtitle="Edit each class card shown immediately below the Hero section."
        action={
          <CmsAddButton
            label="Add Class Division"
            onClick={() =>
              setCourses([
                ...courses,
                {
                  id: `course-${Date.now()}`,
                  classes: "New Batch",
                  title: "New Academic Program",
                  programBadge: "Academic Track",
                  description: "Describe curriculum structure and assessment coverage.",
                  boards: "ICSE / CBSE",
                  highlights: ["Structured weekly classes", "Monthly mock testing"],
                  subjects: [{ name: "Mathematics", verified: true, focus: "" }],
                  mediaKey: "foundation",
                  mediaUrl: draft.media.courses.foundation.url,
                  ctaLabel: "Enquire about New Batch",
                  ctaHref: "#enquiry",
                  visible: true,
                },
              ])
            }
          />
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
          {courses.map((course, idx) => {
            const highlights = course.highlights ?? [];
            return (
              <div key={course.id} style={cmsSubCardStyle}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                  }}
                >
                  <strong style={{ fontSize: "var(--text-base)", color: "var(--brand-ink)" }}>
                    {course.title} ({course.classes})
                  </strong>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={course.visible !== false}
                        onChange={(e) =>
                          setCourses(updateAt(courses, idx, { visible: e.target.checked }))
                        }
                      />
                      Visible
                    </label>
                    <CmsOrderButtons
                      index={idx}
                      total={courses.length}
                      canRemove={courses.length > 1}
                      onMoveUp={() => setCourses(arrayMove(courses, idx, idx - 1))}
                      onMoveDown={() => setCourses(arrayMove(courses, idx, idx + 1))}
                      onRemove={() => setCourses(courses.filter((_, i) => i !== idx))}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                    gap: "var(--space-3)",
                  }}
                >
                  <CmsField label="Classes Label">
                    <input
                      value={course.classes}
                      onChange={(e) =>
                        setCourses(updateAt(courses, idx, { classes: e.target.value }))
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Program Track Badge">
                    <input
                      value={course.programBadge ?? ""}
                      placeholder="e.g. Secondary Board Track"
                      onChange={(e) =>
                        setCourses(updateAt(courses, idx, { programBadge: e.target.value }))
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Division Title">
                    <input
                      value={course.title}
                      onChange={(e) =>
                        setCourses(updateAt(courses, idx, { title: e.target.value }))
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="Boards Covered">
                    <input
                      value={course.boards}
                      onChange={(e) =>
                        setCourses(updateAt(courses, idx, { boards: e.target.value }))
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="CTA Button Label">
                    <input
                      value={course.ctaLabel}
                      onChange={(e) =>
                        setCourses(updateAt(courses, idx, { ctaLabel: e.target.value }))
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                  <CmsField label="CTA Destination Link">
                    <input
                      value={course.ctaHref ?? "#enquiry"}
                      onChange={(e) =>
                        setCourses(updateAt(courses, idx, { ctaHref: e.target.value }))
                      }
                      style={cmsInputStyle}
                    />
                  </CmsField>
                </div>

                <CmsField label="Program Description">
                  <textarea
                    rows={2}
                    value={course.description}
                    onChange={(e) =>
                      setCourses(updateAt(courses, idx, { description: e.target.value }))
                    }
                    style={cmsInputStyle}
                  />
                </CmsField>

                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "6px",
                    }}
                  >
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--brand-ink)" }}>
                      Key Focus Bullets
                    </span>
                    <button
                      type="button"
                      className="btn-soft"
                      style={{ fontSize: "11px", padding: "4px 10px" }}
                      onClick={() =>
                        setCourses(
                          updateAt(courses, idx, {
                            highlights: [...highlights, "New program highlight"],
                          }),
                        )
                      }
                    >
                      <Plus size={12} /> Add Point
                    </button>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {highlights.map((pt, pIdx) => (
                      <div key={pIdx} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <input
                          value={pt}
                          aria-label={`Highlight ${pIdx + 1}`}
                          onChange={(e) => {
                            const next = highlights.map((item, i) =>
                              i === pIdx ? e.target.value : item,
                            );
                            setCourses(updateAt(courses, idx, { highlights: next }));
                          }}
                          style={{ ...cmsInputStyle, flex: 1 }}
                        />
                        <button
                          type="button"
                          aria-label="Remove highlight"
                          onClick={() =>
                            setCourses(
                              updateAt(courses, idx, {
                                highlights: highlights.filter((_, i) => i !== pIdx),
                              }),
                            )
                          }
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--color-danger)",
                            cursor: "pointer",
                            padding: "4px",
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <CmsMediaPickerField
                  label="Division Cover Image"
                  value={course.mediaUrl || draft.media.courses[course.mediaKey]?.url || ""}
                  onChange={(url) => setCourses(updateAt(courses, idx, { mediaUrl: url }))}
                  mediaAssets={mediaAssets}
                  stockGallery={stockChoices}
                  onUploadFile={onUploadFile}
                  folder="courses"
                />
              </div>
            );
          })}
        </div>
      </CmsCard>
    </div>
  );
}
