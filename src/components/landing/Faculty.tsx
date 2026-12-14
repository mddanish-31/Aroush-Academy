import React from "react";
import { BookOpen, GraduationCap } from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { FacultyPortrait } from "./FacultyPortrait";
import { SectionHeading } from "./SectionHeading";

export function Faculty({ landing }: { landing: LandingContent }) {
  const header = landing.sectionHeaders?.faculty ?? DEFAULT_SECTION_HEADERS.faculty;
  const visibleFaculty = landing.faculty.filter((m) => m.visible !== false);

  if (visibleFaculty.length === 0) return null;

  const facultyGalleryItems = visibleFaculty
    .filter((member) => (member.photoUrl?.trim() ?? "").length > 0)
    .map((member) => ({
      url: member.photoUrl!.trim(),
      alt: member.name,
      caption: member.role ? `${member.name} - ${member.role}` : member.name,
    }));

  return (
    <section
      id="faculty"
      style={{
        backgroundColor: "var(--brand-limestone-light)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={header.eyebrow}
            heading={header.heading}
            subtitle={header.subtitle ?? DEFAULT_SECTION_HEADERS.faculty.subtitle}
          />
        </Reveal>

        <div className="faculty-grid">
          {visibleFaculty.map((member, idx) => (
            <Reveal key={member.id} delay={idx * 60}>
              <article
                className="editorial-card"
                style={{
                  backgroundColor: "var(--color-surface)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "var(--shadow-sm)",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  height: "100%",
                }}
              >
                <FacultyPortrait
                  name={member.name}
                  initials={member.initials}
                  photoUrl={member.photoUrl}
                  galleryItems={facultyGalleryItems}
                />

                <div
                  style={{
                    padding: "20px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    flexGrow: 1,
                  }}
                >
                  <div>
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "1.1875rem",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        margin: "0 0 4px 0",
                        lineHeight: 1.25,
                      }}
                    >
                      {member.name}
                    </h3>
                    <div
                      style={{
                        fontSize: "0.78125rem",
                        fontWeight: 700,
                        color: "var(--brand-brick-dark)",
                      }}
                    >
                      {member.role}
                    </div>
                  </div>

                  {member.qualifications && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "0.78125rem",
                        color: "var(--color-text-secondary)",
                        fontWeight: 500,
                      }}
                    >
                      <GraduationCap size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                      <span>{member.qualifications}</span>
                    </div>
                  )}

                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "7px",
                      fontSize: "0.78125rem",
                      fontWeight: 600,
                      color: "var(--brand-ink)",
                      backgroundColor: "var(--brand-limestone-light)",
                      border: "1px solid var(--color-border-subtle)",
                      borderRadius: "4px",
                      padding: "8px 10px",
                    }}
                  >
                    <BookOpen
                      size={14}
                      aria-hidden="true"
                      style={{ color: "var(--brand-brick-dark)", flexShrink: 0, marginTop: "2px" }}
                    />
                    <span>{member.subjects}</span>
                  </div>

                  <p
                    style={{
                      fontSize: "0.84375rem",
                      lineHeight: 1.6,
                      color: "var(--color-text-secondary)",
                      margin: 0,
                      marginTop: "2px",
                    }}
                  >
                    {member.bio}
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
