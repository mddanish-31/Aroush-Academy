import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { redeemCredential } from "@/lib/auth/credentials";
import { isServerAuthMode } from "@/lib/auth/mode";
import { PasswordCapacityError } from "@/lib/auth/password";
import { getClientIp, PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

export async function POST(request: NextRequest) {
  if (!isServerAuthMode()) return NextResponse.json({ ok: false }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  try {
    let body: Record<string, unknown> | null;
    try {
      const parsed = await readJsonBounded(request);
      body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return NextResponse.json({ ok: false, reason: "payload_too_large" }, { status: 413, headers: { "Cache-Control": "private, no-store" } });
      }
      return NextResponse.json({ ok: false }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    }
    if (!body || (body.purpose !== "activation" && body.purpose !== "recovery")) return NextResponse.json({ ok: false }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    const ok = await redeemCredential(db, body.token, body.password, body.purpose, getClientIp(request));
    return NextResponse.json({ ok }, { status: ok ? 200 : 400, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof PasswordCapacityError) {
      return NextResponse.json({ ok: false, reason: "server_busy" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
