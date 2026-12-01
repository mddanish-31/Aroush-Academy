"use client";

import { useEffect } from "react";
import type { MediaCollection } from "@/content/media";
import type { SiteSettings } from "@/content/types";

export const PREVIEW_CHROME_EVENT = "aroush-preview-chrome";

export function PreviewChromeSync({
  site,
  media,
}: {
  site: SiteSettings;
  media: MediaCollection;
}) {
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(PREVIEW_CHROME_EVENT, { detail: { site, media } }),
    );
    return () => {
      window.dispatchEvent(new CustomEvent(PREVIEW_CHROME_EVENT, { detail: null }));
    };
  }, [site, media]);

  return null;
}
