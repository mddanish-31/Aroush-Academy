import { heroBaselineContent as heroContent } from "@/content/hero";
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
  DEFAULT_FOOTER_ADMISSIONS_HEADING,
  DEFAULT_FOOTER_ADMISSIONS_TEXT,
  DEFAULT_FOOTER_BADGE_TEXT,
  DEFAULT_FOOTER_COLUMNS,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_FOOTER_CTA_HREF,
  DEFAULT_FOOTER_CTA_LABEL,
  DEFAULT_FOOTER_DESCRIPTION,
  DEFAULT_FULL_FAQS,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_OPENING_HOURS,
  DEFAULT_REVIEWS,
  DEFAULT_SECTION_HEADERS,
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  DEFAULT_SEO_CONFIG,
  LEGACY_COPYRIGHT_TEXT,
  LEGACY_DEFAULT_SECTION_ORDER,
  LEGACY_FOOTER_COLUMN_PRESETS,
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
    footerVisible: true,
    footerAdmissionsHeading: DEFAULT_FOOTER_ADMISSIONS_HEADING,
    footerAdmissionsText: DEFAULT_FOOTER_ADMISSIONS_TEXT,
    footerCtaLabel: DEFAULT_FOOTER_CTA_LABEL,
    footerCtaHref: DEFAULT_FOOTER_CTA_HREF,
    footerBadgeText: DEFAULT_FOOTER_BADGE_TEXT,
    footer: DEFAULT_FOOTER_CONFIG,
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

export function isValidExternalHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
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

