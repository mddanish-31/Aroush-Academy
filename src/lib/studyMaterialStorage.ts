

import type {
  UserRole,
  StudyMaterialItem,
  StudyMaterialType,
  MaterialPublicationStatus,
} from "@/types";
import {
  DEMO_STORAGE_KEYS,
  getDemoStorage,
  setDemoStorage,
} from "@/lib/demoStorage";
import { SAMPLE_MATERIALS } from "@/data/dashboardModulesData";
import {
  SUPPORTED_FILE_EXTENSIONS,
  SUPPORTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  type FileValidationResult,
  validateStudyMaterialFile,
  formatFileSize,
  normalizeSubject,
  subjectsMatch,
  sanitizeMaterialBatchIds,
  isUnscopedAllBatchesName,
  isAllClassesGrade,
  isAllClassesAndAllBatchesMaterial,
} from "@/lib/studyMaterialUtils";

export {
  SUPPORTED_FILE_EXTENSIONS,
  SUPPORTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  type FileValidationResult,
  validateStudyMaterialFile,
  formatFileSize,
  normalizeSubject,
  subjectsMatch,
  sanitizeMaterialBatchIds,
  isUnscopedAllBatchesName,
  isAllClassesGrade,
  isAllClassesAndAllBatchesMaterial,
};

export const DEFAULT_STUDY_MATERIAL_TYPES: string[] = [
  "PDF Notes",
  "Formula Sheet",
  "Worksheet",
  "Practice Paper",
  "Assignment",
  "Handout",
];

export interface UploadStudyMaterialOptions {
  file: File;
  metadata: {
    title: string;
    subject: string;
    classGrade: string;
    batchName?: string;
    type: StudyMaterialType;
    description?: string;
    teacherId: string;
    uploadedBy: string;
    status: MaterialPublicationStatus;
  };
}

export interface UploadStudyMaterialResult {
  success: boolean;
  item?: StudyMaterialItem;
  error?: string;
  isSimulated: boolean;
  storageNotice: string;
}


const DB_NAME = "aroush_study_materials_db";
const DB_VERSION = 1;
const STORE_NAME = "files";

interface StoredFileRecord {
  id: string; 
  fileName: string;
  fileType: string;
  blob: Blob;
  updatedAt: number;
}

