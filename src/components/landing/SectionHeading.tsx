import React from "react";

export function SectionHeading({
  eyebrow,
  heading,
  subtitle,
  rightSlot,
}: {
  eyebrow: string;
  heading: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-end",
        gap: "24px",
        flexWrap: "wrap",
        marginBottom: "clamp(32px, 4.5vw, 52px)",
      }}
    >
      <div style={{ maxWidth: "680px" }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "10px",
            marginBottom: "12px",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: "24px",
              height: "2px",
              backgroundColor: "var(--brand-brick)",
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontSize: "0.75rem",
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: "var(--brand-brick-dark)",
              fontWeight: 700,
            }}
          >
            {eyebrow}
          </span>
        </div>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(1.9rem, 4vw, 2.85rem)",
            lineHeight: 1.1,
            color: "var(--brand-ink)",
            fontWeight: 700,
            margin: 0,
            letterSpacing: "-0.015em",
          }}
        >
          {heading}
        </h2>
        {subtitle && (
          <p
            style={{
              fontSize: "0.96875rem",
              lineHeight: 1.6,
              color: "var(--color-text-secondary)",
              margin: "12px 0 0 0",
              maxWidth: "58ch",
            }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && <div style={{ flexShrink: 0 }}>{rightSlot}</div>}
    </div>
  );
}
