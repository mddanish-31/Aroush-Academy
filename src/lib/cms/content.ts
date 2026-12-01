import { heroContent } from "@/content";
import { landingContent } from "@/content/landing";
import { MEDIA } from "@/content/media";
import { siteSettings } from "@/content/site";
import type { HeroContent, LandingContent, SiteSettings } from "@/content/types";
import type { MediaCollection } from "@/content/media";
import { isValidHexColor } from "./contrast";
import {
  DEFAULT_COPYRIGHT_TEXT,
  DEFAULT_CUSTOM_SECTIONS,
  DEFAULT_DESIGN_TOKENS,
  DEFAULT_ENQUIRY_FORM,
  DEFAULT_FOOTER_COLUMNS,
  DEFAULT_FOOTER_DESCRIPTION,
  DEFAULT_FULL_FAQS,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_OPENING_HOURS,
  DEFAULT_REVIEWS,
  DEFAULT_SECTION_HEADERS,
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  DEFAULT_SEO_CONFIG,
  LEGACY_DEFAULT_SECTION_ORDER,
} from "./defaults";

export interface CmsContent {
  site: SiteSettings;
  hero: HeroContent;
  landing: LandingContent;
  media: MediaCollection;
}

export const initialCmsContent: CmsContent = {
  site: {
    ...siteSettings,
    headerSubtitle: "Azhar Sir - Park Circus",
    logoUrl: "",
    logoMark: "A",
    faviconUrl: "",
    whatsappNumber: "",
    googleMapsUrl: "",
    footerDescription: DEFAULT_FOOTER_DESCRIPTION,
    copyrightText: DEFAULT_COPYRIGHT_TEXT,
    showPhotoCredits: true,
    footerColumns: DEFAULT_FOOTER_COLUMNS,
    openingHours: DEFAULT_OPENING_HOURS,
    design: DEFAULT_DESIGN_TOKENS,
    seo: DEFAULT_SEO_CONFIG,
    general: DEFAULT_GENERAL_CONFIG,
  },
  hero: {
    ...heroContent,
    showSubjectSummary: true,
  },
  landing: {
    ...landingContent,
    faqs: DEFAULT_FULL_FAQS,
    reviews: DEFAULT_REVIEWS,
    customSections: DEFAULT_CUSTOM_SECTIONS,
    sectionOrder: DEFAULT_SECTION_ORDER,
    sectionVisibility: DEFAULT_SECTION_VISIBILITY,
    sectionHeaders: DEFAULT_SECTION_HEADERS,
    enquiryForm: DEFAULT_ENQUIRY_FORM,
  },
  media: MEDIA,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function validLink(value: string, allowTelMail = false): boolean {
  if (value === "") return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  if (value.startsWith("#")) return true;
  if (allowTelMail && (value.startsWith("tel:") || value.startsWith("mailto:"))) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function validImageSource(value: string): boolean {
  if (value === "") return true;
  if (value.startsWith("/api/media/") || (value.startsWith("/") && !value.startsWith("//"))) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

function mergeDeep<T>(base: T, raw: unknown): T {
  if (raw === undefined || raw === null) return structuredClone(base);
  if (Array.isArray(base)) {
    return (Array.isArray(raw) ? structuredClone(raw) : structuredClone(base)) as unknown as T;
  }
  if (isRecord(base) && isRecord(raw)) {
    const out: Record<string, unknown> = structuredClone(base);
    for (const [k, v] of Object.entries(raw)) {
      if (k in out && isRecord(out[k]) && isRecord(v)) {
        out[k] = mergeDeep(out[k], v);
      } else if (v !== undefined) {
        out[k] = structuredClone(v);
      }
    }
    return out as T;
  }
  return structuredClone(raw) as T;
}

function isSameStringArray(a: unknown, b: string[]): boolean {
  return Array.isArray(a) && a.length === b.length && a.every((item, idx) => item === b[idx]);
}

export function hydrateCmsContent(raw: unknown): CmsContent {
  const hydrated = mergeDeep(initialCmsContent, raw);
  if (isSameStringArray(hydrated.landing.sectionOrder, LEGACY_DEFAULT_SECTION_ORDER)) {
    hydrated.landing.sectionOrder = [...DEFAULT_SECTION_ORDER];
    if (
      isRecord(raw) &&
      isRecord(raw.landing) &&
      isRecord(raw.landing.sectionVisibility) &&
      raw.landing.sectionVisibility["final-cta"] === true
    ) {
      hydrated.landing.sectionVisibility = {
        ...(hydrated.landing.sectionVisibility ?? DEFAULT_SECTION_VISIBILITY),
        "final-cta": false,
      };
    }
  }
  hydrated.landing.faqs = hydrated.landing.faqs.map((faq, idx) => ({
    ...faq,
    visible: faq.visible ?? true,
    showOnHomepage: faq.showOnHomepage ?? idx < 4,
  }));
  hydrated.landing.courses = hydrated.landing.courses.map((course) => ({
    ...course,
    visible: course.visible ?? true,
    ctaHref: course.ctaHref ?? "#enquiry",
  }));
  hydrated.landing.faculty = hydrated.landing.faculty.map((member) => ({
    ...member,
    visible: member.visible ?? true,
    qualifications: member.qualifications ?? "",
  }));
  hydrated.landing.pillars = hydrated.landing.pillars.map((pillar) => ({
    ...pillar,
    visible: pillar.visible ?? true,
  }));
  hydrated.landing.features = hydrated.landing.features.map((feat) => ({
    ...feat,
    visible: feat.visible ?? true,
  }));
  hydrated.landing.timeline = hydrated.landing.timeline.map((step) => ({
    ...step,
    visible: step.visible ?? true,
  }));
  hydrated.landing.customSections = hydrated.landing.customSections ?? [];
  hydrated.landing.reviews = hydrated.landing.reviews ?? [];
  return hydrated;
}

function checkUniqueIds(items: { id: string }[] | undefined): boolean {
  if (!items) return true;
  const ids = items.map((i) => i.id);
  return ids.every((id) => typeof id === "string" && id.trim().length > 0 && id.length <= 120) && new Set(ids).size === ids.length;
}

function boundedStr(value: unknown, max = 3000): boolean {
  return typeof value === "string" && value.length <= max;
}

export function validateCmsContent(value: unknown): value is CmsContent {
  if (!isRecord(value)) return false;
  if (!isRecord(value.site) || !isRecord(value.hero) || !isRecord(value.landing) || !isRecord(value.media)) return false;
  const content = value as unknown as CmsContent;

  const { site, hero, landing, media } = content;
  if (!boundedStr(site.siteName, 160) || site.siteName.trim().length < 2) return false;
  if (!boundedStr(site.tagline, 400) || !boundedStr(site.address, 500)) return false;
  if (!boundedStr(site.phone, 60) || !boundedStr(site.email, 200)) return false;
  if (site.logoUrl && !validImageSource(site.logoUrl)) return false;
  if (site.faviconUrl && !validImageSource(site.faviconUrl)) return false;
  if (site.googleMapsUrl && !validLink(site.googleMapsUrl)) return false;
  if (site.seo?.ogImageUrl && !validImageSource(site.seo.ogImageUrl)) return false;
  if (site.seo?.canonicalBaseUrl && !validLink(site.seo.canonicalBaseUrl)) return false;
  if (landing.sectionHeaders?.about?.campusMediaUrl && !validImageSource(landing.sectionHeaders.about.campusMediaUrl)) return false;

  if (site.design) {
    const colorKeys: (keyof typeof site.design)[] = [
      "limestoneLight",
      "limestone",
      "limestoneMuted",
      "surface",
      "ink",
      "inkMuted",
      "brick",
      "brickHover",
      "brickDark",
      "sage",
      "sageDark",
      "sageDeep",
      "sageLight",
    ];
    for (const key of colorKeys) {
      const hex = site.design[key];
      if (typeof hex !== "string" || !isValidHexColor(hex)) return false;
    }
    if (!["fraunces", "georgia", "manrope"].includes(site.design.displayFont)) return false;
    if (!["manrope", "system", "georgia"].includes(site.design.bodyFont)) return false;
    if (!["compact", "default", "comfortable"].includes(site.design.fontScale)) return false;
  }

  if (!Array.isArray(site.navGroups) || site.navGroups.length > 10) return false;
  for (const group of site.navGroups) {
    if (!group || !boundedStr(group.id, 60) || !boundedStr(group.title, 80) || !Array.isArray(group.items) || group.items.length > 15) return false;
    for (const item of group.items) {
      if (!item || !boundedStr(item.title, 100) || !boundedStr(item.description, 300) || !boundedStr(item.href, 300) || !validLink(item.href, true)) {
        return false;
      }
    }
  }

  if (site.footerColumns) {
    if (!Array.isArray(site.footerColumns) || site.footerColumns.length > 6) return false;
    for (const col of site.footerColumns) {
      if (!col || !boundedStr(col.title, 80) || !Array.isArray(col.links) || col.links.length > 15) return false;
      for (const ln of col.links) {
        if (!ln || !boundedStr(ln.label, 120) || !validLink(ln.href, true)) return false;
      }
    }
  }

  if (!Array.isArray(site.socialLinks) || site.socialLinks.length > 12) return false;
  for (const social of site.socialLinks) {
    if (!social || !boundedStr(social.platform, 60) || !boundedStr(social.label, 160) || !validLink(social.url)) return false;
  }

  if (!boundedStr(hero.headline, 300) || !boundedStr(hero.subheadline, 500)) return false;
  if (!validLink(hero.primaryCta?.href ?? "", true) || !validLink(hero.secondaryCta?.href ?? "", true)) return false;
  if (!Array.isArray(hero.gallery) || hero.gallery.length === 0 || hero.gallery.length > 40) return false;

  if (!Array.isArray(media.heroGallery) || !Array.isArray(media.campus) || !media.courses || !media.og) return false;
  const mediaList = [...media.heroGallery, ...media.campus, ...Object.values(media.courses), media.og, ...hero.gallery];
  if (!mediaList.every((m) => m && typeof m.id === "string" && typeof m.url === "string" && validImageSource(m.url) && m.url.length > 0)) {
    return false;
  }

  if (!Array.isArray(landing.pillars) || !Array.isArray(landing.courses) || !Array.isArray(landing.features) || !Array.isArray(landing.faculty) || !Array.isArray(landing.timeline) || !Array.isArray(landing.faqs)) {
    return false;
  }
  if (
    !checkUniqueIds(landing.pillars) ||
    !checkUniqueIds(landing.courses) ||
    !checkUniqueIds(landing.features) ||
    !checkUniqueIds(landing.faculty) ||
    !checkUniqueIds(landing.roles) ||
    !checkUniqueIds(landing.faqs) ||
    !checkUniqueIds(landing.reviews) ||
    !checkUniqueIds(landing.customSections) ||
    !checkUniqueIds(media.heroGallery) ||
    !checkUniqueIds(media.campus)
  ) {
    return false;
  }

  for (const course of landing.courses) {
    if (course.mediaUrl && !validImageSource(course.mediaUrl)) return false;
    if (course.ctaHref && !validLink(course.ctaHref, true)) return false;
    if (course.programBadge !== undefined && !boundedStr(course.programBadge, 80)) return false;
  }

  for (const member of landing.faculty) {
    if (member.photoUrl && !validImageSource(member.photoUrl)) return false;
    if (member.qualifications !== undefined && !boundedStr(member.qualifications, 160)) return false;
  }

  for (const review of landing.reviews ?? []) {
    if (!boundedStr(review.authorName, 120) || !boundedStr(review.quote, 1200) || typeof review.rating !== "number" || review.rating < 1 || review.rating > 5) {
      return false;
    }
  }

  for (const custom of landing.customSections ?? []) {
    if (!boundedStr(custom.heading, 240) || !boundedStr(custom.body, 4000) || !validLink(custom.ctaHref, true)) return false;
  }

  return true;
}
