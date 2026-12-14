import { NextRequest, NextResponse } from "next/server";
import { academicDatabaseError, invalid } from "@/lib/academic/access";
import { PRIVATE_STORAGE_MAX_BYTES } from "@/lib/academic/fileStorage";
import { reviewHomeworkSubmission, submitHomework } from "@/lib/academic/materials";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getCurrentIdentity } from "@/lib/auth/profile";
import { PayloadTooLargeError, readFormDataBounded, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const MAX_MULTIPART_BYTES = PRIVATE_STORAGE_MAX_BYTES + 256 * 1024;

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
  if (error instanceof PayloadTooLargeError) {
    return reply({ ok: false, reason: "payload_too_large", error: "Upload exceeds the 15 MB limit." }, 413);
  }
  const known = academicDatabaseError(error);
  if (!known) {
    const code = typeof error === "object" && error !== null ? ((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) : undefined;
    console.error("[api/academic/homework]", error instanceof Error ? error.name : "unknown_error", code ?? "no_code");
  }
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
    if (contentType.toLowerCase().includes("multipart/form-data")) {
      let form: FormData;
      try {
        form = await readFormDataBounded(request, MAX_MULTIPART_BYTES);
      } catch (error) {
        if (error instanceof PayloadTooLargeError) throw error;
        return invalid("Invalid multipart upload request.");
      }
      for (const [key, value] of form.entries()) {
        if (key === "file") {
          if (value instanceof File) {
            if (value.size > 0) file = value;
            else if (value.name !== "") return invalid("Uploaded file is empty.");
          }
        } else if (typeof value === "string") {
          fields[key] = value;
        }
      }
    } else {
      const parsed = await readJsonBounded(request, 12000).catch((error) => {
        if (error instanceof PayloadTooLargeError) throw error;
        return invalid();
      });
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
    const parsed = await readJsonBounded(request, 8000).catch((error) => {
      if (error instanceof PayloadTooLargeError) throw error;
      return invalid();
    });
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid();
    const item = await reviewHomeworkSubmission(parsed as Record<string, unknown>, auth.user!);
    return reply({ ok: true, item }, 200);
  } catch (error) {
    return handleFailure(error);
  }
}
