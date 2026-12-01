import type { CmsPageData } from "@/content/types";
import { hydrateCmsContent, initialCmsContent, type CmsContent } from "./content";
import { DEFAULT_SYSTEM_PAGES } from "./defaults";
import {
  computeEnquiryCounts,
  normalizeEnquiryStatus,
  type EnquiryCounts,
  type EnquiryRecord,
  type EnquiryStatus,
} from "./enquiryStatus";
import type { MediaAssetSummary } from "./mediaStore";

const KEYS = {
  cms: "aroush_demo_cms_doc_v1",
  pages: "aroush_demo_cms_pages_v1",
  media: "aroush_demo_cms_media_v1",
  enquiries: "aroush_demo_enquiries_v1",
  audit: "aroush_demo_cms_audit_v1",
};

export interface DemoCmsRevision {
  id: string;
  version: number;
  action: string;
  createdAt: string;
  snapshot: CmsContent;
}

export interface DemoCmsDocState {
  draft: CmsContent;
  published: CmsContent;
  version: number;
  publishedVersion: number;
  history: DemoCmsRevision[];
  persisted?: boolean;
}

export interface DemoCmsAuditEntry {
  id: string;
  performedByName: string;
  actorRole: string;
  action: string;
  actionType: string;
  category: string;
  target: string;
  details: string;
  timestamp: string;
}

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("aroush-cms-updated"));
    return true;
  } catch {
    return false;
  }
}

function writeCmsStateSafe(state: DemoCmsDocState): DemoCmsDocState {
  if (safeWrite(KEYS.cms, state)) {
    return { ...state, persisted: true };
  }
  const trimmedHistory = state.history.slice(0, 3);
  const compactState: DemoCmsDocState = { ...state, history: trimmedHistory };
  if (safeWrite(KEYS.cms, compactState)) {
    return { ...compactState, persisted: true };
  }
  const minimalState: DemoCmsDocState = { ...state, history: state.history.slice(0, 1) };
  const ok = safeWrite(KEYS.cms, minimalState);
  return { ...minimalState, persisted: ok };
}

