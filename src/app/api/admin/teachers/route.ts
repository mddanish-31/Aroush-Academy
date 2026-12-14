import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";
import { provisionTeacher } from "@/lib/auth/provisionTeacher";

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
      if (error instanceof PayloadTooLargeError) {
        return NextResponse.json({ ok: false, reason: "payload_too_large" }, { status: 413, headers: SECURE_HEADERS });
      }
      return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers: SECURE_HEADERS });
    }
    if (!body) return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers: SECURE_HEADERS });
    const result = await provisionTeacher(db, admin.id, body.name, body.email, body.phone);
    return NextResponse.json(result ? { ok: true, ...result } : { ok: false, reason: "invalid_or_conflict" },
      { status: result ? 201 : 400, headers: SECURE_HEADERS });
  } catch (error) {
    const code = typeof error === "object" && error !== null ? ((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) : undefined;
    return NextResponse.json({ ok: false, reason: "invalid_or_conflict" }, { status: code === "23505" ? 400 : 503, headers: SECURE_HEADERS });
  }
}
