import { isBatchMatchingSubject } from "@/lib/batchScheduleUtils";
import type {
  AssessmentRecord,
  AttendanceRecord,
  AuditLogEntry,
  BatchDefinition,
  ClassroomSession,
  FeeAdjustment,
  MockExam,
  MonthlyFeeObligation,
  PaymentDestination,
  PaymentSubmission,
  PaymentTransaction,
  StudyMaterialItem,
  SubjectEnrollment,
  TeacherProfile,
  TimetableSlot,
} from "@/types";

export interface TeacherDependencyReport {
  teacherId: string;
  batches: number;
  activeBatches: number;
  enrollments: number;
  attendance: number;
  timetable: number;
  assessments: number;
  materials: number;
  classroomSessions: number;
  fees: number;
  auditEvents: number;
  blockingReasons: string[];
  canHardDelete: boolean;
}

export interface RemovedSubjectImpact {
  subject: string;
  batchId: string;
  batchName: string;
  activeStudentCount: number;
}

export function createUniqueTeacherId(): string {
  return `tch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function isValidFacultyEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  return trimmed.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isValidFacultyPhone(phone: string): boolean {
  const cleaned = phone.trim();
  const digits = cleaned.replace(/\D/g, "");
  return cleaned.length <= 24 && digits.length >= 10 && digits.length <= 15;
}

export function isSafeAvatarUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("/")) {
    return trimmed.length <= 1000;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed.length <= 512000;
  }
  return false;
}

export function validateTeacherInput(params: {
  name: string;
  email: string;
  phone?: string;
  specialization?: string;
  assignedSubjects?: string[];
  avatarUrl?: string;
  requireExtendedFields?: boolean;
  existingTeachers: readonly Pick<TeacherProfile, "id" | "email">[];
  excludeTeacherId?: string;
}): string | null {
  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  if (cleanName.length < 2 || cleanName.length > 100) {
    return "Faculty full name must be between 2 and 100 characters.";
  }
  if (!isValidFacultyEmail(cleanEmail)) {
    return "Please enter a valid official email address.";
  }
  if (
    params.existingTeachers.some(
      (t) =>
        t.id !== params.excludeTeacherId &&
        t.email.trim().toLowerCase() === cleanEmail,
    )
  ) {
    return `A faculty record with email "${cleanEmail}" already exists.`;
  }
  if (params.requireExtendedFields) {
    if (!params.phone || !isValidFacultyPhone(params.phone)) {
      return "Please enter a valid phone number (10 to 15 digits).";
    }
    if (!params.specialization || params.specialization.trim().length < 2) {
      return "Please enter the faculty specialization.";
    }
    if (!params.assignedSubjects || params.assignedSubjects.length === 0) {
      return "Select at least one assigned subject.";
    }
  } else if (params.phone && params.phone.trim() && !isValidFacultyPhone(params.phone)) {
    return "Please enter a valid phone number (10 to 15 digits).";
  }
  if (params.avatarUrl && !isSafeAvatarUrl(params.avatarUrl)) {
    return "Profile photo must be a valid image URL, relative path, or image upload under 500 KB.";
  }
  return null;
}

export function findRemovedSubjectsWithActiveBatches(params: {
  previousSubjects: readonly string[];
  nextSubjects: readonly string[];
  teacherId: string;
  batches: readonly BatchDefinition[];
  enrollments: readonly SubjectEnrollment[];
}): RemovedSubjectImpact[] {
  const nextSet = new Set(params.nextSubjects.map((s) => s.trim().toLowerCase()));
  const removed = params.previousSubjects.filter(
    (s) => !nextSet.has(s.trim().toLowerCase()),
  );
  if (removed.length === 0) return [];

  const impacts: RemovedSubjectImpact[] = [];
  for (const batch of params.batches) {
    if (batch.teacherId !== params.teacherId) continue;
    const matchedRemoved = removed.find((sub) => isBatchMatchingSubject(batch, sub));
    if (!matchedRemoved) continue;
    const activeStudentCount = params.enrollments.filter(
      (enr) =>
        enr.status === "active" &&
        ((enr.batchId && enr.batchId === batch.id) ||
          (!enr.batchId &&
            enr.batchName.trim().toLowerCase() === batch.name.trim().toLowerCase())),
    ).length;
    impacts.push({
      subject: matchedRemoved,
      batchId: batch.id,
      batchName: batch.name,
      activeStudentCount,
    });
  }
  return impacts;
}

export function computeTeacherDependencies(params: {
  teacher: Pick<TeacherProfile, "id" | "name" | "email">;
  batches: readonly BatchDefinition[];
  enrollments: readonly SubjectEnrollment[];
  attendance: readonly AttendanceRecord[];
  timetable: readonly TimetableSlot[];
  assessments: readonly AssessmentRecord[];
  mockExams?: readonly MockExam[];
  materials: readonly StudyMaterialItem[];
  classroomSessions?: readonly ClassroomSession[];
  obligations: readonly MonthlyFeeObligation[];
  payments: readonly PaymentTransaction[];
  adjustments?: readonly FeeAdjustment[];
  destinations: readonly PaymentDestination[];
  submissions: readonly PaymentSubmission[];
  auditLogs: readonly AuditLogEntry[];
}): TeacherDependencyReport {
  const teacherId = params.teacher.id;
  const teacherNameNorm = params.teacher.name.trim().toLowerCase();
  const teacherBatches = params.batches.filter((b) => b.teacherId === teacherId);
  const batchIdSet = new Set(teacherBatches.map((b) => b.id));
  const batchNameSet = new Set(teacherBatches.map((b) => b.name.trim().toLowerCase()));
  const activeBatches = teacherBatches.filter((b) => b.status === "active").length;

  const matchedEnrollments = params.enrollments.filter(
    (e) =>
      e.teacherId === teacherId ||
      (e.batchId && batchIdSet.has(e.batchId)) ||
      (!e.batchId && batchNameSet.has(e.batchName.trim().toLowerCase())),
  );

  const attendanceCount = params.attendance.filter(
    (a) =>
      batchIdSet.has(a.batch) ||
      batchNameSet.has(a.batch.trim().toLowerCase()) ||
      (a.recordedBy ?? "").trim().toLowerCase().includes(teacherNameNorm),
  ).length;

  const timetableCount = params.timetable.filter((t) => t.teacherId === teacherId).length;

  const assessmentsCount =
    params.assessments.filter((a) => a.teacherId === teacherId).length +
    (params.mockExams ?? []).filter((m) => m.teacherId === teacherId).length;

  const materialsCount = params.materials.filter((m) => m.teacherId === teacherId).length;
  const classroomCount = (params.classroomSessions ?? []).filter(
    (c) => c.teacherId === teacherId,
  ).length;

  const matchedObligations = params.obligations.filter((o) => o.teacherId === teacherId);
  const obligationIds = new Set(matchedObligations.map((o) => o.id));
  const feesCount =
    matchedObligations.length +
    params.payments.filter(
      (p) =>
        obligationIds.has(p.obligationId) ||
        p.collectedByName.trim().toLowerCase().includes(teacherNameNorm),
    ).length +
    (params.adjustments ?? []).filter((adj) => obligationIds.has(adj.obligationId)).length +
    params.destinations.filter((d) => d.teacherId === teacherId).length +
    params.submissions.filter((s) => s.teacherId === teacherId).length;

  const auditEvents = params.auditLogs.filter((log) => {
    const actorMatch = log.performedBy.trim().toLowerCase().includes(teacherNameNorm);
    const nonSetupEntity =
      log.entityId === teacherId &&
      log.entityType !== "faculty" &&
      log.actionType !== "CREATE";
    const operationalCategory =
      (log.type === "financial" || log.type === "enrollment") &&
      log.target.toLowerCase().includes(teacherNameNorm);
    return actorMatch || nonSetupEntity || operationalCategory;
  }).length;

  const blockingReasons: string[] = [];
  if (teacherBatches.length > 0) {
    blockingReasons.push(
      `${teacherBatches.length} assigned batch${teacherBatches.length === 1 ? "" : "es"} (${activeBatches} active)`,
    );
  }
  if (matchedEnrollments.length > 0) {
    blockingReasons.push(
      `${matchedEnrollments.length} student enrollment record${matchedEnrollments.length === 1 ? "" : "s"}`,
    );
  }
  if (attendanceCount > 0) {
    blockingReasons.push(
      `${attendanceCount} attendance record${attendanceCount === 1 ? "" : "s"}`,
    );
  }
  if (timetableCount > 0) {
    blockingReasons.push(
      `${timetableCount} timetable session${timetableCount === 1 ? "" : "s"}`,
    );
  }
  if (assessmentsCount > 0) {
    blockingReasons.push(
      `${assessmentsCount} assessment or exam record${assessmentsCount === 1 ? "" : "s"}`,
    );
  }
  if (materialsCount > 0 || classroomCount > 0) {
    blockingReasons.push(
      `${materialsCount + classroomCount} study material or online class record${materialsCount + classroomCount === 1 ? "" : "s"}`,
    );
  }
  if (feesCount > 0) {
    blockingReasons.push(
      `${feesCount} fee, receipt, or payment destination record${feesCount === 1 ? "" : "s"}`,
    );
  }
  if (auditEvents > 0) {
    blockingReasons.push(
      `${auditEvents} operational audit log entry${auditEvents === 1 ? "" : "ies"}`,
    );
  }

  return {
    teacherId,
    batches: teacherBatches.length,
    activeBatches,
    enrollments: matchedEnrollments.length,
    attendance: attendanceCount,
    timetable: timetableCount,
    assessments: assessmentsCount,
    materials: materialsCount,
    classroomSessions: classroomCount,
    fees: feesCount,
    auditEvents,
    blockingReasons,
    canHardDelete: blockingReasons.length === 0,
  };
}
