"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { CourseDivision, FacultyItem, FaqItem, MediaItem, OpeningHourRow, ReviewItem } from "@/content/types";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_OPENING_HOURS } from "@/lib/cms/defaults";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import { arrayMove, CmsAddButton, CmsCard, CmsField, CmsMediaPickerField, CmsOrderButtons, CmsToggle, cmsInputStyle, updateAt } from "../CmsPrimitives";

export function CmsAcademyTab({
  subTab,
  draft,
  onUpdateDraft,
  mediaAssets,
  onUploadFile,
}: {
  subTab: "classes" | "teachers" | "gallery" | "reviews" | "faqs" | "hours";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  mediaAssets: MediaAssetSummary[];
  onUploadFile: (file: File, folder: string) => Promise<MediaAssetSummary | null>;
}) {
  const cardBox: React.CSSProperties = {
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    padding: "var(--space-4)",
    backgroundColor: "var(--brand-limestone-light)",
    display: "flex",
    flexDirection: "column",
    gap: "var(--space-3)",
  };

  if (subTab === "classes") {
    const courses = draft.landing.courses;
    const stockChoices = [...Object.values(draft.media.courses), ...draft.media.campus];
    const setCourses = (next: CourseDivision[]) => onUpdateDraft({ ...draft, landing: { ...draft.landing, courses: next } });

    return (
      <CmsCard
        title="Classes & Course Divisions"
        subtitle="Manage divisions shown in What We Teach and Courses on the public website."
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
                  description: "Describe curriculum structure and assessment coverage.",
                  boards: "ICSE / CBSE",
                  subjects: [{ name: "Mathematics", verified: true }],
                  mediaKey: "foundation",
                  mediaUrl: draft.media.courses.foundation.url,
                  ctaLabel: "Inquire about New Batch",
                  ctaHref: "#enquiry",
                  visible: true,
                },
              ])
            }
          />
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
          {courses.map((course, idx) => (
            <div key={course.id} style={cardBox}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <strong style={{ fontSize: "var(--text-base)", color: "var(--brand-ink)" }}>
                  {course.title} ({course.classes})
                </strong>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600 }}>
                    <input type="checkbox" checked={course.visible !== false} onChange={(e) => setCourses(updateAt(courses, idx, { visible: e.target.checked }))} />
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-3)" }}>
                <CmsField label="Classes Label">
                  <input value={course.classes} onChange={(e) => setCourses(updateAt(courses, idx, { classes: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Division Title">
                  <input value={course.title} onChange={(e) => setCourses(updateAt(courses, idx, { title: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Boards Covered">
                  <input value={course.boards} onChange={(e) => setCourses(updateAt(courses, idx, { boards: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="CTA Button Label">
                  <input value={course.ctaLabel} onChange={(e) => setCourses(updateAt(courses, idx, { ctaLabel: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
              </div>

              <CmsField label="Program Description">
                <textarea rows={2} value={course.description} onChange={(e) => setCourses(updateAt(courses, idx, { description: e.target.value }))} style={cmsInputStyle} />
              </CmsField>

              <CmsMediaPickerField
                label="Division Image"
                value={course.mediaUrl || draft.media.courses[course.mediaKey]?.url || ""}
                onChange={(url) => setCourses(updateAt(courses, idx, { mediaUrl: url }))}
                mediaAssets={mediaAssets}
                stockGallery={stockChoices}
                onUploadFile={onUploadFile}
                folder="courses"
              />

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--brand-ink)" }}>
                    Subjects (Checked subjects display publicly on Hero &amp; Courses)
                  </span>
                  <button
                    type="button"
                    className="btn-soft"
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={() => setCourses(updateAt(courses, idx, { subjects: [...course.subjects, { name: "New Subject", verified: true }] }))}
                  >
                    <Plus size={12} /> Add Subject
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {course.subjects.map((subj, sIdx) => (
                    <div key={`${course.id}-sub-${sIdx}`} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <input
                        type="checkbox"
                        checked={subj.verified}
                        aria-label={`Publish ${subj.name}`}
                        onChange={(e) => setCourses(updateAt(courses, idx, { subjects: updateAt(course.subjects, sIdx, { verified: e.target.checked }) }))}
                      />
                      <input
                        value={subj.name}
                        aria-label="Subject name"
                        onChange={(e) => setCourses(updateAt(courses, idx, { subjects: updateAt(course.subjects, sIdx, { name: e.target.value }) }))}
                        style={{ ...cmsInputStyle, flex: 1 }}
                      />
                      <button
                        type="button"
                        aria-label="Remove subject"
                        onClick={() => setCourses(updateAt(courses, idx, { subjects: course.subjects.filter((_, i) => i !== sIdx) }))}
                        style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", padding: "4px" }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CmsCard>
    );
  }

  if (subTab === "teachers") {
    const faculty = draft.landing.faculty;
    const setFaculty = (next: FacultyItem[]) => onUpdateDraft({ ...draft, landing: { ...draft.landing, faculty: next } });

    return (
      <CmsCard
        title="Teachers & Faculty Specialists"
        subtitle="Manage teacher cards displayed in the Faculty section on the public website."
        action={
          <CmsAddButton
            label="Add Teacher Profile"
            onClick={() =>
              setFaculty([
                ...faculty,
                {
                  id: `faculty-${Date.now()}`,
                  name: "Faculty Member",
                  role: "Subject Specialist",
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
            <div key={member.id} style={cardBox}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <strong>{member.name}</strong>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 600 }}>
                    <input type="checkbox" checked={member.visible !== false} onChange={(e) => setFaculty(updateAt(faculty, idx, { visible: e.target.checked }))} />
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
                <CmsField label="Name">
                  <input value={member.name} onChange={(e) => setFaculty(updateAt(faculty, idx, { name: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Role / Title">
                  <input value={member.role} onChange={(e) => setFaculty(updateAt(faculty, idx, { role: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Subjects Taught">
                  <input value={member.subjects} onChange={(e) => setFaculty(updateAt(faculty, idx, { subjects: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Fallback Initials">
                  <input maxLength={4} value={member.initials} onChange={(e) => setFaculty(updateAt(faculty, idx, { initials: e.target.value.toUpperCase() }))} style={cmsInputStyle} />
                </CmsField>
              </div>

              <CmsMediaPickerField
                label="Optional Portrait Photo (falls back to initials if blank)"
                value={member.photoUrl ?? ""}
                onChange={(url) => setFaculty(updateAt(faculty, idx, { photoUrl: url }))}
                mediaAssets={mediaAssets}
                stockGallery={draft.media.heroGallery}
                onUploadFile={onUploadFile}
                folder="faculty"
              />

              <CmsField label="Faculty Bio">
                <textarea rows={2} value={member.bio} onChange={(e) => setFaculty(updateAt(faculty, idx, { bio: e.target.value }))} style={cmsInputStyle} />
              </CmsField>
            </div>
          ))}
        </div>
      </CmsCard>
    );
  }

  if (subTab === "gallery") {
    const gallery = draft.hero.gallery;
    const setGallery = (next: MediaItem[]) =>
      onUpdateDraft({
        ...draft,
        hero: { ...draft.hero, gallery: next },
        media: { ...draft.media, heroGallery: next },
      });

    return (
      <CmsCard
        title="Homepage Photo Gallery"
        subtitle="Manage the horizontal classroom and study photo reel displayed under the Hero."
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
            <div key={item.id} style={cardBox}>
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

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-3)" }}>
                <CmsField label="Caption">
                  <input value={item.caption ?? ""} onChange={(e) => setGallery(updateAt(gallery, idx, { caption: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Alt Text (Accessibility)">
                  <input value={item.alt} onChange={(e) => setGallery(updateAt(gallery, idx, { alt: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
                <CmsField label="Photographer Credit (Optional)">
                  <input value={item.credit ?? ""} onChange={(e) => setGallery(updateAt(gallery, idx, { credit: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
              </div>
            </div>
          ))}
        </div>
      </CmsCard>
    );
  }

  if (subTab === "reviews") {
    const reviews = draft.landing.reviews ?? [];
    const setReviews = (next: ReviewItem[]) => onUpdateDraft({ ...draft, landing: { ...draft.landing, reviews: next } });

    return (
      <CmsCard
        title="Student & Parent Reviews"
        subtitle="Add verified family reviews and choose whether to display the Reviews section on the homepage."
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
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <CmsToggle
            label="Show Reviews Section on Public Homepage"
            checked={draft.site.featureFlags.showSampleReviews}
            description="Only visible reviews render when enabled. Leave disabled until genuine reviews are added."
            onChange={(checked) =>
              onUpdateDraft({
                ...draft,
                site: { ...draft.site, featureFlags: { ...draft.site.featureFlags, showSampleReviews: checked } },
              })
            }
          />

          {reviews.length === 0 ? (
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
              No reviews added yet. Click &ldquo;Add Review&rdquo; above when ready to publish authentic feedback.
            </p>
          ) : (
            reviews.map((rev, idx) => (
              <div key={rev.id} style={cardBox}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <strong>{rev.authorName}</strong>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                    <label style={{ fontSize: "12px", fontWeight: 600 }}>
                      <input type="checkbox" checked={rev.visible !== false} onChange={(e) => setReviews(updateAt(reviews, idx, { visible: e.target.checked }))} /> Visible
                    </label>
                    <label style={{ fontSize: "12px", fontWeight: 600 }}>
                      <input type="checkbox" checked={Boolean(rev.featured)} onChange={(e) => setReviews(updateAt(reviews, idx, { featured: e.target.checked }))} /> Featured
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

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "var(--space-3)" }}>
                  <CmsField label="Reviewer Name">
                    <input value={rev.authorName} onChange={(e) => setReviews(updateAt(reviews, idx, { authorName: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Role (e.g. Parent of Class X)">
                    <input value={rev.authorRole} onChange={(e) => setReviews(updateAt(reviews, idx, { authorRole: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Batch / Board">
                    <input value={rev.batchLabel} onChange={(e) => setReviews(updateAt(reviews, idx, { batchLabel: e.target.value }))} style={cmsInputStyle} />
                  </CmsField>
                  <CmsField label="Star Rating">
                    <select value={rev.rating} onChange={(e) => setReviews(updateAt(reviews, idx, { rating: Number(e.target.value) }))} style={cmsInputStyle}>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} Stars
                        </option>
                      ))}
                    </select>
                  </CmsField>
                </div>

                <CmsField label="Review Quote">
                  <textarea rows={3} value={rev.quote} onChange={(e) => setReviews(updateAt(reviews, idx, { quote: e.target.value }))} style={cmsInputStyle} />
                </CmsField>
              </div>
            ))
          )}
        </div>
      </CmsCard>
    );
  }

  if (subTab === "faqs") {
    const faqs = draft.landing.faqs;
    const setFaqs = (next: FaqItem[]) => onUpdateDraft({ ...draft, landing: { ...draft.landing, faqs: next } });

    return (
      <CmsCard
        title="Frequently Asked Questions (FAQs)"
        subtitle="Managed in one unified list for both the /faq page and Homepage FAQ Preview."
        action={
          <CmsAddButton
            label="Add FAQ"
            onClick={() =>
              setFaqs([
                ...faqs,
                {
                  id: `faq-${Date.now()}`,
                  category: "Admissions & Campus",
                  question: "New Question?",
                  answer: "Provide clear guidance here.",
                  visible: true,
                  showOnHomepage: false,
                },
              ])
            }
          />
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {faqs.map((faq, idx) => (
            <div key={faq.id} style={cardBox}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                <strong style={{ fontSize: "var(--text-sm)" }}>FAQ {idx + 1}</strong>
                <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                  <label style={{ fontSize: "12px", fontWeight: 600 }}>
                    <input type="checkbox" checked={faq.visible !== false} onChange={(e) => setFaqs(updateAt(faqs, idx, { visible: e.target.checked }))} /> Show on /faq
                  </label>
                  <label style={{ fontSize: "12px", fontWeight: 600 }}>
                    <input type="checkbox" checked={faq.showOnHomepage !== false} onChange={(e) => setFaqs(updateAt(faqs, idx, { showOnHomepage: e.target.checked }))} /> Show on Homepage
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

              <div style={{ display: "grid", gridTemplateColumns: "minmax(180px, 240px) 1fr", gap: "var(--space-3)" }}>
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
    );
  }

  const hours = draft.site.openingHours ?? DEFAULT_OPENING_HOURS;
  const setOpeningHours = (patch: Partial<typeof hours>) =>
    onUpdateDraft({ ...draft, site: { ...draft.site, openingHours: { ...hours, ...patch } } });

  return (
    <CmsCard
      title="Center Opening Hours"
      subtitle="Optionally display center timings inside the Admissions Campus card and Footer."
      action={
        <CmsAddButton
          label="Add Schedule Row"
          onClick={() => {
            const row: OpeningHourRow = { id: `row-${Date.now()}`, dayLabel: "Holiday / Extra Doubt Session", hours: "By Appointment", closed: false };
            setOpeningHours({ items: [...hours.items, row] });
          }}
        />
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <CmsToggle label="Display Opening Hours on Website (Enquiry Card & Footer)" checked={hours.enabled} onChange={(checked) => setOpeningHours({ enabled: checked })} />

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
          <CmsField label="Heading">
            <input value={hours.heading} onChange={(e) => setOpeningHours({ heading: e.target.value })} style={cmsInputStyle} />
          </CmsField>
          <CmsField label="Note">
            <input value={hours.note} onChange={(e) => setOpeningHours({ note: e.target.value })} style={cmsInputStyle} />
          </CmsField>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {hours.items.map((row, idx) => (
            <div
              key={row.id}
              style={{
                display: "flex",
                gap: "8px",
                alignItems: "center",
                flexWrap: "wrap",
                padding: "10px",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--brand-limestone-light)",
              }}
            >
              <input value={row.dayLabel} aria-label="Day label" onChange={(e) => setOpeningHours({ items: updateAt(hours.items, idx, { dayLabel: e.target.value }) })} style={{ ...cmsInputStyle, flex: 1, minWidth: "160px" }} />
              <input value={row.hours} aria-label="Hours" disabled={row.closed} onChange={(e) => setOpeningHours({ items: updateAt(hours.items, idx, { hours: e.target.value }) })} style={{ ...cmsInputStyle, flex: 1, minWidth: "150px", opacity: row.closed ? 0.5 : 1 }} />
              <label style={{ fontSize: "12px", fontWeight: 600 }}>
                <input type="checkbox" checked={row.closed} onChange={(e) => setOpeningHours({ items: updateAt(hours.items, idx, { closed: e.target.checked }) })} /> Closed
              </label>
              <CmsOrderButtons
                index={idx}
                total={hours.items.length}
                onMoveUp={() => setOpeningHours({ items: arrayMove(hours.items, idx, idx - 1) })}
                onMoveDown={() => setOpeningHours({ items: arrayMove(hours.items, idx, idx + 1) })}
                onRemove={() => setOpeningHours({ items: hours.items.filter((_, i) => i !== idx) })}
              />
            </div>
          ))}
        </div>
      </div>
    </CmsCard>
  );
}
