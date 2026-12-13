import { NextRequest, NextResponse } from "next/server";
import { getMediaAssetBinary } from "@/lib/cms/mediaStore";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const asset = await getMediaAssetBinary(id).catch(() => null);
  if (!asset) {
    return new NextResponse("Not found", { status: 404 });
  }
  return new NextResponse(new Uint8Array(asset.buffer), {
    status: 200,
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
