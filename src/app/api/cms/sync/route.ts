import { NextRequest } from "next/server";
import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import { sameOrigin } from "@/lib/auth/requestSafety";
import { cmsJson, requireCmsUser } from "@/lib/cms/access";
import { revalidatePublicSite } from "@/lib/cms/store";
import { getCmsSyncReport, syncPublishedFromDatabase } from "@/lib/cms/sync/syncService";

export async function GET() {
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;
    const report = await getCmsSyncReport({ requireDatabaseCheck: true });
    return cmsJson({ ok: true, report }, 200);
  } catch {
    return cmsJson({ ok: false, reason: "server_error" }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return cmsJson({ ok: false, reason: "forbidden" }, 403);
  try {
    const access = await requireCmsUser();
    if (access.error) return access.error;

    if (!isCmsDatabaseEnabled()) {
      const report = await getCmsSyncReport({ requireDatabaseCheck: false });
      return cmsJson(
        {
          ok: false,
          error: "Database synchronization is inactive in demo mode.",
          report,
        },
        400
      );
    }

    const syncResult = await syncPublishedFromDatabase({
      actor: access.user!,
      auditAction: "cms_manual_sync",
    });

    if (syncResult.ok) {
      revalidatePublicSite();
    }

    const report = await getCmsSyncReport({ requireDatabaseCheck: true });
    const statusCode = syncResult.ok ? 200 : syncResult.dbAvailable ? 500 : 503;

    return cmsJson(
      {
        ok: syncResult.ok,
        written: syncResult.written,
        skippedReadOnly: Boolean(syncResult.skippedReadOnly),
        error: syncResult.error,
        report,
      },
      statusCode
    );
  } catch {
    return cmsJson({ ok: false, reason: "server_error" }, 503);
  }
}
