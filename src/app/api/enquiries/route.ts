import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { enquiries } from "@/db/schema/cms";
import { login_attempts } from "@/db/schema/identity";
import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import { getClientIp, PayloadTooLargeError, readJsonRecord, sameOrigin } from "@/lib/auth/requestSafety";
import { parsePublicEnquiry, submitPublicEnquiry } from "@/lib/cms/enquiriesStore";
import { readPublishedCms } from "@/lib/cms/store";

const ENQUIRY_WINDOW_MAX = 8;
const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function POST(request: NextRequest) {
  if (!isCmsDatabaseEnabled()) {
    return NextResponse.json({ ok: false, error: "Admissions endpoint is not enabled in preview mode." }, { status: 404, headers: NO_STORE_HEADERS });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Forbidden origin." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  try {
    const ip = getClientIp(request);
    const hasKnownIp = ip !== "unknown";

    if (hasKnownIp) {
      const ipKey = `enquiry:${ip}`;
      const [earlyRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(login_attempts)
        .where(and(eq(login_attempts.identifier, ipKey), gte(login_attempts.created_at, sql`now() - interval '15 minutes'`)));
      if ((earlyRow?.count ?? 0) >= ENQUIRY_WINDOW_MAX) {
        return NextResponse.json(
          {
            ok: false,
            error: "Too many enquiry submissions from this connection. Please wait a few minutes or call the admissions desk directly.",
          },
          { status: 429, headers: { "Retry-After": "900", ...NO_STORE_HEADERS } }
        );
      }
    }

    let payload: Record<string, unknown> | null;
    try {
      payload = await readJsonRecord(request, 16384);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return NextResponse.json({ ok: false, error: "Submission is too large." }, { status: 413, headers: NO_STORE_HEADERS });
      }
      return NextResponse.json({ ok: false, error: "Invalid submission." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (!payload) {
      return NextResponse.json({ ok: false, error: "Invalid submission." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const cms = await readPublishedCms();
    if (cms.landing.enquiryForm && cms.landing.enquiryForm.enabled === false) {
      return NextResponse.json(
        { ok: false, error: cms.landing.enquiryForm.disabledMessage },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (cms.landing.enquiryForm?.requireEmail && (typeof payload.email !== "string" || payload.email.trim() === "")) {
      return NextResponse.json({ ok: false, error: "Please provide a parent or student email address." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const parsed = parsePublicEnquiry(payload);
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: parsed.status, headers: NO_STORE_HEADERS });
    }
    const { value } = parsed;
    const limitKey = hasKnownIp
      ? `enquiry:${ip}`
      : `enquiry:contact:${digest(value.contactDigits)}`;
    const dedupeKey = `enquiry:dedupe:${digest(
      `${value.studentName.toLowerCase()}|${value.contactDigits}|${value.targetClass.toLowerCase()}|${value.targetBoard.toLowerCase()}|${value.notes.toLowerCase()}`
    )}`;
    const lockKeys = [limitKey, dedupeKey].sort();

    const outcome = await db.transaction(async (tx) => {
      for (const key of lockKeys) {
        await tx.execute(sql`select pg_advisory_xact_lock(9425, hashtext(${key}))`);
      }

      const [duplicate] = await tx
        .select({ id: enquiries.id })
        .from(enquiries)
        .where(
          and(
            eq(enquiries.student_name, value.studentName),
            eq(enquiries.contact_number, value.contactNumber),
            eq(enquiries.target_class, value.targetClass),
            eq(enquiries.target_board, value.targetBoard),
            eq(enquiries.notes, value.notes),
            gte(enquiries.created_at, sql`now() - interval '60 seconds'`)
          )
        )
        .limit(1);
      if (duplicate) {
        return { kind: "duplicate" as const, id: duplicate.id };
      }

      const [windowRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(login_attempts)
        .where(
          and(
            eq(login_attempts.identifier, limitKey),
            gte(login_attempts.created_at, sql`now() - interval '15 minutes'`)
          )
        );
      if ((windowRow?.count ?? 0) >= ENQUIRY_WINDOW_MAX) {
        return { kind: "limited" as const };
      }

      const result = await submitPublicEnquiry(payload, tx);
      if (!result.ok) {
        return { kind: "invalid" as const, error: result.error, status: result.status };
      }

      await tx.insert(login_attempts).values({
        identifier: limitKey,
        ip_address: hasKnownIp ? ip : null,
        success: true,
      });

      return { kind: "created" as const, id: result.enquiry.id };
    });

    if (outcome.kind === "limited") {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many enquiry submissions from this connection. Please wait a few minutes or call the admissions desk directly.",
        },
        { status: 429, headers: { "Retry-After": "900", ...NO_STORE_HEADERS } }
      );
    }
    if (outcome.kind === "invalid") {
      return NextResponse.json({ ok: false, error: outcome.error }, { status: outcome.status, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { ok: true, id: outcome.id },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to record enquiry right now. Please call the admissions desk directly." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
