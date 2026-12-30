import { NextRequest } from "next/server";
import { PayloadTooLargeError, readFormDataBounded, readJsonRecord, sameOrigin } from "@/lib/auth/requestSafety";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";
import {
  deleteMediaAsset,
  listMediaAssets,
  MAX_MEDIA_BYTES,
  updateMediaAssetMeta,
  uploadMediaAsset,
} from "@/lib/cms/mediaStore";

const MAX_MEDIA_MULTIPART_BYTES = MAX_MEDIA_BYTES + 128 * 1024;

export async function GET() {
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const assets = await listMediaAssets();
    return cmsJson({ ok: true, assets }, 200);
  } catch {
    return cmsJson({ ok: false, error: "Could not list media assets." }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;

    let formData: FormData;
    try {
      formData = await readFormDataBounded(request, MAX_MEDIA_MULTIPART_BYTES);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return cmsJson({ ok: false, reason: "payload_too_large", error: "Image upload exceeds the 2 MB limit." }, 413);
      }
      return cmsJson({ ok: false, error: "Invalid multipart upload request." }, 400);
    }
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return cmsJson({ ok: false, error: "Select an image file to upload." }, 400);
    }
    if (file.size === 0 || file.size > MAX_MEDIA_BYTES) {
      return cmsJson({ ok: false, error: "Image must be under 2 MB." }, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const alt = typeof formData.get("alt") === "string" ? String(formData.get("alt")) : file.name;
    const caption = typeof formData.get("caption") === "string" ? String(formData.get("caption")) : "";
    const folder = typeof formData.get("folder") === "string" ? String(formData.get("folder")) : "general";
    const widthVal = Number(formData.get("width"));
    const heightVal = Number(formData.get("height"));

    const result = await uploadMediaAsset(
      buffer,
      {
        filename: file.name,
        alt,
        caption,
        folder,
        width: Number.isInteger(widthVal) ? widthVal : undefined,
        height: Number.isInteger(heightVal) ? heightVal : undefined,
      },
      access.user!
    );

    if (!result.ok) return cmsJson(result, 400);
    return cmsJson(result, 201);
  } catch (error) {
    const code = typeof error === "object" && error !== null ? ((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) : undefined;
    console.error("[api/cms/media]", error instanceof Error ? error.name : "unknown_error", code ?? "no_code");
    return cmsJson({ ok: false, error: "Media upload failed." }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const body = await readJsonRecord(request, 16384);
    if (!body) return cmsJson({ ok: false, error: "Invalid request payload." }, 400);
    const id = typeof body.id === "string" ? body.id : "";
    const result = await updateMediaAssetMeta(
      id,
      {
        alt: typeof body.alt === "string" ? body.alt : undefined,
        caption: typeof body.caption === "string" ? body.caption : undefined,
        folder: typeof body.folder === "string" ? body.folder : undefined,
      },
      access.user!
    );
    if (!result.ok) return cmsJson(result, 400);
    return cmsJson(result, 200);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return cmsJson({ ok: false, reason: "payload_too_large", error: "Payload too large." }, 413);
    return cmsJson({ ok: false, error: "Could not update media details." }, 503);
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const id = request.nextUrl.searchParams.get("id") ?? "";
    const result = await deleteMediaAsset(id, access.user!, { checkReferences: true });
    if (!result.ok) return cmsJson({ ok: false, error: result.error }, result.status ?? 400);
    return cmsJson(result, 200);
  } catch {
    return cmsJson({ ok: false, error: "Could not delete media asset." }, 503);
  }
}
