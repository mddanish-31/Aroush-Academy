import { initialCmsContent } from "../src/lib/cms/content";
import {
  ALWAYS_DISALLOWED_PATHS,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildOrganizationAndWebsiteJsonLd,
  buildPublicPageMetadata,
  isPrivateRoutePath,
  isSiteIndexingEnabled,
  mergeDisallowedPaths,
  resolveAbsoluteSeoUrl,
  resolveCanonicalBaseUrl,
  resolvePublicRobots,
  serializeJsonLd,
  stripTrailingBrandSuffix,
} from "../src/lib/seo";

function assert(cond: boolean, message: string) {
  if (!cond) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`PASS: ${message}`);
}

assert(isSiteIndexingEnabled({}) === false, "Indexing is disabled by default when SITE_INDEXING_ENABLED is unset");
assert(isSiteIndexingEnabled({ SITE_INDEXING_ENABLED: "false" }) === false, "Indexing is disabled when SITE_INDEXING_ENABLED=false");
assert(isSiteIndexingEnabled({ SITE_INDEXING_ENABLED: "true" }) === true, "Indexing is enabled only when SITE_INDEXING_ENABLED=true on non-preview env");
assert(
  isSiteIndexingEnabled({ SITE_INDEXING_ENABLED: "true", VERCEL_ENV: "preview" }) === false,
  "Vercel preview deployments always remain non-indexable even if SITE_INDEXING_ENABLED=true"
);
assert(
  isSiteIndexingEnabled({ SITE_INDEXING_ENABLED: "true", CONTEXT: "deploy-preview" }) === false,
  "Deploy preview contexts always remain non-indexable"
);
assert(
  isSiteIndexingEnabled({ SITE_INDEXING_ENABLED: "true", CF_PAGES_BRANCH: "feature/test" }) === false,
  "Non-main Cloudflare Pages preview branches always remain non-indexable"
);

for (const priv of ["/dashboard", "/dashboard/fees", "/cms", "/developer", "/developer/preview", "/login", "/register", "/activate", "/verify/id", "/api/cms"]) {
  assert(isPrivateRoutePath(priv) === true, `Private route detected: ${priv}`);
}
for (const pub of ["/", "/faq", "/privacy", "/terms", "/admissions-guide"]) {
  assert(isPrivateRoutePath(pub) === false, `Public route not classified as private: ${pub}`);
}

const mergedDisallow = mergeDisallowedPaths(["/custom-private", "/"]);
for (const required of ALWAYS_DISALLOWED_PATHS) {
  assert(mergedDisallow.includes(required), `robots disallow always includes ${required}`);
}
assert(!mergedDisallow.includes("/"), "mergeDisallowedPaths never blocks root / so crawlers can read noindex");
assert(mergedDisallow.includes("/custom-private"), "mergeDisallowedPaths preserves CMS custom disallow paths");

assert(
  stripTrailingBrandSuffix("Frequently Asked Questions - ArousH Academy", "ArousH Academy") === "Frequently Asked Questions",
  "stripTrailingBrandSuffix prevents duplicated brand name in title template"
);
assert(
  stripTrailingBrandSuffix("Privacy Policy | ArousH Academy", "ArousH Academy") === "Privacy Policy",
  "stripTrailingBrandSuffix strips pipe-separated brand suffix"
);

assert(
  resolveCanonicalBaseUrl("https://aroushacademy.in/") === "https://aroushacademy.in",
  "resolveCanonicalBaseUrl normalizes trailing slash"
);
assert(
  resolveAbsoluteSeoUrl("/api/media/abc", "https://aroushacademy.in") === "https://aroushacademy.in/api/media/abc",
  "resolveAbsoluteSeoUrl resolves uploaded CMS media paths against canonical domain"
);

