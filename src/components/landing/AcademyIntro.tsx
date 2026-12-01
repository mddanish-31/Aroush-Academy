import React from "react";
import Image from "next/image";
import { Reveal } from "@/components/common/Reveal";
import type { MediaCollection } from "@/content/media";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";

export function AcademyIntro({ landing, media }: { landing: LandingContent; media: MediaCollection }) {
  const campusImage = media.campus[0];
  const aboutHeader = landing.sectionHeaders?.about ?? DEFAULT_SECTION_HEADERS.about;
  const imageUrl = aboutHeader.campusMediaUrl || campusImage.url;
  const isCustomSrc = !imageUrl.includes("images.unsplash.com");

  return (
    <section
      id="about"
      style={{
        backgroundColor: "var(--color-surface)",
        padding: "clamp(64px, 8vw, 112px) 0",
        borderTop: "1px solid var(--color-border)",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <span id="campus" style={{ display: "block", position: "relative", top: "-80px", visibility: "hidden" }} />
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
              {aboutHeader.eyebrow}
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
              {aboutHeader.heading}
            </h2>
          </div>
        </Reveal>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "clamp(36px, 6vw, 72px)",
            alignItems: "start",
          }}
        >
          <Reveal delay={60}>
            <div style={{ position: "sticky", top: "100px" }}>
              <div
                style={{
                  borderRadius: "var(--radius-lg)",
                  overflow: "hidden",
                  backgroundColor: "var(--brand-limestone)",
                  border: "1px solid var(--color-border)",
                  aspectRatio: "4 / 3",
                  position: "relative",
                }}
              >
                <Image
                  src={imageUrl}
                  alt={aboutHeader.campusCaption || campusImage.alt}
                  width={campusImage.width}
                  height={campusImage.height}
                  unoptimized={isCustomSrc}
                  sizes="(max-width: 768px) 100vw, 540px"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              </div>
              <p
                style={{
                  fontSize: "13px",
                  color: "var(--color-text-secondary)",
                  marginTop: "12px",
                  lineHeight: 1.5,
                }}
              >
                {aboutHeader.campusCaption}
              </p>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {landing.pillars.map((pillar, idx) => (
                <div
                  key={pillar.id}
                  style={{
                    padding: "24px 0",
                    borderTop: idx === 0 ? "1px solid var(--color-border)" : "none",
                    borderBottom: "1px solid var(--color-border)",
                    display: "grid",
                    gridTemplateColumns: "40px 1fr",
                    gap: "16px",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "18px",
                      color: "var(--brand-brick)",
                      fontWeight: 600,
                      lineHeight: 1.4,
                    }}
                  >
                    {pillar.number}
                  </span>
                  <div>
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "18px",
                        fontWeight: 600,
                        color: "var(--brand-ink)",
                        margin: "0 0 6px 0",
                        lineHeight: 1.3,
                      }}
                    >
                      {pillar.title}
                    </h3>
                    <p
                      style={{
                        fontSize: "14px",
                        lineHeight: 1.6,
                        color: "var(--color-text-secondary)",
                        margin: 0,
                      }}
                    >
                      {pillar.summary}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
