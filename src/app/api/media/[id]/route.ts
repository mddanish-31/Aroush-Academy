import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getSessionUser } from "@/lib/auth/session";
import { getMediaAssetBinary } from "@/lib/cms/mediaStore";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  let asset: Awaited<ReturnType<typeof getMediaAssetBinary>>;
  try {
    asset = await getMediaAssetBinary(id);
  } catch (error) {
    console.error("[api/media]", error instanceof Error ? error.name : "storage_error");
    return new NextResponse("Service unavailable", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  if (!asset) {
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  if (asset.visibility !== "published") {
    if (!isServerAuthMode()) {
      return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
    }
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const actor = token ? await getSessionUser(token) : null;
    if (!actor || (actor.role !== "academy-admin" && actor.role !== "developer")) {
      return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
    }
    return new NextResponse(new Uint8Array(asset.buffer), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  }

  return new NextResponse(new Uint8Array(asset.buffer), {
    status: 200,
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300, must-revalidate",
    },
  });
}
