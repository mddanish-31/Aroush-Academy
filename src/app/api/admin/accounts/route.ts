import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema/identity";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET() {
  if (!isServerAuthMode()) return NextResponse.json({ ok: false }, { status: 404, headers: NO_STORE_HEADERS });
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: NO_STORE_HEADERS });
    if (user.role !== "academy-admin") return NextResponse.json({ ok: false }, { status: 403, headers: NO_STORE_HEADERS });
    const accounts = await db.select({ id: users.id, name: users.name, identifier: users.identifier, role: users.role, status: users.status }).from(users).limit(500);
    return NextResponse.json({ ok: true, accounts }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
