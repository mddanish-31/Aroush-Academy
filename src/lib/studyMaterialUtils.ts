import type {
  MaterialAudienceRole,
  StudyMaterialItem,
  UserRole,
} from "@/types";
import type {
  WorkspaceAcademicCatalog,
  WorkspaceBatchSummary,
  WorkspacePostItem,
} from "@/lib/workspace";

export const SUPPORTED_FILE_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".pptx",
  ".jpg",
  ".jpeg",
  ".png",
] as const;

export const SUPPORTED_MIME_TYPES: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/jpg": [".jpg", ".jpeg"],
  "image/png": [".png"],
};

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;

export interface FileValidationResult {
  isValid: boolean;
  error?: string;
}

export function validateStudyMaterialFile(
  file: File,
  maxSizeBytes = MAX_FILE_SIZE_BYTES
): FileValidationResult {
  if (!file) {
    return { isValid: false, error: "No file was selected." };
  }

  if (file.size > maxSizeBytes) {
    const maxMB = (maxSizeBytes / (1024 * 1024)).toFixed(0);
    const actualMB = (file.size / (1024 * 1024)).toFixed(2);
    return {
      isValid: false,
      error: `File size (${actualMB} MB) exceeds maximum allowed limit of ${maxMB} MB.`,
    };
  }

  const lowerName = file.name.toLowerCase();
  const hasValidExtension = SUPPORTED_FILE_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );

  if (!hasValidExtension) {
    return {
      isValid: false,
      error: `Unsupported file format "${file.name}". Supported formats: PDF, DOCX, PPTX, JPG, JPEG, PNG.`,
    };
  }

  if (file.type && !SUPPORTED_MIME_TYPES[file.type]) {
    const isSpecialOfficeType =
      (lowerName.endsWith(".docx") || lowerName.endsWith(".pptx")) &&
      (file.type.includes("document") ||
        file.type.includes("presentation") ||
        file.type.includes("zip") ||
        file.type === "");

    if (!isSpecialOfficeType) {
      return {
        isValid: false,
        error: `File MIME type "${file.type}" is not recognized as a permitted document or image format.`,
      };
    }
  }

  return { isValid: true };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeSubject(s: string): string[] {
  return s
    .toLowerCase()
    .split(/&|,|\band\b|\/|\+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function subjectsMatch(matSubjRaw: string, candidateSubjRaw: string): boolean {
  const m1 = (matSubjRaw || "").trim().toLowerCase();
  const c1 = (candidateSubjRaw || "").trim().toLowerCase();
  if (!m1 || !c1) return false;
  if (m1 === c1) return true;

  const matParts = normalizeSubject(matSubjRaw);
  const candParts = normalizeSubject(candidateSubjRaw);

  return matParts.some((mp) => candParts.includes(mp));
}

const SENTINEL_BATCH_REFS = new Set([
  "all",
  "all batches",
  "all batches in class",
  "all batches in this class",
  "all batches in all classes",
  "all classes - all batches",
  "all classes \u2013 all batches",
]);

export function sanitizeMaterialBatchIds(
  batchId?: string | null,
  batchIds?: string[] | null
): string[] {
  const out: string[] = [];
  for (const candidate of [...(batchIds ?? []), batchId ?? ""]) {
    const clean = typeof candidate === "string" ? candidate.trim() : "";
    if (!clean) continue;
    if (SENTINEL_BATCH_REFS.has(clean.toLowerCase())) continue;
    if (!out.includes(clean)) out.push(clean);
  }
  return out;
}

export function isUnscopedAllBatchesName(rawBatch?: string | null): boolean {
  const clean = (rawBatch || "").trim().toLowerCase();
  if (!clean) return true;
  return (
    SENTINEL_BATCH_REFS.has(clean) ||
    clean.startsWith("all batches") ||
    clean.startsWith("all classes")
  );
}

export function isAllClassesGrade(rawClass?: string | null): boolean {
  const clean = (rawClass || "").trim().toLowerCase();
  return clean === "all classes" || clean === "all grades" || clean === "all";
}

export function isAllClassesAndAllBatchesMaterial(material: StudyMaterialItem): boolean {
  if (material.institutionWide) return false;
  const targetBatchIds = sanitizeMaterialBatchIds(material.batchId, material.batchIds);
  if (targetBatchIds.length > 0) return false;
  if (!isUnscopedAllBatchesName(material.batchName)) return false;
  const rawBatch = (material.batchName || "").trim().toLowerCase();
  if (rawBatch.includes("all classes")) return true;
  return isAllClassesGrade(material.classGrade);
}

export type MaterialScopeMode =
  | "institution-wide"
  | "all-classes-batches"
  | "specific-class"
  | "specific-batches";

export function resolveMaterialScopeInfo(item: {
  institutionWide?: boolean;
  allClassesBatches?: boolean;
  classGrade?: string | null;
  batchId?: string | null;
  batchIds?: string[];
  batchName?: string | null;
  subject?: string | null;
  type?: string;
  size?: string;
  uploadedBy?: string;
  teacherId?: string;
  date?: string;
  title?: string;
  id?: string;
}): { mode: MaterialScopeMode; label: string } {
  if (item.institutionWide) {
    return { mode: "institution-wide", label: "Institution-Wide" };
  }
  const pseudoMaterial: StudyMaterialItem = {
    id: item.id ?? "",
    title: item.title ?? "",
    subject: item.subject ?? "",
    classGrade: item.classGrade ?? "",
    batchId: item.batchId ?? undefined,
    batchIds: item.batchIds,
    batchName: item.batchName ?? undefined,
    type: item.type ?? "PDF Notes",
    size: item.size ?? "0 KB",
    uploadedBy: item.uploadedBy ?? "",
    teacherId: item.teacherId ?? "",
    date: item.date ?? "",
    institutionWide: Boolean(item.institutionWide),
  };
  if (item.allClassesBatches || isAllClassesAndAllBatchesMaterial(pseudoMaterial)) {
    return { mode: "all-classes-batches", label: "All Classes - All Batches" };
  }
  if (item.batchId || (item.batchIds && item.batchIds.length > 0)) {
    return { mode: "specific-batches", label: item.batchName || "Specific Batch" };
  }
  const rawBatch = (item.batchName || "").trim();
  if (rawBatch && !rawBatch.toLowerCase().startsWith("all batches") && rawBatch.toLowerCase() !== "all") {
    return { mode: "specific-batches", label: rawBatch };
  }
  return {
    mode: "specific-class",
    label: item.classGrade ? `${item.classGrade} - All Batches` : "Specific Class",
  };
}

export const STANDARD_RESOURCE_TYPES = [
  "PDF Notes",
  "Worksheet",
  "Assignment",
  "Reference",
  "Solved Paper",
  "Mind Map",
  "Formula Sheet",
] as const;

export const MATERIAL_AUDIENCE_OPTIONS: {
  value: MaterialAudienceRole;
  label: string;
}[] = [
  { value: "all", label: "All Eligible Users" },
  { value: "students", label: "Students Only" },
  { value: "parents", label: "Parents Only" },
  { value: "teachers", label: "Faculty Only" },
];

export function formatMaterialBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "Text / Catalog";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function normalizeAudienceRole(raw?: string | null): MaterialAudienceRole {
  if (raw === "students" || raw === "parents" || raw === "teachers" || raw === "all") {
    return raw;
  }
  return "all";
}

export function audienceLabel(raw?: string | null): string {
  const normalized = normalizeAudienceRole(raw);
  const found = MATERIAL_AUDIENCE_OPTIONS.find((opt) => opt.value === normalized);
  return found ? found.label : "All Eligible Users";
}

export function getPreviewKind(
  fileName?: string | null,
  mimeType?: string | null
): "pdf" | "image" | "document" {
  const mime = (mimeType ?? "").toLowerCase();
  const name = (fileName ?? "").toLowerCase();
  if (mime.includes("pdf") || name.endsWith(".pdf")) return "pdf";
  if (
    mime.startsWith("image/") ||
    name.endsWith(".png") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg")
  ) {
    return "image";
  }
  return "document";
}

export function toStudyMaterialItem(post: WorkspacePostItem): StudyMaterialItem {
  const isWide = Boolean(post.institutionWide);
  const isAllClasses = Boolean(post.allClassesBatches || isAllClassesGrade(post.className));
  return {
    id: post.id,
    title: post.title,
    subject: post.subjectName ?? (isWide || isAllClasses ? "All Subjects" : "General"),
    subjectId: post.subjectId ?? undefined,
    classGrade: post.className ?? (isWide || isAllClasses ? "All Classes" : ""),
    classId: post.classId ?? undefined,
    boardName: post.boardName ?? undefined,
    batchId: post.batchId ?? undefined,
    batchIds: post.batchIds,
    batchName: post.batchName ?? (isWide || isAllClasses ? "All Batches" : undefined),
    type: post.resourceType || "PDF Notes",
    size: formatMaterialBytes(post.fileSizeBytes),
    uploadedBy: post.authorName || "Academy Faculty",
    teacherId: post.teacherId ?? post.authorId ?? "",
    date: post.publishedAt ? post.publishedAt.slice(0, 10) : "",
    createdAt: post.publishedAt,
    updatedAt: post.updatedAt,
    description: post.body || undefined,
    status: post.status === "draft" ? "draft" : "published",
    audience: normalizeAudienceRole(post.audience),
    institutionWide: isWide,
    fileName: post.fileName ?? undefined,
    fileType: post.mimeType ?? undefined,
    fileSizeBytes: post.fileSizeBytes ?? undefined,
    fileUrl: post.downloadUrl ?? undefined,
    hasPhysicalFile: post.hasFile,
  };
}

export function getScopedBatchesForMaterialForm(
  batches: WorkspaceBatchSummary[],
  role: UserRole,
  currentTeacherId: string | undefined,
  filters: { subject?: string; classGrade?: string; boardName?: string }
): WorkspaceBatchSummary[] {
  return batches.filter((b) => {
    if (b.status && b.status !== "active") return false;
    if (role === "teacher" && currentTeacherId && b.teacherId && b.teacherId !== currentTeacherId) {
      return false;
    }
    if (
      filters.subject &&
      filters.subject !== "All Subjects" &&
      !subjectsMatch(b.subjectName, filters.subject)
    ) {
      return false;
    }
    if (
      filters.classGrade &&
      filters.classGrade !== "All Classes" &&
      b.className.trim().toLowerCase() !== filters.classGrade.trim().toLowerCase()
    ) {
      return false;
    }
    if (
      filters.boardName &&
      filters.boardName !== "All Boards" &&
      b.boardName &&
      b.boardName.trim().toLowerCase() !== filters.boardName.trim().toLowerCase()
    ) {
      return false;
    }
    return true;
  });
}

export function buildCatalogOptions(
  catalog: WorkspaceAcademicCatalog | undefined,
  batches: WorkspaceBatchSummary[],
  materials: StudyMaterialItem[],
  role: UserRole,
  currentTeacherId?: string
) {
  const teacherRecord =
    role === "teacher" && currentTeacherId
      ? catalog?.teachers.find((t) => t.id === currentTeacherId)
      : undefined;

  const subjectSet = new Set<string>();
  if (role === "teacher" && teacherRecord && teacherRecord.assignedSubjects.length > 0) {
    teacherRecord.assignedSubjects.forEach((s) => subjectSet.add(s));
  } else {
    catalog?.subjects.forEach((s) => subjectSet.add(s.name));
  }
  batches.forEach((b) => {
    if (role === "teacher" && currentTeacherId && b.teacherId !== currentTeacherId) return;
    if (b.subjectName) subjectSet.add(b.subjectName);
  });
  materials.forEach((m) => {
    if (m.subject && m.subject !== "All Subjects") subjectSet.add(m.subject);
  });

  const classSet = new Set<string>();
  catalog?.classes.forEach((c) => classSet.add(c.name));
  batches.forEach((b) => {
    if (role === "teacher" && currentTeacherId && b.teacherId !== currentTeacherId) return;
    if (b.className) classSet.add(b.className);
  });

  const boardSet = new Set<string>();
  catalog?.boards.forEach((b) => boardSet.add(b.name));
  batches.forEach((b) => {
    if (b.boardName) boardSet.add(b.boardName);
  });

  const typeSet = new Set<string>(STANDARD_RESOURCE_TYPES);
  catalog?.resourceTypes.forEach((t) => {
    if (t.trim()) typeSet.add(t.trim());
  });
  materials.forEach((m) => {
    if (m.type && String(m.type).trim()) typeSet.add(String(m.type).trim());
  });

  return {
    subjects: Array.from(subjectSet),
    classes: Array.from(classSet),
    boards: Array.from(boardSet),
    resourceTypes: Array.from(typeSet),
    teachers: catalog?.teachers ?? [],
  };
}

export function filterMaterials(
  materials: StudyMaterialItem[],
  filters: {
    searchQuery: string;
    subject: string;
    classGrade: string;
    type: string;
    batch: string;
    status: string;
  }
): StudyMaterialItem[] {
  const q = filters.searchQuery.trim().toLowerCase();
  return materials.filter((mat) => {
    if (filters.subject !== "ALL" && !subjectsMatch(mat.subject, filters.subject)) {
      return false;
    }
    if (
      filters.classGrade !== "ALL" &&
      mat.classGrade.trim().toLowerCase() !== filters.classGrade.trim().toLowerCase()
    ) {
      return false;
    }
    if (filters.type !== "ALL" && mat.type !== filters.type) {
      return false;
    }
    if (filters.batch !== "ALL") {
      if (filters.batch === "INSTITUTION_WIDE") {
        if (!mat.institutionWide) return false;
      } else if (filters.batch === "ALL_CLASSES_BATCHES") {
        if (!isAllClassesAndAllBatchesMaterial(mat)) return false;
      } else if (mat.batchId !== filters.batch && mat.batchName !== filters.batch) {
        return false;
      }
    }
    if (
      filters.status !== "ALL" &&
      (mat.status ?? "published").trim().toLowerCase() !== filters.status
    ) {
      return false;
    }
    if (q) {
      const hay = `${mat.title} ${mat.subject} ${mat.uploadedBy} ${mat.batchName ?? ""} ${mat.fileName ?? ""} ${mat.description ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function paginateList<T>(items: T[], page: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
  };
}