function openMaterialsDB(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function persistBinaryFile(
  id: string,
  file: Blob,
  fileName: string,
  fileType: string
): Promise<boolean> {
  const db = await openMaterialsDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: StoredFileRecord = {
        id,
        fileName,
        fileType,
        blob: file,
        updatedAt: Date.now(),
      };
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getBinaryFile(id: string): Promise<StoredFileRecord | null> {
  const db = await openMaterialsDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredFileRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteBinaryFile(id: string): Promise<boolean> {
  const db = await openMaterialsDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}


export interface StudyMaterialStorageService {
  getMaterials(): StudyMaterialItem[];
  saveMaterial(item: StudyMaterialItem): StudyMaterialItem[];
  deleteMaterial(id: string): StudyMaterialItem[];
  uploadFile(options: UploadStudyMaterialOptions): Promise<UploadStudyMaterialResult>;
  downloadFile(item: StudyMaterialItem): Promise<boolean>;
  hasActiveSessionFile(id: string): boolean;
  getFileUrl(id: string): string | null;
  hydrateStoredFiles(): Promise<string[]>;
  getAvailableFileIds(): string[];
}


const clientFileBlobMap = new Map<string, { blob: Blob; url: string; fileName: string }>();


export const demoStudyMaterialStorage: StudyMaterialStorageService = {
  getMaterials(): StudyMaterialItem[] {
    return getDemoStorage<StudyMaterialItem[]>(
      DEMO_STORAGE_KEYS.STUDY_MATERIALS,
      SAMPLE_MATERIALS
    );
  },

  saveMaterial(item: StudyMaterialItem): StudyMaterialItem[] {
    const current = this.getMaterials();
    const existingIndex = current.findIndex((m) => m.id === item.id);
    let next: StudyMaterialItem[];
    if (existingIndex >= 0) {
      next = [...current];
      next[existingIndex] = item;
    } else {
      next = [item, ...current];
    }
    setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("aroush-demo-storage-change", {
          detail: { key: DEMO_STORAGE_KEYS.STUDY_MATERIALS, value: next },
        })
      );
    }
    return next;
  },

  deleteMaterial(id: string): StudyMaterialItem[] {
    const current = this.getMaterials();
    const next = current.filter((m) => m.id !== id);
    setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, next);
    const existing = clientFileBlobMap.get(id);
    if (existing?.url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(existing.url);
      } catch {
        
      }
    }
    clientFileBlobMap.delete(id);
    deleteBinaryFile(id).catch(() => {});
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("aroush-demo-storage-change", {
          detail: { key: DEMO_STORAGE_KEYS.STUDY_MATERIALS, value: next },
        })
      );
    }
    return next;
  },

  hasActiveSessionFile(id: string): boolean {
    return clientFileBlobMap.has(id);
  },

  getFileUrl(id: string): string | null {
    return clientFileBlobMap.get(id)?.url || null;
  },

  getAvailableFileIds(): string[] {
    return Array.from(clientFileBlobMap.keys());
  },

  async hydrateStoredFiles(): Promise<string[]> {
    if (typeof window === "undefined" || !window.indexedDB) {
      return Array.from(clientFileBlobMap.keys());
    }
    const materials = this.getMaterials();
    for (const mat of materials) {
      if (mat.hasPhysicalFile && !clientFileBlobMap.has(mat.id)) {
        const stored = await getBinaryFile(mat.id);
        if (stored && stored.blob) {
          const url = URL.createObjectURL(stored.blob);
          clientFileBlobMap.set(mat.id, {
            blob: stored.blob,
            url,
            fileName: stored.fileName || mat.fileName || "document.pdf",
          });
        }
      }
    }
    return Array.from(clientFileBlobMap.keys());
  },

  async uploadFile(options: UploadStudyMaterialOptions): Promise<UploadStudyMaterialResult> {
    const { file, metadata } = options;

    const validation = validateStudyMaterialFile(file);
    if (!validation.isValid) {
      return {
        success: false,
        error: validation.error,
        isSimulated: true,
        storageNotice: "Validation failed before local upload simulation.",
      };
    }

    try {
      const materialId = `mat-up-${Date.now()}`;
      let fileUrl = "";

      if (typeof window !== "undefined" && typeof URL !== "undefined") {
        fileUrl = URL.createObjectURL(file);
        clientFileBlobMap.set(materialId, {
          blob: file,
          url: fileUrl,
          fileName: file.name,
        });
        
        persistBinaryFile(materialId, file, file.name, file.type).catch(() => {});
      }

      const item: StudyMaterialItem = {
        id: materialId,
        title: metadata.title.trim(),
        subject: metadata.subject,
        classGrade: metadata.classGrade,
        batchName: metadata.batchName || "All Batches in this Class",
        type: metadata.type,
        size: formatFileSize(file.size),
        uploadedBy: metadata.uploadedBy,
        teacherId: metadata.teacherId,
        date: new Date().toISOString().split("T")[0],
        createdAt: new Date().toISOString(),
        description: metadata.description?.trim() || undefined,
        status: metadata.status,
        fileName: file.name,
        fileType: file.type || file.name.split(".").pop() || "application/octet-stream",
        fileSizeBytes: file.size,
        fileUrl,
        hasPhysicalFile: true,
        isSimulatedUpload: true,
        storageRef: `session-local://${materialId}/${encodeURIComponent(file.name)}`,
      };

      
      this.saveMaterial(item);

      return {
        success: true,
        item,
        isSimulated: true,
        storageNotice:
          "File registered in client demo session storage. Production cloud persistence requires backend API integration.",
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Failed to process file locally.",
        isSimulated: true,
        storageNotice: "Local browser file processing failed.",
      };
    }
  },

  async downloadFile(item: StudyMaterialItem): Promise<boolean> {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return false;
    }

    if (!item.hasPhysicalFile || !item.fileName) {
      return false;
    }

    let downloadUrl = clientFileBlobMap.get(item.id)?.url;

    
    if (!downloadUrl) {
      const stored = await getBinaryFile(item.id);
      if (stored && stored.blob) {
        downloadUrl = URL.createObjectURL(stored.blob);
        clientFileBlobMap.set(item.id, {
          blob: stored.blob,
          url: downloadUrl,
          fileName: stored.fileName || item.fileName,
        });
      }
    }

    if (!downloadUrl) {
      return false;
    }

    try {
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = item.fileName || `${item.title}.pdf`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch (e) {
      console.error("[StudyMaterialStorage] Download failed:", e);
      return false;
    }
  },
};

export async function registerMaterialBinary(
  id: string,
  file: Blob,
  fileName: string,
  fileType: string
): Promise<string | null> {
  const url =
    typeof window !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(file)
      : null;
  clientFileBlobMap.set(id, { blob: file, url: url ?? "", fileName });
  await persistBinaryFile(id, file, fileName, fileType).catch(() => false);
  return url;
}

export async function readMaterialBinary(
  id: string
): Promise<{ blob: Blob; url: string | null; fileName: string; fileType?: string } | null> {
  const cached = clientFileBlobMap.get(id);
  if (cached?.blob) {
    let url = cached.url;
    if (
      !url &&
      typeof window !== "undefined" &&
      typeof URL !== "undefined" &&
      typeof URL.createObjectURL === "function"
    ) {
      url = URL.createObjectURL(cached.blob);
      clientFileBlobMap.set(id, { ...cached, url });
    }
    return {
      blob: cached.blob,
      url: url || null,
      fileName: cached.fileName,
      fileType: cached.blob.type || undefined,
    };
  }
  const stored = await getBinaryFile(id);
  if (!stored?.blob) return null;
  const url =
    typeof window !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(stored.blob)
      : null;
  clientFileBlobMap.set(id, {
    blob: stored.blob,
    url: url ?? "",
    fileName: stored.fileName || "document.pdf",
  });
  return {
    blob: stored.blob,
    url,
    fileName: stored.fileName || "document.pdf",
    fileType: stored.fileType || stored.blob.type || undefined,
  };
}

