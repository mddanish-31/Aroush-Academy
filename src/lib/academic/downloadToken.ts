import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

type TokenScope = "material" | "submission" | "upload-intent";

function isWeakSecret(secret: string): boolean {
  if (new Set(secret).size < 6) return true;
  return /^(change-?me|dev-?secret|default|placeholder|test-?secret|secret|password|0123456789abcdef)+$/i.test(secret);
}

function getSigningKey(): Buffer {
  const envSecret = process.env.FILE_SIGNING_SECRET?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    if (envSecret.length < 32 || isWeakSecret(envSecret)) {
      throw new Error("FILE_SIGNING_SECRET must be set to a strong >= 32-character secret in production.");
    }
    return Buffer.from(envSecret, "utf8");
  }
  if (envSecret.length > 0) {
    if (envSecret.length < 16) {
      throw new Error("FILE_SIGNING_SECRET must be at least 16 characters when specified.");
    }
    return Buffer.from(envSecret, "utf8");
  }
  return createHash("sha256")
    .update("aroush-academy-dev-only-file-signing-key-v1")
    .digest();
}

function signPayload(payloadObject: Record<string, unknown>, ttlSeconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + Math.max(1, ttlSeconds);
  const payload = Buffer.from(JSON.stringify({ ...payloadObject, exp }), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyPayload(
  token: string | null | undefined
): { ok: true; payload: Record<string, unknown> } | { ok: false; reason: "invalid" | "expired" } {
  if (!token || typeof token !== "string") return { ok: false, reason: "invalid" };
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "invalid" };
  const [payloadPart, sigPart] = parts;
  const expectedSig = createHmac("sha256", getSigningKey()).update(payloadPart).digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigPart, "base64url");
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (providedSig.length !== expectedSig.length || !timingSafeEqual(providedSig, expectedSig)) {
    return { ok: false, reason: "invalid" };
  }
  try {
    const decoded = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded) || typeof decoded.exp !== "number") {
      return { ok: false, reason: "invalid" };
    }
    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return { ok: false, reason: "expired" };
    }
    return { ok: true, payload: decoded as Record<string, unknown> };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

export function signDownloadToken(
  userId: string,
  resourceId: string,
  scope: Exclude<TokenScope, "upload-intent">,
  ttlSeconds = 300
): string {
  return signPayload({ u: userId, r: resourceId, s: scope }, ttlSeconds);
}

export function verifyDownloadToken(
  token: string | null | undefined,
  userId: string,
  resourceId: string,
  scope: Exclude<TokenScope, "upload-intent">
): { ok: true } | { ok: false; reason: "invalid" | "expired" } {
  const verified = verifyPayload(token);
  if (!verified.ok) return verified;
  const { u, r, s } = verified.payload;
  if (u !== userId || r !== resourceId || s !== scope) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: true };
}

export function signUploadIntentToken(
  userId: string,
  storageKey: string,
  mimeType: string,
  sizeBytes: number,
  ttlSeconds = 300
): string {
  return signPayload({ u: userId, k: storageKey, m: mimeType, z: sizeBytes, s: "upload-intent" }, ttlSeconds);
}

export function verifyUploadIntentToken(
  token: string | null | undefined,
  userId: string,
  storageKey: string
): { ok: true; mimeType: string; sizeBytes: number } | { ok: false; reason: "invalid" | "expired" } {
  const verified = verifyPayload(token);
  if (!verified.ok) return verified;
  const { u, k, m, z, s } = verified.payload;
  if (
    s !== "upload-intent" ||
    u !== userId ||
    k !== storageKey ||
    typeof m !== "string" ||
    typeof z !== "number" ||
    !Number.isSafeInteger(z) ||
    z <= 0
  ) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: true, mimeType: m, sizeBytes: z };
}
