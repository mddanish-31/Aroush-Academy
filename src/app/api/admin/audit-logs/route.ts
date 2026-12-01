import { and, desc, eq, ilike, or } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { audit_logs } from "@/db/schema/audit";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";

export async function GET(request: NextRequest) {
  try {
    const access = await requireCmsUser(true);
    if (access.error) return access.error;

    const category = request.nextUrl.searchParams.get("category") ?? "all";
    const search = (request.nextUrl.searchParams.get("search") ?? "").trim();

    const conditions = [];
    if (category && category !== "all") {
      conditions.push(eq(audit_logs.category, category));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(audit_logs.performed_by_name, pattern),
          ilike(audit_logs.action, pattern),
          ilike(audit_logs.details, pattern),
          ilike(audit_logs.target, pattern)
        )
      );
    }

    const logs = await db
      .select({
        id: audit_logs.id,
        performedByName: audit_logs.performed_by_name,
        actorRole: audit_logs.actor_role,
        action: audit_logs.action,
        actionType: audit_logs.action_type,
        category: audit_logs.category,
        target: audit_logs.target,
        details: audit_logs.details,
        sourcePortal: audit_logs.source_portal,
        timestamp: audit_logs.timestamp,
      })
      .from(audit_logs)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(audit_logs.timestamp))
      .limit(120);

    return cmsJson({ ok: true, logs }, 200);
  } catch {
    return cmsJson({ ok: false, error: "Audit logs unavailable." }, 503);
  }
}
