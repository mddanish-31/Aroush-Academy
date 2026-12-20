import { NextRequest, NextResponse } from "next/server";
import { registerStudent, RegisterStudentInput } from "@/lib/admissions/register";
import { isServerAuthMode } from "@/lib/auth/mode";
import { PasswordCapacityError } from "@/lib/auth/password";
import { getClientIp, PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
  if (!isServerAuthMode()) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404, headers: NO_STORE_HEADERS });
  }

  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  let body: unknown;
  try {
    body = await readJsonBounded(request);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ ok: false, reason: "payload_too_large", error: "Payload too large" }, { status: 413, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: "Invalid payload" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(request);

  try {
    const result = await registerStudent(body as RegisterStudentInput, ip);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: "Registration request could not be processed" },
        { status: result.error?.startsWith("Too many") ? 429 : 400, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ ok: true, registrationId: result.registrationId }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof PasswordCapacityError) {
      return NextResponse.json({ ok: false, reason: "server_busy", error: "Service is busy, please try again shortly" }, { status: 503, headers: NO_STORE_HEADERS });
    }
    const code = typeof error === "object" && error !== null ? ((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) : undefined;
    return NextResponse.json(
      { ok: false, error: "Registration request could not be processed" },
      { status: code === "23505" ? 400 : 503, headers: NO_STORE_HEADERS }
    );
  }
}
