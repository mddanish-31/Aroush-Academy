import { NextRequest, NextResponse } from "next/server";
import { approveRegistration } from "@/lib/admissions/approve";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECURE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isServerAuthMode()) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404, headers: SECURE_HEADERS });
  }

  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403, headers: SECURE_HEADERS });
  }

  const { id } = await params;
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ ok: false, error: "Invalid registration id" }, { status: 400, headers: SECURE_HEADERS });
  }

  let admin;
  try {
    admin = await getCurrentUser();
  } catch {
    return NextResponse.json({ ok: false, reason: "server_error" }, { status: 503, headers: SECURE_HEADERS });
  }
  if (!admin) {
    return NextResponse.json({ ok: false, reason: "unauthorized" }, { status: 401, headers: SECURE_HEADERS });
  }
  if (admin.role !== "academy-admin") {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403, headers: SECURE_HEADERS });
  }

  let parentUserId: string | undefined;
  try {
    const parsed: unknown = await readJsonBounded(request);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers: SECURE_HEADERS });
    }
    const body = parsed as { parentUserId?: unknown };
    if (typeof body.parentUserId === "string" && UUID_REGEX.test(body.parentUserId)) {
      parentUserId = body.parentUserId;
    } else if (body.parentUserId != null) {
      return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers: SECURE_HEADERS });
    }
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ ok: false, reason: "payload_too_large" }, { status: 413, headers: SECURE_HEADERS });
    }
    return NextResponse.json({ ok: false, reason: "invalid_request" }, { status: 400, headers: SECURE_HEADERS });
  }

  try {
    const result = await approveRegistration(id, admin.id, undefined, parentUserId);
    return NextResponse.json({
      ok: true,
      studentId: result.studentId,
      admissionNumber: result.admissionNumber,
      activationToken: result.activationToken,
    }, { headers: SECURE_HEADERS });
  } catch (error) {
    const message = error instanceof Error && ["Select the reviewed parent account", "Guardian phone requires administrator review and backfill", "Reviewed parent does not match guardian phone"].includes(error.message) ? error.message : "Approval could not be processed. Review account identities.";
    return NextResponse.json({ ok: false, error: message }, { status: 400, headers: SECURE_HEADERS });
  }
}
