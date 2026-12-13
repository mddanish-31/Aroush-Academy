import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { collectReferencedMediaIds, hasLocalMediaAsset } from "../src/lib/cms/sync/mediaSync";
import { readValidatedSnapshot } from "../src/lib/cms/sync/snapshot";
import { verifyGeneratedContentIntegrity } from "../src/lib/cms/sync/sourceExport";
import { getCmsSyncReport, syncPublishedFromDatabase } from "../src/lib/cms/sync/syncService";

function loadEnvLocalDefaults(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const raw = readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    if (!key || key in process.env) continue;
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

async function closeDbPool(): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) return;
  try {
    const { pool } = await import("../src/db");
    await pool.end();
  } catch {
  }
}

function printSummary(label: string, fields: Record<string, unknown>): void {
  console.log(`[cms-sync] ${label}`);
  for (const [k, v] of Object.entries(fields)) {
    console.log(`  ${k}: ${Array.isArray(v) ? JSON.stringify(v) : String(v)}`);
  }
}

async function run(): Promise<number> {
  loadEnvLocalDefaults();
  const args = process.argv.slice(2);
  const command = args.find((a) => !a.startsWith("-")) ?? "verify";
  const force = args.includes("--force");
  const strictDb = args.includes("--strict-db");

  if (command === "export" || command === "sync") {
    const result = await syncPublishedFromDatabase({ force });
    const report = await getCmsSyncReport({ requireDatabaseCheck: true });
    printSummary(command === "export" ? "Export" : "Sync", {
      ok: result.ok,
      written: result.written,
      status: report.status,
      dbAvailable: report.dbAvailable,
      publishedVersion: report.dbPublishedVersion,
      exportedVersion: report.exportedVersion,
      sourceExportedVersion: report.sourceExportedVersion,
      isSnapshotUpToDate: report.isSnapshotUpToDate,
      sourceUpToDate: report.sourceUpToDate,
      mediaVerifiedCount: report.mediaVerifiedCount,
      mediaMissingCount: report.mediaMissingCount,
      lastError: result.error ?? report.lastError ?? "none",
    });
    return result.ok ? 0 : 1;
  }

  if (command === "verify") {
    const snap = readValidatedSnapshot();
    if (!snap.ok) {
      printSummary("Verify Failed", {
        reason: snap.reason,
        error: snap.error ?? "Snapshot is missing or invalid.",
      });
      return 1;
    }

    const referencedIds = collectReferencedMediaIds(snap.payload.content, snap.payload.pages);
    const localMissing = referencedIds.filter((id) => !hasLocalMediaAsset(id));
    const sourceCheck = verifyGeneratedContentIntegrity({
      publishedVersion: snap.manifest.publishedVersion,
      contentChecksum: snap.manifest.contentChecksum,
      pagesChecksum: snap.manifest.pagesChecksum,
    });
    const report = await getCmsSyncReport({ requireDatabaseCheck: Boolean(process.env.DATABASE_URL?.trim()) });

    const ok =
      report.dbAvailable
        ? report.snapshotValid &&
          report.isSnapshotUpToDate &&
          report.sourceGeneratedValid &&
          report.sourceUpToDate &&
          !report.snapshotAheadOfDb &&
          report.mediaMissingCount === 0
        : (!strictDb && snap.ok && sourceCheck.ok && localMissing.length === 0);

    printSummary(ok ? "Verify Passed" : "Verify Failed", {
      ok,
      snapshotValid: snap.ok,
      sourceGeneratedValid: sourceCheck.ok,
      publishedVersion: snap.manifest.publishedVersion,
      sourceExportedVersion: report.sourceExportedVersion ?? sourceCheck.metadata?.publishedVersion ?? null,
      dbAvailable: report.dbAvailable,
      dbPublishedVersion: report.dbPublishedVersion,
      isSnapshotUpToDate: report.dbAvailable ? report.isSnapshotUpToDate : "offline",
      sourceUpToDate: report.dbAvailable ? report.sourceUpToDate : sourceCheck.ok,
      snapshotAheadOfDb: report.snapshotAheadOfDb,
      localMediaMissing: localMissing.length,
      mediaMissingCount: report.dbAvailable ? report.mediaMissingCount : localMissing.length,
      status: report.status,
      lastError: sourceCheck.issues[0] ?? report.lastError ?? "none",
    });
    return ok ? 0 : 1;
  }

  console.error(`Unknown cms-sync command: ${command}`);
  return 1;
}

run()
  .then(async (code) => {
    await closeDbPool();
    process.exit(code);
  })
  .catch(async (error) => {
    console.error(`[cms-sync] Fatal error: ${error instanceof Error ? error.message : "unknown"}`);
    await closeDbPool();
    process.exit(1);
  });
