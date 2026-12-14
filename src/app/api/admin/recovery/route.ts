import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { issueRecovery } from "@/lib/auth/credentials";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getClientIp, PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECURE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function POST(request: NextRequest) {
  if (!isServerAuthMode()) return NextResponse.json({ ok: false }, { status: 404, headers: SECURE_HEADERS });
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403, headers: SECURE_HEADERS });
  try {
    const admin = await getCurrentUser();
    if (!admin) return NextResponse.json({ ok: false }, { status: 401, headers: SECURE_HEADERS });
    if (admin.role !== "academy-admin") return NextResponse.json({ ok: false }, { status: 403, headers: SECURE_HEADERS });
    let body: Record<string, unknown> | null;
    try {
      const parsed = await readJsonBounded(request);
      body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) return NextResponse.json({ ok: false, reason: "payload_too_large" }, { status: 413, headers: SECURE_HEADERS });
      return NextResponse.json({ ok: false }, { status: 400, headers: SECURE_HEADERS });
    }
    if (body?.purpose !== "activation" && body?.purpose !== "recovery") return NextResponse.json({ ok: false }, { status: 400, headers: SECURE_HEADERS });
    if (typeof body?.userId !== "string" || !UUID_REGEX.test(body.userId)) return NextResponse.json({ ok: false }, { status: 400, headers: SECURE_HEADERS });
    const token = await issueRecovery(db, admin.id, body.adminPassword, body.userId, getClientIp(request), body.purpose);
    return NextResponse.json(token ? { ok: true, token } : { ok: false }, { status: token ? 200 : 400,
      headers: SECURE_HEADERS });
  } catch {
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503, headers: SECURE_HEADERS });
  }
}
