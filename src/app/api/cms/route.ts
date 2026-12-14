import { NextRequest } from "next/server";
import { PayloadTooLargeError, readJsonBounded, sameOrigin } from "@/lib/auth/requestSafety";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";
import { CmsError, publishCms, readCmsEditor, rollbackCms, saveCmsDraft } from "@/lib/cms/store";

function failure(error: unknown) {
  if (error instanceof CmsError) {
    return cmsJson(
      { ok: false, reason: error.reason, ...(error.detail ? { detail: error.detail } : {}) },
      error.status
    );
  }
  if (error instanceof PayloadTooLargeError) return cmsJson({ ok: false, reason: "payload_too_large" }, 413);
  if (error instanceof SyntaxError || error instanceof TypeError) return cmsJson({ ok: false, reason: "invalid_request" }, 400);
  if (error instanceof Error && error.message === "invalid_request") return cmsJson({ ok: false, reason: "invalid_request" }, 400);
  return cmsJson({ ok: false, reason: "server_error" }, 503);
}

export async function GET() {
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    return cmsJson({ ok: true, ...(await readCmsEditor()) }, 200);
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const input: unknown = await readJsonBounded(request, 512000);
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return cmsJson({ ok: false, reason: "invalid_request" }, 400);
    }
    const body = input as Record<string, unknown>;
    let result;
    if (body.action === "save") result = await saveCmsDraft(body.draft, body.version, access.user!);
    else if (body.action === "publish") result = await publishCms(body.version, access.user!);
    else if (body.action === "rollback") result = await rollbackCms(body.revisionId, body.version, access.user!);
    else return cmsJson({ ok: false, reason: "invalid_request" }, 400);
    return cmsJson({ ok: true, ...result }, 200);
  } catch (error) {
    return failure(error);
  }
}
