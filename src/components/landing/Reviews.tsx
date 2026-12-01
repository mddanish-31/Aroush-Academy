import React from "react";
import { Star } from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent, SiteSettings } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";

export function Reviews({ landing, site }: { landing: LandingContent; site: SiteSettings }) {
  const reviews = (landing.reviews ?? []).filter((r) => r.visible !== false);
  if (!site.featureFlags.showSampleReviews || reviews.length === 0) return null;

  const header = landing.sectionHeaders?.reviews ?? DEFAULT_SECTION_HEADERS.reviews;

  return (
    <section
      id="reviews"
      style={{
        backgroundColor: "var(--brand-limestone-light)",
        padding: "clamp(64px, 8vw, 112px) 0",
        borderTop: "1px solid var(--color-border)",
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
                margin: "0 0 12px 0",
              }}
            >
              {header.heading}
            </h2>
            {header.subtitle && (
              <p style={{ fontSize: "15px", lineHeight: 1.6, color: "var(--color-text-secondary)", maxWidth: "560px", margin: 0 }}>
                {header.subtitle}
              </p>
            )}
          </div>
        </Reveal>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "24px",
          }}
        >
          {reviews.map((item, idx) => (
            <Reveal key={item.id} delay={idx * 50}>
              <article
                style={{
                  backgroundColor: "var(--color-surface)",
                  borderRadius: "var(--radius-lg)",
                  border: item.featured ? "1.5px solid var(--brand-brick)" : "1px solid var(--color-border)",
                  boxShadow: "var(--shadow-sm)",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  height: "100%",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "4px" }} aria-label={`${item.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, starIdx) => (
                    <Star
                      key={starIdx}
                      size={15}
                      fill={starIdx < item.rating ? "currentColor" : "none"}
                      style={{ color: starIdx < item.rating ? "var(--brand-brick)" : "var(--color-border)" }}
                    />
                  ))}
                </div>
                <p style={{ fontSize: "14px", lineHeight: 1.65, color: "var(--brand-ink)", margin: 0, flexGrow: 1 }}>
                  &ldquo;{item.quote}&rdquo;
                </p>
                <div style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: "12px" }}>
                  <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--brand-ink)" }}>{item.authorName}</div>
                  <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
                    {item.authorRole}
                    {item.batchLabel ? ` - ${item.batchLabel}` : ""}
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
