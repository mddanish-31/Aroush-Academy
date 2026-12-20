import { isCmsDatabaseEnabled } from "@/lib/auth/mode";
import { isReadOnlyRuntime, readValidatedSnapshot } from "./snapshot";
import { getCmsSyncReport, syncPublishedFromDatabase } from "./syncService";

const STARTUP_GUARD_KEY = "__aroushCmsStartupSyncDone";

export async function runCmsStartupSync(): Promise<void> {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const holder = globalThis as Record<string, unknown>;
  if (holder[STARTUP_GUARD_KEY] === true) return;
  holder[STARTUP_GUARD_KEY] = true;

  try {
    const snap = readValidatedSnapshot();
    if (!snap.ok) {
      if (snap.reason === "invalid") {
        console.warn(`[cms-sync] Local snapshot invalid (${snap.error ?? "corrupted"}); ignoring snapshot.`);
      } else {
        console.info("[cms-sync] No generated CMS snapshot present yet; will use database or initialCmsContent.");
      }
    } else {
      console.info(
        `[cms-sync] Loaded validated CMS snapshot v${snap.manifest.publishedVersion} (exported ${snap.manifest.exportedAt}).`
      );
    }

    if (!isCmsDatabaseEnabled()) {
      console.info(
        snap.ok
          ? `[cms-sync] Database inactive in current mode; serving snapshot fallback v${snap.manifest.publishedVersion}.`
          : "[cms-sync] Database inactive in current mode; serving initialCmsContent."
      );
      return;
    }

    const report = await getCmsSyncReport({ requireDatabaseCheck: true });
    if (!report.dbAvailable) {
      console.warn(
        report.snapshotValid
          ? `[cms-sync] Database temporarily unavailable; falling back to snapshot v${report.exportedVersion}.`
          : "[cms-sync] Database temporarily unavailable and no valid snapshot exists; falling back to initialCmsContent."
      );
      return;
    }

    if (report.snapshotAheadOfDb) {
      console.warn(
        `[cms-sync] Refused overwriting newer snapshot v${report.exportedVersion} with older database v${report.dbPublishedVersion}.`
      );
      return;
    }

    if (isReadOnlyRuntime()) {
      console.info("[cms-sync] Read-only deployment detected; skipping local snapshot refresh and serving PostgreSQL.");
      return;
    }

    if (
      report.dbPublishedVersion !== null &&
      (!report.snapshotValid ||
        report.exportedVersion === null ||
        report.dbPublishedVersion > report.exportedVersion ||
        !report.isSnapshotUpToDate)
    ) {
      const syncResult = await syncPublishedFromDatabase({ onlyIfNeeded: true });
      if (syncResult.ok) {
        console.info(
          syncResult.written
            ? `[cms-sync] Refreshed local snapshot to database published v${syncResult.publishedVersion}.`
            : `[cms-sync] Local snapshot verified against database published v${syncResult.publishedVersion}.`
        );
      } else {
        console.warn(`[cms-sync] Startup snapshot refresh incomplete: ${syncResult.error ?? "unknown error"}`);
      }
      return;
    }

    console.info(
      `[cms-sync] Database v${report.dbPublishedVersion ?? 0} and local snapshot are in sync.`
    );
  } catch {
    console.warn("[cms-sync] Startup check failed cleanly; application continues using available fallback.");
  }
}
