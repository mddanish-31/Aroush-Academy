import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import type { SessionUser } from "@/lib/auth/session";

export function cmsJson(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function requireCmsUser(adminOnly = false): Promise<{ user?: SessionUser; error?: NextResponse }> {
  if (!isServerAuthMode()) {
    return { error: cmsJson({ ok: false, reason: "not_found" }, 404) };
  }
  const user = await getCurrentUser();
  if (!user) {
    return { error: cmsJson({ ok: false, reason: "unauthorized" }, 401) };
  }
  if (adminOnly) {
    if (user.role !== "academy-admin") {
      return { error: cmsJson({ ok: false, reason: "forbidden" }, 403) };
    }
    return { user };
  }
  if (user.role !== "academy-admin" && user.role !== "developer") {
    return { error: cmsJson({ ok: false, reason: "forbidden" }, 403) };
  }
  return { user };
}
