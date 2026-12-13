import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { contrastRatioHex } from "../src/lib/cms/contrast";
import {
  classifyFooterRoute,
  hydrateCmsContent,
  initialCmsContent,
  normalizeRoutePathname,
  shouldRenderFooterForPath,
  validateCmsContent,
  validateFooterSiteSettings,
} from "../src/lib/cms/content";
import {
  DEFAULT_COPYRIGHT_TEXT,
  DEFAULT_DESIGN_TOKENS,
  DEFAULT_FOOTER_COLUMNS,
  LEGACY_COPYRIGHT_TEXT,
  LEGACY_DEFAULT_FOOTER_COLUMNS,
  LEGACY_V2_FOOTER_COLUMNS,
} from "../src/lib/cms/defaults";
import {
  computeEnquiryCounts,
  enquiriesToCsv,
  normalizeEnquiryStatus,
  VALID_ENQUIRY_STATUSES,
} from "../src/lib/cms/enquiryStatus";
import { buildThemeStyle } from "../src/lib/cms/themeVars";

function assert(cond: boolean, message: string) {
  if (!cond) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`PASS: ${message}`);
}

const hydrated = hydrateCmsContent({
  site: { siteName: "ArousH Academy" },
  hero: initialCmsContent.hero,
  landing: {
    pillars: initialCmsContent.landing.pillars,
    courses: initialCmsContent.landing.courses,
    features: initialCmsContent.landing.features,
    faculty: initialCmsContent.landing.faculty,
    roles: initialCmsContent.landing.roles,
    timeline: initialCmsContent.landing.timeline,
    faqs: initialCmsContent.landing.faqs.slice(0, 4),
  },
  media: initialCmsContent.media,
});

assert(validateCmsContent(hydrated), "Legacy v1 payload hydrates and passes validateCmsContent");
assert((hydrated.landing.sectionOrder ?? []).includes("hero"), "Hydrated CMS backfills sectionOrder");
assert((hydrated.landing.sectionOrder ?? []).indexOf("courses") === 1, "Hydrated CMS uses redesigned section order after Hero");
assert(Boolean(hydrated.landing.enquiryForm?.submitButtonLabel), "Hydrated CMS backfills enquiryForm");

const legacyOrderPayload = {
  ...hydrated,
  landing: {
    ...hydrated.landing,
    sectionOrder: [
      "hero",
      "what-we-teach",
      "about",
      "courses",
      "method",
      "faculty",
      "mock-tests",
      "reviews",
      "enquiry",
      "faq-preview",
      "pricing",
      "final-cta",
    ],
  },
};
const upgraded = hydrateCmsContent(legacyOrderPayload);
assert(
  (upgraded.landing.sectionOrder ?? [])[1] === "courses" &&
    (upgraded.landing.sectionOrder ?? [])[2] === "what-we-teach",
  "Unmodified legacy section order auto-upgrades to redesigned A-to-I homepage flow"
);

const invalidHex = structuredClone(hydrated);
invalidHex.site.design!.brick = "red;background:url(x)";
assert(!validateCmsContent(invalidHex), "validateCmsContent rejects non-hex design token injection");

const invalidUrl = structuredClone(hydrated);
invalidUrl.hero.primaryCta.href = "javascript:alert(1)";
assert(!validateCmsContent(invalidUrl), "validateCmsContent rejects javascript: href");

const invalidCampusMedia = structuredClone(hydrated);
invalidCampusMedia.landing.sectionHeaders!.about.campusMediaUrl = "javascript:alert(1)";
assert(!validateCmsContent(invalidCampusMedia), "validateCmsContent rejects unsafe campusMediaUrl");

const invalidCanonical = structuredClone(hydrated);
invalidCanonical.site.seo!.canonicalBaseUrl = "javascript:alert(1)";
assert(!validateCmsContent(invalidCanonical), "validateCmsContent rejects unsafe canonicalBaseUrl");

const uploadedMediaValid = structuredClone(hydrated);
uploadedMediaValid.landing.courses[0].mediaUrl = "/api/media/123e4567-e89b-12d3-a456-426614174000";
assert(validateCmsContent(uploadedMediaValid), "validateCmsContent permits uploaded /api/media/ assets");

assert(
  JSON.stringify(VALID_ENQUIRY_STATUSES) === JSON.stringify(["new", "contacted", "follow_up", "enrolled", "closed"]),
  "Enquiry workflow enforces exact 5-step pipeline"
);
assert(normalizeEnquiryStatus("pending") === "follow_up", "Legacy pending status maps cleanly to follow_up");
assert(normalizeEnquiryStatus("resolved") === "closed", "Legacy resolved status maps cleanly to closed");

