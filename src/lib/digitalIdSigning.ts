import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isValidCalendarDateStrict } from "@/lib/digitalIdSecurity";
import { kolkataToday } from "@/lib/workspace/money";

export interface DigitalIdVerificationClaim {
  cid: string;
  fid: string;
  sid: string;
  nm: string;
  ses: string;
  vf: string;
  vt: string;
  st: string;
  iat: number;
  exp: number;
}

export interface DigitalIdVerificationResult {
  valid: boolean;
  reason: "valid" | "expired" | "revoked" | "invalid_token" | "missing_token";
  summary?: {
    formattedId: string;
    studentName: string;
    session: string;
    validThru: string;
    statusLabel: string;
  };
}

function isWeakSecret(secret: string): boolean {
  if (new Set(secret).size < 6) return true;
  return /^(change-?me|dev-?secret|default|placeholder|test-?secret|secret|password|0123456789abcdef)+$/i.test(secret);
}

function getIdSigningKey(): Buffer {
  const configured =
    process.env.ID_CARD_SIGNING_SECRET?.trim() ||
    process.env.FILE_SIGNING_SECRET?.trim() ||
    "";
  if (process.env.NODE_ENV === "production") {
    if (configured.length < 32 || isWeakSecret(configured)) {
      throw new Error("ID_CARD_SIGNING_SECRET or FILE_SIGNING_SECRET must be set to >= 32 strong characters in production.");
    }
    return Buffer.from(configured, "utf8");
  }
  if (configured.length > 0) {
    if (configured.length < 16) {
      throw new Error("ID card signing secret must be at least 16 characters when specified.");
    }
    return Buffer.from(configured, "utf8");
  }
  return createHash("sha256")
    .update("aroush-academy-dev-only-id-card-signing-key-v1")
    .digest();
}

export function signDigitalIdToken(input: {
  cardId: string;
  formattedId: string;
  studentId: string;
  studentName: string;
  session: string;
  validFrom: string;
  validThru: string;
  status: string;
  ttlSeconds?: number;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.max(60, Math.min(365 * 24 * 60 * 60, Math.floor(input.ttlSeconds ?? 180 * 24 * 60 * 60)));
  const claim: DigitalIdVerificationClaim = {
    cid: input.cardId.slice(0, 64),
    fid: input.formattedId.trim().slice(0, 64),
    sid: input.studentId.slice(0, 64),
    nm: input.studentName.trim().slice(0, 120),
    ses: input.session.trim().slice(0, 32),
    vf: input.validFrom,
    vt: input.validThru,
    st: input.status,
    iat: nowSec,
    exp: nowSec + ttl,
  };
  const payload = Buffer.from(JSON.stringify(claim), "utf8").toString("base64url");
  const sig = createHmac("sha256", getIdSigningKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDigitalIdToken(
  token: string | null | undefined,
  today = kolkataToday()
): DigitalIdVerificationResult {
  if (!token || typeof token !== "string" || token.trim().length === 0) {
    return { valid: false, reason: "missing_token" };
  }
  const parts = token.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: "invalid_token" };
  }
  const [payloadPart, sigPart] = parts;
  const expectedSig = createHmac("sha256", getIdSigningKey()).update(payloadPart).digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigPart, "base64url");
  } catch {
    return { valid: false, reason: "invalid_token" };
  }
  if (providedSig.length !== expectedSig.length || !timingSafeEqual(providedSig, expectedSig)) {
    return { valid: false, reason: "invalid_token" };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as Partial<DigitalIdVerificationClaim>;
    if (
      typeof parsed.fid !== "string" ||
      typeof parsed.nm !== "string" ||
      typeof parsed.ses !== "string" ||
      typeof parsed.vt !== "string" ||
      typeof parsed.st !== "string" ||
      typeof parsed.exp !== "number" ||
      !isValidCalendarDateStrict(parsed.vt)
    ) {
      return { valid: false, reason: "invalid_token" };
    }
    const summary = {
      formattedId: parsed.fid,
      studentName: parsed.nm,
      session: parsed.ses,
      validThru: parsed.vt,
      statusLabel: parsed.st === "approved" && parsed.vt >= today ? "Verified Active" : parsed.vt < today ? "Expired" : "Not Active",
    };
    if (parsed.exp <= Math.floor(Date.now() / 1000) || parsed.vt < today) {
      return { valid: false, reason: "expired", summary };
    }
    if (parsed.st !== "approved") {
      return { valid: false, reason: "revoked", summary };
    }
    return { valid: true, reason: "valid", summary };
  } catch {
    return { valid: false, reason: "invalid_token" };
  }
}
