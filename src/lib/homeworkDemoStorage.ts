import type { BatchDefinition, StudentProfile, SubjectEnrollment, UserRole } from "@/types";
import { DEMO_STORAGE_KEYS, getDemoStorage } from "@/lib/demoStorage";
import type { WorkspaceHomeworkHistoryEntry } from "@/lib/workspace/types";
import { kolkataToday } from "@/lib/workspace/money";

export type DemoHomeworkSubmissionMode = "text_and_file" | "file_only" | "text_only";
export type DemoHomeworkSubmissionStatus = "submitted" | "under-review" | "reviewed";

export interface DemoHomeworkAssignment {
  id: string;
  batchId: string;
  batchName: string;
  subjectName: string;
  classGrade: string;
  boardName?: string | null;
  teacherId: string;
  teacherName: string;
  authorId: string;
  authorName: string;
  title: string;
  instructions: string;
  status: "draft" | "published";
  archived: boolean;
  dueOn: string;
  dueTime: string;
  maxMarks: number;
  submissionType: DemoHomeworkSubmissionMode;
  fileName?: string | null;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  hasPhysicalFile?: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string;
}

export interface DemoHomeworkSubmission {
  id: string;
  postId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  answerText: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  hasPhysicalFile?: boolean;
  status: DemoHomeworkSubmissionStatus;
  feedback: string | null;
  marksAwarded: number | null;
  reviewedByName?: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  updatedAt: string;
  history: WorkspaceHomeworkHistoryEntry[];
}

export const HOMEWORK_POST_BINARY_PREFIX = "hw-post-";
export const HOMEWORK_SUB_BINARY_PREFIX = "hw-sub-";

export function hwPostBinaryKey(id: string): string {
  return `${HOMEWORK_POST_BINARY_PREFIX}${id}`;
}

export function hwSubBinaryKey(id: string): string {
  return `${HOMEWORK_SUB_BINARY_PREFIX}${id}`;
}

export function isValidDueTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isValidMaxMarks(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 500;
}

export function isValidSubmissionMode(value: unknown): value is DemoHomeworkSubmissionMode {
  return value === "text_and_file" || value === "file_only" || value === "text_only";
}