const counts = computeEnquiryCounts([
  { status: "new" },
  { status: "contacted" },
  { status: "follow_up" },
  { status: "enrolled" },
  { status: "closed" },
]);
assert(
  counts.total === 5 &&
    counts.newCount === 1 &&
    counts.contactedCount === 1 &&
    counts.followUpCount === 1 &&
    counts.enrolledCount === 1 &&
    counts.closedCount === 1,
  "computeEnquiryCounts tallies all 5 statuses accurately"
);

const csv = enquiriesToCsv([
  {
    id: "id-1",
    studentName: "=CMD|calc",
    contactNumber: "+919883005641",
    email: null,
    targetClass: "Class X",
    targetBoard: "ICSE",
    notes: "Needs Math",
    sourcePage: "/",
    status: "follow_up",
    internalNotes: "Call Friday",
    handledByName: "Academy Admin",
    createdAt: "2026-11-29T00:00:00.000Z",
    updatedAt: "2026-11-29T00:00:00.000Z",
  },
]);
assert(csv.includes("\"'=CMD|calc\"") && csv.includes("\"follow_up\""), "enquiriesToCsv neutralizes formulas and exports follow_up status");

assert(
  contrastRatioHex(DEFAULT_DESIGN_TOKENS.ink, DEFAULT_DESIGN_TOKENS.limestoneLight) >= 4.5,
  "Default palette Ink on Limestone Light passes 4.5:1"
);
assert(
  contrastRatioHex("#FFFFFF", DEFAULT_DESIGN_TOKENS.brick) >= 4.5,
  "White button text on Default Brick passes 4.5:1"
);

const compactTheme = buildThemeStyle({ ...DEFAULT_DESIGN_TOKENS, fontScale: "compact" });
assert(compactTheme?.fontSize === "15px", "buildThemeStyle compact scale sets 15px root size");
const comfortableTheme = buildThemeStyle({ ...DEFAULT_DESIGN_TOKENS, fontScale: "comfortable" });
assert(comfortableTheme?.fontSize === "17px", "buildThemeStyle comfortable scale sets 17px root size");
assert(
  Boolean((comfortableTheme as Record<string, string> | undefined)?.["--brand-brick-active"]) &&
    Boolean((comfortableTheme as Record<string, string> | undefined)?.["--sidebar-active-bg"]),
  "buildThemeStyle outputs derived hover and sidebar tokens"
);

assert(
  DEFAULT_FOOTER_COLUMNS[0]?.links.length === 4 &&
    DEFAULT_FOOTER_COLUMNS[0].links.map((l) => l.label).join("|") ===
      "About Academy|Programs|Faculty|FAQs",
  "Refined DEFAULT_FOOTER_COLUMNS defines exact 4 navigation links"
);

const upgradedFooter = hydrateCmsContent({
  ...hydrated,
  site: {
    ...hydrated.site,
    footerColumns: LEGACY_DEFAULT_FOOTER_COLUMNS,
    copyrightText: LEGACY_COPYRIGHT_TEXT,
  },
});
assert(
  upgradedFooter.site.footerColumns?.[0]?.title === "Navigation" &&
    upgradedFooter.site.copyrightText === DEFAULT_COPYRIGHT_TEXT,
  "hydrateCmsContent auto-upgrades unmodified legacy footer columns and copyright"
);

const upgradedV2Footer = hydrateCmsContent({
  ...hydrated,
  site: {
    ...hydrated.site,
    footerColumns: LEGACY_V2_FOOTER_COLUMNS,
  },
});
assert(
  upgradedV2Footer.site.footerColumns?.[0]?.links.length === 4 &&
    upgradedV2Footer.site.footerColumns[0].links[0]?.label === "About Academy",
  "hydrateCmsContent auto-upgrades prior 5-link footer preset to 4 concise links"
);

const invalidFooterCta = structuredClone(hydrated);
invalidFooterCta.site.footerCtaHref = "javascript:alert(1)";
assert(!validateCmsContent(invalidFooterCta), "validateCmsContent rejects unsafe footerCtaHref");

assert(
  contrastRatioHex("#F5F1E8", "#A9573B") >= 4.5 && contrastRatioHex("#321B12", "#DCCDBB") >= 4.5,
  "Footer palette Warm Ivory on Terracotta and Deep Espresso on Soft Beige pass WCAG 4.5:1"
);

assert(
  hydrated.site.footer?.design?.bgColor === "#A9573B" &&
    hydrated.site.footer?.wordmarkFontWeight === 900 &&
    hydrated.site.footer?.badgeIcon === "GraduationCap",
  "hydrateCmsContent backfills full FooterConfig and Terracotta design palette onto legacy payloads"
);

