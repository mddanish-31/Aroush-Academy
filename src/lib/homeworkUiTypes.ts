import type {
  WorkspaceBatchSummary,
  WorkspaceHomeworkHistoryEntry,
  WorkspaceHomeworkSubmission,
  WorkspacePostItem,
} from "@/lib/workspace";
import { kolkataToday } from "@/lib/workspace/money";

export type AssignmentLifecycleStatus =
  | "draft"
  | "published"
  | "not-started"
  | "in-progress"
  | "submitted"
  | "submitted-late"
  | "under-review"
  | "reviewed"
  | "overdue";

export type SubmissionModeOption = "text_and_file" | "file_only" | "text_only";

export interface SubmissionTimelineEntry {
  id: string;
  label: string;
  status: AssignmentLifecycleStatus;
  timestamp: string;
  actorName: string;
  note?: string;
}

export interface HomeworkSubmissionViewModel {
  id: string;
  postId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  answerText: string;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  hasFile: boolean;
  downloadUrl: string | null;
  rawStatus: string;
  workflowStatus: "submitted" | "submitted-late" | "under-review" | "reviewed";
  feedback: string | null;
  marksAwarded?: number | null;
  reviewedByName?: string | null;
  history?: WorkspaceHomeworkHistoryEntry[];
  submittedAt: string;
  reviewedAt: string | null;
  updatedAt?: string;
  version?: string;
  isPersisted: boolean;
  timeline: SubmissionTimelineEntry[];
}

export interface HomeworkAssignmentViewModel {
  id: string;
  batchId: string | null;
  batchName: string;
  subjectName: string;
  className: string;
  boardName?: string | null;
  teacherId?: string | null;
  teacherName: string;
  title: string;
  instructions: string;
  publicationStatus: "draft" | "published";
  dueOn: string | null;
  dueTime: string;
  maxMarks: number;
  submissionType: SubmissionModeOption;
  archived: boolean;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  hasFile: boolean;
  downloadUrl: string | null;
  publishedAt: string;
  updatedAt?: string;
  version?: string;
  canManage: boolean;
  isPersisted: boolean;
  isPrototypeOnly: boolean;
}

export interface HomeworkPrototypeOverrides {
  dueTimeById: Record<string, string>;
  maxMarksById: Record<string, number>;
  submissionTypeById: Record<string, SubmissionModeOption>;
  archivedIds: Record<string, boolean>;
  underReviewSubmissionIds: Record<string, boolean>;
  marksAwardedBySubmissionId: Record<string, number | null>;
  inProgressPostIds: Record<string, boolean>;
}

export const EMPTY_PROTOTYPE_OVERRIDES: HomeworkPrototypeOverrides = {
  dueTimeById: {},
  maxMarksById: {},
  submissionTypeById: {},
  archivedIds: {},
  underReviewSubmissionIds: {},
  marksAwardedBySubmissionId: {},
  inProgressPostIds: {},
};

export const SUBMISSION_MODE_LABELS: Record<SubmissionModeOption, string> = {
  text_and_file: "Written Notes & File Upload",
  file_only: "Document / Image Upload Only",
  text_only: "Written Response Only",
};

export const STATUS_DISPLAY_LABELS: Record<AssignmentLifecycleStatus, string> = {
  draft: "Draft",
  published: "Published",
  "not-started": "Not Started",
  "in-progress": "In Progress",
  submitted: "Submitted",
  "submitted-late": "Submitted Late",
  "under-review": "Under Review",
  reviewed: "Reviewed",
  overdue: "Overdue",
};

