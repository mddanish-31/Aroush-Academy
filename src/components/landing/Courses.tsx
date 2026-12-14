import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, GraduationCap } from "lucide-react";
import { LightboxTrigger } from "@/components/common/ImageLightbox";
import { Reveal } from "@/components/common/Reveal";
import type { MediaCollection } from "@/content/media";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { SectionHeading } from "./SectionHeading";

export function Courses({
  landing,
  media,
}: {
  landing: LandingContent;
  media: MediaCollection;
}) {
  const header = landing.sectionHeaders?.courses ?? DEFAULT_SECTION_HEADERS.courses;
  const visibleCourses = landing.courses.filter((c) => c.visible !== false);

  if (visibleCourses.length === 0) return null;

  const courseGalleryItems = visibleCourses.map((course) => {
    const fallbackMedia = media.courses[course.mediaKey];
    const url = course.mediaUrl || fallbackMedia?.url || media.campus[0].url;
    const alt = course.mediaAlt || fallbackMedia?.alt || course.title;
    return {
      url,
      alt,
      caption: course.title,
      width: fallbackMedia?.width ?? 1200,
      height: fallbackMedia?.height ?? 800,
    };
  });

  return (
    <section
      id="courses"
      style={{
        backgroundColor: "var(--brand-limestone-light)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderTop: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={header.eyebrow}
            heading={header.heading}
            subtitle={header.subtitle ?? DEFAULT_SECTION_HEADERS.courses.subtitle}
          />
        </Reveal>

        <div className="programs-grid">
          {visibleCourses.map((course, idx) => {
            const fallbackMedia = media.courses[course.mediaKey];
            const imageUrl = course.mediaUrl || fallbackMedia?.url || media.campus[0].url;
            const imageAlt = course.mediaAlt || fallbackMedia?.alt || course.title;
            const isCustomSrc = !imageUrl.includes("images.unsplash.com");
            const verifiedSubjects = course.subjects.filter((s) => s.verified);
            const highlights = course.highlights ?? [];

            return (
              <Reveal key={course.id} delay={idx * 70}>
                <article
                  id={course.id}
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
                  <div
                    style={{
                      position: "relative",
                      aspectRatio: "16 / 10",
                      backgroundColor: "var(--brand-limestone)",
                      borderBottom: "1px solid var(--color-border-subtle)",
                      overflow: "hidden",
                    }}
                  >
                    <LightboxTrigger
                      items={courseGalleryItems}
                      initialIndex={idx}
                      label={`Preview image: ${course.title}`}
                    >
                      <Image
                        src={imageUrl}
                        alt={imageAlt}
                        width={900}
                        height={560}
                        unoptimized={isCustomSrc}
                        sizes="(max-width: 640px) 100vw, (max-width: 1080px) 50vw, 380px"
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    </LightboxTrigger>
                  </div>

                  <div
                    style={{
                      padding: "24px",
                      display: "flex",
                      flexDirection: "column",
                      flexGrow: 1,
                      gap: "14px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                          letterSpacing: "0.06em",
                          textTransform: "uppercase",
                          color: "var(--brand-ink)",
                          backgroundColor: "var(--brand-sage-light)",
                          border: "1px solid var(--color-border)",
                          borderRadius: "4px",
                          padding: "4px 9px",
                        }}
                      >
                        {course.classes}
                      </span>
                      {course.programBadge && (
                        <span
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            color: "var(--brand-brick-dark)",
                          }}
                        >
                          {course.programBadge}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3
                        style={{
                          fontFamily: "var(--font-display)",
                          fontSize: "clamp(1.35rem, 2.2vw, 1.65rem)",
                          fontWeight: 700,
                          color: "var(--brand-ink)",
                          margin: "0 0 6px 0",
                          lineHeight: 1.2,
                        }}
                      >
                        {course.title}
                      </h3>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "0.78125rem",
                          fontWeight: 600,
                          color: "var(--color-text-secondary)",
                        }}
                      >
                        <GraduationCap size={14} style={{ color: "var(--brand-brick-dark)", flexShrink: 0 }} />
                        <span>{course.boards}</span>
                      </div>
                    </div>

                    <p
                      style={{
                        fontSize: "0.875rem",
                        lineHeight: 1.6,
                        color: "var(--color-text-secondary)",
                        margin: 0,
                      }}
                    >
                      {course.description}
                    </p>

                    {highlights.length > 0 && (
                      <ul
                        style={{
                          listStyle: "none",
                          margin: 0,
                          padding: "12px 0 0 0",
                          borderTop: "1px solid var(--color-border-subtle)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "7px",
                        }}
                      >
                        {highlights.map((item, hIdx) => (
                          <li
                            key={hIdx}
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: "8px",
                              fontSize: "0.8125rem",
                              lineHeight: 1.45,
                              color: "var(--brand-ink)",
                            }}
                          >
                            <CheckCircle2
                              size={15}
                              aria-hidden="true"
                              style={{ color: "var(--brand-sage-dark)", flexShrink: 0, marginTop: "2px" }}
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div
                      style={{
                        marginTop: "4px",
                        padding: "12px 14px",
                        backgroundColor: "var(--brand-limestone-light)",
                        border: "1px solid var(--color-border-subtle)",
                        borderRadius: "var(--radius-md)",
                      }}
                    >
                      {verifiedSubjects.length > 0 ? (
                        <div>
                          <div
                            style={{
                              fontSize: "0.6875rem",
                              fontWeight: 700,
                              letterSpacing: "0.06em",
                              textTransform: "uppercase",
                              color: "var(--color-text-secondary)",
                              marginBottom: "8px",
                            }}
                          >
                            Verified Subject Specializations
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                            {verifiedSubjects.map((subject) => (
                              <span
                                key={subject.name}
                                style={{
                                  fontSize: "0.75rem",
                                  fontWeight: 600,
                                  color: "var(--brand-ink)",
                                  backgroundColor: "var(--color-surface)",
                                  border: "1px solid var(--color-border)",
                                  borderRadius: "4px",
                                  padding: "3px 8px",
                                }}
                              >
                                {subject.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: "0.8125rem", lineHeight: 1.5, color: "var(--color-text-secondary)" }}>
                          <span style={{ display: "block", marginBottom: "4px", color: "var(--brand-ink)", fontWeight: 600 }}>
                            Custom foundation subject schedule available.
                          </span>
                          <Link
                            href="#enquiry"
                            style={{
                              color: "var(--brand-brick-dark)",
                              fontWeight: 600,
                              textDecoration: "underline",
                              textUnderlineOffset: "3px",
                            }}
                          >
                            {landing.sectionHeaders?.whatWeTeach?.emptySubjectLinkLabel || "Ask us about this class"}
                          </Link>
                        </div>
                      )}
                    </div>

                    <div style={{ marginTop: "auto", paddingTop: "6px" }}>
                      <Link
                        href={course.ctaHref || "#enquiry"}
                        className="btn-secondary"
                        style={{
                          width: "100%",
                          justifyContent: "space-between",
                          fontSize: "0.84375rem",
                          minHeight: "46px",
                        }}
                      >
                        <span>{course.ctaLabel}</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