const invalidEnabledSocial = structuredClone(hydrated);
invalidEnabledSocial.site.socialLinks = [
  { platform: "LinkedIn", url: "not-a-valid-url", label: "Connect", enabled: true },
];
const socialErrs = validateFooterSiteSettings(invalidEnabledSocial.site);
assert(
  socialErrs.length > 0 && !validateCmsContent(invalidEnabledSocial),
  "validateFooterSiteSettings rejects enabled social platform with invalid URL"
);

const invalidFooterHex = structuredClone(hydrated);
invalidFooterHex.site.footer!.design!.bgColor = "blue";
assert(!validateCmsContent(invalidFooterHex), "validateCmsContent rejects invalid footer design hex color");

const validCustomFooter = structuredClone(hydrated);
validCustomFooter.site.footer!.illustrationUrl = "/api/media/123e4567-e89b-12d3-a456-426614174000";
validCustomFooter.site.footer!.copyrightAutoYear = true;
validCustomFooter.site.footer!.footerHomeVisible = true;
validCustomFooter.site.footer!.footerPublicPagesVisible = false;
validCustomFooter.site.footer!.wordmarkFontFamily = "besley";
validCustomFooter.site.footer!.wordmarkDesktopSizePx = 104;
validCustomFooter.site.footerColumns![0].links[0].enabled = false;
assert(validateCmsContent(validCustomFooter), "validateCmsContent accepts uploaded footer illustration, typography, and split visibility toggles");

const legacyHiddenMigrated = hydrateCmsContent({
  site: {
    siteName: "ArousH Academy",
    tagline: "Tag",
    address: "Addr",
    phone: "123",
    email: "a@b.com",
    footerVisible: false,
    socialLinks: [],
    featureFlags: { showPricing: false, showSampleReviews: false },
    navGroups: [],
  },
});
assert(
  legacyHiddenMigrated.site.footer?.footerHomeVisible === false &&
    legacyHiddenMigrated.site.footer?.footerPublicPagesVisible === false,
  "hydrateCmsContent preserves legacy footerVisible=false across both independent toggles"
);

const invalidWordmarkSize = structuredClone(hydrated);
invalidWordmarkSize.site.footer!.wordmarkMobileSizePx = 999;
assert(!validateCmsContent(invalidWordmarkSize), "validateCmsContent rejects out-of-range wordmarkMobileSizePx");

assert(
  normalizeRoutePathname("/") === "/" &&
    normalizeRoutePathname("//") === "/" &&
    normalizeRoutePathname("/?utm=1#about") === "/" &&
    normalizeRoutePathname("/faq/") === "/faq" &&
    normalizeRoutePathname("/programs/class-10/") === "/programs/class-10",
  "normalizeRoutePathname normalizes trailing slashes, duplicate slashes, and queries"
);

assert(
  classifyFooterRoute("/") === "homepage" &&
    classifyFooterRoute("//") === "homepage" &&
    classifyFooterRoute("/?utm=1#about") === "homepage" &&
    classifyFooterRoute("/about") === "other" &&
    classifyFooterRoute("/about-academy") === "other" &&
    classifyFooterRoute("/faq/") === "other" &&
    classifyFooterRoute("/privacy") === "other" &&
    classifyFooterRoute("/terms") === "other" &&
    classifyFooterRoute("/cms") === "other" &&
    classifyFooterRoute("/cms/settings/") === "other" &&
    classifyFooterRoute("/dashboard") === "other" &&
    classifyFooterRoute("/dashboard/fees") === "other" &&
    classifyFooterRoute("/developer") === "other" &&
    classifyFooterRoute("/cms-about") === "other" &&
    classifyFooterRoute("/programs/icse/class-10") === "other" &&
    classifyFooterRoute("/future-route/nested") === "other",
  "classifyFooterRoute treats homepage / as sole exception and every other route globally as other"
);

const visA = structuredClone(hydrated.site);
visA.footer!.footerHomeVisible = true;
visA.footer!.footerPublicPagesVisible = false;
assert(
  shouldRenderFooterForPath(visA, "/") === true &&
    shouldRenderFooterForPath(visA, "/about") === false &&
    shouldRenderFooterForPath(visA, "/programs/icse") === false &&
    shouldRenderFooterForPath(visA, "/cms-about") === false &&
    shouldRenderFooterForPath(visA, "/faq") === false &&
    shouldRenderFooterForPath(visA, "/privacy") === false &&
    shouldRenderFooterForPath(visA, "/terms") === false &&
    shouldRenderFooterForPath(visA, "/cms") === false &&
    shouldRenderFooterForPath(visA, "/dashboard") === false &&
    shouldRenderFooterForPath(visA, "/cms", { forceShow: true }) === true,
  "Visibility matrix A (Home ON, Other OFF) renders only on / and hides every other route including /dashboard and /cms"
);

