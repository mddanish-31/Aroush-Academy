import {
  CMS_GENERATED_SOURCE,
  publishedHeroContent,
  publishedLandingContent,
  publishedMedia,
  publishedPages,
  publishedPrivacyDoc,
  publishedSiteSettings,
  publishedTermsDoc,
} from "./generated";
import type { MediaCollection } from "./media";
import type { HeroContent, LandingContent, LegalDoc, SiteSettings } from "./types";

export interface SiteContent {
  site: SiteSettings;
  media: MediaCollection;
  hero: HeroContent;
  landing: LandingContent;
  legal: {
    privacy: LegalDoc;
    terms: LegalDoc;
  };
}

export const siteSettings: SiteSettings = publishedSiteSettings;
export const MEDIA: MediaCollection = publishedMedia;
export const heroContent: HeroContent = publishedHeroContent;
export const landingContent: LandingContent = publishedLandingContent;
export const privacyDoc: LegalDoc = publishedPrivacyDoc;
export const termsDoc: LegalDoc = publishedTermsDoc;
export { CMS_GENERATED_SOURCE, publishedPages };

export async function getSiteContent(): Promise<SiteContent> {
  return {
    site: siteSettings,
    media: MEDIA,
    hero: heroContent,
    landing: landingContent,
    legal: {
      privacy: privacyDoc,
      terms: termsDoc,
    },
  };
}

export type { MediaCollection } from "./media";
export * from "./types";
export * from "./enquiry";
