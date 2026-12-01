import React from "react";
import { Reveal } from "@/components/common/Reveal";
import type { CustomSectionBlock } from "@/content/types";

export function CustomSection({ block }: { block: CustomSectionBlock }) {
  if (!block.visible) return null;
  const bgMap: Record<CustomSectionBlock["tone"], string> = {
    surface: "var(--color-surface)",
    limestone: "var(--brand-limestone-light)",
    sage: "var(--brand-sage-light)",
  };

  return (
    <section
      id={block.id}
      style={{
        backgroundColor: bgMap[block.tone] ?? "var(--color-surface)",
        padding: "clamp(56px, 7vw, 96px) 0",
        borderTop: "1px solid var(--color-border)",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <Reveal>
          <div style={{ maxWidth: "780px" }}>
            {block.eyebrow && (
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
                {block.eyebrow}
              </span>
            )}
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "clamp(1.75rem, 4vw, 2.75rem)",
                lineHeight: 1.1,
                color: "var(--brand-ink)",
                fontWeight: 700,
                margin: "0 0 16px 0",
              }}
            >
              {block.heading}
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: block.ctaLabel ? "24px" : "0" }}>
              {block.body.split(/\n+/).filter(Boolean).map((para, i) => (
                <p key={i} style={{ fontSize: "15px", lineHeight: 1.65, color: "var(--color-text-secondary)", margin: 0 }}>
                  {para}
                </p>
              ))}
            </div>
            {block.ctaLabel && block.ctaHref && (
              <a
                href={block.ctaHref}
                className="btn-primary"
                style={{
                  padding: "12px 24px",
                  borderRadius: "10px",
                  fontSize: "15px",
                  fontWeight: 600,
                  display: "inline-flex",
                }}
              >
                {block.ctaLabel}
              </a>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
