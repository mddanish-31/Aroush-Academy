import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getCurrentIdentity } from "@/lib/auth/profile";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";
import { isValidCalendarDateStrict } from "@/lib/digitalIdSecurity";
import { signDigitalIdToken } from "@/lib/digitalIdSigning";
import { kolkataToday } from "@/lib/workspace/money";

const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ ok: false, reason: "forbidden" }, 403);
  try {
    if (isServerAuthMode()) {
      const token = request.cookies.get(SESSION_COOKIE)?.value;
      if (!token) return reply({ ok: false, reason: "unauthorized" }, 401);
      const user = await getCurrentIdentity(token);
      if (!user) return reply({ ok: false, reason: "unauthorized" }, 401);
      if (user.role !== "academy-admin") return reply({ ok: false, reason: "forbidden" }, 403);
      return reply(
        {
          ok: false,
          reason: "unsupported_in_server_mode",
          error: "Digital Student ID token issuance is disabled in Server Mode until database schema support is enabled.",
        },
        501
      );
    }

    let parsed: unknown;
    try {
      parsed = await readJsonBounded(request, 8192);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) return reply({ ok: false, reason: "payload_too_large" }, 413);
      return reply({ ok: false, reason: "invalid_request" }, 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return reply({ ok: false, reason: "invalid_request" }, 400);
    }
    const input = parsed as Record<string, unknown>;
    const cardId = typeof input.cardId === "string" ? input.cardId.trim() : "";
    const formattedId = typeof input.formattedId === "string" ? input.formattedId.trim() : "";
    const studentId = typeof input.studentId === "string" ? input.studentId.trim() : "";
    const studentName = typeof input.studentName === "string" ? input.studentName.trim() : "";
    const session = typeof input.session === "string" ? input.session.trim() : "";
    const validFrom = typeof input.validFrom === "string" ? input.validFrom.trim() : "";
    const validThru = typeof input.validThru === "string" ? input.validThru.trim() : "";
    const status = typeof input.status === "string" ? input.status.trim() : "";

    if (
      !cardId ||
      !formattedId ||
      !studentId ||
      !studentName ||
      !session ||
      !isValidCalendarDateStrict(validFrom) ||
      !isValidCalendarDateStrict(validThru) ||
      validFrom > validThru
    ) {
      return reply({ ok: false, reason: "invalid_request" }, 400);
    }

    if (status !== "approved" || validThru < kolkataToday()) {
      return reply({ ok: false, reason: "forbidden", error: "Only active approved ID cards can generate verification tokens." }, 403);
    }

    const signedToken = signDigitalIdToken({
      cardId,
      formattedId,
      studentId,
      studentName,
      session,
      validFrom,
      validThru,
      status,
    });
    return reply({ ok: true, token: signedToken }, 200);
  } catch (error) {
    console.error("[api/id-cards/token]", error instanceof Error ? error.name : "unknown_error");
    return reply({ ok: false, reason: "server_error" }, 503);
  }
}
