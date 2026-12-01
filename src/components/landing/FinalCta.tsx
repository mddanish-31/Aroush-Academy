import React from "react";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";

export function FinalCta({ landing }: { landing?: LandingContent }) {
  const header = landing?.sectionHeaders?.finalCta ?? DEFAULT_SECTION_HEADERS.finalCta;
  return (
    <section
      style={{
        backgroundColor: "var(--brand-sage-light)",
        padding: "clamp(64px, 8vw, 104px) 0",
        borderTop: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "800px", margin: "0 auto", padding: "0 24px", textAlign: "center" }}>
        <Reveal>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(2rem, 4vw, 3rem)",
              lineHeight: 1.1,
              color: "var(--brand-ink)",
              fontWeight: 700,
              margin: "0 0 16px 0",
            }}
          >
            {header.heading}
          </h2>

          <p
            style={{
              fontSize: "16px",
              lineHeight: 1.6,
              color: "var(--color-text-secondary)",
              maxWidth: "540px",
              margin: "0 auto 32px auto",
            }}
          >
            {header.description}
          </p>

          <a
            href={header.ctaHref || "#enquiry"}
            className="btn-primary"
            style={{
              padding: "14px 28px",
              borderRadius: "10px",
              fontSize: "16px",
              fontWeight: 600,
              display: "inline-flex",
            }}
          >
            {header.ctaLabel}
          </a>
        </Reveal>
      </div>
    </section>
  );
}