const prevIndexing = process.env.SITE_INDEXING_ENABLED;
delete process.env.SITE_INDEXING_ENABLED;
assert(
  JSON.stringify(resolvePublicRobots(true, false)) === JSON.stringify({ index: false, follow: false }),
  "Pre-launch default emits noindex, nofollow on public pages"
);
process.env.SITE_INDEXING_ENABLED = "true";
assert(
  JSON.stringify(resolvePublicRobots(true, false)) === JSON.stringify({ index: true, follow: true }),
  "Launch mode emits index, follow on indexable public pages"
);
assert(
  JSON.stringify(resolvePublicRobots(false, false)) === JSON.stringify({ index: false, follow: false }),
  "CMS robotsAllowIndexing=false overrides SITE_INDEXING_ENABLED=true"
);
assert(
  JSON.stringify(resolvePublicRobots(true, true)) === JSON.stringify({ index: false, follow: false }),
  "Page-level noIndex=true keeps page non-indexable even when site indexing is enabled"
);
if (prevIndexing === undefined) delete process.env.SITE_INDEXING_ENABLED;
else process.env.SITE_INDEXING_ENABLED = prevIndexing;

const cms = structuredClone(initialCmsContent);
cms.site.seo!.defaultTitle = "ArousH Academy - Park Circus";
cms.site.seo!.defaultDescription = "Structured classroom coaching for Class V to XII in Park Circus, Kolkata.";
cms.site.seo!.canonicalBaseUrl = "https://aroushacademy.in";
cms.site.seo!.ogImageUrl = "/api/media/123e4567-e89b-12d3-a456-426614174000";

const homeMeta = buildPublicPageMetadata({ cms, pathname: "/", isHome: true });
assert(
  typeof homeMeta.title === "object" && homeMeta.title !== null && "absolute" in homeMeta.title && homeMeta.title.absolute === "ArousH Academy - Park Circus",
  "Homepage metadata uses CMS default title without template duplication"
);
assert(homeMeta.alternates?.canonical === "/", "Homepage canonical is /");
assert(
  Array.isArray(homeMeta.openGraph?.images) &&
    typeof homeMeta.openGraph.images[0] === "object" &&
    "url" in homeMeta.openGraph.images[0] &&
    homeMeta.openGraph.images[0].url === "https://aroushacademy.in/api/media/123e4567-e89b-12d3-a456-426614174000",
  "CMS OG image resolves to absolute URL on canonical domain"
);

const faqMeta = buildPublicPageMetadata({
  cms,
  pathname: "/faq",
  title: "Frequently Asked Questions - ArousH Academy",
  description: "FAQ description",
});
assert(faqMeta.title === "Frequently Asked Questions", "Subpage title avoids brand duplication");
assert(faqMeta.openGraph?.title === "Frequently Asked Questions | ArousH Academy", "Subpage OG title applies template once");

const graph = buildOrganizationAndWebsiteJsonLd(cms, "https://aroushacademy.in");
const org = graph["@graph"][0] as Record<string, unknown>;
const site = graph["@graph"][1] as Record<string, unknown>;
assert(org["@type"] === "EducationalOrganization", "JSON-LD graph includes EducationalOrganization");
assert(site["@type"] === "WebSite", "JSON-LD graph includes WebSite");
assert(!("sameAs" in org), "Default root placeholder social links are excluded from Organization sameAs");
assert(!("aggregateRating" in org) && !("review" in org), "Organization JSON-LD contains zero fabricated ratings or reviews");

const breadcrumb = buildBreadcrumbJsonLd(
  [
    { name: "Home", path: "/" },
    { name: "Frequently Asked Questions", path: "/faq" },
  ],
  "https://aroushacademy.in"
);
assert(breadcrumb["@type"] === "BreadcrumbList" && breadcrumb.itemListElement.length === 2, "BreadcrumbList JSON-LD valid");

const faqSchema = buildFaqJsonLd([{ question: "Q1?", answer: "A1." }]);
assert(faqSchema["@type"] === "FAQPage" && faqSchema.mainEntity.length === 1, "FAQPage JSON-LD valid");
assert(!serializeJsonLd({ x: "</script>" }).includes("<"), "serializeJsonLd safely escapes < to prevent script breakout");

console.log("All SEO verification checks passed!");
