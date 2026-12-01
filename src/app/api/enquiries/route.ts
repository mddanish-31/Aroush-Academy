import { and, eq, gte, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { login_attempts } from "@/db/schema/identity";
import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import { readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";
import { submitPublicEnquiry } from "@/lib/cms/enquiriesStore";
import { readPublishedCms } from "@/lib/cms/store";

const ENQUIRY_WINDOW_MAX = 8;

function clientIpFromRequest(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const raw = forwarded ? forwarded.split(",")[0].trim() : "127.0.0.1";
  return (raw || "127.0.0.1").slice(0, 45);
}

export async function POST(request: NextRequest) {
  if (!isCmsDatabaseEnabled()) {
    return NextResponse.json({ ok: false, error: "Admissions endpoint is not enabled in preview mode." }, { status: 404 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403 });
  }

  try {
    const ip = clientIpFromRequest(request);
    const attemptKey = `enquiry:${ip}`;
    const windowRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(login_attempts)
      .where(
        and(
          eq(login_attempts.identifier, attemptKey),
          gte(login_attempts.created_at, sql`now() - interval '15 minutes'`)
        )
      );
    if ((windowRows[0]?.count ?? 0) >= ENQUIRY_WINDOW_MAX) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many enquiry submissions from this connection. Please wait a few minutes or call the admissions desk directly.",
        },
        { status: 429, headers: { "Retry-After": "900", "Cache-Control": "private, no-store" } }
      );
    }

    const body = await readJsonBounded(request, 16384);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: "Invalid submission." }, { status: 400 });
    }

    const cms = await readPublishedCms();
    if (cms.landing.enquiryForm && cms.landing.enquiryForm.enabled === false) {
      return NextResponse.json(
        { ok: false, error: cms.landing.enquiryForm.disabledMessage },
        { status: 400 }
      );
    }

    const payload = body as Record<string, unknown>;
    if (cms.landing.enquiryForm?.requireEmail && (!payload.email || String(payload.email).trim() === "")) {
      return NextResponse.json({ ok: false, error: "Please provide a parent or student email address." }, { status: 400 });
    }

    const result = await submitPublicEnquiry(payload);
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    await db.insert(login_attempts).values({
      identifier: attemptKey,
      ip_address: ip,
      success: true,
    });

    return NextResponse.json(
      { ok: true, id: result.enquiry.id },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to record enquiry right now. Please call the admissions desk directly." },
      { status: 503 }
    );
  }
}
