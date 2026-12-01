"use client";

import React, { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { Phone, Mail, MapPin, Clock, ExternalLink } from "lucide-react";
import { openCookiePreferences } from "./CookieConsent";
import { MotionToggle } from "@/lib/motion/MotionProvider";
import { siteSettings } from "@/content/site";
import { MEDIA } from "@/content/media";
import type { MediaCollection } from "@/content/media";
import type { SiteSettings } from "@/content/types";
import {
  DEFAULT_COPYRIGHT_TEXT,
  DEFAULT_FOOTER_COLUMNS,
  DEFAULT_FOOTER_DESCRIPTION,
} from "@/lib/cms/defaults";

export function Footer({
  settings = siteSettings,
  media = MEDIA,
}: {
  settings?: SiteSettings;
  media?: MediaCollection;
}) {
  const photoCredits = useMemo(() => {
    const list: string[] = [];
    media.heroGallery.forEach((m) => m.credit && list.push(m.credit));
    media.campus.forEach((m) => m.credit && list.push(m.credit));
    Object.values(media.courses).forEach((m) => m.credit && list.push(m.credit));
    if (media.og.credit) list.push(media.og.credit);
    return Array.from(new Set(list)).sort().join(", ");
  }, [media]);

  const columns =
    settings.footerColumns && settings.footerColumns.length > 0
      ? settings.footerColumns
      : DEFAULT_FOOTER_COLUMNS;
  const footerDesc = settings.footerDescription || DEFAULT_FOOTER_DESCRIPTION;
  const copyrightText = settings.copyrightText || DEFAULT_COPYRIGHT_TEXT;
  const activeSocials = (settings.socialLinks ?? []).filter(
    (s) => s.enabled === true && s.url.trim() !== "",
  );
  const showCredits = settings.showPhotoCredits !== false && photoCredits.length > 0;

  return (
    <footer
      role="contentinfo"
      style={{
        backgroundColor: "var(--brand-limestone-light)",
        borderTop: "1px solid var(--color-border)",
        color: "var(--brand-ink)",
      }}
    >
      <div
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "clamp(48px, 6vw, 72px) 24px 32px",
        }}
      >
        <div
          className="footer-editorial-grid"
          style={{
            paddingBottom: "40px",
            borderBottom: "1px solid var(--color-border)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              {settings.logoUrl ? (
                <Image
                  src={settings.logoUrl}
                  alt={settings.siteName}
                  width={38}
                  height={38}
                  unoptimized
                  style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "var(--radius-md)",
                    objectFit: "contain",
                    backgroundColor: "var(--color-surface)",
                    border: "1px solid var(--color-border)",
                  }}
                />
              ) : (
                <span
                  aria-hidden="true"
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "4px",
                    backgroundColor: "var(--brand-brick)",
                    color: "#FDFBF7",
                    fontFamily: "var(--font-display)",
                    fontSize: "20px",
                    fontWeight: 700,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {settings.logoMark || "A"}
                </span>
              )}
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "19px",
                    fontWeight: 700,
                    color: "var(--brand-ink)",
                    lineHeight: 1.2,
                  }}
                >
                  {settings.siteName}
                </div>
                {settings.headerSubtitle && (
                  <div
                    style={{
                      fontSize: "12px",
                      color: "var(--color-text-secondary)",
                      fontWeight: 500,
                    }}
                  >
                    {settings.headerSubtitle}
                  </div>
                )}
              </div>
            </div>

            <p
              style={{
                fontSize: "0.84375rem",
                lineHeight: 1.62,
                color: "var(--color-text-secondary)",
                margin: 0,
                maxWidth: "34ch",
              }}
            >
              {footerDesc}
            </p>

            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                fontSize: "0.8125rem",
                lineHeight: 1.5,
                color: "var(--color-text-secondary)",
                paddingTop: "4px",
              }}
            >
              <MapPin
                size={15}
                aria-hidden="true"
                style={{ color: "var(--brand-brick-dark)", flexShrink: 0, marginTop: "2px" }}
              />
              <div>
                <div>{settings.address}</div>
                {settings.googleMapsUrl && (
                  <a
                    href={settings.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: "var(--brand-brick-dark)",
                      fontWeight: 600,
                      textDecoration: "underline",
                      fontSize: "12.5px",
                      marginTop: "3px",
                      display: "inline-block",
                    }}
                  >
                    View on Google Maps
                  </a>
                )}
              </div>
            </div>
          </div>

          {columns.slice(0, 2).map((col) => (
            <div key={col.id}>
              <h3
                style={{
                  fontSize: "0.71875rem",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--brand-ink)",
                  margin: "0 0 14px 0",
                }}
              >
                {col.title}
              </h3>
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                {col.links.map((ln) => (
                  <li key={ln.id}>
                    <Link
                      href={ln.href}
                      className="nav-link"
                      style={{
                        fontSize: "0.84375rem",
                        color: "var(--color-text-secondary)",
                        textDecoration: "none",
                      }}
                    >
                      {ln.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div>
              <h3
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--brand-ink)",
                  margin: "0 0 12px 0",
                }}
              >
                Admissions Desk
              </h3>
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  fontSize: "13.5px",
                }}
              >
                <li>
                  <a
                    href={`tel:${settings.phone.replace(/\s+/g, "")}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      color: "var(--brand-ink)",
                      fontWeight: 600,
                      textDecoration: "none",
                    }}
                  >
                    <Phone size={14} aria-hidden="true" style={{ color: "var(--brand-brick-dark)" }} />
                    <span>{settings.phone}</span>
                  </a>
                </li>
                {settings.phoneSecondary && (
                  <li>
                    <a
                      href={`tel:${settings.phoneSecondary.replace(/\s+/g, "")}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        color: "var(--brand-ink)",
                        fontWeight: 600,
                        textDecoration: "none",
                      }}
                    >
                      <Phone size={14} aria-hidden="true" style={{ color: "var(--brand-brick-dark)" }} />
                      <span>{settings.phoneSecondary}</span>
                    </a>
                  </li>
                )}
                {settings.whatsappNumber && (
                  <li>
                    <a
                      href={`https://wa.me/${settings.whatsappNumber.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        color: "var(--brand-brick-dark)",
                        fontWeight: 600,
                        textDecoration: "none",
                      }}
                    >
                      <Phone size={14} aria-hidden="true" />
                      <span>WhatsApp: {settings.whatsappNumber}</span>
                    </a>
                  </li>
                )}
                <li>
                  <a
                    href={`mailto:${settings.email}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      color: "var(--brand-brick-dark)",
                      fontWeight: 600,
                      textDecoration: "underline",
                      textUnderlineOffset: "3px",
                    }}
                  >
                    <Mail size={14} aria-hidden="true" />
                    <span>Email Admissions</span>
                  </a>
                </li>
              </ul>

              {settings.openingHours?.enabled && settings.openingHours.items.length > 0 && (
                <div
                  style={{
                    marginTop: "14px",
                    paddingTop: "12px",
                    borderTop: "1px solid var(--color-border-subtle)",
                    fontSize: "12.5px",
                    color: "var(--color-text-secondary)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontWeight: 700,
                      color: "var(--brand-ink)",
                      marginBottom: "2px",
                    }}
                  >
                    <Clock size={13} aria-hidden="true" style={{ color: "var(--brand-brick-dark)" }} />
                    <span>{settings.openingHours.heading}</span>
                  </div>
                  {settings.openingHours.items.slice(0, 3).map((row) => (
                    <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                      <span>{row.dayLabel}</span>
                      <span style={{ fontWeight: 600, color: "var(--brand-ink)" }}>
                        {row.closed ? "Closed" : row.hours}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeSocials.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "14px" }}>
                  {activeSocials.map((s) => (
                    <a
                      key={`${s.platform}-${s.url}`}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        padding: "5px 10px",
                        borderRadius: "4px",
                        border: "1px solid var(--color-border)",
                        backgroundColor: "var(--color-surface)",
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "var(--brand-ink)",
                        textDecoration: "none",
                      }}
                    >
                      <span>{s.platform}</span>
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div
              style={{
                borderTop: "1px solid var(--color-border-subtle)",
                paddingTop: "14px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                fontSize: "13px",
              }}
            >
              <Link href="/privacy" className="nav-link" style={{ color: "var(--color-text-secondary)", textDecoration: "none" }}>
                Privacy Policy
              </Link>
              <Link href="/terms" className="nav-link" style={{ color: "var(--color-text-secondary)", textDecoration: "none" }}>
                Terms of Use and Conditions
              </Link>
              <button
                type="button"
                onClick={() => openCookiePreferences()}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  textAlign: "left",
                  cursor: "pointer",
                  fontSize: "13px",
                  color: "var(--color-text-secondary)",
                }}
              >
                Cookie Settings
              </button>
            </div>
          </div>
        </div>

        <div
          style={{
            paddingTop: "20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "12.5px",
            color: "var(--color-text-secondary)",
          }}
        >
          <span>&copy; {copyrightText}</span>
          {showCredits && <span>Photos: Unsplash ({photoCredits})</span>}
          <MotionToggle />
        </div>
      </div>
    </footer>
  );
}
