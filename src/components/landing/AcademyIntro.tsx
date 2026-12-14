import React from "react";
import Image from "next/image";
import { MapPin } from "lucide-react";
import { LightboxTrigger } from "@/components/common/ImageLightbox";
import { Reveal } from "@/components/common/Reveal";
import type { MediaCollection } from "@/content/media";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { SectionHeading } from "./SectionHeading";

export function AcademyIntro({
  landing,
  media,
}: {
  landing: LandingContent;
  media: MediaCollection;
}) {
  const campusImage = media.campus[0];
  const aboutHeader = landing.sectionHeaders?.about ?? DEFAULT_SECTION_HEADERS.about;
  const imageUrl = aboutHeader.campusMediaUrl || campusImage.url;
  const isCustomSrc = !imageUrl.includes("images.unsplash.com");
  const visiblePillars = landing.pillars.filter((p) => p.visible !== false);

  return (
    <section
      id="about"
      style={{
        backgroundColor: "var(--color-surface)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <span
        id="campus"
        style={{
          display: "block",
          position: "relative",
          top: "-80px",
          visibility: "hidden",
        }}
      />
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={aboutHeader.eyebrow}
            heading={aboutHeader.heading}
            subtitle={aboutHeader.subtitle ?? DEFAULT_SECTION_HEADERS.about.subtitle}
          />
        </Reveal>

        <div className="experience-grid">
          <Reveal delay={50}>
            <div
              style={{
                backgroundColor: "var(--brand-limestone-light)",
                borderRadius: "var(--radius-lg)",
                border: "1px solid var(--color-border)",
                padding: "16px",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              <div
                style={{
                  borderRadius: "var(--radius-md)",
                  overflow: "hidden",
                  backgroundColor: "var(--brand-limestone)",
                  border: "1px solid var(--color-border-subtle)",
                  aspectRatio: "4 / 3",
                  position: "relative",
                }}
              >
                <LightboxTrigger
                  items={[
                    {
                      url: imageUrl,
                      alt: aboutHeader.campusCaption || campusImage.alt,
                      caption: aboutHeader.campusCaption || undefined,
                      width: campusImage.width,
                      height: campusImage.height,
                    },
                  ]}
                  label={`Preview image: ${aboutHeader.campusCaption || campusImage.alt}`}
                >
                  <Image
                    src={imageUrl}
                    alt={aboutHeader.campusCaption || campusImage.alt}
                    width={campusImage.width}
                    height={campusImage.height}
                    unoptimized={isCustomSrc}
                    sizes="(max-width: 820px) 100vw, 560px"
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
                  padding: "14px 4px 4px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "0.71875rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--brand-brick-dark)",
                  }}
                >
                  <MapPin size={13} aria-hidden="true" />
                  <span>Park Circus Campus</span>
                </div>
                <p
                  style={{
                    fontSize: "0.84375rem",
                    color: "var(--color-text-secondary)",
                    margin: 0,
                    lineHeight: 1.55,
                  }}
                >
                  {aboutHeader.campusCaption}
                </p>
              </div>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                borderTop: "1px solid var(--color-border)",
              }}
            >
              {visiblePillars.map((pillar) => (
                <div
                  key={pillar.id}
                  style={{
                    padding: "20px 0",
                    borderBottom: "1px solid var(--color-border)",
                    display: "grid",
                    gridTemplateColumns: "46px 1fr",
                    gap: "14px",
                    alignItems: "start",
                  }}
                >
                  <span
                    style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "4px",
                      backgroundColor: "var(--brand-limestone-light)",
                      border: "1px solid var(--color-border)",
                      fontFamily: "var(--font-display)",
                      fontSize: "0.9375rem",
                      color: "var(--brand-brick-dark)",
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {pillar.number}
                  </span>
                  <div>
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "1.125rem",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        margin: "0 0 6px 0",
                        lineHeight: 1.25,
                      }}
                    >
                      {pillar.title}
                    </h3>
                    <p
                      style={{
                        fontSize: "0.875rem",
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
