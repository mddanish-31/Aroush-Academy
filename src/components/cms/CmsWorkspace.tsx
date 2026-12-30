"use client";

import React, {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Compass,
  Eye,
  FileText,
  Globe,
  Inbox,
  LayoutDashboard,
  Layers,
  Palette,
  PanelBottom,
  RotateCcw,
  Save,
  Send,
  UserCog,
} from "lucide-react";
import type { CmsPageData } from "@/content/types";
import type { CmsSyncReport } from "@/lib/cms/sync/types";
import { useAuth } from "@/lib/auth/AuthContext";
import { isServerAuthMode } from "@/lib/auth/mode";
import { initialCmsContent, validateFooterSiteSettings, type CmsContent } from "@/lib/cms/content";
import {
  addDemoMedia,
  deleteDemoEnquiry,
  deleteDemoMedia,
  deleteDemoPage,
  publishDemoCms,
  readDemoCmsState,
  readDemoEnquiries,
  readDemoMedia,
  readDemoPages,
  rollbackDemoCms,
  saveDemoCmsDraft,
  updateDemoEnquiry,
  updateDemoMedia,
  upsertDemoPage,
} from "@/lib/cms/demoClient";
import type {
  EnquiryCounts,
  EnquiryRecord,
  EnquiryStatus,
} from "@/lib/cms/enquiryStatus";
import type { MediaAssetSummary } from "@/lib/cms/mediaStore";
import { WorkspaceSectionTransition } from "@/components/common/WorkspaceSectionTransition";
import { CmsAccountTab } from "./sections/CmsAccountTab";
import { CmsDashboardTab } from "./sections/CmsDashboardTab";
import { CmsDesignTab } from "./sections/CmsDesignTab";
import { CmsEnquiriesTab } from "./sections/CmsEnquiriesTab";
import { CmsFooterManager } from "./sections/CmsFooterManager";
import {
  CmsHomepageTab,
  type HomepageCmsSubTab,
} from "./sections/CmsHomepageTab";
import { CmsNavigationManager } from "./sections/CmsNavigationManager";
import { CmsPagesManager } from "./sections/CmsPagesManager";
import {
  CmsSeoSettingsTab,
  type CmsRevisionRow,
} from "./sections/CmsSeoSettingsTab";

type GroupId =
  | "dashboard"
  | "homepage"
  | "footer"
  | "navigation"
  | "pages"
  | "enquiries"
  | "design"
  | "seo"
  | "account";

interface SidebarGroup {
  id: GroupId;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  subs?: { id: string; label: string }[];
}

const SIDEBAR_GROUPS: SidebarGroup[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  {
    id: "homepage",
    label: "Homepage CMS",
    icon: Layers,
    subs: [
      { id: "overview", label: "Overview & Order" },
      { id: "courses", label: "1. Academic Programs" },
      { id: "what-we-teach", label: "2. What We Teach" },
      { id: "methodology", label: "3. Teaching Methodology" },
      { id: "why-choose", label: "4. Why Choose Us" },
      { id: "faculty", label: "5. Faculty" },
      { id: "experience", label: "6. Academy Experience" },
      { id: "faqs", label: "7. FAQ" },
      { id: "enquiry", label: "8. Admissions Enquiry" },
      { id: "reviews", label: "Optional: Reviews" },
      { id: "hero-protected", label: "Hero (Protected)" },
      { id: "custom", label: "Custom Blocks" },
    ],
  },
  { id: "footer", label: "Footer Manager", icon: PanelBottom },
  { id: "navigation", label: "Header Navigation", icon: Compass },
  { id: "pages", label: "Pages", icon: Globe },
  {
    id: "enquiries",
    label: "Enquiries & Forms",
    icon: Inbox,
    subs: [
      { id: "inbox", label: "Enquiries" },
      { id: "settings", label: "Form Settings" },
    ],
  },
  {
    id: "design",
    label: "Design",
    icon: Palette,
    subs: [
      { id: "theme", label: "Colours & Fonts" },
      { id: "branding", label: "Branding" },
      { id: "media", label: "Media Library" },
    ],
  },
  {
    id: "seo",
    label: "SEO & Settings",
    icon: FileText,
    subs: [
      { id: "seo", label: "SEO" },
      { id: "contact", label: "Contact Details" },
      { id: "general", label: "General Settings" },
    ],
  },
  {
    id: "account",
    label: "Account",
    icon: UserCog,
    subs: [{ id: "profile", label: "Profile & Security" }],
  },
];

