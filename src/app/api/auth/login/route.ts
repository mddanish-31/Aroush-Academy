import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/identity";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/auth/cookie";
import { loginWithPassword } from "@/lib/auth/login";
import { isServerAuthMode } from "@/lib/auth/mode";
import { createSession } from "@/lib/auth/session";
import { readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

export async function POST(request: NextRequest) {
  if (!isServerAuthMode()) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404 });
  }

  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, reason: "forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await readJsonBounded(request);
  } catch {
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 401 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 401 });
  }

  const { identifier, password } = body as Record<string, unknown>;

  if (
    typeof identifier !== "string" ||
    typeof password !== "string" ||
    identifier.length > 255 ||
    password.length > 200 ||
    identifier.trim() === "" ||
    password === ""
  ) {
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 401 });
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip = forwardedFor ? forwardedFor.split(",")[0].trim() : "127.0.0.1";

  try {
  const loginResult = await loginWithPassword(identifier, password, ip);

  if (!loginResult.ok) {
    if (loginResult.reason === "locked") {
      return NextResponse.json({ ok: false, reason: "locked" }, { status: 429 });
    }
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 401 });
  }

  const userRows = await db
    .select({
      role: users.role,
      name: users.name,
    })
    .from(users)
    .where(eq(users.id, loginResult.userId!))
    .limit(1);

  if (userRows.length === 0) {
    return NextResponse.json({ ok: false, reason: "invalid" }, { status: 401 });
  }

  const user = userRows[0];
  const userAgent = request.headers.get("user-agent");
  const rawToken = await createSession(loginResult.userId!, ip, userAgent);

  const response = NextResponse.json({
    ok: true,
    role: user.role,
    name: user.name,
  });

  response.cookies.set(SESSION_COOKIE, rawToken, SESSION_COOKIE_OPTIONS);

  return response;
  } catch {
    return NextResponse.json({ ok: false, reason: "server_error" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
