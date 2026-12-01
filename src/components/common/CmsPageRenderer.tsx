import React from "react";
import Link from "next/link";
import type { CmsPageData } from "@/content/types";

export function CmsPageRenderer({ page }: { page: CmsPageData }) {
  return (
    <div style={{ paddingTop: "var(--space-12)", paddingBottom: "var(--space-16)" }}>
      <div className="container-narrow">
        <div style={{ marginBottom: "var(--space-8)" }}>
          {page.eyebrow && (
            <span
              style={{
                fontSize: "var(--text-xs)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--color-text-secondary)",
                fontWeight: 600,
              }}
            >
              {page.eyebrow}
            </span>
          )}
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(2rem, 4vw, 2.75rem)",
              letterSpacing: "-0.025em",
              color: "var(--color-primary)",
              marginTop: "var(--space-2)",
              marginBottom: "var(--space-3)",
            }}
          >
            {page.title}
          </h1>
          {page.lastUpdatedLabel && (
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginBottom: "var(--space-2)" }}>
              Last updated: {page.lastUpdatedLabel}
            </p>
          )}
          {page.summary && (
            <p style={{ fontSize: "var(--text-base)", color: "var(--color-text-secondary)", lineHeight: 1.6 }}>
              {page.summary}
            </p>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-8)" }}>
          {page.sections.map((section) => (
            <section key={section.id} id={section.id}>
              <h2 style={{ fontSize: "var(--text-xl)", color: "var(--color-primary)", marginBottom: "var(--space-3)" }}>
                {section.heading}
              </h2>
              {section.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  style={{
                    fontSize: "var(--text-sm)",
                    lineHeight: 1.7,
                    color: "var(--color-text-secondary)",
                    marginBottom: "var(--space-2)",
                  }}
                >
                  {p}
                </p>
              ))}
              {section.listItems && section.listItems.length > 0 && (
                <ul
                  style={{
                    paddingLeft: "var(--space-6)",
                    margin: "var(--space-2) 0 0",
                    color: "var(--color-text-secondary)",
                    fontSize: "var(--text-sm)",
                    lineHeight: 1.7,
                  }}
                >
                  {section.listItems.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div style={{ marginTop: "var(--space-12)", paddingTop: "var(--space-6)", borderTop: "1px solid var(--color-border)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
          <Link href="/" style={{ color: "var(--brand-brick-dark)", fontWeight: 600, textDecoration: "underline", textUnderlineOffset: "3px" }}>
            Return to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
