import { NextRequest } from "next/server";
import { PayloadTooLargeError, readJsonRecord, sameOrigin } from "@/lib/auth/requestSafety";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";
import { deleteCmsPage, readAllCmsPages, upsertCmsPage } from "@/lib/cms/pagesStore";

export async function GET() {
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const pages = await readAllCmsPages();
    return cmsJson({ ok: true, pages }, 200);
  } catch {
    return cmsJson({ ok: false, reason: "server_error" }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const body = await readJsonRecord(request, 256000);
    if (!body) {
      return cmsJson({ ok: false, error: "Invalid request payload." }, 400);
    }
    const res = await upsertCmsPage(body, access.user!);
    if (!res.ok) return cmsJson(res, 400);
    return cmsJson(res, 200);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return cmsJson({ ok: false, reason: "payload_too_large", error: "Payload too large." }, 413);
    return cmsJson({ ok: false, error: "Could not save page." }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  return POST(request);
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const slug = request.nextUrl.searchParams.get("slug") ?? "";
    if (!slug) return cmsJson({ ok: false, error: "Missing slug." }, 400);
    const res = await deleteCmsPage(slug, access.user!);
    if (!res.ok) return cmsJson({ ok: false, error: res.error }, res.status ?? 400);
    return cmsJson(res, 200);
  } catch {
    return cmsJson({ ok: false, error: "Could not delete page." }, 503);
  }
}
