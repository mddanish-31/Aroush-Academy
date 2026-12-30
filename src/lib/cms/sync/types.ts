import type { CmsPageData } from "@/content/types";
import type { CmsContent } from "../content";

export const CMS_SNAPSHOT_SCHEMA_VERSION = 1;

export type CmsSyncStatusCode =
  | "synced"
  | "readonly_skipped"
  | "sync_pending"
  | "sync_failed"
  | "db_unavailable"
  | "snapshot_fallback";

export type CmsContentSource =
  | "database"
  | "snapshot_fallback"
  | "initial_defaults";

export interface PublishedSnapshotPayload {
  schemaVersion: number;
  publishedVersion: number;
  exportedAt: string;
  contentChecksum: string;
  pagesChecksum: string;
  content: CmsContent;
  pages: CmsPageData[];
}

export interface CmsSyncManifest {
  schemaVersion: number;
  publishedVersion: number;
  exportedAt: string;
  contentChecksum: string;
  pagesChecksum: string;
  pagesCount: number;
  mediaCount: number;
  mediaVerifiedCount: number;
  mediaMissingIds: string[];
  mediaSyncStatus: "synced" | "partial" | "missing";
  exportStatus: "synced" | "failed";
  lastError: string | null;
}

export interface CmsPersistedSyncRecord {
  status: "synced" | "pending" | "failed";
  lastPublishedVersion: number;
  lastExportedVersion: number;
  lastExportedAt: string | null;
  contentChecksum: string | null;
  pagesChecksum: string | null;
  mediaVerifiedCount: number;
  mediaMissingIds: string[];
  lastError: string | null;
  updatedAt: string;
}

export interface CmsSyncReport {
  status: CmsSyncStatusCode;
  readOnlyRuntime: boolean;
  dbConfigured: boolean;
  dbAvailable: boolean;
  dbPublishedVersion: number | null;
  snapshotExists: boolean;
  snapshotValid: boolean;
  exportedVersion: number | null;
  lastExportedAt: string | null;
  contentChecksum: string | null;
  pagesChecksum: string | null;
  isSnapshotUpToDate: boolean;
  snapshotAheadOfDb: boolean;
  sourceGeneratedValid: boolean;
  sourceUpToDate: boolean;
  sourceExportedVersion: number | null;
  mediaVerifiedCount: number;
  mediaMissingCount: number;
  mediaMissingIds: string[];
  mediaSyncStatus: "synced" | "partial" | "missing";
  activeContentSource: CmsContentSource;
  lastError: string | null;
}
