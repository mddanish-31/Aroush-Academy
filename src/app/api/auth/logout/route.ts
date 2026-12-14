import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { deleteSession } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/auth/requestSafety";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
  if (!isServerAuthMode()) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404, headers: NO_STORE_HEADERS });
  }

  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const cookieToken = request.cookies.get(SESSION_COOKIE)?.value;
  try {
    if (cookieToken) await deleteSession(cookieToken);
  } catch {
    return NextResponse.json({ ok: false, reason: "server_error" }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const response = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  response.cookies.set(SESSION_COOKIE, "", {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: 0,
  });

  return response;
}