const visB = structuredClone(hydrated.site);
visB.footer!.footerHomeVisible = false;
visB.footer!.footerPublicPagesVisible = true;
assert(
  shouldRenderFooterForPath(visB, "/") === false &&
    shouldRenderFooterForPath(visB, "/about") === true &&
    shouldRenderFooterForPath(visB, "/programs/icse") === true &&
    shouldRenderFooterForPath(visB, "/cms-about") === true &&
    shouldRenderFooterForPath(visB, "/faq/") === true &&
    shouldRenderFooterForPath(visB, "/privacy") === true &&
    shouldRenderFooterForPath(visB, "/terms") === true &&
    shouldRenderFooterForPath(visB, "/cms") === true &&
    shouldRenderFooterForPath(visB, "/dashboard") === true &&
    shouldRenderFooterForPath(visB, "/", { forceShow: true }) === true,
  "Visibility matrix B (Home OFF, Other ON) hides only / while showing on every other route"
);

const visOff = structuredClone(hydrated.site);
visOff.footer!.footerHomeVisible = false;
visOff.footer!.footerPublicPagesVisible = false;
assert(
  shouldRenderFooterForPath(visOff, "/") === false &&
    shouldRenderFooterForPath(visOff, "/about") === false &&
    shouldRenderFooterForPath(visOff, "/faq") === false &&
    shouldRenderFooterForPath(visOff, "/privacy") === false &&
    shouldRenderFooterForPath(visOff, "/terms") === false &&
    shouldRenderFooterForPath(visOff, "/programs/icse") === false &&
    shouldRenderFooterForPath(visOff, "/cms") === false &&
    shouldRenderFooterForPath(visOff, "/dashboard") === false &&
    shouldRenderFooterForPath(visOff, "/", { forceShow: true }) === true,
  "Visibility matrix D (Both OFF) hides footer on / and every other route including /cms and /dashboard while forceShow preview remains available"
);

const cmsDirFiles = [
  "src/components/cms/CmsWorkspace.tsx",
  "src/components/cms/CmsPrimitives.tsx",
  "src/components/cms/sections/CmsDashboardTab.tsx",
  "src/components/cms/sections/CmsHomepageTab.tsx",
  "src/components/cms/sections/CmsHomepageOverview.tsx",
  "src/components/cms/sections/CmsProgramsSubjectsEditor.tsx",
  "src/components/cms/sections/CmsMethodologyFeaturesEditor.tsx",
  "src/components/cms/sections/CmsFacultyExperienceEditor.tsx",
  "src/components/cms/sections/CmsFaqEnquiryEditor.tsx",
  "src/components/cms/sections/CmsFooterManager.tsx",
  "src/components/cms/sections/CmsFooterDesignPanel.tsx",
  "src/components/cms/sections/CmsNavigationManager.tsx",
  "src/components/cms/sections/CmsPagesManager.tsx",
  "src/components/cms/sections/CmsEnquiriesTab.tsx",
  "src/components/cms/sections/CmsDesignTab.tsx",
  "src/components/cms/sections/CmsSeoSettingsTab.tsx",
  "src/components/cms/sections/CmsAccountTab.tsx",
  "src/components/landing/SectionHeading.tsx",
  "src/components/landing/Courses.tsx",
  "src/components/landing/WhatWeTeach.tsx",
  "src/components/landing/HowItWorks.tsx",
  "src/components/landing/Features.tsx",
  "src/components/landing/Faculty.tsx",
  "src/components/landing/FacultyPortrait.tsx",
  "src/components/landing/AcademyIntro.tsx",
  "src/components/landing/FaqPreview.tsx",
  "src/components/landing/EnquirySection.tsx",
  "src/components/common/Footer.tsx",
  "src/components/common/FooterIllustration.tsx",
  "src/components/common/PublicSiteFrame.tsx",
  "src/components/common/PreviewChromeSync.tsx",
  "src/components/common/DemoPageClientGate.tsx",
  "src/lib/cms/enquiryStatus.ts",
  "src/lib/cms/content.ts",
  "src/lib/cms/pagesStore.ts",
  "src/lib/cms/enquiriesStore.ts",
  "src/lib/cms/demoClient.ts",
  "src/lib/cms/themeVars.ts",
  "src/lib/cms/store.ts",
];

for (const rel of cmsDirFiles) {
  const txt = readFileSync(resolve(process.cwd(), rel), "utf8");
  assert(!txt.includes("\u2014") && !txt.includes("\u2013"), `${rel} contains zero em/en dashes`);
  assert(!/\p{Extended_Pictographic}/u.test(txt), `${rel} contains zero emojis`);
  const hasComment = /(^|\s)\/\*(?!\s*@)|\n\s*\/\//.test(txt);
  assert(!hasComment, `${rel} contains zero code comments`);
}