function appendDemoAudit(action: string, target: string, details: string, actionType = "UPDATE", category = "cms") {
  const existing = safeRead<DemoCmsAuditEntry[]>(KEYS.audit, []);
  const next: DemoCmsAuditEntry[] = [
    {
      id: crypto.randomUUID(),
      performedByName: "Academy Admin",
      actorRole: "academy-admin",
      action,
      actionType,
      category,
      target,
      details,
      timestamp: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, 150);
  safeWrite(KEYS.audit, next);
}

export function readDemoCmsState(): DemoCmsDocState {
  const saved = safeRead<DemoCmsDocState | null>(KEYS.cms, null);
  if (!saved) {
    return {
      draft: structuredClone(initialCmsContent),
      published: structuredClone(initialCmsContent),
      version: 1,
      publishedVersion: 1,
      history: [],
    };
  }
  return {
    draft: hydrateCmsContent(saved.draft),
    published: hydrateCmsContent(saved.published),
    version: saved.version || 1,
    publishedVersion: saved.publishedVersion || 1,
    history: Array.isArray(saved.history) ? saved.history : [],
  };
}

export function readDemoPublishedCms(): CmsContent | null {
  const saved = safeRead<DemoCmsDocState | null>(KEYS.cms, null);
  if (!saved) return null;
  return hydrateCmsContent(saved.published);
}

export function saveDemoCmsDraft(draft: CmsContent): DemoCmsDocState {
  const prev = readDemoCmsState();
  const nextVersion = prev.version + 1;
  const hydrated = hydrateCmsContent(draft);
  const nextState: DemoCmsDocState = {
    draft: hydrated,
    published: prev.published,
    version: nextVersion,
    publishedVersion: prev.publishedVersion,
    history: [
      {
        id: crypto.randomUUID(),
        version: nextVersion,
        action: "save",
        createdAt: new Date().toISOString(),
        snapshot: hydrated,
      },
      ...prev.history,
    ].slice(0, 10),
  };
  const persisted = writeCmsStateSafe(nextState);
  appendDemoAudit("cms_draft_saved", "cms:website", `Saved draft v${nextVersion}`);
  return persisted;
}

export function publishDemoCms(draft?: CmsContent): DemoCmsDocState {
  const prev = readDemoCmsState();
  const targetDraft = hydrateCmsContent(draft ?? prev.draft);
  const nextVersion = prev.version + 1;
  const nextState: DemoCmsDocState = {
    draft: targetDraft,
    published: targetDraft,
    version: nextVersion,
    publishedVersion: nextVersion,
    history: [
      {
        id: crypto.randomUUID(),
        version: nextVersion,
        action: "publish",
        createdAt: new Date().toISOString(),
        snapshot: targetDraft,
      },
      ...prev.history,
    ].slice(0, 10),
  };
  const persisted = writeCmsStateSafe(nextState);
  appendDemoAudit("cms_published", "cms:website", `Published website v${nextVersion}`);
  return persisted;
}

export function rollbackDemoCms(revisionId: string): DemoCmsDocState {
  const prev = readDemoCmsState();
  const found = prev.history.find((h) => h.id === revisionId);
  if (!found) return prev;
  const nextVersion = prev.version + 1;
  const snapshot = hydrateCmsContent(found.snapshot);
  const nextState: DemoCmsDocState = {
    draft: snapshot,
    published: snapshot,
    version: nextVersion,
    publishedVersion: nextVersion,
    history: [
      {
        id: crypto.randomUUID(),
        version: nextVersion,
        action: "rollback",
        createdAt: new Date().toISOString(),
        snapshot,
      },
      ...prev.history,
    ].slice(0, 10),
  };
  const persisted = writeCmsStateSafe(nextState);
  appendDemoAudit("cms_rolled_back", "cms:website", `Rolled back to revision ${found.version}`);
  return persisted;
}

export function readDemoPages(): CmsPageData[] {
  const saved = safeRead<CmsPageData[] | null>(KEYS.pages, null);
  if (!saved || !Array.isArray(saved)) return structuredClone(DEFAULT_SYSTEM_PAGES);
  const bySlug = new Map<string, CmsPageData>();
  for (const sys of DEFAULT_SYSTEM_PAGES) bySlug.set(sys.slug, structuredClone(sys));
  for (const page of saved) bySlug.set(page.slug, page);
  return Array.from(bySlug.values());
}

export function upsertDemoPage(page: CmsPageData): CmsPageData[] {
  const existing = readDemoPages();
  const idx = existing.findIndex((p) => p.slug === page.slug);
  const next = [...existing];
  if (idx >= 0) next[idx] = page;
  else next.push(page);
  safeWrite(KEYS.pages, next);
  appendDemoAudit(idx >= 0 ? "cms_page_updated" : "cms_page_created", `page:${page.slug}`, `Saved /${page.slug}`);
  return next;
}

export function deleteDemoPage(slug: string): CmsPageData[] {
  const next = readDemoPages().filter((p) => p.slug !== slug || p.isSystem);
  safeWrite(KEYS.pages, next);
  appendDemoAudit("cms_page_deleted", `page:${slug}`, `Deleted /${slug}`, "DELETE");
  return next;
}

export function readDemoMedia(): MediaAssetSummary[] {
  return safeRead<MediaAssetSummary[]>(KEYS.media, []);
}

export function addDemoMedia(item: MediaAssetSummary): MediaAssetSummary[] {
  const next = [item, ...readDemoMedia()];
  safeWrite(KEYS.media, next);
  appendDemoAudit("cms_media_uploaded", `media:${item.id}`, `Added ${item.filename}`, "CREATE");
  return next;
}

export function updateDemoMedia(id: string, patch: { alt?: string; caption?: string; folder?: string }): MediaAssetSummary[] {
  const next = readDemoMedia().map((m) => (m.id === id ? { ...m, ...patch } : m));
  safeWrite(KEYS.media, next);
  return next;
}

export function deleteDemoMedia(id: string): MediaAssetSummary[] {
  const next = readDemoMedia().filter((m) => m.id !== id);
  safeWrite(KEYS.media, next);
  appendDemoAudit("cms_media_deleted", `media:${id}`, `Deleted media asset`, "DELETE");
  return next;
}

export function readDemoEnquiries(): { items: EnquiryRecord[]; counts: EnquiryCounts; recent: EnquiryRecord[] } {
  const all = safeRead<EnquiryRecord[]>(KEYS.enquiries, []).map((e) => ({
    ...e,
    status: normalizeEnquiryStatus(e.status),
  }));
  return {
    items: all,
    counts: computeEnquiryCounts(all),
    recent: all.slice(0, 6),
  };
}

export function submitDemoEnquiry(payload: {
  studentName: string;
  contactNumber: string;
  email?: string;
  targetClass: string;
  targetBoard: string;
  notes?: string;
}): EnquiryRecord {
  const existing = safeRead<EnquiryRecord[]>(KEYS.enquiries, []);
  const item: EnquiryRecord = {
    id: crypto.randomUUID(),
    studentName: payload.studentName.trim(),
    contactNumber: payload.contactNumber.trim(),
    email: payload.email?.trim() || null,
    targetClass: payload.targetClass,
    targetBoard: payload.targetBoard,
    notes: payload.notes?.trim() ?? "",
    sourcePage: "/",
    status: "new",
    internalNotes: "",
    handledByName: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  safeWrite(KEYS.enquiries, [item, ...existing]);
  return item;
}

export function updateDemoEnquiry(id: string, patch: { status?: EnquiryStatus; internalNotes?: string }) {
  const next = safeRead<EnquiryRecord[]>(KEYS.enquiries, []).map((item) =>
    item.id === id
      ? {
          ...item,
          status: patch.status ?? item.status,
          internalNotes: patch.internalNotes ?? item.internalNotes,
          handledByName: "Academy Admin",
          updatedAt: new Date().toISOString(),
        }
      : item
  );
  safeWrite(KEYS.enquiries, next);
  appendDemoAudit("enquiry_updated", `enquiry:${id}`, `Updated enquiry status to ${patch.status ?? "updated"}`, "UPDATE", "admissions");
  return readDemoEnquiries();
}

export function deleteDemoEnquiry(id: string) {
  const next = safeRead<EnquiryRecord[]>(KEYS.enquiries, []).filter((item) => item.id !== id);
  safeWrite(KEYS.enquiries, next);
  appendDemoAudit("enquiry_deleted", `enquiry:${id}`, "Deleted enquiry", "DELETE", "admissions");
  return readDemoEnquiries();
}

export function readDemoCmsAudit(): DemoCmsAuditEntry[] {
  return safeRead<DemoCmsAuditEntry[]>(KEYS.audit, []);
}
