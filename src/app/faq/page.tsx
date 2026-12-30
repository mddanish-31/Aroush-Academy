import React, { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ChevronDown } from "lucide-react";
import { DemoFaqClientGate } from "@/components/common/DemoPageClientGate";
import { MaintenanceGate } from "@/components/common/MaintenanceView";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_SEO_CONFIG } from "@/lib/cms/defaults";
import { getPublicCms, getPublicPage } from "@/lib/cms/publicContent";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildPublicPageMetadata,
  resolveCanonicalBaseUrl,
  serializeJsonLd,
} from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const [cms, page] = await Promise.all([getPublicCms(), getPublicPage("faq")]);
  return buildPublicPageMetadata({
    cms,
    pathname: "/faq",
    title: page?.seo.title || page?.title || "Frequently Asked Questions",
    description:
      page?.seo.description ||
      page?.summary ||
      "Comprehensive FAQ covering admissions, curriculum, dual-faculty maths, mock tests, and parent oversight at ArousH Academy, Park Circus.",
    ogImageUrl: page?.seo.ogImageUrl,
    pageNoIndex: page?.seo.noIndex,
  });
}

async function FaqContent() {
  await connection();
  const [cms, faqPage] = await Promise.all([getPublicCms(), getPublicPage("faq")]);
  const faqs = cms.landing.faqs.filter((f) => f.visible !== false);
  const categories = Array.from(new Set(faqs.map((item) => item.category)));
  const seo = cms.site.seo ?? DEFAULT_SEO_CONFIG;
  const baseUrl = resolveCanonicalBaseUrl(seo.canonicalBaseUrl);
  const breadcrumbJsonLd = serializeJsonLd(
    buildBreadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: faqPage?.title || "Frequently Asked Questions", path: "/faq" },
      ],
      baseUrl
    )
  );
  const faqJsonLd = faqs.length > 0 ? serializeJsonLd(buildFaqJsonLd(faqs)) : null;

  if (!isServerAuthMode()) {
    return (
      <MaintenanceGate site={cms.site}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
        />
        {faqJsonLd && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: faqJsonLd }}
          />
        )}
        <DemoFaqClientGate fallbackFaqs={faqs} fallbackPage={faqPage} />
      </MaintenanceGate>
    );
  }

  return (
    <MaintenanceGate site={cms.site}>
      <div style={{ paddingTop: "var(--space-12)", paddingBottom: "var(--space-16)" }}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
        />
        {faqJsonLd && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: faqJsonLd }}
          />
        )}
        <div className="container-narrow">
          <div style={{ marginBottom: "var(--space-8)" }}>
            <span style={{ fontSize: "var(--text-xs)", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-text-secondary)", fontWeight: 600 }}>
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
            <p style={{ fontSize: "var(--text-base)", color: "var(--color-text-secondary)", lineHeight: 1.6 }}>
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
                          transition: "box-shadow var(--transition-fast)",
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
                          <ChevronDown aria-hidden="true" className="faq-chevron" size={16} style={{ color: "var(--brand-brick)", flexShrink: 0, marginLeft: "var(--space-2)" }} />
                        </summary>

                        <div className="faq-answer" style={{ marginTop: "var(--space-3)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--color-border-subtle)", cursor: "default" }}>
                          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)", lineHeight: 1.6, margin: 0 }}>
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
    </MaintenanceGate>
  );
}

export default function FaqPage() {
  return (
    <Suspense fallback={<div className="container-narrow" style={{ padding: "var(--space-12) 0" }}>Loading FAQ...</div>}>
      <FaqContent />
    </Suspense>
  );
}
