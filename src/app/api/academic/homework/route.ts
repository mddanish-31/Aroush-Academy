import { NextRequest, NextResponse } from "next/server";
import { academicDatabaseError, invalid } from "@/lib/academic/access";
import { reviewHomeworkSubmission, submitHomework } from "@/lib/academic/materials";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getCurrentIdentity } from "@/lib/auth/profile";
import { readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function authIdentity(request: NextRequest) {
  if (!isServerAuthMode()) return { error: reply({ ok: false, reason: "not_found" }, 404) };
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return { error: reply({ ok: false, reason: "unauthorized" }, 401) };
  const user = await getCurrentIdentity(token);
  if (!user) return { error: reply({ ok: false, reason: "unauthorized" }, 401) };
  return { user };
}

function handleFailure(error: unknown) {
  const known = academicDatabaseError(error);
  return reply(
    { ok: false, reason: known?.reason ?? "server_error", error: known?.detail },
    known?.status ?? 503
  );
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ ok: false, reason: "forbidden" }, 403);
  try {
    const auth = await authIdentity(request);
    if (auth.error) return auth.error;
    const contentType = request.headers.get("content-type") ?? "";
    let fields: Record<string, unknown> = {};
    let file: File | null = null;
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      for (const [key, value] of form.entries()) {
        if (key === "file") {
          if (value instanceof File && value.size > 0) file = value;
        } else if (typeof value === "string") {
          fields[key] = value;
        }
      }
    } else {
      const parsed = await readJsonBounded(request, 12000).catch(() => invalid());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid();
      fields = parsed as Record<string, unknown>;
    }
    const item = await submitHomework(fields, file, auth.user!);
    return reply({ ok: true, item }, 201);
  } catch (error) {
    return handleFailure(error);
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ ok: false, reason: "forbidden" }, 403);
  try {
    const auth = await authIdentity(request);
    if (auth.error) return auth.error;
    const parsed = await readJsonBounded(request, 8000).catch(() => invalid());
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid();
    const item = await reviewHomeworkSubmission(parsed as Record<string, unknown>, auth.user!);
    return reply({ ok: true, item }, 200);
  } catch (error) {
    return handleFailure(error);
  }
}
