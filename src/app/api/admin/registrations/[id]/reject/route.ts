import { NextRequest, NextResponse } from "next/server";
import { rejectRegistration } from "@/lib/admissions/approve";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const DOMAIN_REJECTION_ERRORS: Record<string, { status: number; reason: string; error: string }> = {
  "Rejection reason must be at least 5 characters": { status: 400, reason: "invalid_request", error: "Reason must be at least 5 characters." },
  "Admin user not found": { status: 403, reason: "forbidden", error: "Administrator account unavailable." },
  "Registration not found": { status: 404, reason: "not_found", error: "Registration not found." },
  "Registration is not pending": { status: 409, reason: "conflict", error: "Registration is not pending." },
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isServerAuthMode()) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404, headers: NO_STORE_HEADERS });
  }

  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const { id } = await params;
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ ok: false, reason: "invalid_request", error: "Invalid registration id" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  let admin;
  try {
    admin = await getCurrentUser();
  } catch (error) {
    const code = typeof error === "object" && error !== null ? ((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) : undefined;
    console.error("[api/admin/registrations/reject]", error instanceof Error ? error.name : "unknown_error", code ?? "no_code");
    return NextResponse.json({ ok: false, reason: "server_error", error: "Rejection could not be processed." }, { status: 503, headers: NO_STORE_HEADERS });
  }
  if (!admin) {
    return NextResponse.json({ ok: false, reason: "unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (admin.role !== "academy-admin") {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  let body: unknown;
  try {
    body = await readJsonBounded(request);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ ok: false, reason: "payload_too_large", error: "Payload too large" }, { status: 413, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: false, reason: "invalid_request", error: "Invalid JSON" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const reason = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).reason : undefined;
  if (!reason || typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 1000) {
    return NextResponse.json(
      { ok: false, reason: "invalid_request", error: "Reason must be between 5 and 1000 characters" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    await rejectRegistration(id, admin.id, reason.trim());
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const mapped = error instanceof Error ? DOMAIN_REJECTION_ERRORS[error.message] : undefined;
    if (mapped) {
      return NextResponse.json({ ok: false, reason: mapped.reason, error: mapped.error }, { status: mapped.status, headers: NO_STORE_HEADERS });
    }
    const code = typeof error === "object" && error !== null ? ((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) : undefined;
    console.error("[api/admin/registrations/reject]", error instanceof Error ? error.name : "unknown_error", code ?? "no_code");
    return NextResponse.json({ ok: false, reason: "server_error", error: "Rejection could not be processed." }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
