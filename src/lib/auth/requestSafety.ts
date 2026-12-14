import { isIP } from "node:net";
import type { NextRequest } from "next/server";

export class PayloadTooLargeError extends Error {
  constructor() {
    super("payload_too_large");
  }
}

export function getClientIp(request: NextRequest): string {
  const configuredHops = process.env.TRUSTED_PROXY_HOPS;
  const hops = configuredHops !== undefined && /^\d+$/.test(configuredHops.trim())
    ? Math.min(Number(configuredHops.trim()), 10)
    : 1;
  if (hops === 0) return "unknown";
  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) return "unknown";
  const parts = forwarded.split(",").map((part) => part.trim()).filter((part) => part.length > 0);
  if (parts.length < hops) return "unknown";
  let candidate = parts[parts.length - hops].toLowerCase();
  if (candidate.startsWith("::ffff:")) {
    const mapped = candidate.slice(7);
    if (isIP(mapped) === 4) candidate = mapped;
  }
  if (candidate.length > 45 || isIP(candidate) === 0) return "unknown";
  return candidate;
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const source = new URL(origin);
    const target = new URL(request.url);
    const loopback = (url: URL) => url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (source.protocol === "http:" && !loopback(source)) return false;
    if (source.origin === target.origin) return true;
    if (loopback(source) && loopback(target) && request.headers.get("host") === source.host) return true;
    const configured = process.env.NEXT_PUBLIC_SITE_URL;
    return Boolean(configured && new URL(configured).origin === source.origin && source.protocol === "https:");
  } catch {
    return false;
  }
}

async function readBytesBounded(request: NextRequest, maxBytes: number): Promise<Uint8Array> {
  const length = request.headers.get("content-length");
  if (length !== null && length !== "") {
    if (!/^\d+$/.test(length.trim())) throw new Error("invalid_request");
    if (Number(length.trim()) > maxBytes) throw new PayloadTooLargeError();
  }
  if (!request.body) throw new Error("invalid_request");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJsonBounded(request: NextRequest, maxBytes = 8192): Promise<unknown> {
  const bytes = await readBytesBounded(request, maxBytes);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export async function readFormDataBounded(request: NextRequest, maxBytes: number): Promise<FormData> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    throw new Error("invalid_request");
  }
  const bytes = await readBytesBounded(request, maxBytes);
  const body = new Uint8Array(bytes.byteLength);
  body.set(bytes);
  return await new Response(body, { headers: { "Content-Type": contentType } }).formData();
}

export async function readJsonRecord(request: NextRequest, maxBytes = 8192): Promise<Record<string, unknown> | null> {
  try {
    const body = await readJsonBounded(request, maxBytes);
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof PayloadTooLargeError) throw error;
    return null;
  }
}
