"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Globe,
  GraduationCap,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { openCookiePreferences } from "./CookieConsent";
import { FooterIllustration } from "./FooterIllustration";
import { MotionToggle } from "@/lib/motion/MotionProvider";
import type { MediaCollection } from "@/content/media";
import { siteSettings } from "@/content";
import type { FooterBadgeIcon, SiteSettings, SocialLink } from "@/content/types";
import {
  isValidExternalHttpUrl,
  shouldRenderFooterForPath,
  validImageSource,
  validRasterDataImage,
} from "@/lib/cms/content";
import {
  DEFAULT_COPYRIGHT_TEXT,
  DEFAULT_FOOTER_ADMISSIONS_HEADING,
  DEFAULT_FOOTER_ADMISSIONS_TEXT,
  DEFAULT_FOOTER_BADGE_TEXT,
  DEFAULT_FOOTER_COLUMNS,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_FOOTER_CTA_HREF,
  DEFAULT_FOOTER_CTA_LABEL,
  DEFAULT_FOOTER_DESIGN,
} from "@/lib/cms/defaults";

const BADGE_ICONS: Record<FooterBadgeIcon, React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>> = {
  GraduationCap,
  Award,
  BookOpen,
  ShieldCheck,
  Sparkles,
};

export function SocialGlyph({
  platform,
  size = 18,
}: {
  platform: string;
  size?: number;
}) {
  const key = platform.trim().toLowerCase();
  if (key.includes("linkedin")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.36 8.22 13.42 9.21 12.96 9.93V8.5H9.59C9.64 9.48 9.59 19.5 9.59 19.5H12.96V13.36C12.96 13.02 12.99 12.69 13.09 12.45C13.36 11.78 13.97 11.09 15.01 11.09C16.35 11.09 17.07 12.11 17.07 13.6V19.5H20.44V13.02Z" />
      </svg>
    );
  }
  if (key.includes("instagram")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (key.includes("youtube")) {
    return (
      <svg
        width={size + 1}
        height={size + 1}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M21.58 7.19C21.35 6.33 20.67 5.65 19.81 5.42C18.25 5 12 5 12 5C12 5 5.75 5 4.19 5.42C3.33 5.65 2.65 6.33 2.42 7.19C2 8.75 2 12 2 12C2 12 2 15.25 2.42 16.81C2.65 17.67 3.33 18.35 4.19 18.58C5.75 19 12 19 12 19C12 19 18.25 19 19.81 18.58C20.67 18.35 21.35 17.67 21.58 16.81C22 15.25 22 12 22 12C22 12 22 8.75 21.58 7.19ZM10 15V9L15.2 12L10 15Z" />
      </svg>
    );
  }
  if (key.includes("whatsapp")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 11.5C21 16.47 16.97 20.5 12 20.5C10.42 20.5 8.93 20.09 7.64 19.37L3 20.5L4.18 16.05C3.43 14.71 3 13.16 3 11.5C3 6.53 7.03 2.5 12 2.5C16.97 2.5 21 6.53 21 11.5Z" />
        <path d="M9.3 8.8C9.5 8.5 9.8 8.5 10.1 8.6L10.9 9.5C11.1 9.8 11 10.2 10.8 10.5L10.4 10.9C10.9 11.9 11.9 12.8 12.9 13.4L13.3 13C13.6 12.8 14 12.7 14.3 12.9L15.2 13.7C15.4 14 15.3 14.4 15 14.7C14.3 15.3 13.1 15.5 12 15C10.4 14.2 9.1 12.8 8.4 11.2C8 10.2 8.4 9.2 9.3 8.8Z" />
      </svg>
    );
  }
  if (key.includes("facebook")) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M13.5 21V13.2H16.1L16.5 10.2H13.5V8.3C13.5 7.43 13.74 6.84 14.99 6.84H16.6V4.16C16.32 4.12 15.37 4.04 14.26 4.04C11.95 4.04 10.37 5.45 10.37 8.04V10.2H7.75V13.2H10.37V21H13.5Z" />
      </svg>
    );
  }
  return <Globe size={size} aria-hidden="true" />;
}

