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
import { DEFAULT_COPYRIGHT_TEXT, DEFAULT_FOOTER_COLUMNS, DEFAULT_FOOTER_DESCRIPTION } from "@/lib/cms/defaults";

export function Footer({ settings = siteSettings, media = MEDIA }: { settings?: SiteSettings; media?: MediaCollection }) {
  const photoCredits = useMemo(() => {
    const list: string[] = [];
    media.heroGallery.forEach((m) => m.credit && list.push(m.credit));
    media.campus.forEach((m) => m.credit && list.push(m.credit));
    Object.values(media.courses).forEach((m) => m.credit && list.push(m.credit));
    if (media.og.credit) list.push(media.og.credit);
    return Array.from(new Set(list)).sort().join(", ");
  }, [media]);

  const columns =
    settings.footerColumns && settings.footerColumns.length > 0 ? settings.footerColumns : DEFAULT_FOOTER_COLUMNS;
  const footerDesc = settings.footerDescription || DEFAULT_FOOTER_DESCRIPTION;
  const copyrightText = settings.copyrightText || DEFAULT_COPYRIGHT_TEXT;
  const activeSocials = (settings.socialLinks ?? []).filter((s) => s.enabled === true && s.url.trim() !== "");
  const showCredits = settings.showPhotoCredits !== false && photoCredits.length > 0;

  return (
    <footer
      role="contentinfo"
      style={{
        backgroundColor: "var(--color-surface)",
        borderTop: "1px solid var(--color-border)",
        marginTop: "var(--space-16)",
        paddingTop: "var(--space-16)",
        paddingBottom: "var(--space-12)",
      }}
    >
      <div className="container">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "var(--space-8)",
            marginBottom: "var(--space-12)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
              {settings.logoUrl ? (
                <Image
                  src={settings.logoUrl}
                  alt=""
                  width={28}
                  height={28}
                  unoptimized
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "6px",
                    objectFit: "cover",
                    border: "1px solid var(--color-border)",
                    flexShrink: 0,
                  }}
                />
              ) : (
                <span
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "6px",
                    backgroundColor: "var(--brand-brick)",
                    color: "var(--brand-white)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                    fontSize: "14px",
                  }}
                >
                  {settings.logoMark || "A"}
                </span>
              )}
              <strong style={{ fontSize: "var(--text-base)", color: "var(--brand-ink)" }}>
                {settings.siteName}
              </strong>
            </div>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)", lineHeight: 1.6, marginBottom: "var(--space-4)" }}>
              {footerDesc}
            </p>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                fontSize: "12px",
                color: "var(--color-text-secondary)",
                lineHeight: 1.5,
              }}
            >
              <MapPin size={16} strokeWidth={2} style={{ color: "var(--brand-brick)", flexShrink: 0, marginTop: "2px" }} />
              <div>
                <span>{settings.address}</span>
                {settings.googleMapsUrl && (
                  <a
                    href={settings.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      color: "var(--brand-brick-dark)",
                      fontWeight: 600,
                      marginTop: "4px",
                      textDecoration: "underline",
                    }}
                  >
                    <span>Map Directions</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.id}>
              <h3 style={{ fontSize: "var(--text-xs)", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--brand-ink)", fontWeight: 600, marginBottom: "var(--space-3)" }}>
                {col.title}
              </h3>
              <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                {col.links.map((link) => (
                  <li key={link.id}>
                    <Link href={link.href} className="nav-link" style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h3 style={{ fontSize: "var(--text-xs)", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--brand-ink)", fontWeight: 600, marginBottom: "var(--space-3)" }}>
              Legal and Contact
            </h3>
            <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <li>
                <Link href="/privacy" className="nav-link" style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="nav-link" style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
                  Terms of Use and Conditions
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openCookiePreferences}
                  style={{
                    fontSize: "var(--text-sm)",
                    color: "var(--color-text-secondary)",
                    padding: 0,
                    textAlign: "left",
                    cursor: "pointer",
                    background: "none",
                    border: "none",
                    transition: "color 200ms ease-out",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = "var(--brand-ink)")}
                  onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-text-secondary)")}
                >
                  Cookie Settings
                </button>
              </li>
              <li style={{ marginTop: "var(--space-2)" }}>
                <a
                  href={`tel:${settings.phone.replace(/\s+/g, "")}`}
                  style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "var(--text-sm)", color: "var(--brand-ink)", textDecoration: "none" }}
                >
                  <Phone size={14} style={{ color: "var(--brand-brick)" }} />
                  <span>{settings.phone}</span>
                </a>
              </li>
              {settings.phoneSecondary && (
                <li>
                  <a
                    href={`tel:${settings.phoneSecondary.replace(/\s+/g, "")}`}
                    style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "var(--text-sm)", color: "var(--brand-ink)", textDecoration: "none" }}
                  >
                    <Phone size={14} style={{ color: "var(--brand-brick)" }} />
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
                    style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "var(--text-sm)", color: "var(--brand-ink)", textDecoration: "none" }}
                  >
                    <Phone size={14} style={{ color: "var(--brand-brick)" }} />
                    <span>WhatsApp: {settings.whatsappNumber}</span>
                  </a>
                </li>
              )}
              <li>
                <a
                  href={`mailto:${settings.email}`}
                  style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "var(--text-sm)", color: "var(--brand-ink)", textDecoration: "none" }}
                >
                  <Mail size={14} style={{ color: "var(--brand-brick)" }} />
                  <span style={{ textDecoration: "underline", textDecorationColor: "var(--brand-brick)", textUnderlineOffset: "3px" }}>Email Admissions</span>
                </a>
              </li>
              {settings.openingHours?.enabled && settings.openingHours.items.length > 0 && (
                <li style={{ marginTop: "var(--space-2)", fontSize: "12px", color: "var(--color-text-secondary)" }}>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--brand-ink)", fontWeight: 600 }}>
                    <Clock size={13} style={{ color: "var(--brand-brick)" }} />
                    <span>{settings.openingHours.heading}</span>
                  </div>
                  <div style={{ marginTop: "4px" }}>
                    {settings.openingHours.items.slice(0, 3).map((row) => (
                      <div key={row.id}>
                        {row.dayLabel}: {row.closed ? "Closed" : row.hours}
                      </div>
                    ))}
                  </div>
                </li>
              )}
              {activeSocials.length > 0 && (
                <li style={{ marginTop: "var(--space-2)", display: "flex", gap: "12px", flexWrap: "wrap" }}>
                  {activeSocials.map((s) => (
                    <a
                      key={s.platform}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.label || s.platform}
                      style={{ fontSize: "12px", fontWeight: 600, color: "var(--brand-brick-dark)", textDecoration: "underline" }}
                    >
                      {s.platform}
                    </a>
                  ))}
                </li>
              )}
            </ul>
          </div>
        </div>

        <div
          style={{
            paddingTop: "var(--space-6)",
            borderTop: "1px solid var(--color-border)",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-3)",
            fontSize: "12px",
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
