import React from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { SectionHeading } from "./SectionHeading";

export function FaqPreview({ landing }: { landing: LandingContent }) {
  const header = landing.sectionHeaders?.faqPreview ?? DEFAULT_SECTION_HEADERS.faqPreview;
  const previewFaqs = landing.faqs
    .filter((f) => f.visible !== false && f.showOnHomepage !== false)
    .slice(0, 6);

  if (previewFaqs.length === 0) return null;

  return (
    <section
      id="faq-preview"
      style={{
        backgroundColor: "var(--brand-limestone-light)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={header.eyebrow}
            heading={header.heading}
            subtitle={header.subtitle}
            rightSlot={
              <Link
                href={header.ctaHref || "/faq"}
                className="faq-preview-all-link"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "11px 18px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-surface)",
                  color: "var(--brand-ink)",
                  fontSize: "0.84375rem",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                <span>{header.ctaLabel}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            }
          />
        </Reveal>

        <Reveal delay={60}>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {previewFaqs.map((faq) => (
              <details
                key={faq.id}
                className="faq-item"
                style={{
                  backgroundColor: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-lg)",
                  boxShadow: "var(--shadow-sm)",
                  overflow: "hidden",
                }}
              >
                <summary
                  style={{
                    padding: "20px 24px",
                    fontFamily: "var(--font-display)",
                    fontSize: "1.09375rem",
                    fontWeight: 600,
                    color: "var(--brand-ink)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    lineHeight: 1.35,
                  }}
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className="faq-chevron"
                    style={{ color: "var(--brand-brick-dark)" }}
                  />
                </summary>
                <div
                  className="faq-answer"
                  style={{
                    padding: "0 24px 20px",
                    borderTop: "1px solid var(--color-border-subtle)",
                  }}
                >
                  <p
                    style={{
                      fontSize: "0.90625rem",
                      lineHeight: 1.68,
                      color: "var(--color-text-secondary)",
                      margin: "14px 0 0 0",
                    }}
                  >
                    {faq.answer}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