export interface MaterialVisibilityContext {
  student?: {
    id?: string;
    classGrade: string;
    board?: string;
  } | null;
  enrolledSubjects?: string[];
  enrolledBatches?: string[];
  teacherId?: string;
  teacherAssignedSubjects?: string[];
  enrolledBatchIds?: string[];
}


export function isMaterialVisibleToRole(
  material: StudyMaterialItem,
  role: UserRole | "guest",
  context: MaterialVisibilityContext
): boolean {
  if (role === "academy-admin") {
    return true;
  }

  const cleanStatus = (material.status || "published").trim().toLowerCase();
  const cleanAudience = (material.audience || "all").trim().toLowerCase();

  if (role === "guest") {
    return (
      cleanStatus !== "draft" &&
      (cleanAudience === "all" || cleanAudience === "students")
    );
  }

  if (role === "teacher") {
    if (context.teacherId && material.teacherId === context.teacherId) {
      return true;
    }
    if (cleanStatus === "draft") {
      return false;
    }
    if (cleanAudience !== "all" && cleanAudience !== "teachers") {
      return false;
    }
    if (material.institutionWide || isAllClassesAndAllBatchesMaterial(material)) {
      return true;
    }
    if (context.teacherAssignedSubjects && context.teacherAssignedSubjects.length > 0) {
      if ((material.subject || "").trim().toLowerCase() === "all subjects") {
        return true;
      }
      return context.teacherAssignedSubjects.some((assigned) =>
        subjectsMatch(material.subject || "", assigned)
      );
    }
    return false;
  }

  if (role === "student" || role === "parent") {
    if (cleanStatus === "draft") {
      return false;
    }
    const roleAudience = role === "parent" ? "parents" : "students";
    if (cleanAudience !== "all" && cleanAudience !== roleAudience) {
      return false;
    }
    if (!context.student) {
      return false;
    }

    const matClass = (material.classGrade || "").trim().toLowerCase();
    const stdClass = (context.student.classGrade || "").trim().toLowerCase();
    const matClassContainsStd =
      !matClass ||
      isAllClassesGrade(material.classGrade) ||
      (Boolean(stdClass) &&
        (matClass === stdClass ||
          (matClass.includes("ix-x") && (stdClass === "class ix" || stdClass === "class x")) ||
          (matClass.includes("xi-xii") && (stdClass === "class xi" || stdClass === "class xii")) ||
          (matClass.includes("v-viii") &&
            ["class v", "class vi", "class vii", "class viii"].includes(stdClass))));

    if (material.institutionWide) {
      return matClassContainsStd;
    }

    if (isAllClassesAndAllBatchesMaterial(material)) {
      return true;
    }

    const targetBatchIds = sanitizeMaterialBatchIds(material.batchId, material.batchIds);
    const rawBatch = (material.batchName || "").trim();
    const isUnscopedBatch = targetBatchIds.length === 0 && isUnscopedAllBatchesName(rawBatch);

    const enrolledBatchIds = context.enrolledBatchIds ?? [];
    const enrolledBatchIdMatches =
      targetBatchIds.length > 0 &&
      enrolledBatchIds.some((id) => targetBatchIds.includes(id));

    const enrolledBatchNameMatches = Boolean(
      !isUnscopedBatch &&
        targetBatchIds.length === 0 &&
        context.enrolledBatches &&
        context.enrolledBatches.some((b) => b.trim().toLowerCase() === rawBatch.toLowerCase())
    );

    const enrolledBatchMatches = enrolledBatchIdMatches || enrolledBatchNameMatches;

    if (!isUnscopedBatch && !enrolledBatchMatches) {
      return false;
    }

    if (matClass && stdClass && !matClassContainsStd && !enrolledBatchMatches) {
      return false;
    }

    if (context.enrolledSubjects && context.enrolledSubjects.length > 0) {
      if ((material.subject || "").trim().toLowerCase() === "all subjects") {
        return true;
      }
      const isEnrolled = context.enrolledSubjects.some((enrolledSubj) =>
        subjectsMatch(material.subject || "", enrolledSubj)
      );
      if (!isEnrolled) {
        return false;
      }
    } else {
      return false;
    }

    return true;
  }

  return false;
}


export function canManageMaterial(
  material: StudyMaterialItem,
  role: UserRole,
  currentTeacherId?: string,
  _teacherAssignedSubjects?: string[]
): boolean {
  void _teacherAssignedSubjects;
  if (role === "academy-admin") return true;
  if (role === "teacher") {
    return Boolean(currentTeacherId && material.teacherId === currentTeacherId);
  }
  return false;
}

