import { NextRequest, NextResponse } from "next/server";
import { PayloadTooLargeError, readJsonRecord, sameOrigin } from "@/lib/auth/requestSafety";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";
import {
  deleteEnquiry,
  enquiriesToCsv,
  listEnquiries,
  updateEnquiry,
} from "@/lib/cms/enquiriesStore";

export async function GET(request: NextRequest) {
  try {
    const access = await requireCmsUser(true);
    if (access.error) return access.error;

    const status = request.nextUrl.searchParams.get("status") ?? undefined;
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const targetClass = request.nextUrl.searchParams.get("targetClass") ?? undefined;
    const format = request.nextUrl.searchParams.get("format");

    const data = await listEnquiries({ status, search, targetClass });
    if (format === "csv") {
      const csv = enquiriesToCsv(data.items);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="aroush-enquiries.csv"',
          "Cache-Control": "private, no-store",
        },
      });
    }

    return cmsJson({ ok: true, ...data }, 200);
  } catch {
    return cmsJson({ ok: false, error: "Could not load enquiries." }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser(true);
    if (access.error) return access.error;

    const body = await readJsonRecord(request, 16384);
    if (!body) return cmsJson({ ok: false, error: "Invalid request payload." }, 400);
    const id = typeof body.id === "string" ? body.id : "";
    const result = await updateEnquiry(
      id,
      {
        status: typeof body.status === "string" ? body.status : undefined,
        internalNotes: typeof body.internalNotes === "string" ? body.internalNotes : undefined,
      },
      access.user!
    );
    if (!result.ok) return cmsJson(result, 400);
    return cmsJson(result, 200);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return cmsJson({ ok: false, reason: "payload_too_large", error: "Payload too large." }, 413);
    return cmsJson({ ok: false, error: "Could not update enquiry." }, 503);
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser(true);
    if (access.error) return access.error;

    const id = request.nextUrl.searchParams.get("id") ?? "";
    const result = await deleteEnquiry(id, access.user!);
    if (!result.ok) return cmsJson(result, 400);
    return cmsJson(result, 200);
  } catch {
    return cmsJson({ ok: false, error: "Could not delete enquiry." }, 503);
  }
}
