import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";
import {
  deleteTeacherSafelyServer,
  provisionTeacher,
  updateTeacherServer,
} from "@/lib/auth/provisionTeacher";

const SECURE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: SECURE_HEADERS });

async function requireAdminBody(request: NextRequest) {
  if (!isServerAuthMode()) return { error: reply({ ok: false }, 404) };
  if (!sameOrigin(request)) return { error: reply({ ok: false }, 403) };
  const admin = await getCurrentUser();
  if (!admin) return { error: reply({ ok: false }, 401) };
  if (admin.role !== "academy-admin") return { error: reply({ ok: false }, 403) };

  let body: Record<string, unknown> | null;
  try {
    const parsed = await readJsonBounded(request);
    body =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return { error: reply({ ok: false, reason: "payload_too_large" }, 413) };
    }
    return { error: reply({ ok: false, reason: "invalid_request" }, 400) };
  }
  if (!body) return { error: reply({ ok: false, reason: "invalid_request" }, 400) };
  return { admin, body };
}

function dbFailure(error: unknown, conflictStatus: number) {
  const code =
    typeof error === "object" && error !== null
      ? ((error as { code?: string; cause?: { code?: string } }).code ??
        (error as { cause?: { code?: string } }).cause?.code)
      : undefined;
  return reply(
    { ok: false, reason: "invalid_or_conflict" },
    code === "23505" ? conflictStatus : code === "23503" ? 409 : 503,
  );
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminBody(request);
    if (auth.error) return auth.error;
    const { admin, body } = auth;
    const result = await provisionTeacher(db, admin.id, body.name, body.email, body.phone, {
      bio: body.bio,
      subjectIds: body.subjectIds,
    });
    return reply(
      result
        ? { ok: true, ...result }
        : {
            ok: false,
            reason: "invalid_or_conflict",
            error: "Verify full name, unique email (not used by another role), and valid 10-digit Indian phone number.",
          },
      result ? 201 : 400,
    );
  } catch (error) {
    return dbFailure(error, 400);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminBody(request);
    if (auth.error) return auth.error;
    const { admin, body } = auth;
    const result = await updateTeacherServer(db, admin.id, body);
    if (result.ok) {
      return reply({ ok: true, item: result }, 200);
    }
    const statusMap: Record<string, number> = {
      invalid_request: 400,
      not_found: 404,
      conflict: 409,
      duplicate_email: 409,
      subject_in_use: 409,
    };
    return reply(
      { ok: false, reason: result.reason, ...(result.message ? { error: result.message } : {}) },
      statusMap[result.reason] ?? 400,
    );
  } catch (error) {
    return dbFailure(error, 409);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminBody(request);
    if (auth.error) return auth.error;
    const { admin, body } = auth;
    const result = await deleteTeacherSafelyServer(db, admin.id, body.teacherId);
    if (result.ok) {
      return reply({ ok: true, deleted: true }, 200);
    }
    const statusMap: Record<string, number> = {
      invalid_request: 400,
      not_found: 404,
      has_dependencies: 409,
    };
    return reply(
      {
        ok: false,
        reason: result.reason,
        ...(result.blockingReasons
          ? {
              blockingReasons: result.blockingReasons,
              error: `Cannot permanently delete faculty record while dependent records exist: ${result.blockingReasons.join("; ")}. Reassign batches or deactivate instead.`,
            }
          : result.reason === "not_found"
            ? { error: "Teacher profile not found." }
            : { error: "Valid teacher ID is required." }),
      },
      statusMap[result.reason] ?? 400,
    );
  } catch (error) {
    return dbFailure(error, 409);
  }
}
