import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academic_posts } from "@/db/schema/academic";
import { isServerAuthMode } from "@/lib/auth/mode";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { getCurrentIdentity } from "@/lib/auth/profile";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";
import { academicDatabaseError, forbidden, invalid, uuid } from "@/lib/academic/access";
import { abortDirectUpload, prepareDirectUpload } from "@/lib/academic/fileStorage";
import {
  assertBatchActiveForManager,
  assertBatchesActiveForManager,
  assertStudentEnrolledBatchActive,
} from "@/lib/academic/materials";

const json = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function authUser(request: NextRequest) {
  if (!isServerAuthMode()) return { error: json({ ok: false, reason: "not_found" }, 404) };
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return { error: json({ ok: false, reason: "unauthorized" }, 401) };
  const user = await getCurrentIdentity(token);
  if (!user) return { error: json({ ok: false, reason: "unauthorized" }, 401) };
  return { user };
}

function handleFailure(error: unknown) {
  if (error instanceof PayloadTooLargeError) return json({ ok: false, reason: "payload_too_large" }, 413);
  const known = academicDatabaseError(error);
  if (!known) {
    console.error("[api/academic/uploads/presign]", error instanceof Error ? error.name : "unknown_error");
  }
  return json({ ok: false, reason: known?.reason ?? "server_error", error: known?.detail }, known?.status ?? 503);
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return json({ ok: false, reason: "forbidden" }, 403);
  try {
    const auth = await authUser(request);
    if (auth.error) return auth.error;
    const actor = auth.user!;

    let parsed: unknown;
    try {
      parsed = await readJsonBounded(request, 12000);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) throw error;
      return json({ ok: false, reason: "invalid_request" }, 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ ok: false, reason: "invalid_request" }, 400);
    }
    const body = parsed as Record<string, unknown>;
    const folder = body.folder === "submissions" ? "submissions" : body.folder === "materials" ? "materials" : null;
    if (!folder) return json({ ok: false, reason: "invalid_request" }, 400);

    if (folder === "materials") {
      if (actor.role !== "academy-admin" && (actor.role !== "teacher" || actor.profileStatus !== "ready")) {
        return forbidden();
      }
      const kind = body.kind === "homework" ? "homework" : "material";
      const institutionWide = body.institutionWide === true || body.allClassesBatches === true;
      if (institutionWide) {
        if (actor.role !== "academy-admin" || kind !== "material") return forbidden();
      }
      if (uuid(body.postId)) {
        const [existing] = await db
          .select({ batchId: academic_posts.batch_id, kind: academic_posts.kind })
          .from(academic_posts)
          .where(and(eq(academic_posts.id, body.postId), isNull(academic_posts.deleted_at)))
          .limit(1);
        if (!existing) return forbidden();
        if (!existing.batchId) {
          if (actor.role !== "academy-admin" || existing.kind !== "material") return forbidden();
        } else {
          await assertBatchActiveForManager(db, existing.batchId, actor);
        }
      }
      if (!institutionWide) {
        const batchCandidates = [
          ...(Array.isArray(body.batchIds) ? body.batchIds : []),
          ...(typeof body.batchId === "string" && body.batchId ? [body.batchId] : []),
        ].filter((v): v is string => uuid(v));
        const uniqueBatches = Array.from(new Set(batchCandidates));
        if (uniqueBatches.length > 0) {
          await assertBatchesActiveForManager(db, uniqueBatches, actor);
        } else if (!uuid(body.postId)) {
          return invalid("Active batch is required.");
        }
      }
    } else {
      if (actor.role !== "student" || actor.profileStatus !== "ready" || !actor.profile) {
        return forbidden();
      }
      if (!uuid(body.postId)) return invalid("Valid assignment id is required.");
      const [post] = await db
        .select({ id: academic_posts.id, batchId: academic_posts.batch_id, kind: academic_posts.kind, status: academic_posts.status })
        .from(academic_posts)
        .where(and(eq(academic_posts.id, body.postId), isNull(academic_posts.deleted_at)))
        .limit(1);
      if (!post || post.kind !== "homework" || post.status !== "published" || !post.batchId) return forbidden();
      await assertStudentEnrolledBatchActive(db, post.batchId, actor.profile.id);
    }

    const fileName = typeof body.fileName === "string" ? body.fileName : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const sizeBytes = typeof body.sizeBytes === "number" ? body.sizeBytes : -1;
    const prepared = await prepareDirectUpload(folder, actor.id, fileName, mimeType, sizeBytes);
    if (!prepared) {
      return json({ ok: false, reason: "invalid_request", message: "Unsupported or oversized file." }, 400);
    }
    return json({ ok: true, ...prepared }, 200);
  } catch (error) {
    return handleFailure(error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return json({ ok: false, reason: "forbidden" }, 403);
  try {
    const auth = await authUser(request);
    if (auth.error) return auth.error;
    const key = request.nextUrl.searchParams.get("key") ?? "";
    const uploadToken = request.headers.get("x-upload-token") ?? request.nextUrl.searchParams.get("token") ?? "";
    const ok = await abortDirectUpload(key, uploadToken, auth.user!.id);
    if (!ok) return json({ ok: false, reason: "forbidden" }, 403);
    return json({ ok: true, cleaned: true }, 200);
  } catch (error) {
    return handleFailure(error);
  }
}
