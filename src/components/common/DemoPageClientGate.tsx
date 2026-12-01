"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type { CmsPageData, FaqItem } from "@/content/types";
import { readDemoCmsState, readDemoPages } from "@/lib/cms/demoClient";
import { CmsPageRenderer } from "./CmsPageRenderer";

export function DemoPageClientGate({
  slug,
  fallbackPage,
}: {
  slug: string;
  fallbackPage: CmsPageData | null;
}) {
  const [page, setPage] = useState<CmsPageData | null>(fallbackPage);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      const found = readDemoPages().find(
        (p) => p.slug === slug && p.status === "published",
      );
      setPage(found ?? null);
      setReady(true);
    };
    const timer = setTimeout(sync, 0);
    window.addEventListener("aroush-cms-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("aroush-cms-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [slug]);

  if (!page) {
    if (!ready && fallbackPage) return <CmsPageRenderer page={fallbackPage} />;
    return (
      <div className="container-narrow" style={{ padding: "var(--space-12) 0" }}>
        <h1>Page Not Found</h1>
        <p style={{ color: "var(--color-text-secondary)" }}>
          This page could not be found or is currently saved as a draft.
        </p>
        <Link href="/" className="btn-secondary">
          Return to Homepage
        </Link>
      </div>
    );
  }

  return <CmsPageRenderer page={page} />;
}

export function DemoFaqClientGate({
  fallbackFaqs,
  fallbackPage,
}: {
  fallbackFaqs: FaqItem[];
  fallbackPage: CmsPageData | null;
}) {
  const [faqs, setFaqs] = useState<FaqItem[]>(fallbackFaqs);
  const [faqPage, setFaqPage] = useState<CmsPageData | null>(fallbackPage);

  useEffect(() => {
    const sync = () => {
      const state = readDemoCmsState();
      setFaqs(state.published.landing.faqs.filter((f) => f.visible !== false));
      const matched = readDemoPages().find((p) => p.slug === "faq");
      if (matched) setFaqPage(matched);
    };
    const timer = setTimeout(sync, 0);
    window.addEventListener("aroush-cms-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("aroush-cms-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const categories = Array.from(new Set(faqs.map((item) => item.category)));

  return (
    <div style={{ paddingTop: "var(--space-12)", paddingBottom: "var(--space-16)" }}>
      <div className="container-narrow">
        <div style={{ marginBottom: "var(--space-8)" }}>
          <span
            style={{
              fontSize: "var(--text-xs)",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "var(--color-text-secondary)",
              fontWeight: 600,
            }}
          >
            {faqPage?.eyebrow || "Admissions and Academic Guidance"}
          </span>
          <h1
            style={{
              fontFamily: "var(--font-fraunces), serif",
              fontSize: "clamp(2rem, 4vw, 3rem)",
              letterSpacing: "-0.02em",
              marginTop: "var(--space-2)",
              marginBottom: "var(--space-3)",
            }}
          >
            {faqPage?.title || "Frequently Asked Questions"}
          </h1>
          <p
            style={{
              fontSize: "var(--text-base)",
              color: "var(--color-text-secondary)",
              lineHeight: 1.6,
            }}
          >
            {faqPage?.summary ||
              "Clear answers about our coaching programs, board syllabi, faculty structure, monthly mock testing, and admissions at Park Circus."}
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-10)" }}>
          {categories.map((category) => (
            <div key={category}>
              <h2
                style={{
                  fontFamily: "var(--font-fraunces), serif",
                  fontSize: "var(--text-lg)",
                  fontWeight: 600,
                  color: "var(--brand-ink)",
                  paddingBottom: "var(--space-2)",
                  borderBottom: "1px solid var(--color-border)",
                  marginBottom: "var(--space-4)",
                }}
              >
                {category}
              </h2>

              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                {faqs
                  .filter((item) => item.category === category)
                  .map((item) => (
                    <details
                      key={item.id}
                      className="faq-item"
                      style={{
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-md)",
                        padding: "var(--space-4)",
                        cursor: "pointer",
                      }}
                    >
                      <summary
                        style={{
                          fontWeight: 600,
                          fontSize: "var(--text-base)",
                          color: "var(--brand-ink)",
                          listStyle: "none",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          size={16}
                          aria-hidden="true"
                          className="faq-chevron"
                          style={{
                            color: "var(--brand-brick)",
                            flexShrink: 0,
                            marginLeft: "var(--space-2)",
                          }}
                        />
                      </summary>

                      <div
                        className="faq-answer"
                        style={{
                          marginTop: "var(--space-3)",
                          paddingTop: "var(--space-3)",
                          borderTop: "1px solid var(--color-border-subtle)",
                          cursor: "default",
                        }}
                      >
                        <p
                          style={{
                            fontSize: "var(--text-sm)",
                            color: "var(--color-text-secondary)",
                            lineHeight: 1.6,
                            margin: 0,
                          }}
                        >
                          {item.answer}
                        </p>
                      </div>
                    </details>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
