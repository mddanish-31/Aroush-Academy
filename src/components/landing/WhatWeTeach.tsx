"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Atom, BookOpen, Calculator, FlaskConical, Landmark, TrendingUp } from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import type { CourseDivision, CourseSubject, LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { SectionHeading } from "./SectionHeading";

interface SubjectCardEntry {
  key: string;
  subject: CourseSubject;
  course: CourseDivision;
}

function getSubjectIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes("math")) return Calculator;
  if (lower.includes("physic")) return Atom;
  if (lower.includes("chem")) return FlaskConical;
  if (lower.includes("account")) return Landmark;
  if (lower.includes("econom")) return TrendingUp;
  return BookOpen;
}

export function WhatWeTeach({ landing }: { landing: LandingContent }) {
  const header = landing.sectionHeaders?.whatWeTeach ?? DEFAULT_SECTION_HEADERS.whatWeTeach;
  const visibleCourses = useMemo(
    () => landing.courses.filter((c) => c.visible !== false),
    [landing.courses],
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>("all");

  const activeFilter =
    selectedCourseId === "all" || visibleCourses.some((c) => c.id === selectedCourseId)
      ? selectedCourseId
      : "all";

  const verifiedEntries: SubjectCardEntry[] = useMemo(() => {
    const out: SubjectCardEntry[] = [];
    for (const course of visibleCourses) {
      if (activeFilter !== "all" && course.id !== activeFilter) continue;
      for (const subject of course.subjects) {
        if (subject.verified) {
          out.push({
            key: `${course.id}:${subject.name}`,
            subject,
            course,
          });
        }
      }
    }
    return out;
  }, [visibleCourses, activeFilter]);

  const unverifiedCourses = useMemo(
    () =>
      visibleCourses.filter(
        (c) =>
          c.subjects.every((s) => !s.verified) &&
          (activeFilter === "all" || activeFilter === c.id),
      ),
    [visibleCourses, activeFilter],
  );

  return (
    <section
      id="what-we-teach"
      style={{
        backgroundColor: "var(--color-surface)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderTop: "1px solid var(--color-border)",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={header.eyebrow}
            heading={header.heading}
            subtitle={header.subtitle ?? DEFAULT_SECTION_HEADERS.whatWeTeach.subtitle}
          />
        </Reveal>

        <div
          role="tablist"
          aria-label="Filter subjects by class division"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            marginBottom: "28px",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === "all"}
            onClick={() => setSelectedCourseId("all")}
            style={{
              padding: "10px 16px",
              minHeight: "44px",
              borderRadius: "var(--radius-md)",
              border:
                activeFilter === "all"
                  ? "1px solid var(--brand-ink)"
                  : "1px solid var(--color-border)",
              backgroundColor:
                activeFilter === "all"
                  ? "var(--brand-ink)"
                  : "var(--brand-limestone-light)",
              color: activeFilter === "all" ? "#FDFBF7" : "var(--brand-ink)",
              fontSize: "0.8125rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            All Programs
          </button>
          {visibleCourses.map((course) => {
            const isSelected = activeFilter === course.id;
            return (
              <button
                key={course.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCourseId(course.id)}
                style={{
                  padding: "10px 16px",
                  minHeight: "44px",
                  borderRadius: "var(--radius-md)",
                  border: isSelected
                    ? "1px solid var(--brand-ink)"
                    : "1px solid var(--color-border)",
                  backgroundColor: isSelected
                    ? "var(--brand-ink)"
                    : "var(--brand-limestone-light)",
                  color: isSelected ? "#FDFBF7" : "var(--brand-ink)",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {course.classes}
              </button>
            );
          })}
        </div>

        {verifiedEntries.length > 0 && (
          <div className="subject-directory-grid">
            {verifiedEntries.map((entry) => {
              const Icon = getSubjectIcon(entry.subject.name);
              return (
                <Link
                  key={entry.key}
                  href={`#${entry.course.id}`}
                  className="editorial-subject-card what-we-teach-row"
                  data-subject={entry.subject.name}
                  data-course={entry.course.id}
                  style={{
                    backgroundColor: "var(--brand-limestone-light)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-lg)",
                    padding: "22px",
                    textDecoration: "none",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                    minHeight: "184px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <div
                      style={{
                        width: "38px",
                        height: "38px",
                        borderRadius: "var(--radius-md)",
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "var(--brand-brick-dark)",
                      }}
                    >
                      <Icon size={18} aria-hidden="true" />
                    </div>
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        fontWeight: 700,
                        letterSpacing: "0.05em",
                        textTransform: "uppercase",
                        color: "var(--brand-ink)",
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "4px",
                        padding: "4px 8px",
                      }}
                    >
                      {entry.course.classes}
                    </span>
                  </div>

                  <div>
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "1.3125rem",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        margin: "0 0 6px 0",
                        lineHeight: 1.2,
                      }}
                    >
                      {entry.subject.name}
                    </h3>
                    <p
                      style={{
                        fontSize: "0.84375rem",
                        lineHeight: 1.55,
                        color: "var(--color-text-secondary)",
                        margin: 0,
                      }}
                    >
                      {entry.subject.focus || `${entry.course.title} (${entry.course.boards})`}
                    </p>
                  </div>

                  <div
                    style={{
                      marginTop: "auto",
                      paddingTop: "12px",
                      borderTop: "1px solid var(--color-border-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      fontSize: "0.78125rem",
                      fontWeight: 600,
                      color: "var(--brand-brick-dark)",
                    }}
                  >
                    <span>{entry.course.boards}</span>
                    <ArrowRight size={15} className="editorial-subject-arrow" aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {unverifiedCourses.length > 0 && (
          <div
            style={{
              marginTop: verifiedEntries.length > 0 ? "24px" : "0",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            {unverifiedCourses.map((course) => (
              <div
                key={course.id}
                style={{
                  backgroundColor: "var(--brand-sage-light)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-lg)",
                  padding: "22px 24px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "20px",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ maxWidth: "680px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "var(--brand-ink)",
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "4px",
                        padding: "3px 8px",
                      }}
                    >
                      {course.classes}
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "18px",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                      }}
                    >
                      {course.title}
                    </span>
                  </div>
                  <p
                    style={{
                      fontSize: "0.875rem",
                      lineHeight: 1.55,
                      color: "var(--color-text-secondary)",
                      margin: 0,
                    }}
                  >
                    {course.description}
                  </p>
                </div>

                <Link
                  href="#enquiry"
                  className="btn-primary"
                  style={{
                    fontSize: "0.84375rem",
                    minHeight: "44px",
                    flexShrink: 0,
                  }}
                >
                  <span>{header.emptySubjectLinkLabel || "Ask us about this class"}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