export function addDaysIso(baseDate: string, deltaDays: number): string {
  const [y, m, d] = baseDate.split("-").map(Number);
  if (!y || !m || !d) return baseDate;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function formatDueSummary(dueOn: string | null, dueTime = "18:00"): string {
  if (!dueOn) return "No due date";
  return `${dueOn} (${dueTime} IST)`;
}

export function isDueSoon(dueOn: string | null, today = kolkataToday()): boolean {
  if (!dueOn) return false;
  if (dueOn < today) return false;
  const plus2 = addDaysIso(today, 2);
  return dueOn <= plus2;
}

export function isPastDue(dueOn: string | null, dueTime = "23:59", nowMs = Date.now()): boolean {
  if (!dueOn) return false;
  const iso = `${dueOn}T${dueTime}:59+05:30`;
  const dueMs = Date.parse(iso);
  if (!Number.isFinite(dueMs)) return dueOn < kolkataToday();
  return nowMs > dueMs;
}

export function isSubmissionAfterDue(
  submittedAt: string | null | undefined,
  dueOn: string | null,
  dueTime = "23:59"
): boolean {
  if (!submittedAt || !dueOn) return false;
  const subMs = Date.parse(submittedAt);
  const dueMs = Date.parse(`${dueOn}T${dueTime}:59+05:30`);
  if (!Number.isFinite(subMs) || !Number.isFinite(dueMs)) return false;
  return subMs > dueMs;
}

export function computeSubmissionWorkflowStatus(
  sub: WorkspaceHomeworkSubmission,
  assignment: Pick<HomeworkAssignmentViewModel, "dueOn" | "dueTime">,
  overrides: HomeworkPrototypeOverrides
): HomeworkSubmissionViewModel["workflowStatus"] {
  if (sub.status === "reviewed" || (sub.feedback && sub.feedback.trim().length > 0)) {
    return "reviewed";
  }
  if (sub.status === "under-review" || overrides.underReviewSubmissionIds[sub.id]) {
    return "under-review";
  }
  if (isSubmissionAfterDue(sub.submittedAt, assignment.dueOn, assignment.dueTime)) {
    return "submitted-late";
  }
  return "submitted";
}

export function computeLearnerAssignmentStatus(
  assignment: HomeworkAssignmentViewModel,
  submission: HomeworkSubmissionViewModel | undefined,
  overrides: HomeworkPrototypeOverrides
): AssignmentLifecycleStatus {
  if (assignment.publicationStatus === "draft") return "draft";
  if (submission) return submission.workflowStatus;
  if (isPastDue(assignment.dueOn, assignment.dueTime)) return "overdue";
  if (overrides.inProgressPostIds[assignment.id]) return "in-progress";
  return "not-started";
}

export function buildTimelineForAssignment(
  assignment: HomeworkAssignmentViewModel,
  submission?: HomeworkSubmissionViewModel
): SubmissionTimelineEntry[] {
  const entries: SubmissionTimelineEntry[] = [
    {
      id: `${assignment.id}-assigned`,
      label: assignment.publicationStatus === "draft" ? "Created as Draft" : "Assignment Published",
      status: assignment.publicationStatus === "draft" ? "draft" : "published",
      timestamp: assignment.publishedAt.slice(0, 16).replace("T", " "),
      actorName: assignment.teacherName,
      note: assignment.dueOn ? `Deadline: ${formatDueSummary(assignment.dueOn, assignment.dueTime)}` : undefined,
    },
  ];
  if (submission) {
    if (submission.history && submission.history.length > 0) {
      for (const h of submission.history) {
        const late =
          (h.action === "submitted" || h.action === "resubmitted") &&
          isSubmissionAfterDue(h.timestamp, assignment.dueOn, assignment.dueTime);
        const label =
          h.action === "submitted"
            ? late ? "Submitted Late" : "Submitted by Student"
            : h.action === "resubmitted"
              ? late ? "Resubmitted Late" : "Resubmitted by Student"
              : h.action === "under-review"
                ? "Marked Under Review"
                : "Evaluated by Faculty";
        const status: AssignmentLifecycleStatus =
          h.action === "under-review"
            ? "under-review"
            : h.action === "reviewed"
              ? "reviewed"
              : late
                ? "submitted-late"
                : "submitted";
        const noteParts: string[] = [];
        if (h.fileName) noteParts.push(`Attachment: ${h.fileName}`);
        if (h.marksAwarded !== null && h.marksAwarded !== undefined) {
          noteParts.push(`Marks: ${h.marksAwarded} / ${assignment.maxMarks}`);
        }
        if (h.feedback) noteParts.push(h.feedback);
        entries.push({
          id: h.id,
          label,
          status,
          timestamp: h.timestamp.slice(0, 16).replace("T", " "),
          actorName: h.actorName,
          note: noteParts.length > 0 ? noteParts.join(" - ") : undefined,
        });
      }
      return entries;
    }
    const late = submission.workflowStatus === "submitted-late";
    entries.push({
      id: `${submission.id}-submitted`,
      label: late ? "Submitted Late" : "Submitted by Student",
      status: late ? "submitted-late" : "submitted",
      timestamp: submission.submittedAt.slice(0, 16).replace("T", " "),
      actorName: submission.studentName,
      note: submission.fileName ? `Attachment: ${submission.fileName}` : "Text response submitted",
    });
    if (submission.workflowStatus === "under-review") {
      entries.push({
        id: `${submission.id}-reviewing`,
        label: "Marked Under Review",
        status: "under-review",
        timestamp: "Current review",
        actorName: assignment.teacherName,
      });
    }
    if (submission.workflowStatus === "reviewed") {
      entries.push({
        id: `${submission.id}-reviewed`,
        label: "Evaluated by Faculty",
        status: "reviewed",
        timestamp: (submission.reviewedAt ?? submission.submittedAt).slice(0, 16).replace("T", " "),
        actorName: assignment.teacherName,
        note: submission.feedback ?? undefined,
      });
    }
  }
  return entries;
}

export function postToHomeworkViewModel(
  post: WorkspacePostItem,
  batchById: Map<string, WorkspaceBatchSummary>,
  overrides: HomeworkPrototypeOverrides
): HomeworkAssignmentViewModel {
  const batch = post.batchId ? batchById.get(post.batchId) : undefined;
  return {
    id: post.id,
    batchId: post.batchId,
    batchName: post.batchName ?? batch?.name ?? "Assigned Batch",
    subjectName: post.subjectName ?? batch?.subjectName ?? "Subject",
    className: post.className ?? batch?.className ?? "",
    boardName: post.boardName ?? batch?.boardName ?? null,
    teacherId: post.teacherId ?? batch?.teacherId ?? null,
    teacherName: post.authorName || batch?.teacherName || "Faculty",
    title: post.title,
    instructions: post.body,
    publicationStatus: post.status === "draft" ? "draft" : "published",
    dueOn: post.dueOn,
    dueTime: post.dueTime ?? overrides.dueTimeById[post.id] ?? "18:00",
    maxMarks: post.maxMarks ?? overrides.maxMarksById[post.id] ?? 25,
    submissionType: post.submissionType ?? overrides.submissionTypeById[post.id] ?? "text_and_file",
    archived: Boolean(post.archived ?? overrides.archivedIds[post.id]),
    fileName: post.fileName,
    mimeType: post.mimeType,
    fileSizeBytes: post.fileSizeBytes,
    hasFile: post.hasFile,
    downloadUrl: post.downloadUrl,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    version: post.version,
    canManage: post.canManage,
    isPersisted: true,
    isPrototypeOnly: false,
  };
}

function isSentinelMaterialBatch(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  return (
    !clean ||
    clean === "all" ||
    clean.startsWith("all batches") ||
    clean.startsWith("all classes")
  );
}

function isAllClassesLabel(raw?: string | null): boolean {
  const clean = (raw ?? "").trim().toLowerCase();
  return clean === "all classes" || clean === "all grades" || clean === "all";
}

function doesMaterialClassMatchHomework(
  matClassRaw?: string | null,
  hwClassRaw?: string | null
): boolean {
  const matClass = (matClassRaw ?? "").trim().toLowerCase();
  if (!matClass || isAllClassesLabel(matClass)) return true;
  const hwClass = (hwClassRaw ?? "").trim().toLowerCase();
  if (!hwClass) return false;
  if (matClass === hwClass) return true;
  if (matClass.includes("ix-x") && (hwClass === "class ix" || hwClass === "class x")) return true;
  if (matClass.includes("xi-xii") && (hwClass === "class xi" || hwClass === "class xii")) return true;
  if (
    matClass.includes("v-viii") &&
    ["class v", "class vi", "class vii", "class viii"].includes(hwClass)
  ) {
    return true;
  }
  return false;
}

function doesMaterialSubjectMatchHomework(
  matSubjRaw?: string | null,
  hwSubjRaw?: string | null
): boolean {
  const m = (matSubjRaw ?? "").trim().toLowerCase();
  if (!m || m === "all subjects") return true;
  const h = (hwSubjRaw ?? "").trim().toLowerCase();
  if (!h) return false;
  if (m === h) return true;
  const splitParts = (val: string) =>
    val
      .split(/&|,|\band\b|\/|\+/)
      .map((p) => p.trim())
      .filter(Boolean);
  const mParts = splitParts(m);
  const hParts = splitParts(h);
  return mParts.some((mp) => hParts.includes(mp));
}

export function doesMaterialMatchHomework(
  post: WorkspacePostItem,
  homework: Pick<HomeworkAssignmentViewModel, "batchId" | "batchName" | "className" | "subjectName">
): boolean {
  if (post.kind !== "material") return false;
  const targetBatchIds = Array.from(
    new Set(
      [...(post.batchIds ?? []), post.batchId ?? ""]
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter((v) => Boolean(v) && !isSentinelMaterialBatch(v))
    )
  );

  if (post.institutionWide && targetBatchIds.length === 0) {
    return (
      doesMaterialClassMatchHomework(post.className, homework.className) &&
      doesMaterialSubjectMatchHomework(post.subjectName, homework.subjectName)
    );
  }

  if (post.allClassesBatches && targetBatchIds.length === 0) {
    return doesMaterialSubjectMatchHomework(post.subjectName, homework.subjectName);
  }

  if (targetBatchIds.length > 0) {
    return Boolean(homework.batchId && targetBatchIds.includes(homework.batchId));
  }

  const rawBatch = (post.batchName ?? "").trim();
  if (!isSentinelMaterialBatch(rawBatch)) {
    return (
      rawBatch.toLowerCase() === homework.batchName.trim().toLowerCase() &&
      doesMaterialClassMatchHomework(post.className, homework.className)
    );
  }

  return (
    Boolean((post.className ?? "").trim()) &&
    doesMaterialClassMatchHomework(post.className, homework.className) &&
    doesMaterialSubjectMatchHomework(post.subjectName, homework.subjectName)
  );
}
