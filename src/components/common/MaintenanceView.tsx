import React from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ShieldCheck } from "lucide-react";
import type { SiteSettings } from "@/content/types";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEFAULT_GENERAL_CONFIG } from "@/lib/cms/defaults";

export async function MaintenanceGate({
  site,
  children,
}: {
  site: SiteSettings;
  children: React.ReactNode;
}) {
  if (!site.general?.maintenanceEnabled) {
    return <>{children}</>;
  }

  if (isServerAuthMode()) {
    await connection();
    const user = await getCurrentUser().catch(() => null);
    if (user && (user.role === "academy-admin" || user.role === "developer")) {
      return (
        <>
          <div
            role="status"
            style={{
              backgroundColor: "var(--brand-brick)",
              color: "var(--brand-white)",
              padding: "8px 16px",
              textAlign: "center",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            Maintenance mode is active for public visitors. You are previewing as {user.role}.
          </div>
          {children}
        </>
      );
    }
  }

  const general = site.general ?? DEFAULT_GENERAL_CONFIG;

  return (
    <section style={{ padding: "var(--space-16) 24px", minHeight: "60vh", display: "flex", alignItems: "center" }}>
      <div
        style={{
          maxWidth: "620px",
          margin: "0 auto",
          backgroundColor: "var(--color-surface)",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-lg)",
          padding: "var(--space-8)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--brand-brick)", marginBottom: "12px", fontWeight: 600, fontSize: "13px" }}>
          <ShieldCheck size={18} />
          <span>{site.siteName}</span>
        </div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(1.75rem, 3.5vw, 2.5rem)", color: "var(--brand-ink)", margin: "0 0 12px 0" }}>
          {general.maintenanceTitle || DEFAULT_GENERAL_CONFIG.maintenanceTitle}
        </h1>
        <p style={{ fontSize: "15px", lineHeight: 1.65, color: "var(--color-text-secondary)", margin: "0 0 20px 0" }}>
          {general.maintenanceMessage || DEFAULT_GENERAL_CONFIG.maintenanceMessage}
        </p>
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", fontSize: "14px" }}>
          <a href={`tel:${site.phone.replace(/\s+/g, "")}`} style={{ color: "var(--brand-ink)", fontWeight: 600, textDecoration: "underline", textDecorationColor: "var(--brand-brick)" }}>
            Call {site.phone}
          </a>
          <Link href="/login" style={{ color: "var(--brand-brick-dark)", fontWeight: 600 }}>
            Admin Sign In
          </Link>
        </div>
      </div>
    </section>
  );
}