export function validRasterDataImage(value: string): boolean {
  return /^data:image\/(?:png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(value.trim());
}

export type FooterRouteKind = "homepage" | "other";

export function normalizeRoutePathname(
  rawPathname: string | null | undefined,
): string {
  const withoutQuery = (rawPathname ?? "/").trim().split(/[?#]/)[0] ?? "";
  const collapsed = `/${withoutQuery}`.replace(/\/+/g, "/");
  if (collapsed === "/") return "/";
  const trimmed = collapsed.replace(/\/+$/, "");
  return trimmed || "/";
}

export function classifyFooterRoute(
  rawPathname: string | null | undefined,
): FooterRouteKind {
  const normalized = normalizeRoutePathname(rawPathname).toLowerCase();
  return normalized === "/" ? "homepage" : "other";
}

export function shouldRenderFooterForPath(
  site: SiteSettings,
  rawPathname: string | null | undefined,
  options?: { forceShow?: boolean },
): boolean {
  if (options?.forceShow) return true;
  const routeKind = classifyFooterRoute(rawPathname);
  const legacyVisible = site.footerVisible !== false;
  const homeVisible = site.footer?.footerHomeVisible ?? legacyVisible;
  const publicPagesVisible =
    site.footer?.footerPublicPagesVisible ?? legacyVisible;
  return routeKind === "homepage" ? homeVisible : publicPagesVisible;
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

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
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
  if (isRecord(raw) && isRecord(raw.site)) {
    const rawFooterCols = raw.site.footerColumns;
    const rawFooterColsKey = canonicalJson(rawFooterCols);
    if (
      LEGACY_FOOTER_COLUMN_PRESETS.some(
        (preset) => rawFooterColsKey === canonicalJson(preset),
      )
    ) {
      hydrated.site.footerColumns = structuredClone(DEFAULT_FOOTER_COLUMNS);
    }
    const rawFooter = isRecord(raw.site.footer) ? raw.site.footer : undefined;
    const legacyFooterVisible =
      typeof raw.site.footerVisible === "boolean" ? raw.site.footerVisible : true;
    const footerObj = { ...DEFAULT_FOOTER_CONFIG, ...(hydrated.site.footer ?? {}) };
    if (rawFooter?.footerHomeVisible === undefined) {
      footerObj.footerHomeVisible = legacyFooterVisible;
    }
    if (rawFooter?.footerPublicPagesVisible === undefined) {
      footerObj.footerPublicPagesVisible = legacyFooterVisible;
    }
    hydrated.site.footer = footerObj;
    hydrated.site.footerVisible =
      footerObj.footerHomeVisible !== false || footerObj.footerPublicPagesVisible !== false;
  }
  if (isRecord(raw) && isRecord(raw.site) && raw.site.copyrightText === LEGACY_COPYRIGHT_TEXT) {
    hydrated.site.copyrightText = DEFAULT_COPYRIGHT_TEXT;
  }
  hydrated.site.footerVisible = hydrated.site.footerVisible ?? true;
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

export function validateFooterSiteSettings(
  site: SiteSettings,
  options?: { allowDataImage?: boolean },
): string[] {
  const errors: string[] = [];
  if (site.footerVisible !== undefined && typeof site.footerVisible !== "boolean") {
    errors.push("Footer visibility must be a boolean.");
  }
  if (site.footerAdmissionsHeading !== undefined && !boundedStr(site.footerAdmissionsHeading, 120)) {
    errors.push("Admissions heading must be under 120 characters.");
  }
  if (site.footerAdmissionsText !== undefined && !boundedStr(site.footerAdmissionsText, 300)) {
    errors.push("Admissions supporting text must be under 300 characters.");
  }
  if (site.footerCtaLabel !== undefined && !boundedStr(site.footerCtaLabel, 80)) {
    errors.push("CTA button label must be under 80 characters.");
  }
  if (site.footerCtaHref !== undefined && (!boundedStr(site.footerCtaHref, 300) || !validLink(site.footerCtaHref, true))) {
    errors.push("CTA destination must be a valid URL, /path, or #section anchor.");
  }
  if (site.footerBadgeText !== undefined && !boundedStr(site.footerBadgeText, 120)) {
    errors.push("Brand badge text must be under 120 characters.");
  }
  if (site.copyrightText !== undefined && !boundedStr(site.copyrightText, 160)) {
    errors.push("Copyright text must be under 160 characters.");
  }
  if (site.footerColumns) {
    if (!Array.isArray(site.footerColumns) || site.footerColumns.length > 6) {
      errors.push("Footer columns list is invalid.");
    } else {
      for (const col of site.footerColumns) {
        if (!col || !boundedStr(col.title, 80) || !Array.isArray(col.links) || col.links.length > 15) {
          errors.push("Footer column format or link limit exceeded.");
          continue;
        }
        for (const ln of col.links) {
          if (!ln || !boundedStr(ln.label, 120) || !validLink(ln.href, true)) {
            errors.push(`Footer link "${ln?.label || "Untitled"}" has an invalid destination URL.`);
          }
          if (ln && ln.enabled !== undefined && typeof ln.enabled !== "boolean") {
            errors.push(`Footer link "${ln.label || "Untitled"}" enabled flag is invalid.`);
          }
        }
      }
    }
  }
  if (!Array.isArray(site.socialLinks) || site.socialLinks.length > 12) {
    errors.push("Social links list is invalid.");
  } else {
    for (const social of site.socialLinks) {
      if (!social || !boundedStr(social.platform, 60) || !boundedStr(social.label, 160) || !validLink(social.url)) {
        errors.push(`Social profile URL for ${social?.platform || "platform"} must start with https:// or http://.`);
      } else if (social.enabled === true && !isValidExternalHttpUrl(social.url)) {
        errors.push(`Enabled social platform "${social.platform || "Social"}" requires a valid https:// or http:// URL.`);
      }
    }
  }

  const f = site.footer;
  if (f) {
    if (f.footerHomeVisible !== undefined && typeof f.footerHomeVisible !== "boolean") {
      errors.push("Homepage footer visibility must be a boolean.");
    }
    if (f.footerPublicPagesVisible !== undefined && typeof f.footerPublicPagesVisible !== "boolean") {
      errors.push("Public pages footer visibility must be a boolean.");
    }
    const illUrl = f.illustrationUrl ?? "";
    const illValid = illUrl === "" || validImageSource(illUrl) || (Boolean(options?.allowDataImage) && validRasterDataImage(illUrl));
    if (!illValid) {
      errors.push("Footer illustration must be an uploaded media asset, /path, or https:// image URL.");
    }
    if (f.illustrationWidthPx !== undefined && (!Number.isFinite(f.illustrationWidthPx) || f.illustrationWidthPx < 80 || f.illustrationWidthPx > 1600)) {
      errors.push("Footer illustration width must be between 80px and 1600px.");
    }
    if (f.illustrationHeightPx !== undefined && (!Number.isFinite(f.illustrationHeightPx) || f.illustrationHeightPx < 0 || f.illustrationHeightPx > 800)) {
      errors.push("Footer illustration height must be 0 (Auto) or between 1px and 800px.");
    }
    if (f.illustrationAlign !== undefined && !["left", "center", "right"].includes(f.illustrationAlign)) {
      errors.push("Footer illustration alignment is invalid.");
    }
    if (f.wordmarkText !== undefined && !boundedStr(f.wordmarkText, 80)) {
      errors.push("Footer wordmark text must be under 80 characters.");
    }
    if (f.wordmarkFontFamily !== undefined && !["besley", "fraunces", "manrope"].includes(f.wordmarkFontFamily)) {
      errors.push("Footer wordmark font family must be Besley Heavy, Fraunces, or Manrope.");
    }
    if (f.wordmarkFontSizePx !== undefined && (!Number.isFinite(f.wordmarkFontSizePx) || f.wordmarkFontSizePx < 36 || f.wordmarkFontSizePx > 160)) {
      errors.push("Footer wordmark base font size must be between 36px and 160px.");
    }
    if (f.wordmarkMaxWidthPx !== undefined && (!Number.isFinite(f.wordmarkMaxWidthPx) || (f.wordmarkMaxWidthPx !== 0 && (f.wordmarkMaxWidthPx < 280 || f.wordmarkMaxWidthPx > 1600)))) {
      errors.push("Footer wordmark max width must be 0 (Auto) or between 280px and 1600px.");
    }
    if (f.wordmarkFontSizeScale !== undefined && (!Number.isFinite(f.wordmarkFontSizeScale) || f.wordmarkFontSizeScale < 60 || f.wordmarkFontSizeScale > 140)) {
      errors.push("Footer wordmark scale must be between 60% and 140%.");
    }
    if (f.wordmarkFontWeight !== undefined && ![700, 800, 900].includes(f.wordmarkFontWeight)) {
      errors.push("Footer wordmark font weight must be 700, 800, or 900.");
    }
    if (f.wordmarkLetterSpacingEm !== undefined && (!Number.isFinite(f.wordmarkLetterSpacingEm) || f.wordmarkLetterSpacingEm < -0.1 || f.wordmarkLetterSpacingEm > 0.2)) {
      errors.push("Footer wordmark letter spacing must be between -0.10em and 0.20em.");
    }
    if (f.wordmarkAlign !== undefined && !["left", "center", "right"].includes(f.wordmarkAlign)) {
      errors.push("Footer wordmark alignment must be left, center, or right.");
    }
    if (f.wordmarkDesktopSizePx !== undefined && (!Number.isFinite(f.wordmarkDesktopSizePx) || f.wordmarkDesktopSizePx < 36 || f.wordmarkDesktopSizePx > 160)) {
      errors.push("Footer wordmark desktop max size must be between 36px and 160px.");
    }
    if (f.wordmarkTabletSizePx !== undefined && (!Number.isFinite(f.wordmarkTabletSizePx) || f.wordmarkTabletSizePx < 24 || f.wordmarkTabletSizePx > 120)) {
      errors.push("Footer wordmark tablet max size must be between 24px and 120px.");
    }
    if (f.wordmarkMobileSizePx !== undefined && (!Number.isFinite(f.wordmarkMobileSizePx) || f.wordmarkMobileSizePx < 18 || f.wordmarkMobileSizePx > 72)) {
      errors.push("Footer wordmark mobile max size must be between 18px and 72px.");
    }
    if (f.socialHeading !== undefined && !boundedStr(f.socialHeading, 60)) {
      errors.push("Connect heading must be under 60 characters.");
    }
    if (f.copyrightYear !== undefined && !boundedStr(f.copyrightYear, 20)) {
      errors.push("Copyright year must be under 20 characters.");
    }
    if (f.badgeIcon !== undefined && !["GraduationCap", "Award", "BookOpen", "ShieldCheck", "Sparkles"].includes(f.badgeIcon)) {
      errors.push("Footer badge icon selection is invalid.");
    }
    if (f.design) {
      const hexKeys: (keyof typeof f.design)[] = [
        "bgColor",
        "illustrationBgColor",
        "textColor",
        "secondaryTextColor",
        "socialBgColor",
        "socialFgColor",
        "buttonBgColor",
        "buttonTextColor",
        "borderColor",
      ];
      for (const k of hexKeys) {
        const val = f.design[k];
        if (typeof val !== "string" || !isValidHexColor(val)) {
          errors.push(`Footer color "${k}" must be a valid #RRGGBB hex code.`);
        }
      }
      if (!["default", "sans", "serif"].includes(f.design.typography)) {
        errors.push("Footer typography option is invalid.");
      }
      if (!["compact", "default", "spacious"].includes(f.design.spacing)) {
        errors.push("Footer spacing option is invalid.");
      }
      if (!["default", "centered"].includes(f.design.alignment)) {
        errors.push("Footer alignment option is invalid.");
      }
    }
  }
  return errors;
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
  if (validateFooterSiteSettings(site).length > 0) return false;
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