function addDaysIso(baseIso: string, delta: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function resolveBatchForEnrollment(
  e: SubjectEnrollment,
  batches: BatchDefinition[]
): BatchDefinition | undefined {
  if (e.batchId) {
    const byId = batches.find((b) => b.id === e.batchId);
    if (byId) return byId;
  }
  const cleanName = e.batchName?.trim().toLowerCase();
  if (!cleanName) return undefined;
  return batches.find((b) => b.name.trim().toLowerCase() === cleanName);
}

export function buildDemoHomeworkSeed(
  batches: BatchDefinition[],
  enrollments: SubjectEnrollment[],
  students: StudentProfile[]
): { assignments: DemoHomeworkAssignment[]; submissions: DemoHomeworkSubmission[] } {
  const activeBatches = batches.filter((b) => String(b.status) !== "archived");
  const primaryBatch = activeBatches[0] ?? batches[0];
  if (!primaryBatch) {
    return { assignments: [], submissions: [] };
  }
  const secondaryBatch = activeBatches[1] ?? primaryBatch;
  const today = kolkataToday();
  const baseStamp = `${today}T09:00:00+05:30`;

  const upcoming: DemoHomeworkAssignment = {
    id: `hw-seed-${primaryBatch.id}-upcoming`,
    batchId: primaryBatch.id,
    batchName: primaryBatch.name,
    subjectName: primaryBatch.subject,
    classGrade: primaryBatch.classGrade,
    boardName: primaryBatch.board ?? null,
    teacherId: primaryBatch.teacherId,
    teacherName: primaryBatch.teacherName,
    authorId: primaryBatch.teacherId,
    authorName: primaryBatch.teacherName,
    title: `${primaryBatch.subject} Weekly Problem Set`,
    instructions: `Complete all 10 structured questions for ${primaryBatch.classGrade} (${primaryBatch.name}) and show step-by-step working.`,
    status: "published",
    archived: false,
    dueOn: addDaysIso(today, 2),
    dueTime: "18:00",
    maxMarks: 25,
    submissionType: "text_and_file",
    createdAt: baseStamp,
    updatedAt: baseStamp,
    publishedAt: baseStamp,
  };

  const overdue: DemoHomeworkAssignment = {
    id: `hw-seed-${secondaryBatch.id}-overdue`,
    batchId: secondaryBatch.id,
    batchName: secondaryBatch.name,
    subjectName: secondaryBatch.subject,
    classGrade: secondaryBatch.classGrade,
    boardName: secondaryBatch.board ?? null,
    teacherId: secondaryBatch.teacherId,
    teacherName: secondaryBatch.teacherName,
    authorId: secondaryBatch.teacherId,
    authorName: secondaryBatch.teacherName,
    title: `${secondaryBatch.subject} Timed Practice Worksheet`,
    instructions: `Review key concepts covered in ${secondaryBatch.name} and upload scanned handwritten solutions.`,
    status: "published",
    archived: false,
    dueOn: addDaysIso(today, -2),
    dueTime: "17:00",
    maxMarks: 20,
    submissionType: "file_only",
    createdAt: `${addDaysIso(today, -6)}T10:30:00+05:30`,
    updatedAt: `${addDaysIso(today, -6)}T10:30:00+05:30`,
    publishedAt: `${addDaysIso(today, -6)}T10:30:00+05:30`,
  };

  const reviewed: DemoHomeworkAssignment = {
    id: `hw-seed-${primaryBatch.id}-reviewed`,
    batchId: primaryBatch.id,
    batchName: primaryBatch.name,
    subjectName: primaryBatch.subject,
    classGrade: primaryBatch.classGrade,
    boardName: primaryBatch.board ?? null,
    teacherId: primaryBatch.teacherId,
    teacherName: primaryBatch.teacherName,
    authorId: primaryBatch.teacherId,
    authorName: primaryBatch.teacherName,
    title: `${primaryBatch.subject} Concept Check & Summary`,
    instructions: `Submit summary proofs and worked examples for ${primaryBatch.name}.`,
    status: "published",
    archived: false,
    dueOn: addDaysIso(today, -4),
    dueTime: "20:00",
    maxMarks: 30,
    submissionType: "text_and_file",
    createdAt: `${addDaysIso(today, -9)}T11:00:00+05:30`,
    updatedAt: `${addDaysIso(today, -9)}T11:00:00+05:30`,
    publishedAt: `${addDaysIso(today, -9)}T11:00:00+05:30`,
  };

  const draft: DemoHomeworkAssignment = {
    id: `hw-seed-${primaryBatch.id}-draft`,
    batchId: primaryBatch.id,
    batchName: primaryBatch.name,
    subjectName: primaryBatch.subject,
    classGrade: primaryBatch.classGrade,
    boardName: primaryBatch.board ?? null,
    teacherId: primaryBatch.teacherId,
    teacherName: primaryBatch.teacherName,
    authorId: primaryBatch.teacherId,
    authorName: primaryBatch.teacherName,
    title: `${primaryBatch.subject} Revision Sheet (Draft)`,
    instructions: `Internal draft homework preparation for ${primaryBatch.name}. Not visible to students until published.`,
    status: "draft",
    archived: false,
    dueOn: addDaysIso(today, 5),
    dueTime: "18:00",
    maxMarks: 25,
    submissionType: "text_and_file",
    createdAt: `${today}T08:00:00+05:30`,
    updatedAt: `${today}T08:00:00+05:30`,
    publishedAt: `${today}T08:00:00+05:30`,
  };

  const primaryRoster = enrollments
    .filter((e) => e.status === "active" && resolveBatchForEnrollment(e, batches)?.id === primaryBatch.id)
    .map((e) => students.find((s) => s.id === e.studentId))
    .filter((s): s is StudentProfile => Boolean(s));

  const submissions: DemoHomeworkSubmission[] = [];
  const firstStudent = primaryRoster[0];
  const secondStudent = primaryRoster[1];

  if (firstStudent) {
    const submittedAt = `${addDaysIso(today, -5)}T16:40:00+05:30`;
    const reviewedAt = `${addDaysIso(today, -3)}T11:20:00+05:30`;
    submissions.push({
      id: `hw-sub-seed-${reviewed.id}-${firstStudent.id}`,
      postId: reviewed.id,
      studentId: firstStudent.id,
      studentName: firstStudent.name,
      admissionNumber: firstStudent.id.toUpperCase(),
      answerText: "Completed all derivations cleanly and verified edge cases with step-by-step calculations.",
      status: "reviewed",
      feedback: "Well structured steps and accurate final reasoning. Keep verifying boundary conditions.",
      marksAwarded: 27,
      reviewedByName: primaryBatch.teacherName,
      submittedAt,
      reviewedAt,
      updatedAt: reviewedAt,
      history: [
        {
          id: `hist-${reviewed.id}-${firstStudent.id}-1`,
          action: "submitted",
          answerText: "Completed all derivations cleanly and verified edge cases with step-by-step calculations.",
          actorName: firstStudent.name,
          actorRole: "student",
          timestamp: submittedAt,
        },
        {
          id: `hist-${reviewed.id}-${firstStudent.id}-2`,
          action: "reviewed",
          marksAwarded: 27,
          feedback: "Well structured steps and accurate final reasoning. Keep verifying boundary conditions.",
          actorName: primaryBatch.teacherName,
          actorRole: "teacher",
          timestamp: reviewedAt,
        },
      ],
    });
  }

  if (secondStudent) {
    const submittedAt = `${today}T10:15:00+05:30`;
    submissions.push({
      id: `hw-sub-seed-${upcoming.id}-${secondStudent.id}`,
      postId: upcoming.id,
      studentId: secondStudent.id,
      studentName: secondStudent.name,
      admissionNumber: secondStudent.id.toUpperCase(),
      answerText: "Solved questions 1 through 8 with full steps; prepared neat workings for verification.",
      status: "submitted",
      feedback: null,
      marksAwarded: null,
      submittedAt,
      reviewedAt: null,
      updatedAt: submittedAt,
      history: [
        {
          id: `hist-${upcoming.id}-${secondStudent.id}-1`,
          action: "submitted",
          answerText: "Solved questions 1 through 8 with full steps; prepared neat workings for verification.",
          actorName: secondStudent.name,
          actorRole: "student",
          timestamp: submittedAt,
        },
      ],
    });
  }

  return { assignments: [upcoming, overdue, reviewed, draft], submissions };
}

export function readStoredDemoHomework(
  batches: BatchDefinition[],
  enrollments: SubjectEnrollment[],
  students: StudentProfile[]
): { assignments: DemoHomeworkAssignment[]; submissions: DemoHomeworkSubmission[]; seeded: boolean } {
  const storedAssignments = getDemoStorage<DemoHomeworkAssignment[] | null>(
    DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS,
    null
  );
  const storedSubmissions = getDemoStorage<DemoHomeworkSubmission[] | null>(
    DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS,
    null
  );
  if (Array.isArray(storedAssignments) && Array.isArray(storedSubmissions)) {
    return {
      assignments: storedAssignments,
      submissions: storedSubmissions,
      seeded: false,
    };
  }
  const seed = buildDemoHomeworkSeed(batches, enrollments, students);
  return {
    assignments: Array.isArray(storedAssignments) ? storedAssignments : seed.assignments,
    submissions: Array.isArray(storedSubmissions) ? storedSubmissions : seed.submissions,
    seeded: true,
  };
}

export function canTeacherManageHomework(
  assignment: DemoHomeworkAssignment,
  teacherProfileId: string | null | undefined,
  batches: BatchDefinition[]
): boolean {
  if (!teacherProfileId) return false;
  const batch = batches.find((b) => b.id === assignment.batchId);
  if (!batch || String(batch.status) !== "active") return false;
  return batch.teacherId === teacherProfileId;
}

export function isStudentEnrolledInBatch(
  studentId: string,
  batchId: string,
  enrollments: SubjectEnrollment[],
  batches: BatchDefinition[],
  allowUpcomingReadOnly = false
): boolean {
  const normStudent = studentId.trim().toLowerCase();
  const targetBatch = batches.find((b) => b.id === batchId);
  if (!targetBatch || String(targetBatch.status) === "archived") return false;
  if (!allowUpcomingReadOnly && String(targetBatch.status) === "upcoming") return false;
  return enrollments.some((e) => {
    if (e.status !== "active") return false;
    if (e.studentId?.trim().toLowerCase() !== normStudent) return false;
    const resolved = resolveBatchForEnrollment(e, batches);
    return resolved?.id === targetBatch.id;
  });
}

export function isDemoHomeworkVisibleToRole(
  assignment: DemoHomeworkAssignment,
  role: UserRole,
  options: {
    teacherProfileId?: string | null;
    actorUserId?: string;
    studentId?: string;
    enrollments: SubjectEnrollment[];
    batches: BatchDefinition[];
  }
): boolean {
  if (role === "academy-admin") return true;
  if (role === "teacher") {
    const batch = options.batches.find((b) => b.id === assignment.batchId);
    if (!batch || String(batch.status) === "archived") return false;
    return Boolean(options.teacherProfileId && batch.teacherId === options.teacherProfileId);
  }
  if (role === "student" || role === "parent") {
    if (!options.studentId) return false;
    if (assignment.status !== "published" || assignment.archived) return false;
    return isStudentEnrolledInBatch(options.studentId, assignment.batchId, options.enrollments, options.batches, true);
  }
  return false;
}
