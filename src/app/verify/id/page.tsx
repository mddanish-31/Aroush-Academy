import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ShieldAlert, Clock } from "lucide-react";
import { verifyDigitalIdToken } from "@/lib/digitalIdSigning";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Student Credential Verification",
  description: "Private institutional credential verification for ArousH Academy.",
  robots: PRIVATE_ROBOTS,
};

async function VerifyIdContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; studentId?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : null;
  let result;
  try {
    result = verifyDigitalIdToken(token);
  } catch {
    result = { valid: false as const, reason: "invalid_token" as const };
  }

  const isValid = result.valid;
  const isExpired = result.reason === "expired";

  return (
    <section
      aria-label="Digital Student ID Verification"
      style={{
        width: "100%",
        maxWidth: "460px",
        backgroundColor: "#FFFFFF",
        border: "1px solid #C8D9E6",
        borderRadius: "12px",
        padding: "28px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "18px" }}>
        <div
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "10px",
            backgroundColor: isValid ? "#EBF3F7" : "#F5F0EB",
            color: isValid ? "#2F4156" : "#567B8D",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {isValid ? (
            <ShieldCheck size={24} aria-hidden="true" />
          ) : isExpired ? (
            <Clock size={24} aria-hidden="true" />
          ) : (
            <ShieldAlert size={24} aria-hidden="true" />
          )}
        </div>
        <div>
          <p style={{ margin: 0, fontSize: "12px", fontWeight: 700, color: "#567B8D", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Aroush Academy Registry
          </p>
          <h1 style={{ margin: "2px 0 0", fontSize: "20px", fontWeight: 700, color: "#2F4156", fontFamily: "var(--font-display, serif)" }}>
            {isValid
              ? "Verified Student Credential"
              : isExpired
              ? "Expired Student Credential"
              : "Credential Verification Failed"}
          </h1>
        </div>
      </div>

      <p style={{ margin: "0 0 18px", fontSize: "14px", lineHeight: 1.55, color: "#2F4156" }}>
        {isValid
          ? "The cryptographic signature on this digital student ID card is authentic and currently active."
          : isExpired
          ? "This digital ID card signature matches our registry, but the validity period has expired."
          : result.reason === "revoked"
          ? "This student ID card is currently inactive or revoked."
          : "Missing, unsigned, or tampered verification token. Unauthenticated student identifiers cannot be verified."}
      </p>

      {result.summary && (
        <dl
          style={{
            margin: "0 0 20px",
            padding: "14px",
            backgroundColor: "#F5F0EB",
            border: "1px solid #C8D9E6",
            borderRadius: "8px",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "12px",
            fontSize: "13px",
          }}
        >
          <div>
            <dt style={{ color: "#567B8D", fontWeight: 600 }}>Card ID</dt>
            <dd style={{ margin: "2px 0 0", fontWeight: 700 }}>{result.summary.formattedId}</dd>
          </div>
          <div>
            <dt style={{ color: "#567B8D", fontWeight: 600 }}>Status</dt>
            <dd style={{ margin: "2px 0 0", fontWeight: 700 }}>{result.summary.statusLabel}</dd>
          </div>
          <div>
            <dt style={{ color: "#567B8D", fontWeight: 600 }}>Student</dt>
            <dd style={{ margin: "2px 0 0", fontWeight: 700 }}>{result.summary.studentName}</dd>
          </div>
          <div>
            <dt style={{ color: "#567B8D", fontWeight: 600 }}>Valid Thru</dt>
            <dd style={{ margin: "2px 0 0", fontWeight: 700 }}>{result.summary.validThru}</dd>
          </div>
        </dl>
      )}

      <Link
        href="/"
        style={{
          display: "inline-block",
          padding: "10px 18px",
          backgroundColor: "#2F4156",
          color: "#FFFFFF",
          borderRadius: "8px",
          fontSize: "13px",
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        Return to Aroush Academy
      </Link>
    </section>
  );
}

export default function VerifyIdPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; studentId?: string }>;
}) {
  return (
    <div
      style={{
        minHeight: "72vh",
        backgroundColor: "#F5F0EB",
        color: "#2F4156",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        fontFamily: "var(--font-body, sans-serif)",
      }}
    >
      <Suspense
        fallback={
          <section
            aria-label="Digital Student ID Verification"
            style={{
              width: "100%",
              maxWidth: "460px",
              backgroundColor: "#FFFFFF",
              border: "1px solid #C8D9E6",
              borderRadius: "12px",
              padding: "28px",
              fontSize: "14px",
            }}
          >
            Verifying student credential...
          </section>
        }
      >
        <VerifyIdContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
