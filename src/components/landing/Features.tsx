import React from "react";
import {
  BookOpen,
  Users,
  Compass,
  CheckCircle2,
  HelpCircle,
  ClipboardCheck,
  LucideIcon,
} from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { SectionHeading } from "./SectionHeading";

const ICON_MAP: Record<string, LucideIcon> = {
  BookOpen,
  Users,
  Compass,
  CheckCircle2,
  HelpCircle,
  ClipboardCheck,
};

export function Features({ landing }: { landing: LandingContent }) {
  const header = landing.sectionHeaders?.method ?? DEFAULT_SECTION_HEADERS.method;
  const visibleFeatures = landing.features.filter((f) => f.visible !== false);

  if (visibleFeatures.length === 0) return null;

  return (
    <section
      id="method"
      style={{
        backgroundColor: "var(--color-surface)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={header.eyebrow}
            heading={header.heading}
            subtitle={header.subtitle ?? DEFAULT_SECTION_HEADERS.method.subtitle}
          />
        </Reveal>

        <div className="why-choose-grid">
          {visibleFeatures.map((feat, idx) => {
            const Icon = ICON_MAP[feat.icon] || BookOpen;
            const isPrimaryFocus = idx < 2;
            return (
              <Reveal key={feat.id} delay={idx * 55}>
                <article
                  className="editorial-card"
                  style={{
                    backgroundColor: isPrimaryFocus
                      ? "var(--brand-limestone-light)"
                      : "var(--color-surface)",
                    borderRadius: "var(--radius-lg)",
                    border: "1px solid var(--color-border)",
                    borderTop: isPrimaryFocus
                      ? "3px solid var(--brand-brick)"
                      : "1px solid var(--color-border)",
                    boxShadow: "var(--shadow-sm)",
                    padding: "24px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                    height: "100%",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "var(--radius-md)",
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "var(--brand-brick-dark)",
                      }}
                    >
                      <Icon size={19} aria-hidden="true" />
                    </div>
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--color-text-secondary)",
                      }}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <h3
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "1.1875rem",
                      fontWeight: 700,
                      color: "var(--brand-ink)",
                      margin: 0,
                      lineHeight: 1.25,
                    }}
                  >
                    {feat.title}
                  </h3>

                  <p
                    style={{
                      fontSize: "0.875rem",
                      lineHeight: 1.62,
                      color: "var(--color-text-secondary)",
                      margin: 0,
                    }}
                  >
                    {feat.description}
                  </p>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
