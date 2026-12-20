import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CmsPageData, HeroContent, LandingContent, LegalDoc, SiteSettings } from "@/content/types";
import type { MediaCollection } from "@/content/media";
import { privacyDoc as baselinePrivacyDoc, termsDoc as baselineTermsDoc } from "@/content/legal";
import type { CmsContent } from "../content";
import { canonicalSort, sortPagesCanonical, writeFileAtomic } from "./snapshot";
import { CMS_SNAPSHOT_SCHEMA_VERSION } from "./types";

export const CMS_GENERATED_CONTENT_FILES = [
  "index.ts",
  "publishedSite.ts",
  "publishedHero.ts",
  "publishedLanding.ts",
  "publishedMedia.ts",
  "publishedLegal.ts",
] as const;

export type GeneratedContentFileName = (typeof CMS_GENERATED_CONTENT_FILES)[number];

export interface GeneratedSourceMetadata {
  generated: true;
  doNotEditManually: true;
  generatedBy: "aroush-cms-sync";
  schemaVersion: number;
  publishedVersion: number;
  exportedAt: string;
  contentChecksum: string;
  pagesChecksum: string;
  sourceChecksum: string;
}

function getCustomGeneratedContentDir(): string | null {
  const configured = process.env.CMS_CONTENT_GENERATED_DIR?.trim();
  return configured ? path.resolve(configured) : null;
}

function generatedFilePath(file: GeneratedContentFileName): string {
  const custom = getCustomGeneratedContentDir();
  switch (file) {
    case "index.ts":
      return custom
        ? path.join(custom, "index.ts")
        : path.join(process.cwd(), "src", "content", "generated", "index.ts");
    case "publishedSite.ts":
      return custom
        ? path.join(custom, "publishedSite.ts")
        : path.join(process.cwd(), "src", "content", "generated", "publishedSite.ts");
    case "publishedHero.ts":
      return custom
        ? path.join(custom, "publishedHero.ts")
        : path.join(process.cwd(), "src", "content", "generated", "publishedHero.ts");
    case "publishedLanding.ts":
      return custom
        ? path.join(custom, "publishedLanding.ts")
        : path.join(process.cwd(), "src", "content", "generated", "publishedLanding.ts");
    case "publishedMedia.ts":
      return custom
        ? path.join(custom, "publishedMedia.ts")
        : path.join(process.cwd(), "src", "content", "generated", "publishedMedia.ts");
    case "publishedLegal.ts":
      return custom
        ? path.join(custom, "publishedLegal.ts")
        : path.join(process.cwd(), "src", "content", "generated", "publishedLegal.ts");
  }
}