const DEFAULT_SUB: Record<GroupId, string> = {
  dashboard: "overview",
  homepage: "overview",
  footer: "footer",
  navigation: "header",
  pages: "pages",
  enquiries: "inbox",
  design: "theme",
  seo: "seo",
  account: "profile",
};

const emptySubscribe = () => () => {};

export function CmsWorkspace() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();
  const serverMode = isServerAuthMode();

  const notifyServerLiveUpdate = useCallback(() => {
    router.refresh();
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const channel = new BroadcastChannel("aroush-cms-sync");
        channel.postMessage("refresh");
        channel.close();
      } catch {
        return;
      }
    }
  }, [router]);
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const isAdmin = user?.role === "academy-admin";
  const isAuthorizedRole =
    user?.role === "academy-admin" || user?.role === "developer";
  const visibleGroups =
    user?.role === "developer"
      ? SIDEBAR_GROUPS.filter((g) => g.id !== "enquiries")
      : SIDEBAR_GROUPS;

  const [group, setGroup] = useState<GroupId>("dashboard");
  const [sub, setSub] = useState<string>("overview");
  const [draft, setDraft] = useState<CmsContent>(initialCmsContent);
  const [publishedContent, setPublishedContent] =
    useState<CmsContent>(initialCmsContent);
  const [version, setVersion] = useState(1);
  const [publishedVersion, setPublishedVersion] = useState(1);
  const [history, setHistory] = useState<CmsRevisionRow[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState("");
  const [syncReport, setSyncReport] = useState<CmsSyncReport | null>(null);

  const [pages, setPages] = useState<CmsPageData[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetSummary[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [enquiryCounts, setEnquiryCounts] = useState<EnquiryCounts>({
    total: 0,
    newCount: 0,
    contactedCount: 0,
    followUpCount: 0,
    enrolledCount: 0,
    closedCount: 0,
  });

  const loadAllData = useCallback(async () => {
    if (!serverMode && (!isAuthenticated || !user || !isAuthorizedRole)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    if (!serverMode) {
      const cmsState = readDemoCmsState();
      const enqState = readDemoEnquiries();
      setDraft(cmsState.draft);
      setPublishedContent(cmsState.published);
      setVersion(cmsState.version);
      setPublishedVersion(cmsState.publishedVersion);
      setHistory(
        cmsState.history.map((h) => ({
          id: h.id,
          version: h.version,
          action: h.action,
          createdAt: h.createdAt,
        })),
      );
      setPages(readDemoPages());
      setMediaAssets(readDemoMedia());
      setEnquiries(enqState.items);
      setEnquiryCounts(enqState.counts);
      setDirty(false);
      setLoading(false);
      setStatusMessage(
        cmsState.version === cmsState.publishedVersion
          ? "Browser-only Demo Preview (localStorage only - not saved to PostgreSQL or source files)"
          : "Unpublished browser-only draft in localStorage (Demo Preview)",
      );
      return;
    }

    try {
      const [cmsRes, pagesRes, mediaRes, syncRes, enqRes] = await Promise.all([
        fetch("/api/cms", { cache: "no-store" }),
        fetch("/api/cms/pages", { cache: "no-store" }),
        fetch("/api/cms/media", { cache: "no-store" }),
        fetch("/api/cms/sync", { cache: "no-store" }),
        isAdmin
          ? fetch("/api/admin/enquiries", { cache: "no-store" })
          : Promise.resolve(null),
      ]);
      let fetchedSyncReport: CmsSyncReport | null = null;
      if (syncRes.ok) {
        const sData = await syncRes.json().catch(() => null);
        if (sData?.report) {
          fetchedSyncReport = sData.report as CmsSyncReport;
          setSyncReport(fetchedSyncReport);
        }
      }
      if (cmsRes.ok) {
        const cmsData = await cmsRes.json();
        setDraft(cmsData.draft);
        setPublishedContent(cmsData.published ?? cmsData.draft);
        setVersion(cmsData.version ?? 1);
        setPublishedVersion(cmsData.publishedVersion ?? 1);
        setHistory(Array.isArray(cmsData.history) ? cmsData.history : []);
        if (cmsData.version !== cmsData.publishedVersion) {
          setStatusMessage("Unpublished draft saved in PostgreSQL database");
        } else if (fetchedSyncReport?.status === "sync_failed") {
          setStatusMessage("Published in PostgreSQL database, but source snapshot export failed.");
        } else if (fetchedSyncReport?.status === "readonly_skipped") {
          setStatusMessage("Published live in PostgreSQL database (source snapshot sync skipped on read-only host).");
        } else if (fetchedSyncReport?.status === "sync_pending") {
          setStatusMessage("Published in PostgreSQL database; source snapshot synchronization pending.");
        } else {
          setStatusMessage("Published in PostgreSQL database and synced with generated source snapshot");
        }
      }
      if (pagesRes.ok) {
        const pData = await pagesRes.json();
        setPages(Array.isArray(pData.pages) ? pData.pages : []);
      }
      if (mediaRes.ok) {
        const mData = await mediaRes.json();
        setMediaAssets(Array.isArray(mData.assets) ? mData.assets : []);
      }
      if (enqRes && enqRes.ok) {
        const eData = await enqRes.json();
        setEnquiries(Array.isArray(eData.items) ? eData.items : []);
        if (eData.counts) setEnquiryCounts(eData.counts);
      }
      setDirty(false);
    } catch {
      setStatusMessage("Some CMS data could not be loaded. Refresh to retry.");
    } finally {
      setLoading(false);
    }
  }, [serverMode, isAuthenticated, user, isAuthorizedRole, isAdmin]);

  const refreshEnquiries = useCallback(async () => {
    if (!serverMode) {
      if (!isAuthenticated || !user || !isAuthorizedRole) return;
      const enqState = readDemoEnquiries();
      setEnquiries(enqState.items);
      setEnquiryCounts(enqState.counts);
      return;
    }
    if (!isAdmin) return;
    try {
      const enqRes = await fetch("/api/admin/enquiries", { cache: "no-store" });
      if (enqRes.ok) {
        const eData = await enqRes.json();
        setEnquiries(Array.isArray(eData.items) ? eData.items : []);
        if (eData.counts) setEnquiryCounts(eData.counts);
      }
    } catch {
      return;
    }
  }, [serverMode, isAuthenticated, user, isAuthorizedRole, isAdmin]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (group === "enquiries" || group === "dashboard") {
        void refreshEnquiries();
      }
    }, 0);
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === "aroush_demo_enquiries_v1") {
        void refreshEnquiries();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", onStorage);
    };
  }, [group, sub, refreshEnquiries]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) void loadAllData();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loadAllData]);

  function navigate(nextGroup: string, nextSub?: string) {
    const g = (
      visibleGroups.some((s) => s.id === nextGroup) ? nextGroup : "dashboard"
    ) as GroupId;
    setGroup(g);
    setSub(nextSub ?? DEFAULT_SUB[g]);
  }

  function handleDraftChange(next: CmsContent) {
    setDraft(next);
    setDirty(true);
    setStatusMessage("Unsaved edits in workspace");
  }

  async function saveDraftNow(targetDraft: CmsContent = draft): Promise<{
    ok: boolean;
    savedVersion: number;
  }> {
    const footerErrs = validateFooterSiteSettings(targetDraft.site, {
      allowDataImage: !serverMode,
    });
    if (footerErrs.length > 0) {
      setStatusMessage(footerErrs[0]);
      return { ok: false, savedVersion: version };
    }
    setBusy(true);
    if (!serverMode) {
      const next = saveDemoCmsDraft(targetDraft);
      if (next.persisted === false) {
        setStatusMessage(
          "Browser storage quota reached. Remove large uploaded images before saving.",
        );
        setBusy(false);
        return { ok: false, savedVersion: version };
      }
      setDraft(next.draft);
      setPublishedContent(next.published);
      setVersion(next.version);
      setPublishedVersion(next.publishedVersion);
      setHistory(
        next.history.map((h) => ({
          id: h.id,
          version: h.version,
          action: h.action,
          createdAt: h.createdAt,
        })),
      );
      setDirty(false);
      setStatusMessage("Draft saved in browser storage only (Demo Preview - not persisted to PostgreSQL or source files).");
      setBusy(false);
      return { ok: true, savedVersion: next.version };
    }
    try {
      const res = await fetch("/api/cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", version, draft: targetDraft }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        if (res.status === 409) {
          await loadAllData();
          setStatusMessage(
            "Another update changed the draft version. Reloaded latest draft.",
          );
        } else {
          setStatusMessage(
            "Invalid fields prevented saving draft. Check URLs and hex color codes.",
          );
        }
        setBusy(false);
        return { ok: false, savedVersion: version };
      }
      setVersion(data.version);
      setPublishedVersion(data.publishedVersion);
      setDirty(false);
      setStatusMessage("Draft saved in PostgreSQL database (unpublished).");
      await loadAllData();
      setBusy(false);
      return { ok: true, savedVersion: data.version };
    } catch {
      setStatusMessage("Could not save draft.");
      setBusy(false);
      return { ok: false, savedVersion: version };
    }
  }

  async function revertToPublished() {
    const reverted = structuredClone(publishedContent);
    setDraft(reverted);
    const saved = await saveDraftNow(reverted);
    if (saved.ok) {
      setStatusMessage("Reverted draft to published content.");
    }
  }

  async function publishLive() {
    const footerErrs = validateFooterSiteSettings(draft.site, {
      allowDataImage: !serverMode,
    });
    if (footerErrs.length > 0) {
      setStatusMessage(footerErrs[0]);
      return;
    }
    setBusy(true);
    if (!serverMode) {
      const next = publishDemoCms(draft);
      if (next.persisted === false) {
        setStatusMessage(
          "Browser storage quota reached. Remove large uploaded images before publishing.",
        );
        setBusy(false);
        return;
      }
      setDraft(next.draft);
      setPublishedContent(next.published);
      setVersion(next.version);
      setPublishedVersion(next.publishedVersion);
      setHistory(
        next.history.map((h) => ({
          id: h.id,
          version: h.version,
          action: h.action,
          createdAt: h.createdAt,
        })),
      );
      setDirty(false);
      setStatusMessage("Published to browser-only Demo Preview (localStorage only - not persisted to PostgreSQL or source files).");
      setBusy(false);
      return;
    }
    try {
      let currentVersion = version;
      if (dirty || currentVersion === 0) {
        const saveRes = await fetch("/api/cms", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save",
            version: currentVersion,
            draft,
          }),
        });
        const saveData = await saveRes.json();
        if (!saveRes.ok || !saveData?.ok) {
          if (saveRes.status === 409) {
            await loadAllData();
            setStatusMessage(
              "Another update changed the draft version. Reloaded latest draft.",
            );
          } else {
            setStatusMessage(
              "Could not save pending changes before publishing. Check URLs and color values.",
            );
          }
          setBusy(false);
          return;
        }
        currentVersion = saveData.version;
      }

      const pubRes = await fetch("/api/cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish", version: currentVersion }),
      });
      const pubData = await pubRes.json();
      if (!pubRes.ok || !pubData?.ok) {
        if (pubRes.status === 409) await loadAllData();
        setStatusMessage(pubData?.detail || "Publish could not be completed.");
      } else {
        setDirty(false);
        await loadAllData();
        if (pubData.sync && !pubData.sync.ok) {
          setStatusMessage("Published in PostgreSQL database, but source snapshot export failed. Retry sync in Dashboard.");
        } else if (pubData.sync?.skippedReadOnly) {
          setStatusMessage("Published live in PostgreSQL database. Source snapshot sync skipped on read-only host.");
        } else {
          setStatusMessage("Published live in PostgreSQL database and synced with generated source snapshot.");
        }
        notifyServerLiveUpdate();
      }
    } catch {
      setStatusMessage("Publish request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRollback(revisionId: string) {
    setBusy(true);
    if (!serverMode) {
      const next = rollbackDemoCms(revisionId);
      setDraft(next.draft);
      setPublishedContent(next.published);
      setVersion(next.version);
      setPublishedVersion(next.publishedVersion);
      setHistory(
        next.history.map((h) => ({
          id: h.id,
          version: h.version,
          action: h.action,
          createdAt: h.createdAt,
        })),
      );
      setDirty(false);
      setStatusMessage("Restored revision in browser-only Demo Preview (localStorage).");
      setBusy(false);
      return;
    }
    try {
      const res = await fetch("/api/cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rollback", version, revisionId }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        await loadAllData();
        if (data.sync && !data.sync.ok) {
          setStatusMessage("Version restored in PostgreSQL database, but source snapshot export failed.");
        } else if (data.sync?.skippedReadOnly) {
          setStatusMessage("Version restored and published in PostgreSQL database. Source snapshot sync skipped on read-only host.");
        } else {
          setStatusMessage("Version restored in PostgreSQL database, published, and synced.");
        }
        notifyServerLiveUpdate();
      } else {
        setStatusMessage(data?.detail || "Could not restore selected version.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRetrySync() {
    if (!serverMode) return;
    setSyncBusy(true);
    try {
      const res = await fetch("/api/cms/sync", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (data?.report) {
        setSyncReport(data.report as CmsSyncReport);
      }
      if (res.ok && data?.ok) {
        if (data.skippedReadOnly) {
          setStatusMessage("PostgreSQL database is live; source snapshot export skipped on read-only host.");
        } else {
          setStatusMessage("Generated source snapshot synchronized with published PostgreSQL content.");
        }
        notifyServerLiveUpdate();
      } else {
        setStatusMessage(data?.report?.lastError || data?.error || "Synchronization failed.");
      }
    } catch {
      setStatusMessage("Synchronization request failed.");
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleSavePage(page: CmsPageData): Promise<boolean> {
    if (!serverMode) {
      setPages(upsertDemoPage(page));
      return true;
    }
    const res = await fetch("/api/cms/pages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(page),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) return false;
    await loadAllData();
    if (data.sync && !data.sync.ok) {
      setStatusMessage("Page saved in PostgreSQL database, but source snapshot sync failed.");
    } else if (data.sync?.skippedReadOnly) {
      setStatusMessage("Page saved in PostgreSQL database. Source snapshot sync skipped on read-only host.");
    }
    notifyServerLiveUpdate();
    return true;
  }

  async function handleDeletePage(slug: string): Promise<boolean> {
    if (!serverMode) {
      setPages(deleteDemoPage(slug));
      return true;
    }
    const res = await fetch(`/api/cms/pages?slug=${encodeURIComponent(slug)}`, {
      method: "DELETE",
    });
    if (!res.ok) return false;
    await loadAllData();
    notifyServerLiveUpdate();
    return true;
  }

  async function readAndCompressDemoImage(file: File): Promise<string> {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string" && reader.result.length > 0) {
          resolve(reader.result);
        } else {
          reject(new Error("Could not read selected file."));
        }
      };
      reader.onerror = () => reject(new Error("Could not read selected file."));
      reader.readAsDataURL(file);
    });

    if (
      file.size <= 140 * 1024 ||
      file.type === "image/gif" ||
      file.type === "image/x-icon"
    ) {
      return rawDataUrl;
    }

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Invalid image file."));
        el.src = rawDataUrl;
      });
      const maxDim = 1200;
      const scale = Math.min(
        1,
        maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
      canvas.height = Math.max(
        1,
        Math.round((img.naturalHeight || 600) * scale),
      );
      const ctx = canvas.getContext("2d");
      if (!ctx) return rawDataUrl;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL("image/jpeg", 0.84);
      return compressed.length < rawDataUrl.length ? compressed : rawDataUrl;
    } catch {
      return rawDataUrl;
    }
  }

  async function handleUploadMedia(
    file: File,
    folder: string,
    alt?: string,
    caption?: string,
  ): Promise<MediaAssetSummary | null> {
    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      "image/x-icon",
      "image/vnd.microsoft.icon",
    ];
    if (!allowedTypes.includes(file.type)) {
      throw new Error(
        "Unsupported image format. Upload PNG, JPEG, WEBP, GIF, or ICO.",
      );
    }
    if (file.size === 0 || file.size > 2 * 1024 * 1024) {
      throw new Error("Image must be between 1 byte and 2 MB.");
    }
    if (!serverMode) {
      const dataUrl = await readAndCompressDemoImage(file);
      const item: MediaAssetSummary = {
        id: crypto.randomUUID(),
        filename: file.name,
        url: dataUrl,
        alt: alt || file.name,
        caption: caption || "",
        mimeType: file.type || "image/png",
        byteSize: file.size,
        width: 1200,
        height: 800,
        folder,
        createdAt: new Date().toISOString(),
      };
      setMediaAssets(addDemoMedia(item));
      return item;
    }

    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", folder);
    if (alt) fd.append("alt", alt);
    if (caption) fd.append("caption", caption);

    const res = await fetch("/api/cms/media", { method: "POST", body: fd });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data.asset) {
      throw new Error(data?.error || "Media upload failed.");
    }
    setMediaAssets((prev) => [data.asset, ...prev]);
    return data.asset as MediaAssetSummary;
  }

  async function handleUpdateMediaMeta(
    id: string,
    patch: { alt?: string; caption?: string; folder?: string },
  ): Promise<boolean> {
    if (!serverMode) {
      setMediaAssets(updateDemoMedia(id, patch));
      return true;
    }
    const res = await fetch("/api/cms/media", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) return false;
    await loadAllData();
    return true;
  }

  async function handleDeleteMedia(id: string): Promise<boolean> {
    if (!serverMode) {
      setMediaAssets(deleteDemoMedia(id));
      return true;
    }
    const res = await fetch(`/api/cms/media?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setStatusMessage(data?.error || "Could not delete media asset.");
      return false;
    }
    setMediaAssets((prev) => prev.filter((a) => a.id !== id));
    return true;
  }

  async function handleUpdateEnquiry(
    id: string,
    patch: { status?: EnquiryStatus; internalNotes?: string },
  ) {
    if (!serverMode) {
      const next = updateDemoEnquiry(id, patch);
      setEnquiries(next.items);
      setEnquiryCounts(next.counts);
      return;
    }
    const res = await fetch("/api/admin/enquiries", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      await loadAllData();
    } else {
      setStatusMessage("Could not update enquiry status.");
    }
  }

  async function handleDeleteEnquiry(id: string) {
    if (!serverMode) {
      const next = deleteDemoEnquiry(id);
      setEnquiries(next.items);
      setEnquiryCounts(next.counts);
      return;
    }
    const res = await fetch(
      `/api/admin/enquiries?id=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      await loadAllData();
    } else {
      setStatusMessage("Could not delete enquiry.");
    }
  }

  if (!serverMode && !isHydrated) {
    return (
      <div role="status" style={{ padding: "var(--space-8)" }}>
        Loading CMS workspace...
      </div>
    );
  }

  if (!serverMode && (!isAuthenticated || !user || !isAuthorizedRole)) {
    return (
      <div style={{ maxWidth: 640, margin: "64px auto", padding: 24 }}>
        <div
          role="alert"
          style={{
            padding: 24,
            borderRadius: "var(--radius-lg)",
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            alignItems: "flex-start",
          }}
        >
          <h1 style={{ margin: 0 }}>
            {isAuthenticated
              ? "Access restricted"
              : "Administrator sign-in required"}
          </h1>
          <p style={{ margin: 0 }}>
            Only an authorized Academy Administrator or Developer account can
            access website management.
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {!isAuthenticated ? (
              <Link href="/login" className="btn-primary">
                Sign In
              </Link>
            ) : (
              <Link href="/dashboard" className="btn-primary">
                Return to Workspace
              </Link>
            )}
            <Link href="/" className="btn-secondary">
              Public Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeGroup =
    visibleGroups.find((g) => g.id === group) ?? visibleGroups[0];
  const hasUnpublished = dirty || version > publishedVersion;

  return (
    <div className="cms-shell">
      <aside className="cms-sidebar" aria-label="CMS Sidebar Navigation">
        <div
          style={{
            marginBottom: "var(--space-5)",
            paddingBottom: "var(--space-4)",
            borderBottom: "1px solid var(--sidebar-border)",
          }}
        >
          <div
            style={{
              fontSize: "11px",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "var(--sidebar-text-muted)",
              fontWeight: 600,
            }}
          >
            Website Manager
          </div>
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "1.25rem",
              fontWeight: 700,
              color: "var(--sidebar-text)",
              marginTop: "2px",
            }}
          >
            {draft.site.siteName}
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "var(--sidebar-text-muted)",
              marginTop: "4px",
            }}
          >
            {user?.name ?? "Academy Admin"}
          </div>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {visibleGroups.map((item) => {
            const Icon = item.icon;
            const isActive = group === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => navigate(item.id)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "var(--radius-md)",
                    border: "none",
                    backgroundColor: isActive
                      ? "var(--sidebar-active-bg)"
                      : "transparent",
                    color: isActive
                      ? "var(--sidebar-active-text)"
                      : "var(--sidebar-text)",
                    fontWeight: isActive ? 700 : 500,
                    fontSize: "var(--text-sm)",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                  {item.id === "enquiries" && enquiryCounts.newCount > 0 && (
                    <span
                      style={{
                        marginLeft: "auto",
                        padding: "1px 6px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--brand-brick)",
                        color: "var(--brand-white)",
                        fontSize: "11px",
                        fontWeight: 700,
                      }}
                    >
                      {enquiryCounts.newCount}
                    </span>
                  )}
                </button>
                {isActive && item.subs && item.subs.length > 1 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                      marginTop: "4px",
                      paddingLeft: "26px",
                    }}
                  >
                    {item.subs.map((subItem) => {
                      const subSelected = sub === subItem.id;
                      return (
                        <button
                          key={subItem.id}
                          type="button"
                          onClick={() => setSub(subItem.id)}
                          style={{
                            textAlign: "left",
                            padding: "6px 10px",
                            borderRadius: "var(--radius-sm)",
                            border: "none",
                            backgroundColor: subSelected
                              ? "var(--sidebar-hover-bg)"
                              : "transparent",
                            color: subSelected
                              ? "var(--sidebar-text)"
                              : "var(--sidebar-text-muted)",
                            fontWeight: subSelected ? 700 : 500,
                            fontSize: "13px",
                            cursor: "pointer",
                          }}
                        >
                          {subItem.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div
          style={{
            marginTop: "var(--space-6)",
            paddingTop: "var(--space-4)",
            borderTop: "1px solid var(--sidebar-border)",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <Link
            href="/dashboard"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              color: "var(--sidebar-text-muted)",
              fontSize: "13px",
              textDecoration: "none",
              padding: "6px 4px",
            }}
          >
            <ArrowLeft size={14} />
            <span>Back to Academy Portal</span>
          </Link>
        </div>
      </aside>

      <div className="cms-main">
        <header
          style={{
            backgroundColor: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-lg)",
            padding: "var(--space-4) var(--space-5)",
            marginBottom: "var(--space-6)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-4)",
            flexWrap: "wrap",
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "var(--text-2xl)",
                color: "var(--brand-ink)",
                margin: 0,
              }}
            >
              {activeGroup.label}
            </h1>
            <p
              role="status"
              style={{
                margin: "2px 0 0 0",
                fontSize: "13px",
                color: hasUnpublished
                  ? "var(--brand-brick-dark)"
                  : "var(--color-text-secondary)",
                fontWeight: hasUnpublished ? 600 : 400,
              }}
            >
              {loading ? "Loading CMS workspace..." : statusMessage}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              gap: "var(--space-2)",
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <a
              href={serverMode ? "/developer/preview" : "/"}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
              style={{
                fontSize: "var(--text-xs)",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <Eye size={14} />
              <span>{serverMode ? "Preview Draft" : "View Website"}</span>
            </a>
            {hasUnpublished && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy || loading}
                onClick={() => {
                  void revertToPublished();
                }}
                style={{ fontSize: "var(--text-xs)" }}
              >
                <RotateCcw size={14} />
                <span>Revert to Published</span>
              </button>
            )}
            <button
              type="button"
              className="btn-soft"
              disabled={busy || loading}
              onClick={() => {
                void saveDraftNow();
              }}
              style={{ fontSize: "var(--text-xs)" }}
            >
              <Save size={14} />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || loading}
              onClick={() => {
                void publishLive();
              }}
              style={{ fontSize: "var(--text-xs)" }}
            >
              <Send size={14} />
              <span>{busy ? "Publishing..." : "Publish Live"}</span>
            </button>
          </div>
        </header>

        {activeGroup.subs && activeGroup.subs.length > 1 && (
          <div
            style={{
              display: "flex",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "var(--space-5)",
            }}
          >
            {activeGroup.subs.map((subItem) => (
              <button
                key={subItem.id}
                type="button"
                onClick={() => setSub(subItem.id)}
                className={sub === subItem.id ? "btn-accent" : "btn-secondary"}
                style={{ fontSize: "var(--text-xs)", padding: "7px 14px" }}
              >
                {subItem.label}
              </button>
            ))}
          </div>
        )}

        <WorkspaceSectionTransition transitionKey={`${group}:${sub}`}>
          {group === "dashboard" && (
            <CmsDashboardTab
              draft={draft}
              hasUnpublishedChanges={hasUnpublished}
              version={version}
              publishedVersion={publishedVersion}
              enquiryCounts={enquiryCounts}
              recentEnquiries={enquiries.slice(0, 5)}
              pagesCount={pages.length}
              pages={pages}
              mediaCount={mediaAssets.length}
              onNavigate={navigate}
              onQuickStatusChange={async (id, nextStatus) => {
                await handleUpdateEnquiry(id, { status: nextStatus });
              }}
              onPublish={publishLive}
              busy={busy}
              canManageEnquiries={!serverMode || isAdmin}
              syncReport={syncReport}
              syncBusy={syncBusy}
              serverMode={serverMode}
              onRetrySync={handleRetrySync}
            />
          )}

          {group === "homepage" && (
            <CmsHomepageTab
              subTab={(sub as HomepageCmsSubTab) || "overview"}
              draft={draft}
              onUpdateDraft={handleDraftChange}
              mediaAssets={mediaAssets}
              onUploadFile={(file, folder) => handleUploadMedia(file, folder)}
              onSelectSubTab={(nextSub) => setSub(nextSub)}
              onJumpSection={navigate}
            />
          )}

          {group === "footer" && (
            <CmsFooterManager
              draft={draft}
              publishedContent={publishedContent}
              onUpdateDraft={handleDraftChange}
              onRevertToPublished={() => void revertToPublished()}
              onSaveDraft={() => saveDraftNow()}
              onPublish={() => publishLive()}
              mediaAssets={mediaAssets}
              onUploadFile={(file, folder) => handleUploadMedia(file, folder)}
              isServerMode={serverMode}
              hasUnpublished={hasUnpublished}
              busy={busy}
              showActions={false}
            />
          )}

          {group === "navigation" && (
            <CmsNavigationManager
              draft={draft}
              onUpdateDraft={handleDraftChange}
            />
          )}

          {group === "pages" && (
            <CmsPagesManager
              pages={pages}
              onSavePage={handleSavePage}
              onDeletePage={handleDeletePage}
              onJumpSection={navigate}
            />
          )}

          {group === "enquiries" && (!serverMode || isAdmin) && (
            <CmsEnquiriesTab
              subTab={(sub as "inbox" | "settings") || "inbox"}
              draft={draft}
              onUpdateDraft={handleDraftChange}
              enquiries={enquiries}
              onUpdateEnquiry={handleUpdateEnquiry}
              onDeleteEnquiry={handleDeleteEnquiry}
              isServerMode={serverMode}
            />
          )}

          {group === "design" && (
            <CmsDesignTab
              subTab={(sub as "theme" | "branding" | "media") || "theme"}
              draft={draft}
              onUpdateDraft={handleDraftChange}
              mediaAssets={mediaAssets}
              onUploadFile={handleUploadMedia}
              onUpdateMediaMeta={handleUpdateMediaMeta}
              onDeleteMedia={handleDeleteMedia}
            />
          )}

          {group === "seo" && (
            <CmsSeoSettingsTab
              subTab={(sub as "seo" | "contact" | "general") || "seo"}
              draft={draft}
              onUpdateDraft={handleDraftChange}
              mediaAssets={mediaAssets}
              onUploadFile={(file, folder) => handleUploadMedia(file, folder)}
              history={history}
              onRollback={handleRollback}
              busy={busy}
            />
          )}

          {group === "account" && <CmsAccountTab isServerMode={serverMode} />}
        </WorkspaceSectionTransition>
      </div>

      <style jsx>{`
        .cms-shell {
          display: flex;
          min-height: calc(100vh - 72px);
          background: var(--color-bg);
        }
        .cms-sidebar {
          width: 268px;
          flex-shrink: 0;
          padding: var(--space-5);
          background: var(--sidebar-bg);
          color: var(--sidebar-text);
          border-right: 1px solid var(--sidebar-border);
        }
        .cms-main {
          flex: 1;
          min-width: 0;
          padding: var(--space-6);
        }
        @media (max-width: 900px) {
          .cms-shell {
            flex-direction: column;
          }
          .cms-sidebar {
            width: 100%;
            border-right: 0;
            border-bottom: 1px solid var(--sidebar-border);
          }
          .cms-main {
            padding: var(--space-4);
          }
        }
      `}</style>
    </div>
  );
}
