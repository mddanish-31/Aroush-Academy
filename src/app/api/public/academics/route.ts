import { NextResponse, connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { academic_boards, academic_classes } from "@/db/schema/taxonomy";
import { isServerAuthMode } from "@/lib/auth/mode";

export async function GET() {
  await connection();

  if (!isServerAuthMode()) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const [classes, boards] = await Promise.all([
      db
        .select({
          id: academic_classes.id,
          name: academic_classes.name,
        })
        .from(academic_classes)
        .where(eq(academic_classes.is_active, true))
        .orderBy(asc(academic_classes.display_order), asc(academic_classes.name)),
      db
        .select({
          id: academic_boards.id,
          name: academic_boards.name,
        })
        .from(academic_boards)
        .where(eq(academic_boards.is_active, true))
        .orderBy(asc(academic_boards.name)),
    ]);

    return NextResponse.json({ classes, boards });
  } catch {
    return NextResponse.json({ ok: false, reason: "server_error" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}

