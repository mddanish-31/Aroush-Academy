import { NextRequest, NextResponse } from "next/server";
import { verifyDigitalIdToken } from "@/lib/digitalIdSigning";

export async function GET(request: NextRequest) {
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
  };
  const token = request.nextUrl.searchParams.get("token");
  if (!token) {
    return NextResponse.json(
      { ok: false, valid: false, reason: "missing_token" },
      { status: 400, headers }
    );
  }
  try {
    const result = verifyDigitalIdToken(token);
    return NextResponse.json(
      {
        ok: result.valid,
        valid: result.valid,
        reason: result.reason,
        card: result.summary ?? null,
      },
      { status: result.valid ? 200 : 403, headers }
    );
  } catch (error) {
    console.error("[api/id-cards/verify]", error instanceof Error ? error.name : "unknown_error");
    return NextResponse.json({ ok: false, valid: false, reason: "server_error" }, { status: 503, headers });
  }
}
