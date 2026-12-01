"use client";

import React, { Suspense, useEffect, useState } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { CookieConsent } from "./CookieConsent";
import type { CmsContent } from "@/lib/cms/content";
import { readDemoPublishedCms } from "@/lib/cms/demoClient";
import { buildThemeStyle } from "@/lib/cms/themeVars";

export function PublicSiteFrame({
  initialCms,
  enableDemoSync,
  children,
}: {
  initialCms: CmsContent;
  enableDemoSync: boolean;
  children: React.ReactNode;
}) {
  const [demoCms, setDemoCms] = useState<CmsContent | null>(null);

  useEffect(() => {
    if (!enableDemoSync) return;
    const sync = () => {
      const saved = readDemoPublishedCms();
      if (saved) setDemoCms(saved);
    };
    const timer = setTimeout(sync, 0);
    window.addEventListener("aroush-cms-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("aroush-cms-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [enableDemoSync]);

  const cms = enableDemoSync && demoCms ? demoCms : initialCms;
  const dynamicStyle = enableDemoSync ? buildThemeStyle(cms.site.design) : undefined;

  return (
    <div style={dynamicStyle}>
      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>
      <Suspense
        fallback={
          <header
            style={{
              height: "72px",
              borderBottom: "1px solid var(--color-border)",
              backgroundColor: "rgba(253, 251, 247, 0.94)",
            }}
          />
        }
      >
        <Header settings={cms.site} />
      </Suspense>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <Footer settings={cms.site} media={cms.media} />
      <CookieConsent />
    </div>
  );
}
