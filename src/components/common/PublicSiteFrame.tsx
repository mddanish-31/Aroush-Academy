"use client";

import React, { createContext, Suspense, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { CookieConsent } from "./CookieConsent";
import { ImageLightboxProvider } from "./ImageLightbox";
import { PREVIEW_CHROME_EVENT } from "./PreviewChromeSync";
import { siteSettings as syncedSiteSettings } from "@/content";
import type { MediaCollection } from "@/content/media";
import type { SiteSettings } from "@/content/types";
import { normalizeRoutePathname, type CmsContent } from "@/lib/cms/content";
import { readDemoPublishedCms } from "@/lib/cms/demoClient";
import { buildThemeStyle } from "@/lib/cms/themeVars";

const PublishedSiteContext = createContext<SiteSettings>(syncedSiteSettings);

export function usePublishedSite(): SiteSettings {
  return useContext(PublishedSiteContext);
}

export function PublicSiteFrame({
  initialCms,
  enableDemoSync,
  children,
}: {
  initialCms: CmsContent;
  enableDemoSync: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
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
        normalizeRoutePathname(window.location.pathname) === "/developer/preview";
      setPreviewOverride(
        onPreviewRoute && custom.detail ? custom.detail : null,
      );
    };
    window.addEventListener(PREVIEW_CHROME_EVENT, onPreview);
    return () => window.removeEventListener(PREVIEW_CHROME_EVENT, onPreview);
  }, []);

  useEffect(() => {
    if (!enableDemoSync) {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        const channel = new BroadcastChannel("aroush-cms-sync");
        channel.onmessage = () => router.refresh();
        return () => channel.close();
      } catch {
        return;
      }
    }
    const sync = () => {
      setDemoCms(readDemoPublishedCms());
    };
    const timer = setTimeout(sync, 0);
    window.addEventListener("aroush-cms-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("aroush-cms-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [enableDemoSync, router]);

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
    <PublishedSiteContext.Provider value={activeSite}>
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
          <ImageLightboxProvider>{children}</ImageLightboxProvider>
        </main>
        <Suspense fallback={null}>
          <Footer
            settings={activeSite}
            media={activeMedia}
            pathname={previewOverride ? "/" : undefined}
          />
        </Suspense>
        <CookieConsent />
      </div>
    </PublishedSiteContext.Provider>
  );
}