function resolveCopyrightLine(
  rawText: string | undefined,
  autoYear: boolean | undefined,
  explicitYear: string | undefined,
): string {
  const base = (rawText?.trim() || DEFAULT_COPYRIGHT_TEXT).replace(
    /^(?:\u00A9|\(c\))\s*/i,
    "",
  );
  const year = autoYear
    ? String(new Date().getFullYear())
    : explicitYear?.trim() || "";
  if (!year) return base;
  if (/^\d{4}\b/.test(base)) {
    return base.replace(/^\d{4}\b/, year);
  }
  return `${year} ${base}`;
}

export function Footer({
  settings = siteSettings,
  previewForceVisible = false,
  pathname,
}: {
  settings?: SiteSettings;
  media?: MediaCollection;
  previewForceVisible?: boolean;
  pathname?: string;
}) {
  const currentPathname = usePathname() || "/";
  const routePath = pathname ?? currentPathname;

  if (!shouldRenderFooterForPath(settings, routePath, { forceShow: previewForceVisible })) {
    return null;
  }

  const footerCfg = { ...DEFAULT_FOOTER_CONFIG, ...(settings.footer ?? {}) };
  const design = { ...DEFAULT_FOOTER_DESIGN, ...(footerCfg.design ?? {}) };

  const columns =
    settings.footerColumns && settings.footerColumns.length > 0
      ? settings.footerColumns
      : DEFAULT_FOOTER_COLUMNS;
  const navHeading = columns[0]?.title?.trim() || "Navigation";
  const navLinks = columns
    .flatMap((col) => col.links)
    .filter((ln) => ln.enabled !== false);

  const admissionsHeading =
    settings.footerAdmissionsHeading?.trim() ||
    DEFAULT_FOOTER_ADMISSIONS_HEADING;
  const admissionsText =
    settings.footerAdmissionsText?.trim() || DEFAULT_FOOTER_ADMISSIONS_TEXT;
  const ctaLabel = settings.footerCtaLabel?.trim() || DEFAULT_FOOTER_CTA_LABEL;
  const ctaHref = settings.footerCtaHref?.trim() || DEFAULT_FOOTER_CTA_HREF;
  const badgeText =
    settings.footerBadgeText?.trim() || DEFAULT_FOOTER_BADGE_TEXT;

  const showAdmHeading = footerCfg.admissionsHeadingVisible !== false;
  const showAdmText = footerCfg.admissionsTextVisible !== false;
  const showAdmCta = footerCfg.admissionsCtaVisible !== false;
  const showSocialBlock = footerCfg.socialVisible !== false;
  const showCopyright = footerCfg.copyrightVisible !== false;
  const showBadge = footerCfg.badgeVisible !== false;
  const showIllustration = footerCfg.illustrationVisible !== false;
  const showWordmark = footerCfg.wordmarkVisible !== false;

  const cleanCopyright = resolveCopyrightLine(
    settings.copyrightText,
    footerCfg.copyrightAutoYear,
    footerCfg.copyrightYear,
  );

  const whatsappDigits = (settings.whatsappNumber ?? "").replace(/\D/g, "");
  const configuredSocials = (settings.socialLinks ?? []).filter(
    (s) => s.enabled === true && isValidExternalHttpUrl(s.url),
  );
  const hasWhatsappEntry = configuredSocials.some((s) =>
    s.platform.trim().toLowerCase().includes("whatsapp"),
  );
  const resolvedSocials: SocialLink[] =
    whatsappDigits && !hasWhatsappEntry
      ? [
          ...configuredSocials,
          {
            platform: "WhatsApp",
            url: `https://wa.me/${whatsappDigits}`,
            label: `Message ${settings.siteName} on WhatsApp`,
            enabled: true,
          },
        ]
      : configuredSocials;

  const brandWordmark = (
    footerCfg.wordmarkText?.trim() ||
    settings.siteName ||
    "ArousH Academy"
  ).toUpperCase();

  const rawIllustrationUrl = footerCfg.illustrationUrl?.trim() ?? "";
  const customIllustrationUrl =
    rawIllustrationUrl &&
    (validImageSource(rawIllustrationUrl) ||
      validRasterDataImage(rawIllustrationUrl))
      ? rawIllustrationUrl
      : "";

  const illustrationWidth = footerCfg.illustrationWidthPx ?? 1200;
  const illustrationHeight = footerCfg.illustrationHeightPx ?? 0;
  const illustrationMargin =
    footerCfg.illustrationAlign === "left"
      ? "0 auto 0 0"
      : footerCfg.illustrationAlign === "right"
        ? "0 0 0 auto"
        : "0 auto";

  const BadgeIcon =
    BADGE_ICONS[footerCfg.badgeIcon ?? "GraduationCap"] ?? GraduationCap;

  const wordmarkMaxW = footerCfg.wordmarkMaxWidthPx ?? 1280;
  const wordmarkAlign = footerCfg.wordmarkAlign ?? "center";
  const wordmarkStageMargin =
    wordmarkAlign === "left"
      ? "0 auto 0 0"
      : wordmarkAlign === "right"
        ? "0 0 0 auto"
        : "0 auto";

  const footerCssVars = {
    "--footer-terracotta": design.bgColor,
    "--footer-illustration-bg": design.illustrationBgColor,
    "--footer-ivory": design.textColor,
    "--footer-ivory-muted": design.secondaryTextColor,
    "--footer-social-bg": design.socialBgColor,
    "--footer-social-fg": design.socialFgColor,
    "--footer-button-bg": design.buttonBgColor,
    "--footer-button-fg": design.buttonTextColor,
    "--footer-border-color": design.borderColor,
    "--footer-ill-scale": String(illustrationWidth / 1200),
    "--footer-wordmark-base-factor": String((footerCfg.wordmarkFontSizePx ?? 100) / 100),
    "--footer-wordmark-scale": String((footerCfg.wordmarkFontSizeScale ?? 100) / 100),
    "--footer-wordmark-weight": String(footerCfg.wordmarkFontWeight ?? 900),
    "--footer-wordmark-tracking": `${footerCfg.wordmarkLetterSpacingEm ?? -0.045}em`,
    "--footer-wordmark-desktop-max": `${(footerCfg.wordmarkDesktopSizePx ?? 102) / 16}rem`,
    "--footer-wordmark-tablet-max": `${(footerCfg.wordmarkTabletSizePx ?? 60) / 16}rem`,
    "--footer-wordmark-mobile-max": `${(footerCfg.wordmarkMobileSizePx ?? 30) / 16}rem`,
    "--footer-wordmark-align": wordmarkAlign,
  } as React.CSSProperties;

  return (
    <footer
      role="contentinfo"
      className="aroush-footer"
      data-footer-type={design.typography}
      data-footer-spacing={design.spacing}
      data-footer-align={design.alignment}
      data-wordmark-font={footerCfg.wordmarkFontFamily ?? "besley"}
      style={footerCssVars}
    >
      {showIllustration && (
        <div className="aroush-footer-art">
          {customIllustrationUrl ? (
            <div
              className="aroush-footer-custom-art-wrap"
              style={{
                maxWidth: `${illustrationWidth}px`,
                margin: illustrationMargin,
              }}
            >
              <Image
                src={customIllustrationUrl}
                alt={`${settings.siteName} academic emblem`}
                width={illustrationWidth}
                height={illustrationHeight > 0 ? illustrationHeight : 320}
                unoptimized
                className="aroush-footer-custom-art"
                style={{
                  width: "100%",
                  height:
                    illustrationHeight > 0 ? `${illustrationHeight}px` : "auto",
                  objectFit: illustrationHeight > 0 ? "contain" : undefined,
                }}
              />
            </div>
          ) : (
            <FooterIllustration
              bgColor={design.bgColor}
              illustrationBgColor={design.illustrationBgColor}
              illustrationHeight={illustrationHeight}
              illustrationMargin={illustrationMargin}
            />
          )}
        </div>
      )}

      <div className="aroush-footer-body">
        <div className="aroush-footer-inner">
          <div className="aroush-footer-cols">
            <nav
              className="aroush-footer-nav"
              aria-labelledby="aroush-footer-nav-heading"
            >
              <div className="aroush-footer-col-head">
                <h2
                  id="aroush-footer-nav-heading"
                  className="aroush-footer-heading"
                >
                  {navHeading}
                </h2>
                <span className="aroush-footer-underline" aria-hidden="true" />
              </div>
              <ul className="aroush-footer-nav-list">
                {navLinks.map((ln) => (
                  <li key={ln.id}>
                    <Link href={ln.href} className="aroush-footer-nav-link">
                      {ln.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="aroush-footer-center">
              {showAdmHeading && (
                <div className="aroush-footer-col-head">
                  <h2 className="aroush-footer-heading">{admissionsHeading}</h2>
                  <span
                    className="aroush-footer-underline"
                    aria-hidden="true"
                  />
                </div>
              )}
              {showAdmText && (
                <p className="aroush-footer-supporting">{admissionsText}</p>
              )}
              {showAdmCta && (
                <Link href={ctaHref} className="aroush-footer-cta">
                  {ctaLabel}
                </Link>
              )}
            </div>

            <div className="aroush-footer-right">
              <div className="aroush-footer-col-head">
                <h2 className="aroush-footer-heading">
                  {footerCfg.socialHeading?.trim() || "Connect"}
                </h2>
                <span className="aroush-footer-underline" aria-hidden="true" />
              </div>
              {showSocialBlock && resolvedSocials.length > 0 && (
                <ul
                  role="list"
                  className="aroush-footer-socials"
                  aria-label="Social media links"
                >
                  {resolvedSocials.map((s) => (
                    <li key={`${s.platform}-${s.url}`}>
                      <a
                        href={s.url.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={
                          s.label?.trim() ||
                          `Visit ${settings.siteName} on ${s.platform}`
                        }
                        className="aroush-footer-social-btn"
                      >
                        <SocialGlyph platform={s.platform} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              {showCopyright && (
                <p className="aroush-footer-copyright">
                  &copy; {cleanCopyright}
                </p>
              )}

              {showBadge && (
                <div className="aroush-footer-badge">
                  <BadgeIcon size={16} aria-hidden={true} />
                  <span>{badgeText}</span>
                </div>
              )}
            </div>
          </div>

          <div className="aroush-footer-meta">
            <div className="aroush-footer-meta-links">
              <a
                href={`tel:${settings.phone.replace(/\s+/g, "")}`}
                className="aroush-footer-meta-link"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <Phone size={13} aria-hidden="true" />
                <span>{settings.phone}</span>
              </a>
              <a
                href={`mailto:${settings.email}`}
                className="aroush-footer-meta-link"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <Mail size={13} aria-hidden="true" />
                <span>{settings.email}</span>
              </a>
              <Link href="/privacy" className="aroush-footer-meta-link">
                Privacy Policy
              </Link>
              <Link href="/terms" className="aroush-footer-meta-link">
                Terms of Use and Conditions
              </Link>
              <button
                type="button"
                onClick={() => openCookiePreferences()}
                className="aroush-footer-meta-link"
                style={{ background: "none", border: "none", padding: 0 }}
              >
                Cookie Settings
              </button>
            </div>

            <MotionToggle className="aroush-footer-motion" />
          </div>

          {showWordmark && (
            <div
              className="aroush-footer-brand-stage"
              style={{
                maxWidth: wordmarkMaxW > 0 ? `${wordmarkMaxW}px` : undefined,
                marginInline: wordmarkStageMargin,
              }}
            >
              <p className="aroush-footer-wordmark">{brandWordmark}</p>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
