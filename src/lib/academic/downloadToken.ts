import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

type TokenScope = "material" | "submission";

const GLOBAL_KEY = "__aroushFileSigningKey";

function getSigningKey(): Buffer {
  const envSecret = process.env.FILE_SIGNING_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return Buffer.from(envSecret, "utf8");
  }
  const holder = globalThis as Record<string, unknown>;
  if (!(holder[GLOBAL_KEY] instanceof Buffer)) {
    holder[GLOBAL_KEY] = randomBytes(32);
  }
  return holder[GLOBAL_KEY] as Buffer;
}

export function signDownloadToken(
  userId: string,
  resourceId: string,
  scope: TokenScope,
  ttlSeconds = 300
): string {
  const exp = Math.floor(Date.now() / 1000) + Math.max(1, ttlSeconds);
  const payload = Buffer.from(JSON.stringify({ u: userId, r: resourceId, s: scope, exp }), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDownloadToken(
  token: string | null | undefined,
  userId: string,
  resourceId: string,
  scope: TokenScope
): { ok: true } | { ok: false; reason: "invalid" | "expired" } {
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
    const decoded = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as {
      u?: unknown;
      r?: unknown;
      s?: unknown;
      exp?: unknown;
    };
    if (decoded.u !== userId || decoded.r !== resourceId || decoded.s !== scope || typeof decoded.exp !== "number") {
      return { ok: false, reason: "invalid" };
    }
    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return { ok: false, reason: "expired" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
