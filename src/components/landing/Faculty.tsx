import React from "react";
import Image from "next/image";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";

export function Faculty({ landing }: { landing: LandingContent }) {
  const header = landing.sectionHeaders?.faculty ?? DEFAULT_SECTION_HEADERS.faculty;
  const visibleFaculty = landing.faculty.filter((m) => m.visible !== false);
  return (
    <section
      id="faculty"
      style={{
        backgroundColor: "var(--brand-limestone-light)",
        padding: "clamp(64px, 8vw, 112px) 0",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <div style={{ marginBottom: "clamp(36px, 5vw, 64px)" }}>
            <span
              style={{
                fontSize: "12px",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--color-text-secondary)",
                fontWeight: 600,
                display: "inline-block",
                marginBottom: "12px",
              }}
            >
              {header.eyebrow}
            </span>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "clamp(2rem, 4.5vw, 3.25rem)",
                lineHeight: 1.08,
                color: "var(--brand-ink)",
                fontWeight: 700,
                maxWidth: "24ch",
                margin: 0,
              }}
            >
              {header.heading}
            </h2>
          </div>
        </Reveal>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "24px",
          }}
        >
          {visibleFaculty.map((member, idx) => (
            <Reveal key={member.id} delay={idx * 60}>
              <div
                style={{
                  backgroundColor: "var(--color-surface)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "var(--shadow-sm)",
                  padding: "28px 24px",
                  display: "flex",
                  flexDirection: "column",
                  height: "100%",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                    marginBottom: "16px",
                  }}
                >
                  {member.photoUrl ? (
                    <Image
                      src={member.photoUrl}
                      alt={member.name}
                      width={48}
                      height={48}
                      unoptimized
                      style={{
                        width: "48px",
                        height: "48px",
                        borderRadius: "50%",
                        objectFit: "cover",
                        border: "1px solid var(--color-accent-border)",
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "48px",
                        height: "48px",
                        borderRadius: "50%",
                        backgroundColor: "var(--brand-sage-light)",
                        border: "1px solid var(--color-accent-border)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontFamily: "var(--font-display)",
                        fontSize: "16px",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        flexShrink: 0,
                      }}
                    >
                      {member.initials}
                    </div>
                  )}
                  <div>
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "18px",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        margin: "0 0 2px 0",
                        lineHeight: 1.2,
                      }}
                    >
                      {member.name}
                    </h3>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--color-text-secondary)",
                        lineHeight: 1.3,
                      }}
                    >
                      {member.role}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--brand-brick-dark)",
                    marginBottom: "8px",
                    paddingBottom: "8px",
                    borderBottom: "1px solid var(--color-border-subtle)",
                  }}
                >
                  {member.subjects}
                </div>

                <p
                  style={{
                    fontSize: "13px",
                    lineHeight: 1.6,
                    color: "var(--color-text-secondary)",
                    margin: 0,
                    flexGrow: 1,
                  }}
                >
                  {member.bio}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
