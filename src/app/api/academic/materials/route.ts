import { NextRequest, NextResponse } from "next/server";
import { academicDatabaseError, forbidden, invalid } from "@/lib/academic/access";
import { getServerMultipartLimitBytes } from "@/lib/academic/fileStorage";
import { createAcademicMaterial, deleteAcademicMaterial, updateAcademicMaterial } from "@/lib/academic/materials";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getCurrentIdentity } from "@/lib/auth/profile";
import { PayloadTooLargeError, readFormDataBounded, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";

const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

function assertMaterialManager(user: { role: string; profileStatus: string }) {
  if (user.role !== "academy-admin" && (user.role !== "teacher" || user.profileStatus !== "ready")) {
    return forbidden();
  }
}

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
    console.error("[api/academic/materials]", error instanceof Error ? error.name : "unknown_error", code ?? "no_code");
  }
  return reply(
    { ok: false, reason: known?.reason ?? "server_error", error: known?.detail },
    known?.status ?? 503
  );
}

async function parseBody(request: NextRequest): Promise<{ fields: Record<string, unknown>; file: File | null }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.toLowerCase().includes("multipart/form-data")) {
    const limit = getServerMultipartLimitBytes();
    const declaredLength = request.headers.get("content-length");
    if (declaredLength !== null && declaredLength !== "") {
      if (!/^\d+$/.test(declaredLength.trim())) return invalid("Invalid upload content length.");
      if (Number(declaredLength.trim()) > limit) throw new PayloadTooLargeError();
    }
    let form: FormData;
    try {
      form = await readFormDataBounded(request, limit);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) throw error;
      return invalid("Invalid multipart upload request.");
    }
    const fields: Record<string, unknown> = {};
    let file: File | null = null;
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
    return { fields, file };
  }
  const parsed = await readJsonBounded(request, 24000).catch((error) => {
    if (error instanceof PayloadTooLargeError) throw error;
    return invalid();
  });
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid();
  return { fields: parsed as Record<string, unknown>, file: null };
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ ok: false, reason: "forbidden" }, 403);
  try {
    const auth = await authIdentity(request);
    if (auth.error) return auth.error;
    assertMaterialManager(auth.user!);
    const { fields, file } = await parseBody(request);
    const item = await createAcademicMaterial(fields, file, auth.user!);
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
    assertMaterialManager(auth.user!);
    const { fields, file } = await parseBody(request);
    const item = await updateAcademicMaterial(fields.id, fields, file, auth.user!);
    return reply({ ok: true, item }, 200);
  } catch (error) {
    return handleFailure(error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return reply({ ok: false, reason: "forbidden" }, 403);
  try {
    const auth = await authIdentity(request);
    if (auth.error) return auth.error;
    const id = request.nextUrl.searchParams.get("id");
    const item = await deleteAcademicMaterial(id, auth.user!);
    return reply({ ok: true, item }, 200);
  } catch (error) {
    return handleFailure(error);
  }
}
