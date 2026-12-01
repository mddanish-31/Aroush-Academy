import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { contrastRatioHex } from "../src/lib/cms/contrast";
import { hydrateCmsContent, initialCmsContent, validateCmsContent } from "../src/lib/cms/content";
import { DEFAULT_DESIGN_TOKENS } from "../src/lib/cms/defaults";
import {
  computeEnquiryCounts,
  enquiriesToCsv,
  normalizeEnquiryStatus,
  VALID_ENQUIRY_STATUSES,
} from "../src/lib/cms/enquiryStatus";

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
assert(Boolean(hydrated.landing.enquiryForm?.submitButtonLabel), "Hydrated CMS backfills enquiryForm");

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

const cmsDirFiles = [
  "src/components/cms/CmsWorkspace.tsx",
  "src/components/cms/CmsPrimitives.tsx",
  "src/components/cms/sections/CmsDashboardTab.tsx",
  "src/components/cms/sections/CmsWebsiteTab.tsx",
  "src/components/cms/sections/CmsHomepageManager.tsx",
  "src/components/cms/sections/CmsNavigationManager.tsx",
  "src/components/cms/sections/CmsPagesManager.tsx",
  "src/components/cms/sections/CmsAcademyTab.tsx",
  "src/components/cms/sections/CmsEnquiriesTab.tsx",
  "src/components/cms/sections/CmsDesignTab.tsx",
  "src/components/cms/sections/CmsSeoSettingsTab.tsx",
  "src/components/cms/sections/CmsAccountTab.tsx",
  "src/lib/cms/enquiryStatus.ts",
  "src/lib/cms/content.ts",
  "src/lib/cms/pagesStore.ts",
  "src/lib/cms/enquiriesStore.ts",
];

for (const rel of cmsDirFiles) {
  const txt = readFileSync(resolve(process.cwd(), rel), "utf8");
  assert(!txt.includes("\u2014") && !txt.includes("\u2013"), `${rel} contains zero em/en dashes`);
  assert(!/\p{Extended_Pictographic}/u.test(txt), `${rel} contains zero emojis`);
  const hasComment = /(^|\s)\/\*(?!\s*@)|\n\s*\/\//.test(txt);
  assert(!hasComment, `${rel} contains zero code comments`);
}