function formatJsonLiteral(value: unknown): string {
  return JSON.stringify(canonicalSort(value), null, 2)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function normalizeTextForHash(value: string): string {
  return value.replace(/\r\n/g, "\n");
}

function pageToLegalDoc(page: CmsPageData | undefined, fallback: LegalDoc): LegalDoc {
  if (!page) return fallback;
  return {
    slug: page.slug,
    title: page.title,
    lastUpdated: page.lastUpdatedLabel || fallback.lastUpdated,
    summary: page.summary,
    sections: page.sections,
  };
}

export function buildGeneratedContentSources(input: {
  content: CmsContent;
  pages: CmsPageData[];
  publishedVersion: number;
  exportedAt: string;
  contentChecksum: string;
  pagesChecksum: string;
}): {
  files: Record<GeneratedContentFileName, string>;
  metadata: GeneratedSourceMetadata;
} {
  const publishedPages = sortPagesCanonical(
    input.pages.filter((page) => page && page.status === "published")
  );
  const privacyPage = publishedPages.find((p) => p.slug === "privacy");
  const termsPage = publishedPages.find((p) => p.slug === "terms");
  const publishedPrivacyDoc = pageToLegalDoc(privacyPage, baselinePrivacyDoc);
  const publishedTermsDoc = pageToLegalDoc(termsPage, baselineTermsDoc);

  const metaBase = {
    generated: true as const,
    doNotEditManually: true as const,
    generatedBy: "aroush-cms-sync" as const,
    schemaVersion: CMS_SNAPSHOT_SCHEMA_VERSION,
    publishedVersion: input.publishedVersion,
    exportedAt: input.exportedAt,
    contentChecksum: input.contentChecksum,
    pagesChecksum: input.pagesChecksum,
  };

  const publishedSiteSource = [
    `import type { SiteSettings } from "../types";`,
    ``,
    `export const publishedSiteSettings: SiteSettings = ${formatJsonLiteral(input.content.site satisfies SiteSettings)};`,
    ``,
  ].join("\n");

  const publishedHeroSource = [
    `import type { HeroContent } from "../types";`,
    ``,
    `export const publishedHeroContent: HeroContent = ${formatJsonLiteral(input.content.hero satisfies HeroContent)};`,
    ``,
  ].join("\n");

  const publishedLandingSource = [
    `import type { LandingContent } from "../types";`,
    ``,
    `export const publishedLandingContent: LandingContent = ${formatJsonLiteral(input.content.landing satisfies LandingContent)};`,
    ``,
  ].join("\n");

  const publishedMediaSource = [
    `import type { MediaCollection } from "../media";`,
    ``,
    `export const publishedMedia: MediaCollection = ${formatJsonLiteral(input.content.media satisfies MediaCollection)};`,
    ``,
  ].join("\n");

  const publishedLegalSource = [
    `import type { CmsPageData, LegalDoc } from "../types";`,
    ``,
    `export const publishedPrivacyDoc: LegalDoc = ${formatJsonLiteral(publishedPrivacyDoc)};`,
    ``,
    `export const publishedTermsDoc: LegalDoc = ${formatJsonLiteral(publishedTermsDoc)};`,
    ``,
    `export const publishedPages: CmsPageData[] = ${formatJsonLiteral(publishedPages)};`,
    ``,
  ].join("\n");

  const moduleHashPayload = {
    "publishedHero.ts": normalizeTextForHash(publishedHeroSource),
    "publishedLanding.ts": normalizeTextForHash(publishedLandingSource),
    "publishedLegal.ts": normalizeTextForHash(publishedLegalSource),
    "publishedMedia.ts": normalizeTextForHash(publishedMediaSource),
    "publishedSite.ts": normalizeTextForHash(publishedSiteSource),
  };
  const sourceChecksum = createHash("sha256")
    .update(JSON.stringify(moduleHashPayload))
    .digest("hex");

  const metadata: GeneratedSourceMetadata = {
    ...metaBase,
    sourceChecksum,
  };

  const indexSource = [
    `import { publishedHeroContent } from "./publishedHero";`,
    `import { publishedLandingContent } from "./publishedLanding";`,
    `import { publishedPages, publishedPrivacyDoc, publishedTermsDoc } from "./publishedLegal";`,
    `import { publishedMedia } from "./publishedMedia";`,
    `import { publishedSiteSettings } from "./publishedSite";`,
    ``,
    `export const CMS_GENERATED_SOURCE = ${formatJsonLiteral(metadata)} as const;`,
    ``,
    `export {`,
    `  publishedHeroContent,`,
    `  publishedLandingContent,`,
    `  publishedMedia,`,
    `  publishedPages,`,
    `  publishedPrivacyDoc,`,
    `  publishedSiteSettings,`,
    `  publishedTermsDoc,`,
    `};`,
    ``,
  ].join("\n");

  return {
    metadata,
    files: {
      "index.ts": indexSource,
      "publishedSite.ts": publishedSiteSource,
      "publishedHero.ts": publishedHeroSource,
      "publishedLanding.ts": publishedLandingSource,
      "publishedMedia.ts": publishedMediaSource,
      "publishedLegal.ts": publishedLegalSource,
    },
  };
}

export function writeGeneratedContentFiles(input: {
  content: CmsContent;
  pages: CmsPageData[];
  publishedVersion: number;
  exportedAt: string;
  contentChecksum: string;
  pagesChecksum: string;
}): GeneratedSourceMetadata {
  if (process.env.NODE_ENV !== "production" && process.env.CMS_SIMULATE_SOURCE_EXPORT_FAILURE === "1") {
    throw new Error("Simulated source content generation failure.");
  }
  const built = buildGeneratedContentSources(input);
  for (const filename of CMS_GENERATED_CONTENT_FILES) {
    writeFileAtomic(generatedFilePath(filename), built.files[filename]);
  }
  return built.metadata;
}

export function readGeneratedSourceMetadata(): GeneratedSourceMetadata | null {
  const idxPath = generatedFilePath("index.ts");
  if (!existsSync(idxPath)) return null;
  try {
    const raw = readFileSync(idxPath, "utf8");
    const marker = "export const CMS_GENERATED_SOURCE = ";
    const startIdx = raw.indexOf(marker);
    if (startIdx < 0) return null;
    const jsonStart = startIdx + marker.length;
    const endIdx = raw.indexOf(" as const;", jsonStart);
    if (endIdx < 0) return null;
    const parsed = JSON.parse(raw.slice(jsonStart, endIdx)) as Partial<GeneratedSourceMetadata>;
    if (
      parsed.generated !== true ||
      parsed.generatedBy !== "aroush-cms-sync" ||
      !Number.isInteger(parsed.publishedVersion) ||
      typeof parsed.contentChecksum !== "string" ||
      typeof parsed.pagesChecksum !== "string" ||
      typeof parsed.sourceChecksum !== "string"
    ) {
      return null;
    }
    return parsed as GeneratedSourceMetadata;
  } catch {
    return null;
  }
}

export function verifyGeneratedContentIntegrity(expected?: {
  publishedVersion: number;
  contentChecksum: string;
  pagesChecksum: string;
}): {
  ok: boolean;
  issues: string[];
  metadata: GeneratedSourceMetadata | null;
} {
  const issues: string[] = [];
  for (const filename of CMS_GENERATED_CONTENT_FILES) {
    if (!existsSync(generatedFilePath(filename))) {
      issues.push(`Generated source file is missing: src/content/generated/${filename}.`);
    }
  }
  const metadata = readGeneratedSourceMetadata();
  if (!metadata) {
    issues.push("Generated source metadata in src/content/generated/index.ts is missing or invalid.");
    return { ok: false, issues, metadata: null };
  }
  if (issues.length > 0) {
    return { ok: false, issues, metadata };
  }

  try {
    const actualHashPayload = {
      "publishedHero.ts": normalizeTextForHash(readFileSync(generatedFilePath("publishedHero.ts"), "utf8")),
      "publishedLanding.ts": normalizeTextForHash(readFileSync(generatedFilePath("publishedLanding.ts"), "utf8")),
      "publishedLegal.ts": normalizeTextForHash(readFileSync(generatedFilePath("publishedLegal.ts"), "utf8")),
      "publishedMedia.ts": normalizeTextForHash(readFileSync(generatedFilePath("publishedMedia.ts"), "utf8")),
      "publishedSite.ts": normalizeTextForHash(readFileSync(generatedFilePath("publishedSite.ts"), "utf8")),
    };
    const actualSourceChecksum = createHash("sha256")
      .update(JSON.stringify(actualHashPayload))
      .digest("hex");
    if (actualSourceChecksum !== metadata.sourceChecksum) {
      issues.push("Generated source files under src/content/generated/ do not match their metadata checksum.");
    }
  } catch {
    issues.push("Could not verify generated source file hashes.");
  }

  if (expected) {
    if (metadata.publishedVersion !== expected.publishedVersion) {
      issues.push(
        `Generated source version v${metadata.publishedVersion} does not match expected v${expected.publishedVersion}.`
      );
    }
    if (metadata.contentChecksum !== expected.contentChecksum) {
      issues.push("Generated source contentChecksum does not match published snapshot.");
    }
    if (metadata.pagesChecksum !== expected.pagesChecksum) {
      issues.push("Generated source pagesChecksum does not match published snapshot.");
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    metadata,
  };
}
