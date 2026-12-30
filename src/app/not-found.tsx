import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Page Not Found",
  description: "The requested page could not be found on the ArousH Academy website.",
  robots: PRIVATE_ROBOTS,
};

export default function NotFound() {
  return (
    <div style={{ paddingTop: "var(--space-16)", paddingBottom: "var(--space-16)" }}>
      <div className="container-narrow" style={{ textAlign: "center", maxWidth: "560px" }}>
        <p
          style={{
            fontSize: "var(--text-xs)",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--brand-brick-dark)",
            fontWeight: 700,
            marginBottom: "var(--space-2)",
          }}
        >
          Error 404
        </p>
        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(2rem, 4vw, 2.75rem)",
            letterSpacing: "-0.02em",
            color: "var(--brand-ink)",
            marginTop: 0,
            marginBottom: "var(--space-3)",
          }}
        >
          Page Not Found
        </h1>
        <p
          style={{
            fontSize: "var(--text-base)",
            color: "var(--color-text-secondary)",
            lineHeight: 1.6,
            marginBottom: "var(--space-8)",
          }}
        >
          The page you are looking for does not exist or is no longer published.
        </p>
        <div style={{ display: "inline-flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
          <Link href="/" className="btn-primary" style={{ padding: "10px 20px", borderRadius: "8px", fontSize: "14px", fontWeight: 600 }}>
            Return to Home
          </Link>
          <Link href="/faq" className="btn-secondary" style={{ padding: "10px 20px", borderRadius: "8px", fontSize: "14px", fontWeight: 600 }}>
            View FAQs
          </Link>
        </div>
      </div>
    </div>
  );
}
