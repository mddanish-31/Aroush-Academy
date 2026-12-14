import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/auth/cookie";
import { changePassword } from "@/lib/auth/credentials";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getSessionUser } from "@/lib/auth/session";
import { getClientIp, PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

export async function POST(request: NextRequest) {
  if (!isServerAuthMode()) return NextResponse.json({ ok: false }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  try {
    const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value ?? "");
    if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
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
    if (!body) return NextResponse.json({ ok: false }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    const ok = await changePassword(db, user.id, body.currentPassword, body.newPassword, getClientIp(request));
    const response = NextResponse.json({ ok }, { status: ok ? 200 : 400, headers: { "Cache-Control": "private, no-store" } });
    if (ok) response.cookies.set(SESSION_COOKIE, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
    return response;
  } catch {
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
