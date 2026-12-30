import { NextRequest, NextResponse } from "next/server";
import { academicDatabaseError } from "@/lib/academic/access";
import { authorizeAndReadDownload } from "@/lib/academic/materials";
import { sanitizeDisplayFileName } from "@/lib/academic/fileStorage";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { isServerAuthMode } from "@/lib/auth/mode";
import { getCurrentIdentity } from "@/lib/auth/profile";

const jsonReply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isServerAuthMode()) return jsonReply({ ok: false, reason: "not_found" }, 404);
  try {
    const tokenCookie = request.cookies.get(SESSION_COOKIE)?.value;
    if (!tokenCookie) return jsonReply({ ok: false, reason: "unauthorized" }, 401);
    const actor = await getCurrentIdentity(tokenCookie);
    if (!actor) return jsonReply({ ok: false, reason: "unauthorized" }, 401);

    const { id } = await params;
    const search = request.nextUrl.searchParams;
    const signedToken = search.get("token");
    const scope = search.get("scope") === "submission" ? "submission" : "material";
    const studentId = search.get("studentId");
    const disposition = scope === "submission" ? "attachment" : search.get("disposition") === "inline" ? "inline" : "attachment";

    const result = await authorizeAndReadDownload(id, actor, signedToken, scope, studentId);
    const safeName = sanitizeDisplayFileName(result.fileName);

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Content-Length": String(result.buffer.byteLength),
        "Content-Disposition": `${disposition}; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        ...(disposition === "inline" ? { "Content-Security-Policy": "default-src 'none'; sandbox" } : {}),
      },
    });
  } catch (error) {
    const known = academicDatabaseError(error);
    return jsonReply(
      { ok: false, reason: known?.reason ?? "server_error", error: known?.detail },
      known?.status ?? 503
    );
  }
}
