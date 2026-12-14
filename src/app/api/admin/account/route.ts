import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { audit_logs } from "@/db/schema/audit";
import { users } from "@/db/schema/identity";
import { PayloadTooLargeError, readJsonRecord, sameOrigin } from "@/lib/auth/requestSafety";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";

export async function GET() {
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;

    const [profile] = await db
      .select({
        id: users.id,
        name: users.name,
        identifier: users.identifier,
        email: users.email,
        role: users.role,
        status: users.status,
        createdAt: users.created_at,
      })
      .from(users)
      .where(eq(users.id, access.user!.id))
      .limit(1);

    if (!profile) return cmsJson({ ok: false, error: "Account not found." }, 404);
    return cmsJson({ ok: true, profile }, 200);
  } catch {
    return cmsJson({ ok: false, error: "Profile unavailable." }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;

    const body = await readJsonRecord(request, 8192);
    if (!body) return cmsJson({ ok: false, error: "Invalid request payload." }, 400);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (name.length < 2 || name.length > 150) {
      return cmsJson({ ok: false, error: "Display name must be between 2 and 150 characters." }, 400);
    }
    if (email && (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return cmsJson({ ok: false, error: "Enter a valid email address." }, 400);
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, access.user!.id))
        .limit(1);
      const emailChanged = Boolean(email && email !== existing?.email);

      const [row] = await tx
        .update(users)
        .set({
          name,
          ...(emailChanged ? { email, email_verified_at: null } : {}),
          updated_at: new Date(),
        })
        .where(eq(users.id, access.user!.id))
        .returning({
          id: users.id,
          name: users.name,
          identifier: users.identifier,
          email: users.email,
          role: users.role,
          status: users.status,
          createdAt: users.created_at,
        });

      await tx.insert(audit_logs).values({
        performed_by_id: access.user!.id,
        performed_by_name: name,
        actor_role: access.user!.role,
        action: access.user!.role === "academy-admin" ? "admin_profile_updated" : "developer_profile_updated",
        action_type: "UPDATE",
        category: "auth",
        target: `user:${access.user!.id}`,
        entity_type: "user",
        entity_id: access.user!.id,
        details: emailChanged ? "Updated profile display name and email (verification cleared)" : "Updated profile display name",
        source_portal: access.user!.role === "academy-admin" ? "admin" : "developer",
      });

      return row;
    });

    return cmsJson({ ok: true, profile: updated }, 200);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return cmsJson({ ok: false, reason: "payload_too_large", error: "Payload too large." }, 413);
    }
    const dbError = err as { code?: string; cause?: { code?: string } };
    const code = dbError?.code ?? dbError?.cause?.code;
    if (code === "23505") {
      return cmsJson({ ok: false, error: "That email address is already in use by another account." }, 409);
    }
    console.error("[api/admin/account]", err instanceof Error ? err.name : "unknown_error", code ?? "no_code");
    return cmsJson({ ok: false, error: "Could not update profile." }, 503);
  }
}
