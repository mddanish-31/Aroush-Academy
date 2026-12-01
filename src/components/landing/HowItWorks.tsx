import React from "react";
import { Reveal } from "@/components/common/Reveal";
import type { LandingContent } from "@/content/types";
import { DEFAULT_SECTION_HEADERS } from "@/lib/cms/defaults";
import { SectionHeading } from "./SectionHeading";

export function HowItWorks({ landing }: { landing: LandingContent }) {
  const header =
    landing.sectionHeaders?.mockTests ?? DEFAULT_SECTION_HEADERS.mockTests;
  const steps = landing.timeline.filter((step) => step.visible !== false);

  if (steps.length === 0) return null;

  return (
    <section
      id="mock-tests"
      style={{
        backgroundColor: "var(--brand-sage-light)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <SectionHeading
            eyebrow={header.eyebrow}
            heading={header.heading}
            subtitle={
              header.subtitle ?? DEFAULT_SECTION_HEADERS.mockTests.subtitle
            }
          />
        </Reveal>

        <ol
          className="journey-stepper-grid"
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
          }}
        >
          {steps.map((step, idx) => (
            <li
              key={`${step.number}-${step.title}-${idx}`}
              style={{ display: "flex" }}
            >
              <Reveal
                delay={idx * 65}
                style={{ width: "100%", height: "100%" }}
              >
                <article
                  className="editorial-card"
                  style={{
                    backgroundColor: "var(--color-surface)",
                    borderRadius: "var(--radius-lg)",
                    border: "1px solid var(--color-border)",
                    boxShadow: "var(--shadow-sm)",
                    padding: "24px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                    height: "100%",
                    boxSizing: "border-box",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <span
                      style={{
                        width: "38px",
                        height: "38px",
                        borderRadius: "4px",
                        backgroundColor: "var(--brand-brick)",
                        color: "#FDFBF7",
                        fontFamily: "var(--font-display)",
                        fontSize: "1rem",
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {step.number}
                    </span>
                    <div
                      aria-hidden="true"
                      style={{
                        height: "1px",
                        flex: 1,
                        backgroundColor: "var(--color-border)",
                      }}
                    />
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "var(--color-text-secondary)",
                      }}
                    >
                      {step.durationLabel || `Stage ${idx + 1}`}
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
                    {step.title}
                  </h3>

                  <p
                    style={{
                      fontSize: "0.875rem",
                      lineHeight: 1.62,
                      color: "var(--color-text-secondary)",
                      margin: 0,
                    }}
                  >
                    {step.description}
                  </p>
                </article>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
