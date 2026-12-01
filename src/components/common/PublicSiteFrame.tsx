"use client";

import React, { Suspense, useEffect, useState } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { CookieConsent } from "./CookieConsent";
import { PREVIEW_CHROME_EVENT } from "./PreviewChromeSync";
import type { MediaCollection } from "@/content/media";
import type { SiteSettings } from "@/content/types";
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
  const [previewOverride, setPreviewOverride] = useState<{
    site: SiteSettings;
    media: MediaCollection;
  } | null>(null);

  useEffect(() => {
    const onPreview = (event: Event) => {
      const custom = event as CustomEvent<{
        site: SiteSettings;
        media: MediaCollection;
      } | null>;
      const onPreviewRoute =
        typeof window !== "undefined" &&
        window.location.pathname === "/developer/preview";
      setPreviewOverride(onPreviewRoute && custom.detail ? custom.detail : null);
    };
    window.addEventListener(PREVIEW_CHROME_EVENT, onPreview);
    return () => window.removeEventListener(PREVIEW_CHROME_EVENT, onPreview);
  }, []);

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

  const baseCms = enableDemoSync && demoCms ? demoCms : initialCms;
  const activeSite = previewOverride ? previewOverride.site : baseCms.site;
  const activeMedia = previewOverride ? previewOverride.media : baseCms.media;

  const shouldApplyRootTheme = enableDemoSync || previewOverride !== null;
  const dynamicStyle = shouldApplyRootTheme
    ? buildThemeStyle(activeSite.design)
    : undefined;

  useEffect(() => {
    if (!shouldApplyRootTheme) return;
    const root = document.documentElement;
    const appliedKeys: string[] = [];
    if (dynamicStyle) {
      for (const [prop, val] of Object.entries(dynamicStyle)) {
        if (typeof val === "string") {
          const cssProp = prop === "fontSize" ? "font-size" : prop;
          root.style.setProperty(cssProp, val);
          appliedKeys.push(cssProp);
        }
      }
    }
    return () => {
      for (const cssProp of appliedKeys) {
        root.style.removeProperty(cssProp);
      }
    };
  }, [shouldApplyRootTheme, dynamicStyle]);

  return (
    <div>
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
        <Header settings={activeSite} />
      </Suspense>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <Footer settings={activeSite} media={activeMedia} />
      <CookieConsent />
    </div>
  );
}
