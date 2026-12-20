import { DEFAULT_BOARDS, DEFAULT_CLASSES, DEFAULT_SUBJECTS } from "@/data/academicMasterData";
import { SAMPLE_CLASSROOM_SESSIONS } from "@/data/classroomData";
import {
  SAMPLE_ASSESSMENTS,
  SAMPLE_ATTENDANCE,
  SAMPLE_AUDIT_LOGS,
  SAMPLE_BATCHES,
  SAMPLE_ISSUED_CERTIFICATES,
  SAMPLE_MATERIALS,
  SAMPLE_NOTICES,
  SAMPLE_TIMETABLE,
} from "@/data/dashboardModulesData";
import {
  calculateAccountBalance,
  generateUniqueReceiptNumber,
  SAMPLE_FEE_ADJUSTMENTS,
  SAMPLE_FEE_RECEIPTS,
  SAMPLE_OBLIGATIONS,
  SAMPLE_PAYMENT_DESTINATIONS,
  SAMPLE_PAYMENT_SUBMISSIONS,
  SAMPLE_PAYMENTS,
  SAMPLE_STUDENTS,
  SAMPLE_TEACHERS,
  SAMPLE_ENROLLMENTS,
  SAMPLE_UPI_QR_SVG,
} from "@/data/enrollmentFeeData";
import { SAMPLE_EXAM_RESULTS, SAMPLE_MOCK_EXAMS } from "@/data/mockExamData";
import { SAMPLE_ID_CARDS } from "@/data/studentIdCardsData";
import {
  canEditAssessmentMarks,
  canManageAssessment,
  filterAssessmentsForRole,
  isStudentEnrolledForAssessment,
  scopeAssessmentScoresForRole,
  validateAssessmentMark,
} from "@/lib/assessmentVisibility";
import { calculateAttendanceStats } from "@/lib/attendanceCalculations";
import { DEMO_ACCOUNTS_LIST } from "@/lib/auth/demoAccounts";
import { demoAuthAdapter } from "@/lib/auth/demoAuthAdapter";
import { recordApprove, recordAuditEvent, recordCreate, recordDelete, recordReject, recordUpdate } from "@/lib/auditService";
import { DEMO_STORAGE_KEYS, getDemoStorage, setDemoStorage, subscribeDemoStorageKeys } from "@/lib/demoStorage";
import {
  DEFAULT_STUDY_MATERIAL_TYPES,
  canManageMaterial,
  deleteBinaryFile,
  demoStudyMaterialStorage,
  isAllClassesAndAllBatchesMaterial,
  isAllClassesGrade,
  isMaterialVisibleToRole,
  readMaterialBinary,
  registerMaterialBinary,
  sanitizeMaterialBatchIds,
  subjectsMatch,
  validateStudyMaterialFile,
} from "@/lib/studyMaterialStorage";
import {
  canTeacherManageHomework,
  hwPostBinaryKey,
  hwSubBinaryKey,
  isDemoHomeworkVisibleToRole,
  isStudentEnrolledInBatch,
  isValidDueTime,
  isValidMaxMarks,
  isValidSubmissionMode,
  readStoredDemoHomework,
  type DemoHomeworkAssignment,
  type DemoHomeworkSubmission,
} from "@/lib/homeworkDemoStorage";
import {
  detectMeetingProvider,
  getStudentOnlineClasses,
  isValidMeetingUrl,
  validateOnlineClassPayload,
} from "@/lib/onlineClassUtils";
import {
  isUniqueFormattedId,
  sanitizeIdCardRecordsForStorage,
  scopeIdCardsForActor,
  validateCardValidityRange,
} from "@/lib/digitalIdSecurity";
import {
  checkTimetableConflict,
  formatMinutesTo12Hour,
  formatMinutesTo24Hour,
  getDayOfWeekFromDate,
  getStudentTimetableSlots,
  parseTimeToMinutes,
} from "@/lib/timetableUtils";
import type {
  AssessmentRecord,
  AttendanceRecord,
  AuditLogEntry,
  BatchDefinition,
  ClassroomSession,
  DayOfWeek,
  FeeAdjustment,
  IssuedCertificateRecord,
  MockExam,
  ExamAttemptResult,
  MonthlyFeeObligation,
  NoticeItem,
  PaymentDestination,
  PaymentSubmission,
  PaymentTransaction,
  StudentIdCardRecord,
  StudentProfile,
  StudyMaterialItem,
  SubjectEnrollment,
  TeacherProfile,
  TimetableSlot,
  UserRole,
  VerifiedFeeReceipt,
} from "@/types";
import { DEMO_WORKSPACE_CAPABILITIES } from "./capabilities";
import {
  computeTeacherDependencies,
  createUniqueTeacherId,
  findRemovedSubjectsWithActiveBatches,
  validateTeacherInput,
} from "@/lib/facultyUtils";
import {
  failWorkspace,
  isValidUuid,
  normalizeUpiReference,
  validateAcademicAttachment,
} from "./httpClient";
import {
  isValidCalendarDate,
  isValidPaise,
  kolkataToday,
  paiseToRupees,
  rupeesToPaise,
} from "./money";
import type {
  WorkspaceAcademicSnapshot,
  WorkspaceAccountSummary,
  WorkspaceActionResult,
  WorkspaceActorContext,
  WorkspaceAssignmentsData,
  WorkspaceAuditItem,
  WorkspaceDataProvider,
  WorkspaceFeeReceipt,
  WorkspaceFeesData,
} from "./types";

type DemoPaymentDestination = PaymentDestination & { phone?: string | null };
type DemoTimetableSlot = TimetableSlot & { title?: string };

const AUDIT_CATEGORY_ALIASES: Record<string, string[]> = {
  financial: ["financial", "finance"],
  finance: ["financial", "finance"],
  enrollment: ["enrollment", "admissions", "academic"],
  admissions: ["enrollment", "admissions", "academic"],
  academic: ["enrollment", "admissions", "academic"],
  security: ["security", "auth"],
  auth: ["security", "auth"],
  system: ["system", "cms"],
  cms: ["system", "cms"],
};

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};

function formatIstSlotParts(isoString: string) {
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return null;
  const dateObj = new Date(ms);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dateObj);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const mins = hour * 60 + minute;
  return {
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    dayOfWeek: WEEKDAY_MAP[get("weekday")] ?? "Monday",
    hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    mins,
  };
}

function checkDemoRole(
  actor: WorkspaceActorContext | null,
  allowedRoles: UserRole[]
): WorkspaceActionResult<never> | null {
  if (!actor) return null;
  if (!allowedRoles.includes(actor.role)) {
    return failWorkspace("forbidden");
  }
  return null;
}

function resolveDemoStudentScope(
  actor: WorkspaceActorContext | null,
  students: StudentProfile[],
  requestedStudentId?: string,
  allowDefaultWard = true
): WorkspaceActionResult<string | undefined> {
  if (!actor) {
    return {
      ok: true,
      data: requestedStudentId ?? (allowDefaultWard ? students[0]?.id : undefined),
    };
  }
  if (actor.role === "academy-admin") {
    return { ok: true, data: requestedStudentId };
  }
  if (actor.role === "student") {
    if (!actor.profileId) {
      return failWorkspace(
        "incomplete_setup",
        "Your account has not been linked to an active student record."
      );
    }
    if (requestedStudentId !== undefined && requestedStudentId !== actor.profileId) {
      return failWorkspace("forbidden");
    }
    return { ok: true, data: actor.profileId };
  }
  if (actor.role === "parent") {
    const wards = actor.allowedStudentIds ?? (actor.profileId ? [actor.profileId] : []);
    if (wards.length === 0) {
      return failWorkspace(
        "incomplete_setup",
        "No linked ward student record found for this parent account."
      );
    }
    if (requestedStudentId !== undefined) {
      if (!requestedStudentId || !wards.includes(requestedStudentId)) {
        return failWorkspace("forbidden");
      }
      return { ok: true, data: requestedStudentId };
    }
    return allowDefaultWard
      ? { ok: true, data: wards[0] }
      : failWorkspace("forbidden", "Select a linked ward record before viewing or submitting.");
  }
  if (actor.role === "teacher" && requestedStudentId !== undefined) {
    return failWorkspace("forbidden");
  }
  return { ok: true, data: requestedStudentId };
}

function getDemoCollections() {
  return {
    students: getDemoStorage<StudentProfile[]>(DEMO_STORAGE_KEYS.STUDENTS, SAMPLE_STUDENTS),
    teachers: getDemoStorage<TeacherProfile[]>(DEMO_STORAGE_KEYS.FACULTY, SAMPLE_TEACHERS),
    enrollments: getDemoStorage<SubjectEnrollment[]>(DEMO_STORAGE_KEYS.ENROLLMENTS, SAMPLE_ENROLLMENTS),
    batches: getDemoStorage<BatchDefinition[]>(DEMO_STORAGE_KEYS.BATCHES, SAMPLE_BATCHES),
    classes: getDemoStorage(DEMO_STORAGE_KEYS.ACADEMIC_CLASSES, DEFAULT_CLASSES),
    boards: getDemoStorage(DEMO_STORAGE_KEYS.ACADEMIC_BOARDS, DEFAULT_BOARDS),
    subjects: getDemoStorage(DEMO_STORAGE_KEYS.ACADEMIC_SUBJECTS, DEFAULT_SUBJECTS),
    resourceTypes: getDemoStorage<string[]>(
      DEMO_STORAGE_KEYS.STUDY_MATERIAL_TYPES,
      DEFAULT_STUDY_MATERIAL_TYPES
    ),
    attendance: getDemoStorage<AttendanceRecord[]>(DEMO_STORAGE_KEYS.ATTENDANCE, SAMPLE_ATTENDANCE),
    timetable: getDemoStorage<DemoTimetableSlot[]>(DEMO_STORAGE_KEYS.TIMETABLE, SAMPLE_TIMETABLE),
    materials: getDemoStorage<StudyMaterialItem[]>(DEMO_STORAGE_KEYS.STUDY_MATERIALS, SAMPLE_MATERIALS),
    notices: getDemoStorage<NoticeItem[]>(DEMO_STORAGE_KEYS.NOTICES, SAMPLE_NOTICES),
    assessments: getDemoStorage<AssessmentRecord[]>(DEMO_STORAGE_KEYS.ASSESSMENTS, SAMPLE_ASSESSMENTS),
    mockExams: getDemoStorage<MockExam[]>(DEMO_STORAGE_KEYS.MOCK_EXAMS, SAMPLE_MOCK_EXAMS),
    examResults: getDemoStorage<ExamAttemptResult[]>(DEMO_STORAGE_KEYS.EXAM_RESULTS, SAMPLE_EXAM_RESULTS),
    certificates: getDemoStorage<IssuedCertificateRecord[]>(
      DEMO_STORAGE_KEYS.ISSUED_CERTIFICATES,
      SAMPLE_ISSUED_CERTIFICATES
    ),
    classroomSessions: getDemoStorage<ClassroomSession[]>(
      DEMO_STORAGE_KEYS.CLASSROOM_SESSIONS,
      SAMPLE_CLASSROOM_SESSIONS
    ),
    idCards: getDemoStorage<StudentIdCardRecord[]>(DEMO_STORAGE_KEYS.STUDENT_ID_CARDS, SAMPLE_ID_CARDS),
    auditLogs: getDemoStorage<AuditLogEntry[]>(DEMO_STORAGE_KEYS.AUDIT_LOGS, SAMPLE_AUDIT_LOGS),
    obligations: getDemoStorage<MonthlyFeeObligation[]>(DEMO_STORAGE_KEYS.OBLIGATIONS, SAMPLE_OBLIGATIONS),
    payments: getDemoStorage<PaymentTransaction[]>(DEMO_STORAGE_KEYS.PAYMENTS, SAMPLE_PAYMENTS),
    adjustments: getDemoStorage<FeeAdjustment[]>(DEMO_STORAGE_KEYS.FEE_ADJUSTMENTS, SAMPLE_FEE_ADJUSTMENTS),
    destinations: getDemoStorage<DemoPaymentDestination[]>(
      DEMO_STORAGE_KEYS.PAYMENT_DESTINATIONS,
      SAMPLE_PAYMENT_DESTINATIONS
    ),
    submissions: getDemoStorage<PaymentSubmission[]>(
      DEMO_STORAGE_KEYS.PAYMENT_SUBMISSIONS,
      SAMPLE_PAYMENT_SUBMISSIONS
    ),
    receipts: getDemoStorage<VerifiedFeeReceipt[]>(DEMO_STORAGE_KEYS.FEE_RECEIPTS, SAMPLE_FEE_RECEIPTS),
  };
}

export function createDemoWorkspaceAdapter(
  getActor?: () => WorkspaceActorContext | null
): WorkspaceDataProvider {
  const usedRequestKeys = new Set<string>();
  const actorOf = () => {
    const supplied = getActor ? getActor() : null;
    if (supplied) return supplied;
    const current = demoAuthAdapter.getCurrentUser();
    if (!current) return null;
    return {
      userId: current.id,
      role: current.role,
      profileId: current.linkedStudentId ?? current.linkedTeacherId ?? current.profileId ?? null,
      allowedStudentIds:
        current.linkedStudentIds ?? (current.linkedStudentId ? [current.linkedStudentId] : undefined),
      name: current.name,
    } satisfies WorkspaceActorContext;
  };

  return {
    mode: "demo",
    capabilities: DEMO_WORKSPACE_CAPABILITIES,

    async readAssignments(params = {}) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const { batches, enrollments, students } = getDemoCollections();

      if (actor?.role === "teacher") {
        if (params.studentId !== undefined) return failWorkspace("forbidden");
        if (!actor.profileId) return failWorkspace("incomplete_setup", "Teacher profile is not linked yet.");
        const teacherProfileId = actor.profileId;
        if (params.batchId && !batches.some((b) => b.id === params.batchId && b.teacherId === teacherProfileId)) {
          return failWorkspace("forbidden");
        }
        const teacherBatches = batches.filter(
          (b) => b.teacherId === teacherProfileId && (!params.batchId || b.id === params.batchId)
        );
        const batchIdSet = new Set(teacherBatches.map((b) => b.id));
        const batchNameToId = new Map(teacherBatches.map((b) => [b.name.trim().toLowerCase(), b.id]));
        const roster = enrollments
          .filter(
            (e) =>
              e.status === "active" &&
              ((e.batchId && batchIdSet.has(e.batchId)) ||
                (!e.batchId && batchNameToId.has(e.batchName.trim().toLowerCase())))
          )
          .map((e) => ({
            id: e.studentId,
            name: e.studentName,
            admissionNumber: e.studentId.toUpperCase(),
            batchId: e.batchId ?? batchNameToId.get(e.batchName.trim().toLowerCase()) ?? "",
          }));

        return {
          ok: true,
          data: {
            batches: teacherBatches.map((b) => ({
              id: b.id,
              name: b.name,
              status: b.status,
              className: b.classGrade,
              boardName: null,
              subjectName: b.subject,
              teacherId: b.teacherId,
              teacherName: b.teacherName,
            })),
            students: roster,
          } satisfies WorkspaceAssignmentsData,
        };
      }

      if (params.batchId) {
        return failWorkspace("forbidden");
      }
      const scope = resolveDemoStudentScope(actor, students, params.studentId, true);
      if (!scope.ok) return scope;
      const targetStudentId = scope.data;
      if (!targetStudentId) {
        return { ok: true, data: { batches: [], students: [] } };
      }

      const normTarget = targetStudentId.trim().toLowerCase();
      const studentEnr = enrollments.filter((e) => e.studentId?.trim().toLowerCase() === normTarget);
      const matchedBatches = studentEnr.map((e) => {
        const batchObj = batches.find(
          (b) =>
            (e.batchId && b.id.trim().toLowerCase() === e.batchId.trim().toLowerCase()) ||
            b.name.trim().toLowerCase() === e.batchName.trim().toLowerCase()
        );
        return {
          id: batchObj?.id ?? e.batchId ?? e.id,
          name: batchObj?.name ?? e.batchName,
          status: batchObj?.status ?? e.status,
          className: e.classGrade,
          boardName: null,
          subjectName: e.subjectName,
          teacherId: e.teacherId,
          teacherName: e.teacherName,
          enrollmentStatus: e.status,
        };
      });
      return {
        ok: true,
        data: {
          studentId: targetStudentId,
          batches: matchedBatches,
          students: [],
        },
      };
    },

    async readStudentAttendance(params) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["student", "parent"]);
      if (roleDeny) return roleDeny;
      const { attendance, students } = getDemoCollections();
      const scope = resolveDemoStudentScope(actor, students, params.studentId, false);
      if (!scope.ok) return scope;
      const targetStudentId = scope.data;
      if (!targetStudentId) {
        return failWorkspace("incomplete_setup");
      }
      const filtered = attendance.filter((r) => {
        if (r.studentId !== targetStudentId) return false;
        if (params.from && r.date < params.from) return false;
        if (params.to && r.date > params.to) return false;
        return true;
      });
      const stats = calculateAttendanceStats(filtered);
      return {
        ok: true,
        data: {
          records: filtered.map((r) => ({
            id: r.id,
            batchId: r.batchId ?? r.batch,
            date: r.date,
            status: r.status,
            subjectId: r.subjectId ?? r.subject,
            subject: r.subject,
            batch: r.batch,
          })),
          legacyRecords: filtered,
          summary: {
            totalClasses: stats.totalClasses,
            attendedClasses: stats.attendedClasses,
            percentage: stats.percentage,
          },
          summaryScope: "all",
          nextCursor: null,
        },
      };
    },

    async markAttendance(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["teacher", "academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidCalendarDate(input.date) || input.date > kolkataToday()) {
        return failWorkspace("invalid_request", "Attendance date cannot be in the future.");
      }
      if (input.remarks !== undefined && input.remarks.length > 1000) {
        return failWorkspace("invalid_request", "Remarks cannot exceed 1000 characters.");
      }
      if (input.reason !== undefined && input.reason.trim().length > 500) {
        return failWorkspace("invalid_request", "Correction reason cannot exceed 500 characters.");
      }
      const { attendance, enrollments, batches, students } = getDemoCollections();
      const targetBatch = batches.find((b) => b.id === input.batchId || b.name === input.batchId);
      const targetStudent = students.find((s) => s.id === input.studentId);
      if (!targetBatch || !targetStudent) {
        return failWorkspace("not_found", "Batch or student not found.");
      }
      if (actor?.role === "teacher" && targetBatch.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "You can only mark attendance for your own batches.");
      }
      const enr = enrollments.find(
        (e) => e.studentId === targetStudent.id && e.batchName === targetBatch.name && e.status === "active"
      );
      if (!enr) return failWorkspace("forbidden", "Student is not actively enrolled in this batch.");

      const existing = attendance.find(
        (r) => r.studentId === targetStudent.id && r.batch === targetBatch.name && r.date === input.date
      );
      if (existing) {
        if (existing.status === input.status) {
          return { ok: true, data: { id: existing.id, status: input.status, unchanged: true } };
        }
        const trimmedReason = input.reason?.trim() ?? "";
        if (!trimmedReason) {
          return failWorkspace("invalid_request", "A reason is required to modify an existing mark.");
        }
        const currentVersion = existing.updatedAt ?? "demo";
        if (input.version !== undefined && input.version !== currentVersion) {
          return failWorkspace("conflict", "Attendance record was updated by another session. Refresh and retry.");
        }
        const updatedAt = new Date().toISOString();
        const nextList = attendance.map((r) =>
          r.id === existing.id ? { ...r, status: input.status, remarks: input.remarks ?? r.remarks, updatedAt } : r
        );
        setDemoStorage(DEMO_STORAGE_KEYS.ATTENDANCE, nextList);
        recordUpdate({
          action: "Update Attendance Record",
          type: "enrollment",
          target: `${targetStudent.name} - ${targetBatch.subject} (${targetBatch.name})`,
          details: `Updated attendance from ${existing.status.toUpperCase()} to ${input.status.toUpperCase()} on ${input.date}. Reason: ${trimmedReason}`,
          performedBy: actor?.name || (actor?.role === "academy-admin" ? "Academy Administrator" : "Faculty Teacher"),
          actorRole: actor?.role ?? "teacher",
          entityType: "attendance",
          entityId: existing.id,
          outcome: "SUCCESS",
          diff: [{ fieldName: "status", before: existing.status, after: input.status }],
          sourcePortal: actor?.role ?? "teacher",
        });
        return { ok: true, data: { id: existing.id, status: input.status, updatedAt } };
      }

      const id = `att-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const updatedAt = new Date().toISOString();
      const created: AttendanceRecord = {
        id,
        studentId: targetStudent.id,
        studentName: targetStudent.name,
        subject: targetBatch.subject,
        date: input.date,
        status: input.status,
        teacherId: targetBatch.teacherId,
        batch: targetBatch.name,
        batchId: targetBatch.id,
        remarks: input.remarks?.trim() || undefined,
        createdAt: updatedAt,
        updatedAt,
      };
      setDemoStorage(DEMO_STORAGE_KEYS.ATTENDANCE, [created, ...attendance]);
      recordCreate({
        action: "Mark Attendance",
        type: "enrollment",
        target: `${targetStudent.name} - ${targetBatch.subject} (${targetBatch.name})`,
        details: `Marked attendance as ${input.status.toUpperCase()} on ${input.date}.`,
        performedBy: actor?.name || (actor?.role === "academy-admin" ? "Academy Administrator" : "Faculty Teacher"),
        actorRole: actor?.role ?? "teacher",
        entityType: "attendance",
        entityId: id,
        outcome: "SUCCESS",
        sourcePortal: actor?.role ?? "teacher",
      });
      return { ok: true, data: { id, status: input.status, updatedAt } };
    },

    async readAcademic(params = {}) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const {
        batches,
        materials,
        notices,
        timetable,
        assessments,
        enrollments,
        students,
        attendance,
        teachers,
        classes,
        boards,
        subjects,
        resourceTypes,
      } = getDemoCollections();
      let scopedBatches =
        actor?.role === "teacher" && actor.profileId
          ? batches.filter((b) => b.teacherId === actor.profileId)
          : batches;
      let scopedTimetable = timetable;
      let resolvedStudentId: string | undefined;
      if (actor?.role === "teacher" && actor.profileId) {
        scopedTimetable = timetable.filter((t) => t.teacherId === actor.profileId);
      } else if (actor?.role === "student" || actor?.role === "parent") {
        const studentScope = resolveDemoStudentScope(
          actor,
          students,
          params.studentId,
          actor.role === "parent"
        );
        if (!studentScope.ok) return studentScope;
        resolvedStudentId = studentScope.data;
        if (studentScope.data) {
          const normId = studentScope.data.trim().toLowerCase();
          const activeEnrs = enrollments.filter(
            (e) => e.studentId?.trim().toLowerCase() === normId && e.status === "active"
          );
          const enrBatchNames = new Set(activeEnrs.map((e) => e.batchName?.trim().toLowerCase() ?? ""));
          const enrBatchIds = new Set(activeEnrs.map((e) => e.batchId?.trim().toLowerCase() ?? "").filter(Boolean));
          scopedBatches = batches.filter(
            (b) =>
              enrBatchIds.has(b.id.trim().toLowerCase()) ||
              enrBatchNames.has(b.name.trim().toLowerCase())
          );
          scopedTimetable = getStudentTimetableSlots(studentScope.data, enrollments, timetable, batches);
        } else {
          scopedBatches = [];
          scopedTimetable = [];
        }
      }
      if (
        params.batchId &&
        (actor?.role === "teacher" || actor?.role === "student" || actor?.role === "parent") &&
        !scopedBatches.some((b) => b.id === params.batchId)
      ) {
        return failWorkspace("forbidden", "You do not have access to this batch.");
      }
      const selectedBatch = params.batchId ?? scopedBatches[0]?.id ?? null;
      const date = params.date ?? kolkataToday();
      const activeBatchObj = scopedBatches.find((b) => b.id === selectedBatch);

      const activeTeacher =
        actor?.role === "teacher" && actor.profileId
          ? teachers.find((t) => t.id === actor.profileId)
          : undefined;
      const scopedStudent =
        (actor?.role === "student" || actor?.role === "parent") && resolvedStudentId
          ? students.find((s) => s.id.trim().toLowerCase() === resolvedStudentId?.trim().toLowerCase()) ?? null
          : null;
      const studentActiveEnrs = scopedStudent
        ? enrollments.filter(
            (e) =>
              e.studentId?.trim().toLowerCase() === scopedStudent.id.trim().toLowerCase() &&
              e.status === "active"
          )
        : [];
      const studentCatalog = scopedStudent
        ? {
            id: scopedStudent.id,
            name: scopedStudent.name,
            classGrade: scopedStudent.classGrade,
            board: scopedStudent.board,
            enrolledSubjects: Array.from(new Set(studentActiveEnrs.map((e) => e.subjectName).filter(Boolean))),
            enrolledBatches: Array.from(new Set(studentActiveEnrs.map((e) => e.batchName).filter(Boolean))),
            enrolledBatchIds: Array.from(
              new Set(
                studentActiveEnrs
                  .map((e) => e.batchId ?? batches.find((b) => b.name === e.batchName)?.id ?? "")
                  .filter(Boolean)
              )
            ),
          }
        : null;

      const visibleMaterials = materials.filter((m) => {
        if (!actor || actor.role === "academy-admin") return true;
        if (actor.role === "teacher") {
          return isMaterialVisibleToRole(m, "teacher", {
            teacherId: actor.profileId ?? undefined,
            teacherAssignedSubjects: activeTeacher?.assignedSubjects ?? [],
          });
        }
        return isMaterialVisibleToRole(m, actor.role, {
          student: studentCatalog
            ? { id: studentCatalog.id, classGrade: studentCatalog.classGrade, board: studentCatalog.board }
            : null,
          enrolledSubjects: studentCatalog?.enrolledSubjects ?? [],
          enrolledBatches: studentCatalog?.enrolledBatches ?? [],
          enrolledBatchIds: studentCatalog?.enrolledBatchIds ?? [],
        });
      });

      const homeworkStore = readStoredDemoHomework(batches, enrollments, students);
      const visibleHomework = homeworkStore.assignments.filter((hw) =>
        isDemoHomeworkVisibleToRole(hw, actor?.role ?? "academy-admin", {
          teacherProfileId: actor?.profileId ?? null,
          actorUserId: actor?.userId,
          studentId: resolvedStudentId,
          enrollments,
          batches,
        })
      );
      const visibleHomeworkIds = new Set(visibleHomework.map((hw) => hw.id));
      const hwBatchMap = new Map(batches.map((b) => [b.id, b]));
      const visibleHomeworkSubmissions = homeworkStore.submissions
        .filter((sub) => {
          if (!visibleHomeworkIds.has(sub.postId)) return false;
          if (actor?.role === "student" || actor?.role === "parent") {
            return Boolean(resolvedStudentId) && sub.studentId === resolvedStudentId;
          }
          return true;
        })
        .map((sub) => {
          const linkedHw = visibleHomework.find((hw) => hw.id === sub.postId);
          const linkedBatch = linkedHw ? hwBatchMap.get(linkedHw.batchId) : undefined;
          const batchActive = !linkedBatch || String(linkedBatch.status) === "active";
          return {
            id: sub.id,
            postId: sub.postId,
            studentId: sub.studentId,
            studentName: sub.studentName,
            admissionNumber: sub.admissionNumber,
            answerText: sub.answerText,
            fileName: sub.fileName ?? null,
            mimeType: sub.mimeType ?? null,
            fileSizeBytes: sub.fileSizeBytes ?? null,
            hasFile: Boolean(sub.hasPhysicalFile || demoStudyMaterialStorage.hasActiveSessionFile(hwSubBinaryKey(sub.id))),
            downloadUrl: sub.hasPhysicalFile && batchActive ? `demo-file://${hwSubBinaryKey(sub.id)}` : null,
            status: sub.status,
            feedback: sub.feedback,
            marksAwarded: sub.marksAwarded,
            reviewedByName: sub.reviewedByName ?? null,
            history: sub.history,
            submittedAt: sub.submittedAt,
            reviewedAt: sub.reviewedAt,
            updatedAt: sub.updatedAt,
            version: sub.updatedAt,
          };
        });

      const visibleNotices = notices.filter((n) => {
        if (!actor || actor.role === "academy-admin" || actor.role === "developer") return true;
        return n.targetRoles.includes(actor.role);
      });

      const allPosts = [
        ...visibleHomework.map((hw) => {
          const matchedBatch = batches.find((b) => b.id === hw.batchId);
          const batchIsActive = !matchedBatch || String(matchedBatch.status) === "active";
          return {
            id: hw.id,
            batchId: hw.batchId,
            boardName: hw.boardName ?? matchedBatch?.board ?? null,
            teacherId: matchedBatch?.teacherId ?? hw.teacherId,
            authorId: hw.authorId,
            kind: "homework",
            title: hw.title,
            body: hw.instructions,
            audience: "all",
            status: hw.status,
            resourceType: "Assignment",
            fileName: hw.fileName ?? null,
            mimeType: hw.mimeType ?? null,
            fileSizeBytes: hw.fileSizeBytes ?? null,
            hasFile: Boolean(hw.hasPhysicalFile || demoStudyMaterialStorage.hasActiveSessionFile(hwPostBinaryKey(hw.id))),
            canManage:
              !actor
                ? batchIsActive
                : actor.role === "academy-admin"
                  ? batchIsActive
                  : actor.role === "teacher" &&
                    canTeacherManageHomework(hw, actor.profileId ?? null, batches),
            downloadUrl: hw.hasPhysicalFile && batchIsActive ? `demo-file://${hwPostBinaryKey(hw.id)}` : null,
            dueOn: hw.dueOn,
            dueTime: hw.dueTime,
            maxMarks: hw.maxMarks,
            submissionType: hw.submissionType,
            archived: hw.archived,
            publishedAt: hw.publishedAt,
            updatedAt: hw.updatedAt,
            version: hw.updatedAt,
            batchName: matchedBatch?.name ?? hw.batchName,
            subjectName: matchedBatch?.subject ?? hw.subjectName,
            className: matchedBatch?.classGrade ?? hw.classGrade,
            authorName: hw.authorName || hw.teacherName,
          };
        }),
        ...visibleMaterials.map((m) => {
          const validBatchIds = sanitizeMaterialBatchIds(m.batchId, m.batchIds);
          const cleanBatchId = validBatchIds[0] ?? null;
          const isAllClassesBatches = isAllClassesAndAllBatchesMaterial(m);
          const matchedBatch = batches.find(
            (b) => (cleanBatchId && b.id === cleanBatchId) || (m.batchName && b.name === m.batchName)
          );
          const resolvedUrl =
            demoStudyMaterialStorage.getFileUrl(m.id) ??
            m.fileUrl ??
            (m.hasPhysicalFile ? `demo-file://${m.id}` : null);
          return {
            id: m.id,
            batchId: m.institutionWide || isAllClassesBatches ? null : (cleanBatchId ?? matchedBatch?.id ?? null),
            batchIds: validBatchIds.length > 0 ? validBatchIds : undefined,
            institutionWide: Boolean(m.institutionWide),
            allClassesBatches: isAllClassesBatches,
            boardName: m.boardName ?? null,
            teacherId: m.teacherId ?? matchedBatch?.teacherId ?? null,
            kind: "material",
            title: m.title,
            body: m.description ?? m.content ?? "",
            audience: m.audience ?? "all",
            status: m.status ?? "published",
            resourceType: String(m.type),
            fileName: m.fileName ?? null,
            mimeType: m.fileType ?? null,
            fileSizeBytes: m.fileSizeBytes ?? null,
            hasFile: Boolean(m.hasPhysicalFile || m.fileUrl || demoStudyMaterialStorage.hasActiveSessionFile(m.id)),
            canManage: actor
              ? canManageMaterial(m, actor.role, actor.profileId ?? undefined)
              : true,
            downloadUrl: resolvedUrl,
            dueOn: null,
            publishedAt: m.createdAt ?? m.date,
            updatedAt: m.updatedAt,
            batchName: m.batchName ?? null,
            subjectName: m.subject,
            className: m.classGrade,
            authorName: m.uploadedBy,
          };
        }),
        ...visibleNotices.map((n) => ({
          id: n.id,
          batchId: null,
          kind: "notice",
          title: n.title,
          body: n.content,
          audience: n.targetRoles.length >= 4 ? "all" : n.targetRoles.join(","),
          status: "published",
          resourceType: n.category,
          priority: n.priority,
          fileName: null,
          mimeType: null,
          fileSizeBytes: null,
          hasFile: false,
          canManage: actor?.role === "academy-admin" || actor?.role === "teacher",
          downloadUrl: null,
          dueOn: null,
          publishedAt: n.date,
          batchName: null,
          subjectName: null,
          className: null,
          authorName: n.author,
        })),
      ];

      const parsePostMs = (value: string) => {
        const ms = Date.parse(value);
        return Number.isFinite(ms) ? ms : 0;
      };
      const sortPostsDesc = (items: typeof allPosts) =>
        [...items].sort((a, b) => {
          const diff = parsePostMs(b.publishedAt) - parsePostMs(a.publishedAt);
          if (diff !== 0) return diff;
          return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
        });
      const paginateDemoPosts = (items: typeof allPosts, limit: number, cursorRaw?: string) => {
        const sorted = sortPostsDesc(items);
        let remaining = sorted;
        if (cursorRaw) {
          const sep = cursorRaw.lastIndexOf("|");
          if (sep > 0) {
            const cursorMs = parsePostMs(cursorRaw.slice(0, sep));
            const cursorId = cursorRaw.slice(sep + 1);
            remaining = sorted.filter((item) => {
              const itemMs = parsePostMs(item.publishedAt);
              return itemMs < cursorMs || (itemMs === cursorMs && item.id < cursorId);
            });
          }
        }
        const slice = remaining.slice(0, limit);
        const hasMore = remaining.length > limit;
        const last = slice.at(-1);
        return {
          slice,
          page: {
            limit,
            hasMore,
            nextCursor:
              hasMore && last
                ? `${new Date(parsePostMs(last.publishedAt)).toISOString()}|${last.id}`
                : null,
          },
        };
      };

      const rawLimit = params.postsLimit ?? 100;
      const demoPostsLimit = Math.min(Math.max(1, rawLimit), 100);
      const demoSubLimit = params.submissionsLimit ?? 300;
      const useCursorPaging = Boolean(params.postKind || params.postsCursor || params.postsLimit !== undefined);
      const emptyPage = { limit: demoPostsLimit, hasMore: false, nextCursor: null as string | null };
      const byKind = {
        notice: { ...emptyPage },
        material: { ...emptyPage },
        homework: { ...emptyPage },
      };
      let posts: typeof allPosts;
      if (!useCursorPaging) {
        posts = allPosts;
      } else if (params.postKind) {
        const result = paginateDemoPosts(
          allPosts.filter((p) => p.kind === params.postKind),
          demoPostsLimit,
          params.postsCursor
        );
        byKind[params.postKind] = result.page;
        posts = result.slice;
      } else {
        const collected: typeof allPosts = [];
        for (const k of ["notice", "material", "homework"] as const) {
          const result = paginateDemoPosts(
            allPosts.filter((p) => p.kind === k),
            demoPostsLimit
          );
          byKind[k] = result.page;
          collected.push(...result.slice);
        }
        posts = sortPostsDesc(collected);
      }
      const postsPage = params.postKind
        ? {
            limit: demoPostsLimit,
            kind: params.postKind,
            hasMore: byKind[params.postKind].hasMore,
            nextCursor: byKind[params.postKind].nextCursor,
            byKind,
          }
        : {
            limit: demoPostsLimit,
            hasMore: byKind.notice.hasMore || byKind.material.hasMore || byKind.homework.hasMore,
            nextCursor: null,
            byKind,
          };

      const canReadRoster = actor?.role === "teacher" || actor?.role === "academy-admin" || !actor;
      const rosterIds =
        canReadRoster && activeBatchObj
          ? enrollments
              .filter(
                (e) =>
                  e.status === "active" &&
                  (e.batchId ? e.batchId === activeBatchObj.id : e.batchName === activeBatchObj.name)
              )
              .map((e) => e.studentId)
          : [];
      const roster = students
        .filter((s) => rosterIds.includes(s.id))
        .map((s) => ({ id: s.id, name: s.name, admissionNumber: s.id.toUpperCase() }));
      const batchRosters = canReadRoster
        ? scopedBatches.flatMap((b) => {
            const matchedIds = Array.from(
              new Set(
                enrollments
                  .filter(
                    (e) =>
                      e.status === "active" &&
                      (e.batchId ? e.batchId === b.id : e.batchName === b.name)
                  )
                  .map((e) => e.studentId)
              )
            );
            return students
              .filter((s) => matchedIds.includes(s.id))
              .map((s) => ({
                batchId: b.id,
                id: s.id,
                name: s.name,
                admissionNumber: s.id.toUpperCase(),
              }));
          })
        : undefined;

      const snapshot: WorkspaceAcademicSnapshot = {
        batches: scopedBatches.map((b) => ({
          id: b.id,
          name: b.name,
          status: b.status,
          className: b.classGrade,
          boardName: b.board ?? null,
          subjectName: b.subject,
          teacherId: b.teacherId,
          teacherName: b.teacherName,
        })),
        posts,
        postsPage,
        submissions: visibleHomeworkSubmissions,
        submissionsPage: {
          limit: demoSubLimit,
          hasMore: false,
          nextCursor: null,
        },
        events: scopedTimetable.map((t) => ({
          id: t.id,
          batchId: t.batchId ?? t.batch,
          title: t.title ?? `${t.subject} (${t.batch})`,
          startsAt: `${t.specificDate ?? kolkataToday()}T${t.startTime ?? "16:30"}:00+05:30`,
          endsAt: `${t.specificDate ?? kolkataToday()}T${t.endTime ?? "18:00"}:00+05:30`,
          status: t.status === "cancelled" ? "cancelled" : "scheduled",
          version: "demo",
        })),
        eventsPage: {
          limit: params.eventsLimit ?? 100,
          hasMore: false,
          nextCursor: null,
          from: params.eventsFrom ?? kolkataToday(),
          to: params.eventsTo ?? null,
        },
        assessments: (() => {
          if (!actor || actor.role === "developer") return [];
          const scopedAssessments = filterAssessmentsForRole(assessments, {
            role: actor.role,
            teacherId: actor.profileId ?? undefined,
            targetStudent: scopedStudent,
            enrollments,
            batches,
          });
          return scopedAssessments.map((a) => ({
            id: a.id,
            batchId: batches.find((b) => b.name === a.batch)?.id ?? a.batch,
            title: a.title,
            maxMarks: a.totalMarks,
            status: a.status ?? "published",
            publishedAt: a.status === "published" ? a.date : null,
          }));
        })(),
        marks: (() => {
          if (!actor || actor.role === "developer") return [];
          const scopedAssessments = filterAssessmentsForRole(assessments, {
            role: actor.role,
            teacherId: actor.profileId ?? undefined,
            targetStudent: scopedStudent,
            enrollments,
            batches,
          });
          return scopedAssessments.flatMap((a) =>
            scopeAssessmentScoresForRole(a, {
              role: actor.role,
              teacherId: actor.profileId ?? undefined,
              targetStudent: scopedStudent,
              enrollments,
              batches,
            }).map((s) => ({
              assessmentId: a.id,
              studentId: s.studentId,
              marks: s.marksObtained,
            }))
          );
        })(),
        remarks: [],
        roster,
        batchRosters,
        dayMarks: activeBatchObj
          ? attendance
              .filter((r) => r.batch === activeBatchObj.name && r.date === date)
              .map((r) => ({
                id: r.id,
                studentId: r.studentId,
                status: r.status,
                version: r.updatedAt ?? "demo",
              }))
          : [],
        selectedBatch,
        date,
        catalog: {
          subjects: subjects
            .filter((s) => s.isActive !== false)
            .map((s) => ({ id: s.id, name: s.name, applicableClassIds: s.applicableClassIds })),
          classes: classes
            .filter((c) => c.isActive !== false)
            .map((c) => ({ id: c.id, name: c.name, supportedBoards: c.supportedBoards })),
          boards: boards
            .filter((b) => b.isActive !== false)
            .map((b) => ({ id: b.id, name: b.name })),
          teachers: teachers
            .filter((t) => t.status !== "inactive")
            .map((t) => ({
              id: t.id,
              name: t.name,
              assignedSubjects: t.assignedSubjects,
              status: t.status,
            })),
          resourceTypes,
          student: studentCatalog,
        },
      };
      return { ok: true, data: snapshot };
    },

    async createTimetableEvent(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const cleanTitle = input.title.trim();
      const startParts = formatIstSlotParts(input.startsAt);
      const endParts = formatIstSlotParts(input.endsAt);
      const startMs = Date.parse(input.startsAt);
      const endMs = Date.parse(input.endsAt);
      if (
        !cleanTitle ||
        cleanTitle.length > 160 ||
        !startParts ||
        !endParts ||
        !Number.isFinite(startMs) ||
        !Number.isFinite(endMs) ||
        endMs <= startMs ||
        endMs - startMs < 15 * 60000 ||
        endMs - startMs > 6 * 3600000
      ) {
        return failWorkspace(
          "invalid_request",
          "Valid title (1 to 160 characters), start time, and end time (15 minutes to 6 hours) are required."
        );
      }

      const { batches, timetable } = getDemoCollections();
      const batch = batches.find((b) => b.id === input.batchId || b.name === input.batchId);
      if (!batch) return failWorkspace("not_found");
      if (actor?.role === "teacher" && actor.profileId && batch.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "Teachers can only schedule sessions for their own batches.");
      }

      const conflictResult = checkTimetableConflict(
        {
          dayOfWeek: startParts.dayOfWeek,
          startTime: startParts.hhmm,
          endTime: endParts.hhmm,
          teacherId: batch.teacherId,
          teacherName: batch.teacherName,
          batch: batch.name,
          batchId: batch.id,
          subject: batch.subject,
          scheduleType: "specific_date",
          specificDate: startParts.dateStr,
        },
        timetable
      );
      if (conflictResult.hasConflict) {
        return failWorkspace("conflict", conflictResult.reason || "Conflict detected with an existing schedule.");
      }

      const id = `tt-demo-${Date.now()}`;
      const timeRangeStr = `${formatMinutesTo12Hour(startParts.mins)} - ${formatMinutesTo12Hour(endParts.mins)}`;
      const newSlot: DemoTimetableSlot = {
        id,
        dayOfWeek: startParts.dayOfWeek,
        time: timeRangeStr,
        startTime: startParts.hhmm,
        endTime: endParts.hhmm,
        specificDate: startParts.dateStr,
        scheduleType: "specific_date",
        title: cleanTitle,
        subject: batch.subject,
        batchId: batch.id,
        batch: batch.name,
        classGrade: batch.classGrade,
        teacherId: batch.teacherId,
        teacherName: batch.teacherName,
        status: "active",
      };
      setDemoStorage(DEMO_STORAGE_KEYS.TIMETABLE, [...timetable, newSlot]);
      recordCreate({
        action: "Create Timetable Session",
        type: "enrollment",
        target: `${cleanTitle} - ${batch.name} (${startParts.dateStr} ${timeRangeStr})`,
        details: `Created special timetable session for ${batch.subject} (${batch.name}) on ${startParts.dateStr} (${timeRangeStr}).`,
        performedBy: actor?.name || (actor?.role === "academy-admin" ? "Academy Administrator" : "Teacher"),
        actorRole: actor?.role ?? "academy-admin",
        entityType: "timetable",
        entityId: id,
        outcome: "SUCCESS",
        changedFields: ["dayOfWeek", "specificDate", "time", "subject", "batch", "teacher", "status"],
        sourcePortal: actor?.role ?? "academy-admin",
      });
      return { ok: true, data: { id } };
    },

    async cancelTimetableEvent(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const cleanReason = input.reason.trim();
      if (cleanReason.length < 3 || cleanReason.length > 500) {
        return failWorkspace("invalid_request", "Cancellation reason must be between 3 and 500 characters.");
      }
      const { timetable } = getDemoCollections();
      const existing = timetable.find((t) => t.id === input.id);
      if (!existing) return failWorkspace("not_found");
      if (actor?.role === "teacher" && actor.profileId && existing.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "You cannot cancel another faculty member's session.");
      }
      if (existing.status === "cancelled" || (input.version.trim() && input.version !== "demo")) {
        return failWorkspace("conflict", "This session is already cancelled or its version is outdated.");
      }
      const next = timetable.map((t) => (t.id === input.id ? { ...t, status: "cancelled" as const } : t));
      setDemoStorage(DEMO_STORAGE_KEYS.TIMETABLE, next);
      recordAuditEvent({
        action: "Cancel Timetable Session",
        actionType: "CANCEL",
        type: "enrollment",
        target: `${existing.subject} (${existing.dayOfWeek}, ${existing.time})`,
        details: cleanReason,
        performedBy: actor?.name || (actor?.role === "academy-admin" ? "Academy Administrator" : "Teacher"),
        actorRole: actor?.role ?? "academy-admin",
        entityType: "timetable",
        entityId: existing.id,
        outcome: "SUCCESS",
        changedFields: ["status"],
        diff: [{ fieldName: "status", before: existing.status || "active", after: "cancelled" }],
        sourcePortal: actor?.role ?? "academy-admin",
      });
      return { ok: true, data: { id: input.id } };
    },

    async saveDemoTimetableSlot(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (actor?.role === "teacher" && actor.profileId && input.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "Permission denied: Teachers can only schedule classes under their own profile.");
      }

      const { batches, subjects, teachers, timetable } = getDemoCollections();
      const existing = input.id ? timetable.find((s) => s.id === input.id) : undefined;
      if (input.id && !existing) {
        return failWorkspace("not_found");
      }
      if (actor?.role === "teacher" && actor.profileId && existing && existing.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "Permission denied: You cannot edit another faculty member's routine.");
      }

      let resolvedDay = input.dayOfWeek;
      if (input.scheduleType === "specific_date") {
        if (!input.specificDate || !isValidCalendarDate(input.specificDate)) {
          return failWorkspace("invalid_request", "Please select a valid date for the date-specific lecture.");
        }
        const [year, month, day] = input.specificDate.split("-").map(Number);
        resolvedDay = getDayOfWeekFromDate(new Date(year, month - 1, day));
      }

      const teacherObj = teachers.find((t) => t.id === input.teacherId);
      const teacherName = teacherObj ? teacherObj.name : "Faculty";
      const batchNeedle = input.batch.trim().toLowerCase();
      const batchObj =
        (input.batchId && batches.find((b) => b.id.trim().toLowerCase() === input.batchId!.trim().toLowerCase())) ||
        batches.find(
          (b) => b.name.trim().toLowerCase() === batchNeedle || b.id.trim().toLowerCase() === batchNeedle
        );
      const batchName = batchObj?.name ?? input.batch.trim();
      const batchId = batchObj?.id || batchName.toLowerCase().replace(/[^a-z0-9]/g, "-");
      const classGrade = batchObj?.classGrade || "Class X";
      const subjectNeedle = input.subject.trim().toLowerCase();
      const subjectObj = subjects.find(
        (s) => s.name.trim().toLowerCase() === subjectNeedle || s.id.trim().toLowerCase() === subjectNeedle
      );
      const subjectName = subjectObj?.name ?? input.subject.trim();
      const subjectId = subjectObj?.id || subjectName.toLowerCase().replace(/[^a-z0-9]/g, "-");

      const conflictResult = checkTimetableConflict(
        {
          dayOfWeek: resolvedDay,
          startTime: input.startTime,
          endTime: input.endTime,
          teacherId: input.teacherId,
          teacherName,
          batch: batchName,
          batchId,
          subject: subjectName,
          scheduleType: input.scheduleType,
          specificDate: input.scheduleType === "specific_date" ? input.specificDate : undefined,
        },
        timetable,
        input.id
      );
      if (conflictResult.hasConflict) {
        return failWorkspace("conflict", conflictResult.reason || "Conflict detected with an existing schedule.");
      }

      const startMins = parseTimeToMinutes(input.startTime);
      const endMins = parseTimeToMinutes(input.endTime);
      const normalizedStartTime = formatMinutesTo24Hour(startMins);
      const normalizedEndTime = formatMinutesTo24Hour(endMins);
      const timeRangeStr = `${formatMinutesTo12Hour(startMins)} - ${formatMinutesTo12Hour(endMins)}`;
      const performer =
        actor?.role === "academy-admin" ? "Academy Administrator" : actor?.name || teacherName || "Teacher";

      if (existing) {
        const updatedSlot: DemoTimetableSlot = {
          ...existing,
          dayOfWeek: resolvedDay,
          startTime: normalizedStartTime,
          endTime: normalizedEndTime,
          time: timeRangeStr,
          teacherId: input.teacherId,
          teacherName,
          subject: subjectName,
          subjectId,
          batch: batchName,
          batchId,
          classGrade,
          scheduleType: input.scheduleType,
          specificDate: input.scheduleType === "specific_date" ? input.specificDate : undefined,
          status: input.status,
        };
        setDemoStorage(
          DEMO_STORAGE_KEYS.TIMETABLE,
          timetable.map((slot) => (slot.id === existing.id ? updatedSlot : slot))
        );
        recordUpdate({
          action: "Update Timetable Routine",
          type: "enrollment",
          target: `${subjectName} - ${batchName} (${resolvedDay} ${timeRangeStr})`,
          details: `Updated routine schedule for ${subjectName} (${batchName}) on ${resolvedDay} to ${timeRangeStr}. Assigned Faculty: ${teacherName}.`,
          performedBy: performer,
          actorRole: actor?.role ?? "academy-admin",
          entityType: "timetable",
          entityId: existing.id,
          outcome: "SUCCESS",
          changedFields: ["dayOfWeek", "time", "subject", "batch", "teacher", "status"],
          diff: [
            { fieldName: "dayOfWeek", before: existing.dayOfWeek, after: resolvedDay },
            { fieldName: "time", before: existing.time, after: timeRangeStr },
            { fieldName: "teacher", before: existing.teacherName, after: teacherName },
            { fieldName: "subject", before: existing.subject, after: subjectName },
          ],
          sourcePortal: actor?.role ?? "academy-admin",
        });
        return { ok: true, data: updatedSlot };
      }

      const newSlot: DemoTimetableSlot = {
        id: `time-custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dayOfWeek: resolvedDay,
        startTime: normalizedStartTime,
        endTime: normalizedEndTime,
        time: timeRangeStr,
        teacherId: input.teacherId,
        teacherName,
        subject: subjectName,
        subjectId,
        batch: batchName,
        batchId,
        classGrade,
        scheduleType: input.scheduleType,
        specificDate: input.scheduleType === "specific_date" ? input.specificDate : undefined,
        status: input.status,
      };
      setDemoStorage(DEMO_STORAGE_KEYS.TIMETABLE, [...timetable, newSlot]);
      recordCreate({
        action: "Create Timetable Routine",
        type: "enrollment",
        target: `${subjectName} - ${batchName} (${resolvedDay} ${timeRangeStr})`,
        details: `Created new timetable schedule for ${subjectName} (${batchName}) on ${resolvedDay} (${timeRangeStr}). Assigned Faculty: ${teacherName}.`,
        performedBy: performer,
        actorRole: actor?.role ?? "academy-admin",
        entityType: "timetable",
        entityId: newSlot.id,
        outcome: "SUCCESS",
        changedFields: ["dayOfWeek", "time", "subject", "batch", "teacher", "status"],
        sourcePortal: actor?.role ?? "academy-admin",
      });
      return { ok: true, data: newSlot };
    },

    async toggleDemoTimetableSlotStatus(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const { timetable } = getDemoCollections();
      const slot = timetable.find((s) => s.id === input.id);
      if (!slot) return failWorkspace("not_found");
      if (actor?.role === "teacher" && actor.profileId && slot.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "Permission denied: You cannot change another teacher's timetable slot.");
      }
      const newStatus = slot.status === "cancelled" ? "active" : "cancelled";
      const updatedSlot: DemoTimetableSlot = { ...slot, status: newStatus };
      setDemoStorage(
        DEMO_STORAGE_KEYS.TIMETABLE,
        timetable.map((s) => (s.id === slot.id ? updatedSlot : s))
      );
      recordAuditEvent({
        action: newStatus === "cancelled" ? "Cancel Timetable Session" : "Reactivate Timetable Session",
        actionType: newStatus === "cancelled" ? "CANCEL" : "UPDATE",
        type: "enrollment",
        target: `${slot.subject} (${slot.dayOfWeek}, ${slot.time})`,
        details: `${newStatus === "cancelled" ? "Cancelled" : "Reactivated"} timetable lecture for ${slot.subject} (${slot.batch}) on ${slot.dayOfWeek}.`,
        performedBy: actor?.role === "academy-admin" ? "Academy Administrator" : actor?.name || "Teacher",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "timetable",
        entityId: slot.id,
        outcome: "SUCCESS",
        changedFields: ["status"],
        diff: [{ fieldName: "status", before: slot.status || "active", after: newStatus }],
        sourcePortal: actor?.role ?? "academy-admin",
      });
      return { ok: true, data: updatedSlot };
    },

    async deleteDemoTimetableSlot(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const { timetable } = getDemoCollections();
      const target = timetable.find((s) => s.id === input.id);
      if (!target) return failWorkspace("not_found");
      const isDateSpecific = target.scheduleType === "specific_date" || Boolean(target.specificDate);
      const label = `${target.subject} (${target.dayOfWeek}, ${target.time})`;
      setDemoStorage(
        DEMO_STORAGE_KEYS.TIMETABLE,
        timetable.filter((s) => s.id !== input.id)
      );
      recordDelete({
        action: isDateSpecific ? "Delete Special Session" : "Delete Recurring Routine",
        type: "enrollment",
        target: label,
        details: `Permanently removed ${isDateSpecific ? "date-specific session" : "recurring routine"} for ${label} (${target.batch}). Faculty: ${target.teacherName}.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "timetable",
        entityId: target.id,
        outcome: "SUCCESS",
        changedFields: ["isDeleted"],
        sourcePortal: actor?.role ?? "academy-admin",
      });
      return { ok: true, data: { id: target.id } };
    },

    async publishNotice(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (!input.title.trim() || !input.body.trim()) {
        return failWorkspace("invalid_request", "Notice title and content are required.");
      }
      const { notices } = getDemoCollections();
      const id = `ntc-demo-${Date.now()}`;
      const category = input.category ?? "Academic";
      const priority = input.priority ?? "normal";
      const authorName =
        actor?.role === "teacher"
          ? actor.name
            ? `${actor.name} (Faculty)`
            : "Faculty"
          : actor?.name || "Academy Administration";
      const targetRoles =
        input.audience === "students"
          ? (["student"] as const)
          : input.audience === "parents"
            ? (["parent"] as const)
            : input.audience === "teachers"
              ? (["teacher"] as const)
              : (["academy-admin", "teacher", "student", "parent"] as const);
      const item: NoticeItem = {
        id,
        title: input.title.trim(),
        category,
        date: kolkataToday(),
        content: input.body.trim(),
        author: authorName,
        priority,
        targetRoles: [...targetRoles],
      };
      setDemoStorage(DEMO_STORAGE_KEYS.NOTICES, [item, ...notices]);
      recordCreate({
        action: "Publish Notice",
        type: "system",
        target: `Notice: "${item.title}" (${category})`,
        details: `Published ${priority === "urgent" ? "urgent " : ""}circular: "${item.title}" (${category}).`,
        performedBy: authorName,
        actorRole: actor?.role ?? "academy-admin",
        entityType: "notice",
        entityId: id,
        outcome: "SUCCESS",
        changedFields: ["title", "category", "priority", "content"],
        sourcePortal: actor?.role ?? "academy-admin",
      });
      return { ok: true, data: { id } };
    },

    async uploadAcademicPost(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (input.kind === "homework") {
        if (input.institutionWide || input.allClassesBatches) {
          return failWorkspace("invalid_request", "Homework must be assigned to an active batch.");
        }
        const cleanTitle = input.title.trim();
        const cleanBody = input.body.trim();
        if (!cleanTitle || cleanTitle.length > 160) {
          return failWorkspace("invalid_request", "Assignment title must be between 1 and 160 characters.");
        }
        if (cleanBody.length > 10000 || (!cleanBody && !input.file)) {
          return failWorkspace("invalid_request", "Enter homework instructions or attach a worksheet file.");
        }
        const dueOn = input.dueOn ?? kolkataToday();
        if (!isValidCalendarDate(dueOn)) {
          return failWorkspace("invalid_request", "Select a valid due date.");
        }
        const dueTime = input.dueTime ?? "18:00";
        if (!isValidDueTime(dueTime)) {
          return failWorkspace("invalid_request", "Enter a valid due time in HH:MM format.");
        }
        const maxMarks = input.maxMarks ?? 25;
        if (!isValidMaxMarks(maxMarks)) {
          return failWorkspace("invalid_request", "Maximum marks must be between 1 and 500.");
        }
        const submissionType = input.submissionType ?? "text_and_file";
        if (!isValidSubmissionMode(submissionType)) {
          return failWorkspace("invalid_request", "Invalid student submission mode.");
        }
        const fileError = validateAcademicAttachment(input.file);
        if (fileError) return failWorkspace("invalid_request", fileError);
        if (input.file) {
          const mimeCheck = validateStudyMaterialFile(input.file);
          if (!mimeCheck.isValid) {
            return failWorkspace("invalid_request", mimeCheck.error ?? "Invalid file selection.");
          }
        }
        const { batches, enrollments, students, teachers } = getDemoCollections();
        const targetBatchRef = input.batchId ?? input.batchIds?.[0];
        const batch = targetBatchRef
          ? batches.find((b) => b.id === targetBatchRef || b.name === targetBatchRef)
          : undefined;
        if (!batch) {
          return failWorkspace("invalid_request", "Select a valid active batch.");
        }
        if (actor?.role === "teacher") {
          const teacherProfile = teachers.find((t) => t.id === actor.profileId);
          if (!teacherProfile || teacherProfile.status === "inactive" || batch.teacherId !== actor.profileId) {
            return failWorkspace("forbidden", "You can only create homework for your assigned active batches.");
          }
        }
        if (String(batch.status) === "upcoming") {
          return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
        }
        if (String(batch.status) !== "active") {
          return failWorkspace("invalid_request", "Select a valid active batch.");
        }
        const hwStore = readStoredDemoHomework(batches, enrollments, students);
        const id = `hw-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (input.file) {
          await registerMaterialBinary(
            hwPostBinaryKey(id),
            input.file,
            input.file.name,
            input.file.type || "application/octet-stream"
          );
        }
        const nowIso = new Date().toISOString();
        const status = input.status === "draft" ? "draft" : "published";
        const assignedTeacherName =
          teachers.find((t) => t.id === batch.teacherId)?.name ?? batch.teacherName;
        const created: DemoHomeworkAssignment = {
          id,
          batchId: batch.id,
          batchName: batch.name,
          subjectName: batch.subject,
          classGrade: batch.classGrade,
          boardName: batch.board ?? null,
          teacherId: batch.teacherId,
          teacherName: assignedTeacherName,
          authorId: actor?.userId ?? actor?.profileId ?? batch.teacherId,
          authorName: actor?.name ?? assignedTeacherName,
          title: cleanTitle,
          instructions: cleanBody,
          status,
          archived: false,
          dueOn,
          dueTime,
          maxMarks,
          submissionType,
          fileName: input.file?.name ?? null,
          mimeType: input.file?.type || (input.file ? "application/octet-stream" : null),
          fileSizeBytes: input.file?.size ?? null,
          hasPhysicalFile: Boolean(input.file),
          createdAt: nowIso,
          updatedAt: nowIso,
          publishedAt: nowIso,
        };
        setDemoStorage(DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS, [created, ...hwStore.assignments]);
        if (hwStore.seeded) {
          setDemoStorage(DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS, hwStore.submissions);
        }
        recordCreate({
          type: "enrollment",
          action: `${status === "draft" ? "Drafted" : "Published"} Homework: "${cleanTitle}"`,
          target: id,
          details: `${batch.subject} - ${batch.name} (Due ${dueOn} ${dueTime})`,
          performedBy: actor?.name ?? "Academy Demo",
          actorRole: actor?.role ?? "academy-admin",
          entityType: "homework_assignment",
          entityId: id,
          sourcePortal: actor?.role,
        });
        return { ok: true, data: { id } };
      }
      if (!input.title.trim() || (!input.body.trim() && !input.file)) {
        return failWorkspace("invalid_request", "Provide a title and study notes or attachment.");
      }
      if ((input.institutionWide || (input.allClassesBatches && actor?.role !== "academy-admin")) && actor?.role === "teacher") {
        return failWorkspace("forbidden", "Teachers can only publish materials for their assigned subjects and batches.");
      }
      const fileError = validateAcademicAttachment(input.file);
      if (fileError) return failWorkspace("invalid_request", fileError);

      const isGlobalTarget = Boolean(input.institutionWide || input.allClassesBatches);
      const { batches, materials, teachers } = getDemoCollections();
      const requestedTargets =
        !isGlobalTarget && input.batchIds && input.batchIds.length > 0
          ? input.batchIds
          : input.batchId && !isGlobalTarget
            ? [input.batchId]
            : [];
      const resolvedBatches = requestedTargets
        .map((ref) => batches.find((b) => b.id === ref || b.name === ref))
        .filter((b): b is BatchDefinition => Boolean(b));
      if (!isGlobalTarget && input.batchIds && input.batchIds.length > 0 && resolvedBatches.length !== input.batchIds.length) {
        return failWorkspace("invalid_request", "One or more selected batches could not be found.");
      }

      if (actor?.role === "teacher" && actor.profileId) {
        const teacherProfile = teachers.find((t) => t.id === actor.profileId);
        if (!teacherProfile || teacherProfile.status === "inactive") {
          return failWorkspace("forbidden", "Faculty profile is inactive or unavailable.");
        }
        if (resolvedBatches.some((b) => b.teacherId !== actor.profileId)) {
          return failWorkspace("forbidden", "You can only upload materials to your own assigned batches.");
        }
        const effectiveSubject = input.subjectName || resolvedBatches[0]?.subject || "";
        if (
          effectiveSubject &&
          teacherProfile.assignedSubjects.length > 0 &&
          !teacherProfile.assignedSubjects.some((s) => subjectsMatch(effectiveSubject, s))
        ) {
          return failWorkspace("forbidden", "You can only upload materials for your assigned subjects.");
        }
      }
      if (!isGlobalTarget && resolvedBatches.some((b) => String(b.status) === "upcoming")) {
        return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
      }
      if (!isGlobalTarget && resolvedBatches.some((b) => String(b.status) !== "active")) {
        return failWorkspace("invalid_request", "Select valid active batches.");
      }

      const targetsToCreate: (BatchDefinition | null)[] = isGlobalTarget
        ? [null]
        : resolvedBatches.length > 0
          ? resolvedBatches
          : [null];

      const createdItems: StudyMaterialItem[] = [];
      for (let i = 0; i < targetsToCreate.length; i++) {
        const batch = targetsToCreate[i];
        const id = `mat-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${i}`;
        let fileUrl: string | undefined;
        if (input.file) {
          fileUrl = (await registerMaterialBinary(id, input.file, input.file.name, input.file.type || "application/octet-stream")) ?? undefined;
        }
        const assignedTeacherId =
          actor?.role === "academy-admin"
            ? (input.teacherId || batch?.teacherId || (isGlobalTarget ? "" : "tch-azhar"))
            : (actor?.profileId ?? batch?.teacherId ?? "tch-azhar");
        const uploadedByName =
          teachers.find((t) => t.id === assignedTeacherId)?.name ??
          input.uploadedBy ??
          (actor?.role === "academy-admin" ? "Academy Administration" : actor?.name ?? "Academy Administration");
        const sizeLabel = input.file
          ? input.file.size >= 1024 * 1024
            ? `${(input.file.size / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(input.file.size / 1024))} KB`
          : "0 KB";
        const resolvedClassGrade = input.institutionWide || input.allClassesBatches
          ? (input.classGrade || "All Classes")
          : (batch?.classGrade ?? input.classGrade ?? "Class X");
        const resolvedBatchName = input.institutionWide || input.allClassesBatches || isAllClassesGrade(resolvedClassGrade)
          ? "All Batches"
          : (batch?.name ??
            (input.batchId && !resolvedBatches.length
              ? input.batchId
              : `All Batches in ${resolvedClassGrade}`));

        const item: StudyMaterialItem = {
          id,
          title: input.title.trim(),
          subject: input.institutionWide
            ? (input.subjectName || "All Subjects")
            : input.allClassesBatches
              ? (input.subjectName || "All Subjects")
              : (batch?.subject ?? input.subjectName ?? "Mathematics"),
          classGrade: resolvedClassGrade,
          boardName: input.boardName || batch?.board,
          batchId: batch?.id,
          batchName: resolvedBatchName,
          type: input.resourceType,
          size: sizeLabel,
          uploadedBy: uploadedByName,
          teacherId: assignedTeacherId,
          date: kolkataToday(),
          createdAt: new Date().toISOString(),
          description: input.body.trim(),
          status: input.status ?? "published",
          audience: input.audience ?? "all",
          institutionWide: Boolean(input.institutionWide),
          ...(input.file
            ? {
                fileName: input.file.name,
                fileType: input.file.type || "application/octet-stream",
                fileSizeBytes: input.file.size,
                fileUrl,
                hasPhysicalFile: true,
                isSimulatedUpload: true,
              }
            : {}),
        };
        createdItems.push(item);
      }

      setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, [...createdItems, ...materials]);
      recordCreate({
        type: "enrollment",
        action: `Created Study Material: "${createdItems[0].title}"`,
        target: createdItems[0].id,
        details: `${createdItems.length} resource record(s) saved (${createdItems[0].status})`,
        performedBy: actor?.name ?? "Academy Demo",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "study_material",
        entityId: createdItems[0].id,
        sourcePortal: actor?.role,
      });
      return {
        ok: true,
        data: {
          id: createdItems[0].id,
          createdIds: createdItems.map((c) => c.id),
        },
      };
    },

    async updateAcademicPost(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const fileError = validateAcademicAttachment(input.file);
      if (fileError) return failWorkspace("invalid_request", fileError);

      const { batches, enrollments, students, materials, teachers } = getDemoCollections();
      const hwStore = readStoredDemoHomework(batches, enrollments, students);
      const existingHw = hwStore.assignments.find((h) => h.id === input.id);
      if (existingHw) {
        const currentBatch = batches.find((b) => b.id === existingHw.batchId);
        if (
          actor?.role === "teacher" &&
          (!currentBatch || currentBatch.teacherId !== actor.profileId)
        ) {
          return failWorkspace("forbidden", "You do not have permission to edit this assignment.");
        }
        if (currentBatch && String(currentBatch.status) === "upcoming") {
          return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
        }
        if (!currentBatch || String(currentBatch.status) !== "active") {
          return failWorkspace("forbidden", "Archived batches cannot be modified for homework.");
        }
        if (input.version && input.version !== existingHw.updatedAt) {
          return failWorkspace("conflict", "Resource was modified by another session. Refresh and retry.");
        }
        if (input.file) {
          const mimeCheck = validateStudyMaterialFile(input.file);
          if (!mimeCheck.isValid) {
            return failWorkspace("invalid_request", mimeCheck.error ?? "Invalid file selection.");
          }
        }
        const nextBatch =
          input.batchId && input.batchId !== existingHw.batchId
            ? batches.find((b) => b.id === input.batchId || b.name === input.batchId)
            : currentBatch;
        if (!nextBatch) {
          return failWorkspace("invalid_request", "Select a valid active batch.");
        }
        if (actor?.role === "teacher" && nextBatch.teacherId !== actor.profileId) {
          return failWorkspace("forbidden", "You can only assign homework to your assigned batches.");
        }
        if (String(nextBatch.status) === "upcoming") {
          return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
        }
        if (String(nextBatch.status) !== "active") {
          return failWorkspace("invalid_request", "Select a valid active batch.");
        }
        const nextTitle = input.title !== undefined ? input.title.trim() : existingHw.title;
        if (!nextTitle || nextTitle.length > 160) {
          return failWorkspace("invalid_request", "Assignment title must be between 1 and 160 characters.");
        }
        const nextBody = input.body !== undefined ? input.body.trim() : existingHw.instructions;
        if (nextBody.length > 10000) {
          return failWorkspace("invalid_request", "Instructions must be 10000 characters or fewer.");
        }
        const nextDueOn =
          input.dueOn !== undefined && input.dueOn !== null && input.dueOn !== ""
            ? input.dueOn
            : existingHw.dueOn;
        if (!isValidCalendarDate(nextDueOn)) {
          return failWorkspace("invalid_request", "Select a valid due date.");
        }
        const nextDueTime = input.dueTime !== undefined && input.dueTime !== null ? input.dueTime : existingHw.dueTime;
        if (!isValidDueTime(nextDueTime)) {
          return failWorkspace("invalid_request", "Enter a valid due time in HH:MM format.");
        }
        const nextMaxMarks =
          input.maxMarks !== undefined && input.maxMarks !== null ? input.maxMarks : existingHw.maxMarks;
        if (!isValidMaxMarks(nextMaxMarks)) {
          return failWorkspace("invalid_request", "Maximum marks must be between 1 and 500.");
        }
        const nextMode = input.submissionType ?? existingHw.submissionType;
        if (!isValidSubmissionMode(nextMode)) {
          return failWorkspace("invalid_request", "Invalid student submission mode.");
        }
        const willHaveFile = Boolean(input.file) || (!input.removeFile && Boolean(existingHw.hasPhysicalFile));
        if (!nextBody && !willHaveFile) {
          return failWorkspace("invalid_request", "Keep instructions or a worksheet file attached.");
        }
        if (input.removeFile) {
          await deleteBinaryFile(hwPostBinaryKey(existingHw.id)).catch(() => false);
        } else if (input.file) {
          await registerMaterialBinary(
            hwPostBinaryKey(existingHw.id),
            input.file,
            input.file.name,
            input.file.type || "application/octet-stream"
          );
        }
        const nowIso = new Date().toISOString();
        const nextStatus = input.status ?? existingHw.status;
        const nextArchived = input.archived !== undefined ? input.archived : existingHw.archived;
        const updatedHw: DemoHomeworkAssignment = {
          ...existingHw,
          batchId: nextBatch.id,
          batchName: nextBatch.name,
          subjectName: nextBatch.subject,
          classGrade: nextBatch.classGrade,
          boardName: nextBatch.board ?? null,
          teacherId: nextBatch.teacherId,
          teacherName: teachers.find((t) => t.id === nextBatch.teacherId)?.name ?? nextBatch.teacherName,
          title: nextTitle,
          instructions: nextBody,
          status: nextStatus,
          archived: nextArchived,
          dueOn: nextDueOn,
          dueTime: nextDueTime,
          maxMarks: nextMaxMarks,
          submissionType: nextMode,
          fileName: input.file ? input.file.name : input.removeFile ? null : existingHw.fileName ?? null,
          mimeType: input.file
            ? input.file.type || "application/octet-stream"
            : input.removeFile
              ? null
              : existingHw.mimeType ?? null,
          fileSizeBytes: input.file ? input.file.size : input.removeFile ? null : existingHw.fileSizeBytes ?? null,
          hasPhysicalFile: willHaveFile,
          publishedAt: existingHw.status !== "published" && nextStatus === "published" ? nowIso : existingHw.publishedAt,
          updatedAt: nowIso,
        };
        setDemoStorage(
          DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS,
          hwStore.assignments.map((h) => (h.id === existingHw.id ? updatedHw : h))
        );
        if (hwStore.seeded) {
          setDemoStorage(DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS, hwStore.submissions);
        }
        recordUpdate({
          type: "enrollment",
          action:
            input.archived !== undefined && input.archived !== existingHw.archived
              ? `${nextArchived ? "Archived" : "Restored"} Homework: "${updatedHw.title}"`
              : existingHw.status !== nextStatus
                ? `${nextStatus === "published" ? "Published" : "Unpublished"} Homework: "${updatedHw.title}"`
                : `Updated Homework: "${updatedHw.title}"`,
          target: existingHw.id,
          details: `${updatedHw.subjectName} - ${updatedHw.batchName} (${nextStatus}${nextArchived ? ", archived" : ""})`,
          performedBy: actor?.name ?? "Academy Demo",
          actorRole: actor?.role ?? "academy-admin",
          entityType: "homework_assignment",
          entityId: existingHw.id,
          sourcePortal: actor?.role,
        });
        return { ok: true, data: { id: existingHw.id } };
      }

      const existing = materials.find((m) => m.id === input.id);
      if (!existing) return failWorkspace("not_found");
      if (actor && !canManageMaterial(existing, actor.role, actor.profileId ?? undefined)) {
        return failWorkspace("forbidden", "You do not have permission to edit this study material.");
      }
      if ((input.institutionWide || input.allClassesBatches) && actor?.role === "teacher") {
        return failWorkspace("forbidden", "Teachers cannot publish academy-wide resources.");
      }
      const targetBatch = input.batchId && !input.institutionWide && !input.allClassesBatches
        ? batches.find((b) => b.id === input.batchId || b.name === input.batchId)
        : undefined;
      if (actor?.role === "teacher" && targetBatch && targetBatch.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "You can only assign materials to your own batches.");
      }
      if (targetBatch && String(targetBatch.status) === "upcoming") {
        return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
      }
      if (targetBatch && String(targetBatch.status) !== "active") {
        return failWorkspace("invalid_request", "Select a valid active batch.");
      }

      let uploadedUrl: string | undefined;
      if (input.removeFile) {
        await deleteBinaryFile(input.id).catch(() => false);
      } else if (input.file) {
        uploadedUrl =
          (await registerMaterialBinary(
            input.id,
            input.file,
            input.file.name,
            input.file.type || "application/octet-stream"
          )) ?? undefined;
      }

      const nextInstitutionWide = Boolean(
        !input.allClassesBatches &&
          (input.institutionWide !== undefined ? input.institutionWide : existing.institutionWide)
      );
      const nextAllClassesBatches = Boolean(
        !nextInstitutionWide &&
          (input.allClassesBatches ??
            (!targetBatch && isAllClassesGrade(input.classGrade ?? existing.classGrade)))
      );
      const nextGlobalScope = nextInstitutionWide || nextAllClassesBatches;
      const resolvedTeacherId =
        actor?.role === "academy-admin" && input.teacherId !== undefined
          ? input.teacherId
          : targetBatch?.teacherId ?? existing.teacherId;
      const resolvedUploader =
        teachers.find((t) => t.id === resolvedTeacherId)?.name ??
        (resolvedTeacherId === "" ? "Academy Administration" : existing.uploadedBy);
      const nextClassVal = nextGlobalScope
        ? (input.classGrade ?? "All Classes")
        : (targetBatch?.classGrade ?? input.classGrade ?? existing.classGrade);
      const next = materials.map((m) =>
        m.id === input.id
          ? {
              ...m,
              title: input.title?.trim() ?? m.title,
              description: input.body?.trim() ?? m.description,
              type: input.resourceType ?? m.type,
              status: input.status ?? m.status,
              audience: input.audience ?? m.audience ?? "all",
              institutionWide: nextInstitutionWide,
              updatedAt: new Date().toISOString(),
              boardName: input.boardName ?? targetBatch?.board ?? m.boardName,
              batchId: nextGlobalScope
                ? undefined
                : targetBatch?.id ??
                  (input.batchId === "" || input.batchId === null || (typeof input.batchId === "string" && sanitizeMaterialBatchIds(input.batchId).length === 0)
                    ? undefined
                    : m.batchId),
              batchName: nextGlobalScope
                ? "All Batches"
                : targetBatch
                  ? targetBatch.name
                  : input.batchId === "" || input.batchId === null || (typeof input.batchId === "string" && input.batchId.toLowerCase().startsWith("all batches"))
                    ? (isAllClassesGrade(nextClassVal) ? "All Batches" : `All Batches in ${nextClassVal}`)
                    : input.batchId !== undefined
                      ? input.batchId
                      : m.batchName,
              subject: nextInstitutionWide
                ? (input.subjectName ?? "All Subjects")
                : nextAllClassesBatches
                  ? (input.subjectName ?? (m.subject || "All Subjects"))
                  : (targetBatch?.subject ?? input.subjectName ?? m.subject),
              classGrade: nextClassVal,
              teacherId: resolvedTeacherId,
              uploadedBy: resolvedUploader,
              ...(input.removeFile
                ? {
                    fileName: undefined,
                    fileType: undefined,
                    fileSizeBytes: undefined,
                    fileUrl: undefined,
                    hasPhysicalFile: false,
                    size: "0 KB",
                  }
                : {}),
              ...(input.file
                ? {
                    fileName: input.file.name,
                    fileType: input.file.type || "application/octet-stream",
                    fileSizeBytes: input.file.size,
                    fileUrl: uploadedUrl,
                    hasPhysicalFile: true,
                    isSimulatedUpload: true,
                    size:
                      input.file.size >= 1024 * 1024
                        ? `${(input.file.size / (1024 * 1024)).toFixed(1)} MB`
                        : `${Math.max(1, Math.round(input.file.size / 1024))} KB`,
                  }
                : {}),
            }
          : m
      );
      setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, next);
      recordUpdate({
        type: "enrollment",
        action: `Updated Study Material: "${input.title?.trim() ?? existing.title}"`,
        target: input.id,
        details: `Status: ${input.status ?? existing.status ?? "published"}`,
        performedBy: actor?.name ?? "Academy Demo",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "study_material",
        entityId: input.id,
        sourcePortal: actor?.role,
      });
      return { ok: true, data: { id: input.id } };
    },

    async deleteAcademicPost(id) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const { batches, enrollments, students, materials } = getDemoCollections();
      const hwStore = readStoredDemoHomework(batches, enrollments, students);
      const existingHw = hwStore.assignments.find((h) => h.id === id);
      if (existingHw) {
        const hwBatch = batches.find((b) => b.id === existingHw.batchId);
        if (actor?.role === "teacher" && (!hwBatch || hwBatch.teacherId !== actor.profileId)) {
          return failWorkspace("forbidden", "You do not have permission to delete this assignment.");
        }
        if (hwBatch && String(hwBatch.status) === "upcoming") {
          return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
        }
        if (!hwBatch || String(hwBatch.status) !== "active") {
          return failWorkspace("forbidden", "Archived batches cannot be modified for homework.");
        }
        const linkedSubs = hwStore.submissions.filter((s) => s.postId === id);
        setDemoStorage(
          DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS,
          hwStore.assignments.filter((h) => h.id !== id)
        );
        setDemoStorage(
          DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS,
          hwStore.submissions.filter((s) => s.postId !== id)
        );
        await deleteBinaryFile(hwPostBinaryKey(id)).catch(() => false);
        await Promise.all(linkedSubs.map((s) => deleteBinaryFile(hwSubBinaryKey(s.id)).catch(() => false)));
        recordDelete({
          type: "enrollment",
          action: `Deleted Homework: "${existingHw.title}"`,
          target: id,
          details: `${existingHw.subjectName} - ${existingHw.batchName}`,
          performedBy: actor?.name ?? "Academy Demo",
          actorRole: actor?.role ?? "academy-admin",
          entityType: "homework_assignment",
          entityId: id,
          sourcePortal: actor?.role,
        });
        return { ok: true, data: { id } };
      }

      const existing = materials.find((m) => m.id === id);
      if (!existing) return failWorkspace("not_found");
      if (actor && !canManageMaterial(existing, actor.role, actor.profileId ?? undefined)) {
        return failWorkspace("forbidden", "You do not have permission to delete this study material.");
      }
      setDemoStorage(
        DEMO_STORAGE_KEYS.STUDY_MATERIALS,
        materials.filter((m) => m.id !== id)
      );
      await deleteBinaryFile(id).catch(() => false);
      recordDelete({
        type: "enrollment",
        action: `Deleted Study Material: "${existing.title}"`,
        target: id,
        details: `${existing.subject} (${existing.classGrade})`,
        performedBy: actor?.name ?? "Academy Demo",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "study_material",
        entityId: id,
        sourcePortal: actor?.role,
      });
      return { ok: true, data: { id } };
    },

    async saveResourceTypes(types) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const cleaned = Array.from(
        new Set(types.map((t) => t.trim()).filter((t) => t.length > 0 && t.length <= 40))
      );
      if (cleaned.length === 0) {
        return failWorkspace("invalid_request", "Keep at least one valid category.");
      }
      setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIAL_TYPES, cleaned);
      recordUpdate({
        type: "enrollment",
        action: "Updated Study Material Categories",
        target: "resource-types",
        details: `${cleaned.length} active resource categories`,
        performedBy: actor?.name ?? "Academy Demo",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "study_material_types",
        sourcePortal: actor?.role,
      });
      return { ok: true, data: cleaned };
    },

    async downloadAcademicResource(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const { materials, students, enrollments, batches, teachers } = getDemoCollections();
      const hwStore = readStoredDemoHomework(batches, enrollments, students);
      if (input.scope === "submission" || hwStore.submissions.some((s) => s.id === input.id)) {
        const sub = hwStore.submissions.find((s) => s.id === input.id);
        if (!sub) return failWorkspace("not_found", "Homework submission record no longer exists.");
        const hw = hwStore.assignments.find((h) => h.id === sub.postId);
        if (!hw) return failWorkspace("not_found", "Linked homework assignment no longer exists.");
        const subBatch = batches.find((b) => b.id === hw.batchId);
        if (actor && actor.role !== "academy-admin") {
          if (actor.role === "teacher") {
            if (!subBatch || subBatch.teacherId !== actor.profileId) {
              return failWorkspace("forbidden");
            }
          } else {
            const studentScope = resolveDemoStudentScope(actor, students, input.studentId, actor.role === "parent");
            if (!studentScope.ok) return studentScope;
            if (!studentScope.data || studentScope.data !== sub.studentId) {
              return failWorkspace("forbidden");
            }
            if (
              !isDemoHomeworkVisibleToRole(hw, actor.role, {
                studentId: studentScope.data,
                enrollments,
                batches,
              })
            ) {
              return failWorkspace("forbidden");
            }
          }
        }
        if (subBatch && String(subBatch.status) === "upcoming") {
          return failWorkspace("invalid_request", "Upcoming batches must be activated before downloading materials or homework.");
        }
        if (!subBatch || String(subBatch.status) !== "active") {
          return failWorkspace("forbidden");
        }
        const binary = await readMaterialBinary(hwSubBinaryKey(sub.id));
        if (!binary) {
          return failWorkspace("file_missing", "Submission file is unavailable in this browser session.");
        }
        return {
          ok: true,
          data: {
            objectUrl: binary.url ?? undefined,
            blob: binary.blob,
            fileName: binary.fileName || sub.fileName || input.fileName || "submission",
            mimeType: binary.fileType || sub.mimeType || input.mimeType || undefined,
          },
        };
      }

      const hwPost = hwStore.assignments.find((h) => h.id === input.id);
      if (hwPost) {
        const hwBatch = batches.find((b) => b.id === hwPost.batchId);
        if (actor && actor.role !== "academy-admin") {
          const studentScope =
            actor.role === "student" || actor.role === "parent"
              ? resolveDemoStudentScope(actor, students, input.studentId, actor.role === "parent")
              : null;
          if (studentScope && !studentScope.ok) return studentScope;
          if (
            !isDemoHomeworkVisibleToRole(hwPost, actor.role, {
              teacherProfileId: actor.profileId ?? null,
              actorUserId: actor.userId,
              studentId: studentScope?.data,
              enrollments,
              batches,
            })
          ) {
            return failWorkspace("forbidden");
          }
        }
        if (hwBatch && String(hwBatch.status) === "upcoming") {
          return failWorkspace("invalid_request", "Upcoming batches must be activated before downloading materials or homework.");
        }
        if (!hwBatch || String(hwBatch.status) !== "active") {
          return failWorkspace("forbidden");
        }
        const binary = await readMaterialBinary(hwPostBinaryKey(hwPost.id));
        if (!binary) {
          return failWorkspace("file_missing", "Worksheet attachment is unavailable in this browser session.");
        }
        return {
          ok: true,
          data: {
            objectUrl: binary.url ?? undefined,
            blob: binary.blob,
            fileName: binary.fileName || hwPost.fileName || input.fileName || "worksheet",
            mimeType: binary.fileType || hwPost.mimeType || input.mimeType || undefined,
          },
        };
      }

      const existing = materials.find((m) => m.id === input.id);
      if (!existing) {
        return failWorkspace("not_found", "Study material record no longer exists.");
      }
      if (actor && actor.role !== "academy-admin") {
        if (actor.role === "teacher") {
          const tProf = teachers.find((t) => t.id === actor.profileId);
          if (
            !isMaterialVisibleToRole(existing, "teacher", {
              teacherId: actor.profileId ?? undefined,
              teacherAssignedSubjects: tProf?.assignedSubjects ?? [],
            })
          ) {
            return failWorkspace("forbidden");
          }
        } else {
          const studentScope = resolveDemoStudentScope(actor, students, input.studentId, actor.role === "parent");
          if (!studentScope.ok) return studentScope;
          const std = studentScope.data
            ? students.find((s) => s.id.trim().toLowerCase() === studentScope.data?.trim().toLowerCase()) ?? null
            : null;
          const activeEnrs = std
            ? enrollments.filter((e) => e.studentId.trim().toLowerCase() === std.id.trim().toLowerCase() && e.status === "active")
            : [];
          const allowed = isMaterialVisibleToRole(existing, actor.role, {
            student: std ? { id: std.id, classGrade: std.classGrade, board: std.board } : null,
            enrolledSubjects: activeEnrs.map((e) => e.subjectName),
            enrolledBatches: activeEnrs.map((e) => e.batchName),
            enrolledBatchIds: activeEnrs
              .map((e) => e.batchId ?? batches.find((b) => b.name === e.batchName)?.id ?? "")
              .filter(Boolean),
          });
          if (!allowed) {
            return failWorkspace("forbidden");
          }
        }
      }
      const binary = await readMaterialBinary(input.id);
      if (!binary) {
        return failWorkspace(
          "file_missing",
          "Attachment binary is unavailable in this browser session."
        );
      }
      return {
        ok: true,
        data: {
          objectUrl: binary.url ?? undefined,
          blob: binary.blob,
          fileName: binary.fileName || existing.fileName || input.fileName || "study-material",
          mimeType: binary.fileType || existing.fileType || input.mimeType || undefined,
        },
      };
    },

    async submitHomework(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["student"]);
      if (roleDeny) return roleDeny;
      if (!actor?.profileId) {
        return failWorkspace(
          "incomplete_setup",
          "Your account has not been linked to an active student record."
        );
      }
      const fileError = validateAcademicAttachment(input.file);
      if (fileError) return failWorkspace("invalid_request", fileError);
      if (input.file) {
        const mimeCheck = validateStudyMaterialFile(input.file);
        if (!mimeCheck.isValid) {
          return failWorkspace("invalid_request", mimeCheck.error ?? "Invalid file selection.");
        }
      }
      const answerText = input.answerText.trim();
      if (answerText.length > 5000) {
        return failWorkspace("invalid_request", "Answer text must be 5000 characters or fewer.");
      }
      const { batches, enrollments, students } = getDemoCollections();
      const student = students.find((s) => s.id === actor.profileId);
      if (!student) {
        return failWorkspace("incomplete_setup", "Linked student profile could not be found.");
      }
      const hwStore = readStoredDemoHomework(batches, enrollments, students);
      const hw = hwStore.assignments.find((h) => h.id === input.postId);
      if (!hw || hw.status !== "published" || hw.archived) {
        return failWorkspace("forbidden", "This assignment is not open for student submission.");
      }
      if (!isStudentEnrolledInBatch(student.id, hw.batchId, enrollments, batches, true)) {
        return failWorkspace("forbidden", "You are not actively enrolled in this assignment batch.");
      }
      const hwBatch = batches.find((b) => b.id === hw.batchId);
      if (hwBatch && String(hwBatch.status) === "upcoming") {
        return failWorkspace("invalid_request", "Submissions and downloads are closed while this batch is marked Upcoming.");
      }
      if (!hwBatch || String(hwBatch.status) !== "active") {
        return failWorkspace("forbidden", "You are not actively enrolled in an active batch for this assignment.");
      }
      const existing = hwStore.submissions.find(
        (s) => s.postId === hw.id && s.studentId === student.id
      );
      if (hw.submissionType === "file_only" && !input.file && !existing?.hasPhysicalFile) {
        return failWorkspace("invalid_request", "This assignment requires a file attachment before submitting.");
      }
      if (hw.submissionType === "text_only" && !answerText) {
        return failWorkspace("invalid_request", "Enter your written response before submitting.");
      }
      if (!answerText && !input.file) {
        return failWorkspace("invalid_request", "Provide a written answer or attach your work file before submitting.");
      }
      const nowIso = new Date().toISOString();
      const subId = existing?.id ?? `hw-sub-${hw.id}-${student.id}`;
      if (input.file) {
        await registerMaterialBinary(
          hwSubBinaryKey(subId),
          input.file,
          input.file.name,
          input.file.type || "application/octet-stream"
        );
      }
      const nextFileName = input.file ? input.file.name : existing?.fileName ?? null;
      const nextMimeType = input.file
        ? input.file.type || "application/octet-stream"
        : existing?.mimeType ?? null;
      const nextFileSize = input.file ? input.file.size : existing?.fileSizeBytes ?? null;
      const nextHasFile = Boolean(input.file || existing?.hasPhysicalFile);
      const historyEntry = {
        id: `hist-${subId}-${Date.now()}`,
        action: existing ? ("resubmitted" as const) : ("submitted" as const),
        answerText,
        fileName: nextFileName,
        mimeType: nextMimeType,
        fileSizeBytes: nextFileSize,
        actorName: student.name,
        actorRole: "student",
        timestamp: nowIso,
      };
      const updatedSub: DemoHomeworkSubmission = {
        id: subId,
        postId: hw.id,
        studentId: student.id,
        studentName: student.name,
        admissionNumber: student.id.toUpperCase(),
        answerText,
        fileName: nextFileName,
        mimeType: nextMimeType,
        fileSizeBytes: nextFileSize,
        hasPhysicalFile: nextHasFile,
        status: "submitted",
        feedback: null,
        marksAwarded: null,
        reviewedByName: null,
        submittedAt: nowIso,
        reviewedAt: null,
        updatedAt: nowIso,
        history: [...(existing?.history ?? []), historyEntry],
      };
      const nextSubs = existing
        ? hwStore.submissions.map((s) => (s.id === existing.id ? updatedSub : s))
        : [updatedSub, ...hwStore.submissions];
      if (hwStore.seeded) {
        setDemoStorage(DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS, hwStore.assignments);
      }
      setDemoStorage(DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS, nextSubs);
      const logFn = existing ? recordUpdate : recordCreate;
      logFn({
        type: "enrollment",
        action: `${existing ? "Resubmitted" : "Submitted"} Homework: "${hw.title}"`,
        target: subId,
        details: input.file ? `Attachment: ${input.file.name}` : "Written response submitted",
        performedBy: student.name,
        actorRole: "student",
        entityType: "homework_submission",
        entityId: subId,
        sourcePortal: "student",
      });
      return { ok: true, data: { id: subId } };
    },

    async reviewHomework(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const { batches, enrollments, students } = getDemoCollections();
      const hwStore = readStoredDemoHomework(batches, enrollments, students);
      const existing = hwStore.submissions.find((s) => s.id === input.submissionId);
      if (!existing) return failWorkspace("not_found", "Homework submission could not be found.");
      const hw = hwStore.assignments.find((h) => h.id === existing.postId);
      if (!hw) return failWorkspace("not_found", "Linked homework assignment could not be found.");
      const hwBatch = batches.find((b) => b.id === hw.batchId);
      if (actor?.role === "teacher" && (!hwBatch || hwBatch.teacherId !== actor.profileId)) {
        return failWorkspace("forbidden", "You can only review submissions for your assigned batches.");
      }
      if (hwBatch && String(hwBatch.status) === "upcoming") {
        return failWorkspace("invalid_request", "Upcoming batches must be activated before managing materials or homework.");
      }
      if (!hwBatch || String(hwBatch.status) !== "active") {
        return failWorkspace("forbidden", "Archived batches cannot be reviewed.");
      }
      if (input.version && input.version !== existing.updatedAt) {
        return failWorkspace("conflict", "Submission was modified or reviewed in another session. Refresh and retry.");
      }
      const nextStatus: "under-review" | "reviewed" =
        input.status === "under-review" ? "under-review" : "reviewed";
      const cleanFeedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
      if (nextStatus === "reviewed" && !cleanFeedback) {
        return failWorkspace("invalid_request", "Review feedback is required.");
      }
      if (cleanFeedback.length > 2000) {
        return failWorkspace("invalid_request", "Feedback must be 2000 characters or fewer.");
      }
      let nextMarks: number | null = existing.marksAwarded;
      if (input.marksAwarded !== undefined) {
        if (input.marksAwarded === null) {
          nextMarks = null;
        } else if (
          typeof input.marksAwarded !== "number" ||
          !Number.isFinite(input.marksAwarded) ||
          input.marksAwarded < 0 ||
          input.marksAwarded > hw.maxMarks
        ) {
          return failWorkspace("invalid_request", `Marks must be between 0 and ${hw.maxMarks}.`);
        } else {
          nextMarks = Math.round(input.marksAwarded * 10) / 10;
        }
      }
      const nowIso = new Date().toISOString();
      const reviewerName = actor?.name ?? "Faculty";
      const historyEntry = {
        id: `hist-${existing.id}-${Date.now()}`,
        action: nextStatus,
        marksAwarded: nextStatus === "reviewed" ? nextMarks : null,
        feedback: nextStatus === "reviewed" ? cleanFeedback : null,
        actorName: reviewerName,
        actorRole: actor?.role ?? "teacher",
        timestamp: nowIso,
      };
      const updatedSub: DemoHomeworkSubmission = {
        ...existing,
        status: nextStatus,
        feedback: nextStatus === "reviewed" ? cleanFeedback : existing.feedback,
        marksAwarded: nextStatus === "reviewed" ? nextMarks : existing.marksAwarded,
        reviewedByName: reviewerName,
        reviewedAt: nextStatus === "reviewed" ? nowIso : existing.reviewedAt,
        updatedAt: nowIso,
        history: [...existing.history, historyEntry],
      };
      if (hwStore.seeded) {
        setDemoStorage(DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS, hwStore.assignments);
      }
      setDemoStorage(
        DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS,
        hwStore.submissions.map((s) => (s.id === existing.id ? updatedSub : s))
      );
      recordUpdate({
        type: "enrollment",
        action:
          nextStatus === "under-review"
            ? `Marked Submission Under Review: "${hw.title}"`
            : `Reviewed Homework Submission: "${hw.title}"`,
        target: existing.id,
        details:
          nextStatus === "reviewed" && nextMarks !== null
            ? `${existing.studentName} - ${nextMarks}/${hw.maxMarks} marks`
            : existing.studentName,
        performedBy: reviewerName,
        actorRole: actor?.role ?? "teacher",
        entityType: "homework_submission",
        entityId: existing.id,
        sourcePortal: actor?.role,
      });
      return {
        ok: true,
        data: {
          id: existing.id,
          status: updatedSub.status,
          marksAwarded: updatedSub.marksAwarded,
        },
      };
    },

    createRemark() {
      return Promise.resolve(failWorkspace("unsupported_in_demo_mode"));
    },

    async createAssessment(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const cleanTitle = typeof input.title === "string" ? input.title.trim() : "";
      if (!cleanTitle || cleanTitle.length > 160) {
        return failWorkspace("invalid_request", "Assessment title must be between 1 and 160 characters.");
      }
      if (!Number.isFinite(input.maxMarks) || input.maxMarks < 1 || input.maxMarks > 1000) {
        return failWorkspace("invalid_request", "Maximum marks must be between 1 and 1000.");
      }
      const { assessments, batches } = getDemoCollections();
      const batch = batches.find((b) => b.id === input.batchId || b.name === input.batchId);
      if (!batch) {
        return failWorkspace("not_found", "Selected batch was not found.");
      }
      if (actor.role === "teacher") {
        if (!actor.profileId || batch.teacherId !== actor.profileId) {
          return failWorkspace("forbidden", "You can only create assessments for batches assigned to you.");
        }
      }
      const id = `exam-demo-${Date.now()}`;
      const record: AssessmentRecord = {
        id,
        title: cleanTitle,
        subject: batch.subject,
        batch: batch.name,
        classGrade: batch.classGrade,
        date: kolkataToday(),
        totalMarks: input.maxMarks,
        teacherId: actor.role === "teacher" ? actor.profileId! : batch.teacherId,
        status: "draft",
        studentScores: [],
      };
      setDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, [record, ...assessments]);
      recordCreate({
        action: "Create Assessment",
        type: "enrollment",
        target: `${cleanTitle} · ${batch.subject}`,
        details: `Created draft assessment for ${batch.name}. Max Marks: ${input.maxMarks}.`,
        performedBy: actor.name || (actor.role === "academy-admin" ? "Academy Administrator" : "Teacher"),
        actorRole: actor.role,
        entityType: "assessment",
        entityId: id,
        outcome: "SUCCESS",
        changedFields: ["title", "subject", "batch", "totalMarks", "status"],
        sourcePortal: actor.role,
      });
      return { ok: true, data: { id } };
    },

    async saveAssessmentMark(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const { assessments, students, enrollments, batches } = getDemoCollections();
      const targetExam = assessments.find((a) => a.id === input.assessmentId);
      if (!targetExam) {
        return failWorkspace("not_found", "Assessment not found.");
      }
      const editAccess = canEditAssessmentMarks(actor.role, targetExam, actor.profileId ?? undefined);
      if (!editAccess.allowed) {
        return targetExam.status === "published" && canManageAssessment(actor.role, targetExam, actor.profileId ?? undefined)
          ? failWorkspace("conflict", editAccess.reason)
          : failWorkspace("forbidden", editAccess.reason);
      }
      if (actor.role === "teacher") {
        const matchedBatch = batches.find((b) => b.id === targetExam.batch || b.name === targetExam.batch);
        if (matchedBatch && matchedBatch.teacherId !== actor.profileId) {
          return failWorkspace("forbidden", "You can only record marks for batches assigned to you.");
        }
      }
      if (!validateAssessmentMark(input.marks, targetExam.totalMarks)) {
        return failWorkspace(
          "invalid_request",
          `Marks must be between 0 and ${targetExam.totalMarks}.`
        );
      }
      const student = students.find((s) => s.id === input.studentId);
      if (!student) {
        return failWorkspace("not_found", "Student not found.");
      }
      if (!isStudentEnrolledForAssessment(targetExam, student.id, enrollments, batches)) {
        return failWorkspace(
          "forbidden",
          `${student.name} does not have an active enrolment in ${targetExam.subject} (${targetExam.batch}).`
        );
      }
      const previous = targetExam.studentScores.find((s) => s.studentId === input.studentId);
      const next = assessments.map((a) => {
        if (a.id !== input.assessmentId) return a;
        const exists = a.studentScores.some((s) => s.studentId === input.studentId);
        const scores = exists
          ? a.studentScores.map((s) =>
              s.studentId === input.studentId ? { ...s, marksObtained: input.marks, status: "evaluated" as const } : s
            )
          : [
              ...a.studentScores,
              {
                studentId: input.studentId,
                studentName: student.name,
                marksObtained: input.marks,
                status: "evaluated" as const,
              },
            ];
        return { ...a, studentScores: scores };
      });
      setDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, next);
      recordUpdate({
        action: "Record Student Marks",
        type: "enrollment",
        target: `${student.name} · ${targetExam.title}`,
        details: `Recorded marks ${input.marks}/${targetExam.totalMarks} for ${student.name}.`,
        performedBy: actor.name || (actor.role === "academy-admin" ? "Academy Administrator" : "Teacher"),
        actorRole: actor.role,
        entityType: "marks",
        entityId: `marks-${targetExam.id}-${student.id}`,
        outcome: "SUCCESS",
        changedFields: ["marksObtained", "status"],
        diff: [{ fieldName: "marksObtained", before: previous ? String(previous.marksObtained) : "unrecorded", after: String(input.marks) }],
        sourcePortal: actor.role,
      });
      return { ok: true, data: { id: `${input.assessmentId}:${input.studentId}` } };
    },

    async publishAssessment(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (input.confirm !== true) {
        return failWorkspace("invalid_request", "Confirm publication before publishing assessment.");
      }
      const { assessments, batches } = getDemoCollections();
      const targetExam = assessments.find((a) => a.id === input.id);
      if (!targetExam) {
        return failWorkspace("not_found", "Assessment not found.");
      }
      if (!canManageAssessment(actor.role, targetExam, actor.profileId ?? undefined)) {
        return failWorkspace("forbidden", "You are not authorized to publish this assessment.");
      }
      if (actor.role === "teacher") {
        const matchedBatch = batches.find((b) => b.id === targetExam.batch || b.name === targetExam.batch);
        if (matchedBatch && matchedBatch.teacherId !== actor.profileId) {
          return failWorkspace("forbidden", "You can only publish assessments for batches assigned to you.");
        }
      }
      if (targetExam.status !== "draft") {
        return failWorkspace("conflict", "Only draft assessments can be published.");
      }
      const next = assessments.map((a) =>
        a.id === input.id ? { ...a, status: "published" as const } : a
      );
      setDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, next);
      recordUpdate({
        action: "Publish Assessment",
        type: "enrollment",
        target: `${targetExam.title} · ${targetExam.subject}`,
        details: `Published assessment "${targetExam.title}".`,
        performedBy: actor.name || (actor.role === "academy-admin" ? "Academy Administrator" : "Teacher"),
        actorRole: actor.role,
        entityType: "assessment",
        entityId: targetExam.id,
        outcome: "SUCCESS",
        changedFields: ["status"],
        diff: [{ fieldName: "status", before: targetExam.status || "draft", after: "published" }],
        sourcePortal: actor.role,
      });
      return { ok: true, data: { id: input.id } };
    },

    async readSetup() {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const { classes, boards, subjects, teachers, students, batches, enrollments } = getDemoCollections();
      const classIdByName = new Map(classes.map((c) => [c.name, c.id]));
      const boardIdByName = new Map(boards.map((b) => [b.name, b.id]));
      const subjectIdByName = new Map(subjects.map((s) => [s.name, s.id]));
      return {
        ok: true,
        data: {
          classes: classes.map((c) => ({ id: c.id, name: c.name, is_active: c.isActive })),
          boards: boards.map((b) => ({ id: b.id, name: b.name, code: b.code, is_active: b.isActive })),
          subjects: subjects.map((s) => ({ id: s.id, name: s.name, code: s.code, is_active: s.isActive })),
          teachers: teachers.map((t) => ({ id: t.id, name: t.name, status: t.status ?? "active" })),
          students: students.map((s) => ({
            id: s.id,
            name: s.name,
            admission_number: s.id.toUpperCase(),
            class_id: classIdByName.get(s.classGrade) ?? s.classGrade,
            board_id: boardIdByName.get(s.board) ?? s.board,
            status: s.studentStatus,
            updated_at: s.joiningDate,
          })),
          teacherSubjects: teachers.flatMap((t) =>
            t.assignedSubjects
              .map((name) => ({ teacher_id: t.id, subject_id: subjectIdByName.get(name) ?? name }))
          ),
          batches: batches.map((b) => ({
            id: b.id,
            name: b.name,
            class_id: classIdByName.get(b.classGrade) ?? b.classGrade,
            board_id: null,
            subject_id: subjectIdByName.get(b.subject) ?? b.subject,
            teacher_id: b.teacherId,
            capacity: b.capacity,
            status: b.status,
            updated_at: "demo",
          })),
          enrollments: enrollments.map((e) => ({
            id: e.id,
            student_id: e.studentId,
            batch_id: e.batchId ?? e.batchName,
            status: e.status,
            monthly_fee_paise: rupeesToPaise(e.monthlyFeeAmount),
            updated_at: e.enrollmentDate,
          })),
        },
      };
    },

    createSetupItem() {
      return Promise.resolve(
        failWorkspace(
          "unsupported_in_demo_mode",
          "Relational setup API mutations require server mode; demo setup uses AcademicSetupModule and DirectoryModule."
        )
      );
    },

    updateSetupItem() {
      return Promise.resolve(
        failWorkspace(
          "unsupported_in_demo_mode",
          "Relational setup API mutations require server mode; demo setup uses AcademicSetupModule and DirectoryModule."
        )
      );
    },

    async listRegistrations() {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const { classes, boards } = getDemoCollections();
      const rows = demoAuthAdapter.getRegistrationRequests();
      return {
        ok: true,
        data: {
          registrations: rows.map((r) => ({
            id: r.id,
            name: r.name,
            identifier: r.identifier,
            role: r.role,
            classGrade: r.classGrade ?? null,
            wardName: r.wardName ?? null,
            status: r.status,
            linkStatus: r.linkStatus,
            linkedStudentId: r.linkedStudentId,
            linkedStudentIds: r.linkedStudentIds,
            rejectionReason: r.rejectionReason ?? null,
            submittedAt: r.submittedAt,
            reviewedAt: r.reviewedAt ?? null,
            reviewedBy: r.reviewedBy ?? null,
          })),
          parentAccounts: [],
          classes: classes.map((c) => ({ id: c.id, name: c.name })),
          boards: boards.map((b) => ({ id: b.id, name: b.name })),
        },
      };
    },

    async approveRegistration(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;

      const existing = demoAuthAdapter.getRegistrationRequests();
      const targetReq = existing.find((r) => r.id === input.id);
      const { students } = getDemoCollections();
      const matched = input.linkedStudentId
        ? students.find((s) => s.id === input.linkedStudentId)
        : undefined;

      const res = await demoAuthAdapter.updateRegistrationStatus(
        input.id,
        "approved",
        undefined,
        input.linkedStudentId,
        input.linkedStudentIds
      );
      if (!res.success) {
        recordAuditEvent({
          action: "Approve Registration Request",
          actionType: "APPROVE",
          type: "enrollment",
          target: targetReq ? `${targetReq.name} (${targetReq.identifier})` : input.id,
          details: `Application approval failed: ${res.error || "Operation failed"}`,
          performedBy: actor?.name || "Academy Administrator",
          actorRole: "academy-admin",
          entityType: "registration",
          entityId: input.id,
          outcome: "FAILURE",
          sourcePortal: "academy-admin",
        });
        return failWorkspace("conflict", res.error);
      }

      const wasApproved = targetReq?.status === "approved";
      recordApprove({
        action: wasApproved ? "Update Registration Student Link" : "Approve Registration Request",
        type: "enrollment",
        target: targetReq ? `${targetReq.name} (${targetReq.identifier})` : input.id,
        details: matched
          ? `${wasApproved ? "Updated academic link" : "Approved registration application"} for ${targetReq?.name ?? input.id} (${targetReq?.role ?? "student"}) and linked to ${matched.name} (${matched.id.toUpperCase()}).`
          : `${wasApproved ? "Updated" : "Approved"} registration application for ${targetReq?.name ?? input.id} (${targetReq?.role ?? "student"}) without academic record link.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: "academy-admin",
        entityType: "registration",
        entityId: input.id,
        outcome: "SUCCESS",
        changedFields: wasApproved ? ["linkedStudentId"] : ["status", "linkedStudentId"],
        diff: targetReq
          ? [
              { fieldName: "status", before: targetReq.status, after: "approved" },
              { fieldName: "linkedStudentId", before: targetReq.linkedStudentId || null, after: input.linkedStudentId || null },
            ]
          : undefined,
        sourcePortal: "academy-admin",
      });

      return {
        ok: true,
        data: {
          studentId: input.linkedStudentId || targetReq?.linkedStudentId,
        },
      };
    },

    async rejectRegistration(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const trimmedReason = input.reason.trim();
      if (!trimmedReason) {
        return failWorkspace("invalid_request", "Please enter a rejection reason before confirming.");
      }

      const existing = demoAuthAdapter.getRegistrationRequests();
      const targetReq = existing.find((r) => r.id === input.id);

      const res = await demoAuthAdapter.updateRegistrationStatus(
        input.id,
        "rejected",
        trimmedReason
      );
      if (!res.success) {
        recordAuditEvent({
          action: "Reject Registration Request",
          actionType: "REJECT",
          type: "enrollment",
          target: targetReq ? `${targetReq.name} (${targetReq.identifier})` : input.id,
          details: `Application rejection failed: ${res.error || "Operation failed"}`,
          performedBy: actor?.name || "Academy Administrator",
          actorRole: "academy-admin",
          entityType: "registration",
          entityId: input.id,
          outcome: "FAILURE",
          sourcePortal: "academy-admin",
        });
        return failWorkspace("conflict", res.error);
      }

      recordReject({
        action: "Reject Registration Request",
        type: "enrollment",
        target: targetReq ? `${targetReq.name} (${targetReq.identifier})` : input.id,
        details: `Rejected registration application for ${targetReq?.name ?? input.id} (${targetReq?.role ?? "student"}). Reason: ${trimmedReason}`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: "academy-admin",
        entityType: "registration",
        entityId: input.id,
        outcome: "SUCCESS",
        changedFields: ["status", "rejectionReason"],
        diff: targetReq
          ? [
              { fieldName: "status", before: targetReq.status, after: "rejected" },
              { fieldName: "rejectionReason", after: trimmedReason },
            ]
          : undefined,
        sourcePortal: "academy-admin",
      });

      return { ok: true, data: { rejected: true } };
    },

    async readFees(params = {}) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const {
        obligations,
        payments,
        adjustments,
        destinations,
        submissions,
        receipts,
        enrollments,
        students,
      } = getDemoCollections();

      const scope = resolveDemoStudentScope(actor, students, params.studentId, true);
      if (!scope.ok) return scope;
      const targetStudentId = scope.data;

      const scopedObligations = targetStudentId
        ? obligations.filter((o) => o.studentId === targetStudentId)
        : obligations;

      const scopedIds = new Set(scopedObligations.map((o) => o.id));
      const refCounts = new Map<string, number>();
      for (const s of submissions) {
        if (s.referenceId) {
          refCounts.set(s.referenceId, (refCounts.get(s.referenceId) ?? 0) + 1);
        }
      }
      const activeDest = destinations.find((d) => d.isActive) ?? destinations[0] ?? null;

      const data: WorkspaceFeesData = {
        obligations: scopedObligations.map((o) => {
          const calc = calculateAccountBalance(o, payments, adjustments);
          return {
            id: o.id,
            enrollmentId: o.enrollmentId,
            studentId: o.studentId,
            studentName: o.studentName,
            periodKey: o.monthLabel,
            amountPaise: rupeesToPaise(o.feeAmount),
            dueOn: o.dueDate,
            balancePaise: rupeesToPaise(calc.balance),
          };
        }),
        receipts: receipts
          .filter((r) => !targetStudentId || r.studentId === targetStudentId)
          .map((r) => ({
            receiptNumber: r.receiptNumber,
            paymentId: r.paymentTransactionId,
            studentName: r.studentName,
            amountPaise: rupeesToPaise(r.amountReceived),
            method: r.paymentMethod,
            collectedOn: r.verifiedDate,
          })),
        submissions: submissions
          .filter((s) => scopedIds.has(s.obligationId))
          .map((s) => ({
            id: s.id,
            obligationId: s.obligationId,
            studentId: s.studentId,
            amountPaise: rupeesToPaise(s.amount),
            referenceId: s.referenceId ?? "",
            transferOn: s.transferDate,
            status: s.status,
            reviewReason: s.rejectionReason ?? null,
          })),
        pending:
          actor?.role === "academy-admin"
            ? submissions
                .filter((s) => s.status === "pending")
                .map((s) => ({
                  id: s.id,
                  obligationId: s.obligationId,
                  studentId: s.studentId,
                  amountPaise: rupeesToPaise(s.amount),
                  referenceId: s.referenceId ?? "",
                  transferOn: s.transferDate,
                  status: s.status,
                  reusedReference: Boolean(s.referenceId && (refCounts.get(s.referenceId) ?? 0) > 1),
                }))
            : [],
        adjustments: adjustments
          .filter((a) => scopedIds.has(a.obligationId))
          .map((a) => ({
            id: a.id,
            obligationId: a.obligationId,
            kind: a.adjustmentType,
            amountPaise: rupeesToPaise(a.amount),
            reason: a.reason,
          })),
        payments: payments
          .filter((p) => scopedIds.has(p.obligationId))
          .map((p) => ({
            id: p.id,
            obligationId: p.obligationId,
            method: p.paymentMethod,
            amountPaise: rupeesToPaise(p.amount),
            collectedOn: p.paymentDate,
          })),
        enrollments:
          actor?.role === "academy-admin"
            ? enrollments.map((e) => ({
                id: e.id,
                studentId: e.studentId,
                studentName: e.studentName,
              }))
            : [],
        payee: activeDest
          ? {
              name: activeDest.accountHolderName,
              upiId: activeDest.upiId || null,
              phone: activeDest.phone ?? null,
            }
          : null,
        payeeVersion: activeDest?.lastUpdated ?? null,
        hasMore: false,
        pendingHasMore: false,
        enrollmentHasMore: false,
      };
      return { ok: true, data };
    },

    async createFeeObligation(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidPaise(input.amountPaise)) {
        return failWorkspace("invalid_request", "Fee obligation amount must be a positive integer in paise.");
      }
      if (!isValidCalendarDate(input.dueOn, "2000-01-01", "2100-12-31")) {
        return failWorkspace("invalid_request", "Enter a valid due date between 2000-01-01 and 2100-12-31.");
      }
      const periodKey = input.periodKey.trim();
      if (periodKey.length < 2 || periodKey.length > 80) {
        return failWorkspace("invalid_request", "Period label must be between 2 and 80 characters.");
      }
      if (input.requestKey !== undefined) {
        if (!isValidUuid(input.requestKey)) {
          return failWorkspace("invalid_request", "Invalid idempotency key.");
        }
        if (usedRequestKeys.has(`obligation:${input.requestKey}`)) {
          return failWorkspace("conflict", "This request key was already used.");
        }
      }
      const { obligations, enrollments } = getDemoCollections();
      const enrollment = enrollments.find((e) => e.id === input.enrollmentId);
      if (!enrollment) return failWorkspace("not_found", "Enrollment not found.");
      const item: MonthlyFeeObligation = {
        id: `ob-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        enrollmentId: enrollment.id,
        studentId: enrollment.studentId,
        studentName: enrollment.studentName,
        subjectName: enrollment.subjectName,
        teacherId: enrollment.teacherId,
        month: input.dueOn.slice(0, 7),
        monthLabel: periodKey,
        feeAmount: paiseToRupees(input.amountPaise),
        dueDate: input.dueOn,
      };
      if (input.requestKey) usedRequestKeys.add(`obligation:${input.requestKey}`);
      setDemoStorage(DEMO_STORAGE_KEYS.OBLIGATIONS, [item, ...obligations]);
      recordCreate({
        action: "Create Fee Obligation",
        type: "financial",
        target: `${periodKey} (${enrollment.studentName})`,
        details: `Created fee obligation for ${enrollment.studentName}: ${input.amountPaise} paise due ${input.dueOn}.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: "academy-admin",
        entityType: "fee_obligation",
        entityId: item.id,
        outcome: "SUCCESS",
        sourcePortal: "academy-admin",
      });
      return { ok: true, data: { item: { id: item.id } } };
    },

    async recordCashPayment(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidPaise(input.amountPaise)) {
        return failWorkspace("invalid_request", "Payment amount must be a positive integer in paise.");
      }
      if (!isValidCalendarDate(input.collectedOn, "2000-01-01", "2100-12-31")) {
        return failWorkspace("invalid_request", "Enter a valid collection date between 2000-01-01 and 2100-12-31.");
      }
      if (input.requestKey !== undefined) {
        if (!isValidUuid(input.requestKey)) {
          return failWorkspace("invalid_request", "Invalid idempotency key.");
        }
        if (usedRequestKeys.has(`cash:${input.requestKey}`)) {
          return failWorkspace("conflict", "This request key was already used.");
        }
      }
      const { obligations, payments, adjustments, receipts, students, destinations } = getDemoCollections();
      const activeDest = destinations.find((d) => d.isActive) ?? destinations[0] ?? null;
      if (!activeDest?.accountHolderName) {
        return failWorkspace("unavailable", "Configure receiving details before recording cash.");
      }
      const ob = obligations.find((o) => o.id === input.obligationId);
      if (!ob) return failWorkspace("not_found", "Fee obligation not found.");
      const calc = calculateAccountBalance(ob, payments, adjustments);
      const balancePaise = rupeesToPaise(calc.balance);
      if (input.amountPaise > balancePaise) {
        return failWorkspace("conflict", "Payment amount exceeds remaining balance.");
      }
      const amountRupees = paiseToRupees(input.amountPaise);

      const paymentId = `pay-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const payment: PaymentTransaction = {
        id: paymentId,
        obligationId: ob.id,
        enrollmentId: ob.enrollmentId,
        studentId: ob.studentId,
        amount: amountRupees,
        paymentDate: input.collectedOn,
        paymentMethod: "cash",
        referenceId: `CASH-${Date.now().toString().slice(-6)}`,
        collectedByRole: "academy-admin",
        collectedByName: actor?.name || "Academy Administrator",
        isGatewayVerified: true,
      };
      const student = students.find((s) => s.id === ob.studentId);
      const receiptNumber = generateUniqueReceiptNumber(receipts);
      const receipt: VerifiedFeeReceipt = {
        id: `rec-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        receiptNumber,
        paymentTransactionId: paymentId,
        obligationId: ob.id,
        enrollmentId: ob.enrollmentId,
        studentId: ob.studentId,
        studentName: ob.studentName,
        classGrade: student?.classGrade ?? "Class X",
        guardianName: student?.guardianName ?? "Guardian",
        subjectName: ob.subjectName,
        teacherId: ob.teacherId,
        teacherName: "Azhar Sir",
        monthLabel: ob.monthLabel,
        amountReceived: amountRupees,
        paymentMethod: "cash",
        referenceId: payment.referenceId,
        verifiedDate: input.collectedOn,
        issuedBy: actor?.name || "Academy Administrator",
        remainingBalanceAfterPayment: paiseToRupees(Math.max(0, balancePaise - input.amountPaise)),
      };
      if (input.requestKey) usedRequestKeys.add(`cash:${input.requestKey}`);
      setDemoStorage(DEMO_STORAGE_KEYS.PAYMENTS, [payment, ...payments]);
      setDemoStorage(DEMO_STORAGE_KEYS.FEE_RECEIPTS, [receipt, ...receipts]);
      recordCreate({
        action: "Record Cash Fee Payment",
        type: "financial",
        target: `${receiptNumber} (${ob.studentName})`,
        details: `Recorded cash payment of ${input.amountPaise} paise for ${ob.monthLabel}. Receipt ${receiptNumber}.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: "academy-admin",
        entityType: "payment",
        entityId: paymentId,
        outcome: "SUCCESS",
        sourcePortal: "academy-admin",
      });
      return {
        ok: true,
        data: {
          receipt: {
            receiptNumber,
            paymentId,
            studentName: receipt.studentName,
            amountPaise: input.amountPaise,
            method: "cash",
            collectedOn: input.collectedOn,
          },
        },
      };
    },

    async recordFeeAdjustment(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const reason = input.reason.trim();
      if (
        !isValidPaise(input.amountPaise) ||
        (input.kind !== "discount" && input.kind !== "waiver") ||
        reason.length < 2 ||
        reason.length > 500
      ) {
        return failWorkspace("invalid_request", "Adjustment kind, amount in paise, and reason (2-500 characters) are required.");
      }
      if (input.requestKey !== undefined) {
        if (!isValidUuid(input.requestKey)) {
          return failWorkspace("invalid_request", "Invalid idempotency key.");
        }
        if (usedRequestKeys.has(`adjustment:${input.requestKey}`)) {
          return failWorkspace("conflict", "This request key was already used.");
        }
      }
      const { obligations, adjustments, payments } = getDemoCollections();
      const ob = obligations.find((o) => o.id === input.obligationId);
      if (!ob) return failWorkspace("not_found", "Fee obligation not found.");
      const calc = calculateAccountBalance(ob, payments, adjustments);
      if (input.amountPaise > rupeesToPaise(calc.balance)) {
        return failWorkspace("conflict", "Adjustment amount exceeds remaining balance.");
      }

      const item: FeeAdjustment = {
        id: `adj-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        obligationId: ob.id,
        enrollmentId: ob.enrollmentId,
        studentId: ob.studentId,
        studentName: ob.studentName,
        subjectName: ob.subjectName,
        monthLabel: ob.monthLabel,
        adjustmentType: input.kind,
        amount: paiseToRupees(input.amountPaise),
        reason,
        authorizedBy: actor?.name || "Academy Administrator",
        createdAt: kolkataToday(),
      };
      if (input.requestKey) usedRequestKeys.add(`adjustment:${input.requestKey}`);
      setDemoStorage(DEMO_STORAGE_KEYS.FEE_ADJUSTMENTS, [item, ...adjustments]);
      recordCreate({
        action: "Record Fee Adjustment",
        type: "financial",
        target: `${ob.monthLabel} (${ob.studentName})`,
        details: `Recorded ${input.kind} of ${input.amountPaise} paise. Reason: ${reason}`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: "academy-admin",
        entityType: "fee_adjustment",
        entityId: item.id,
        outcome: "SUCCESS",
        sourcePortal: "academy-admin",
      });
      return { ok: true, data: { item: { id: item.id } } };
    },

    async submitUpiPayment(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["student", "parent"]);
      if (roleDeny) return roleDeny;
      const { obligations, payments, adjustments, destinations, submissions, students } =
        getDemoCollections();
      const scope = resolveDemoStudentScope(actor, students, input.studentId, true);
      if (!scope.ok) return scope;

      if (!isValidPaise(input.amountPaise)) {
        return failWorkspace("invalid_request", "Payment amount must be a positive integer in paise.");
      }
      const cleanRef = normalizeUpiReference(input.referenceId);
      if (!cleanRef) {
        return failWorkspace("invalid_request", "Enter a valid UPI reference ID.");
      }
      if (!isValidCalendarDate(input.transferOn, "2000-01-01", "2100-12-31")) {
        return failWorkspace("invalid_request", "Enter a valid transfer date.");
      }
      const activeDest = destinations.find((d) => d.isActive && d.upiId) ?? null;
      if (!activeDest) {
        return failWorkspace("unavailable", "No active UPI receiving destination is configured.");
      }

      const ob = obligations.find((o) => o.id === input.obligationId);
      if (!ob) return failWorkspace("not_found");

      if (scope.data && ob.studentId !== scope.data) {
        return failWorkspace("forbidden");
      }
      if (actor?.role === "parent") {
        const wards = actor.allowedStudentIds ?? (actor.profileId ? [actor.profileId] : []);
        if (!wards.includes(ob.studentId)) return failWorkspace("forbidden");
      }
      if (actor?.role === "student" && ob.studentId !== actor.profileId) {
        return failWorkspace("forbidden");
      }

      if (input.requestKey !== undefined) {
        if (!isValidUuid(input.requestKey)) {
          return failWorkspace("invalid_request", "Invalid idempotency key.");
        }
        if (usedRequestKeys.has(`submit:${input.requestKey}`)) {
          return failWorkspace("conflict", "This request key was already used.");
        }
      }
      const calc = calculateAccountBalance(ob, payments, adjustments);
      if (input.amountPaise > rupeesToPaise(calc.balance)) {
        return failWorkspace("conflict", "Payment amount exceeds remaining balance.");
      }
      const amountRupees = paiseToRupees(input.amountPaise);

      const submission: PaymentSubmission = {
        id: `subm-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studentId: ob.studentId,
        studentName: ob.studentName,
        subjectName: ob.subjectName,
        teacherId: ob.teacherId,
        teacherName: "Azhar Sir",
        enrollmentId: ob.enrollmentId,
        obligationId: ob.id,
        monthLabel: ob.monthLabel,
        amount: amountRupees,
        paymentMethod: "upi",
        referenceId: cleanRef.toUpperCase(),
        transferDate: input.transferOn,
        status: "pending",
        submittedAt: new Date().toISOString(),
        submittedByRole: actor?.role === "parent" ? "parent" : "student",
        submittedByName: actor?.name ?? ob.studentName,
      };
      if (input.requestKey) usedRequestKeys.add(`submit:${input.requestKey}`);
      setDemoStorage(DEMO_STORAGE_KEYS.PAYMENT_SUBMISSIONS, [submission, ...submissions]);
      recordCreate({
        action: "Submit UPI Fee Payment",
        type: "financial",
        target: `${ob.monthLabel} (${ob.studentName})`,
        details: `Submitted UPI reference ${submission.referenceId} for ${input.amountPaise} paise awaiting review.`,
        performedBy: actor?.name ?? ob.studentName,
        actorRole: actor?.role === "parent" ? "parent" : "student",
        entityType: "payment_submission",
        entityId: submission.id,
        outcome: "SUCCESS",
        sourcePortal: actor?.role === "parent" ? "parent" : "student",
      });
      return { ok: true, data: { item: { id: submission.id } } };
    },

    async reviewUpiSubmission(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (input.decision === "verify" && input.confirmVerification !== true) {
        return failWorkspace(
          "invalid_request",
          "Confirm independent settlement verification before issuing a receipt."
        );
      }
      const rejectReason = input.reason?.trim() ?? "";
      if (input.decision === "reject" && (rejectReason.length < 2 || rejectReason.length > 500)) {
        return failWorkspace("invalid_request", "Enter a rejection reason between 2 and 500 characters.");
      }

      const { submissions, obligations, payments, adjustments, receipts, students } = getDemoCollections();
      const target = submissions.find((s) => s.id === input.id);
      if (!target || target.status !== "pending") {
        return failWorkspace("conflict", "Submission is not pending review.");
      }

      if (input.decision === "reject") {
        const nextSubs = submissions.map((s) =>
          s.id === target.id ? { ...s, status: "rejected" as const, rejectionReason: rejectReason } : s
        );
        setDemoStorage(DEMO_STORAGE_KEYS.PAYMENT_SUBMISSIONS, nextSubs);
        recordReject({
          action: "Reject UPI Fee Submission",
          type: "financial",
          target: `${target.referenceId ?? target.id} (${target.studentName})`,
          details: `Rejected UPI submission. Reason: ${rejectReason}`,
          performedBy: actor?.name || "Academy Administrator",
          actorRole: "academy-admin",
          entityType: "payment_submission",
          entityId: target.id,
          outcome: "SUCCESS",
          sourcePortal: "academy-admin",
        });
        return { ok: true, data: { receipt: null, status: "rejected" } };
      }

      const ob = obligations.find((o) => o.id === target.obligationId);
      if (!ob) return failWorkspace("not_found", "Fee obligation not found.");
      const calc = calculateAccountBalance(ob, payments, adjustments);
      const targetPaise = rupeesToPaise(target.amount);
      const balancePaise = rupeesToPaise(calc.balance);
      if (targetPaise > balancePaise) {
        return failWorkspace("conflict", "Submitted amount exceeds remaining balance.");
      }

      const paymentId = `pay-upi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const payment: PaymentTransaction = {
        id: paymentId,
        obligationId: ob.id,
        enrollmentId: ob.enrollmentId,
        studentId: ob.studentId,
        amount: paiseToRupees(targetPaise),
        paymentDate: target.transferDate,
        paymentMethod: "online",
        referenceId: target.referenceId ?? "UPI",
        collectedByRole: "academy-admin",
        collectedByName: actor?.name || "Academy Administrator",
        isGatewayVerified: true,
      };
      const student = students.find((s) => s.id === ob.studentId);
      const receiptNumber = generateUniqueReceiptNumber(receipts);
      const receipt: VerifiedFeeReceipt = {
        id: `rec-upi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        receiptNumber,
        submissionId: target.id,
        paymentTransactionId: paymentId,
        obligationId: ob.id,
        enrollmentId: ob.enrollmentId,
        studentId: ob.studentId,
        studentName: ob.studentName,
        classGrade: student?.classGrade ?? "Class X",
        guardianName: student?.guardianName ?? "Guardian",
        subjectName: ob.subjectName,
        teacherId: ob.teacherId,
        teacherName: target.teacherName,
        monthLabel: ob.monthLabel,
        amountReceived: paiseToRupees(targetPaise),
        paymentMethod: "upi",
        referenceId: payment.referenceId,
        verifiedDate: kolkataToday(),
        issuedBy: actor?.name || "Academy Administrator",
        remainingBalanceAfterPayment: paiseToRupees(Math.max(0, balancePaise - targetPaise)),
      };

      setDemoStorage(DEMO_STORAGE_KEYS.PAYMENTS, [payment, ...payments]);
      setDemoStorage(DEMO_STORAGE_KEYS.FEE_RECEIPTS, [receipt, ...receipts]);
      setDemoStorage(
        DEMO_STORAGE_KEYS.PAYMENT_SUBMISSIONS,
        submissions.map((s) => (s.id === target.id ? { ...s, status: "verified" as const, receiptNumber } : s))
      );
      recordApprove({
        action: "Verify UPI Fee Submission",
        type: "financial",
        target: `${receiptNumber} (${target.studentName})`,
        details: `Verified UPI payment of ${targetPaise} paise. Receipt ${receiptNumber}.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: "academy-admin",
        entityType: "payment_submission",
        entityId: target.id,
        outcome: "SUCCESS",
        sourcePortal: "academy-admin",
      });

      const serverReceipt: WorkspaceFeeReceipt = {
        receiptNumber,
        paymentId,
        studentName: receipt.studentName,
        amountPaise: targetPaise,
        method: "upi",
        collectedOn: receipt.verifiedDate,
      };
      return { ok: true, data: { receipt: serverReceipt, status: "verified" } };
    },

    async updatePayee(input) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const cleanName = input.name.trim();
      const cleanUpi = input.upiId?.trim() ?? "";
      const cleanPhone = input.phone?.trim() ?? "";
      if (cleanName.length < 2 || cleanName.length > 100) {
        return failWorkspace("invalid_request", "Payee name must be between 2 and 100 characters.");
      }
      if (cleanUpi && !/^[A-Za-z0-9._-]{2,128}@[A-Za-z0-9.-]{2,64}$/.test(cleanUpi)) {
        return failWorkspace("invalid_request", "Enter a valid UPI ID.");
      }
      if (cleanPhone && !/^\+91[6-9]\d{9}$/.test(cleanPhone)) {
        return failWorkspace("invalid_request", "Phone must start with +91 followed by 10 digits.");
      }

      const { destinations } = getDemoCollections();
      const nextVersion = new Date().toISOString();
      const primary: DemoPaymentDestination = destinations[0]
        ? {
            ...destinations[0],
            accountHolderName: cleanName,
            upiId: cleanUpi,
            phone: cleanPhone || null,
            isActive: true,
            lastUpdated: nextVersion,
            updatedBy: actor?.name ?? "Academy Administrator",
          }
        : {
            id: "dest-central-demo",
            subjectName: "Central Tuition Ledger",
            teacherId: "adm-central",
            teacherName: "Academy Administration",
            upiId: cleanUpi,
            accountHolderName: cleanName,
            bankName: "State Bank of India",
            accountNumber: "••••••••5812",
            ifscCode: "SBIN0001234",
            branchName: "Park Circus Branch, Kolkata",
            qrImageUrl: SAMPLE_UPI_QR_SVG,
            phone: cleanPhone || null,
            isActive: true,
            lastUpdated: nextVersion,
            updatedBy: actor?.name ?? "Academy Administrator",
          };
      const nextList = destinations.length
        ? [primary, ...destinations.slice(1)]
        : [primary];
      setDemoStorage(DEMO_STORAGE_KEYS.PAYMENT_DESTINATIONS, nextList);

      return {
        ok: true,
        data: {
          updated: true,
          value: {
            name: cleanName,
            upiId: cleanUpi || null,
            phone: cleanPhone || null,
          },
          version: nextVersion,
        },
      };
    },

    getUpiQrUrl(params) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const { obligations, payments, adjustments, students } = getDemoCollections();
      const scope = resolveDemoStudentScope(actor, students, params.studentId, true);
      if (!scope.ok) return scope;
      if (!isValidPaise(params.amountPaise)) {
        return failWorkspace("invalid_request", "Amount must be a positive integer in paise.");
      }
      const ob = obligations.find((o) => o.id === params.obligationId);
      if (!ob) return failWorkspace("not_found", "Fee obligation not found.");
      if (scope.data && ob.studentId !== scope.data) {
        return failWorkspace("forbidden");
      }
      const calc = calculateAccountBalance(ob, payments, adjustments);
      if (params.amountPaise > rupeesToPaise(calc.balance)) {
        return failWorkspace("conflict", "Amount exceeds remaining balance.");
      }
      return { ok: true, data: SAMPLE_UPI_QR_SVG };
    },

    async readAuditLogs(params = {}) {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const { auditLogs } = getDemoCollections();
      const rawCat = params.category?.trim().toLowerCase() ?? "all";
      const acceptedCats =
        rawCat && rawCat !== "all" ? AUDIT_CATEGORY_ALIASES[rawCat] ?? [rawCat] : null;
      const q = params.search?.trim().toLowerCase() ?? "";
      const filtered = auditLogs.filter((item) => {
        if (acceptedCats && !acceptedCats.includes(item.type.toLowerCase())) {
          return false;
        }
        if (q) {
          const hay = `${item.action} ${item.performedBy} ${item.target} ${item.details}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const mapped: WorkspaceAuditItem[] = filtered.map((a) => ({
        id: a.id,
        performedByName: a.performedBy,
        actorRole: a.actorRole ?? "academy-admin",
        action: a.action,
        actionType: a.actionType ?? "UPDATE",
        category: a.type,
        target: a.target,
        details: a.details,
        sourcePortal: a.sourcePortal ?? "academy-admin",
        timestamp: a.timestamp,
      }));
      return { ok: true, data: mapped };
    },

    async listAccounts() {
      const actor = actorOf();
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const byIdentifier = new Map<string, WorkspaceAccountSummary>();

      for (const def of DEMO_ACCOUNTS_LIST) {
        byIdentifier.set(def.user.identifier.toLowerCase(), {
          id: def.user.id,
          name: def.user.name,
          identifier: def.user.identifier,
          role: def.user.role,
          status: def.user.activationStatus ?? "activated",
        });
      }

      for (const inv of demoAuthAdapter.getAccountInvitations()) {
        const key = inv.recipientIdentifier.toLowerCase();
        if (!byIdentifier.has(key)) {
          byIdentifier.set(key, {
            id: inv.studentId ? `usr-${inv.studentId}` : `usr-${inv.teacherId || inv.id}`,
            name: inv.studentName,
            identifier: inv.recipientIdentifier,
            role: inv.targetRole,
            status: inv.activationStatus,
          });
        }
      }

      for (const req of demoAuthAdapter.getRegistrationRequests()) {
        const key = req.identifier.toLowerCase();
        const existing = byIdentifier.get(key);
        if (!existing) {
          byIdentifier.set(key, {
            id: req.id,
            name: req.name,
            identifier: req.identifier,
            role: req.role,
            status: req.status,
          });
        }
      }

      return { ok: true, data: Array.from(byIdentifier.values()) };
    },

    changePassword() {
      return Promise.resolve(failWorkspace("unsupported_in_demo_mode"));
    },

    async provisionTeacher(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;

      const { teachers, subjects } = getDemoCollections();
      const cleanName = input.name.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanPhone = input.phone?.trim() || "";
      const cleanSpec = (input.specialization ?? input.bio ?? "").trim();
      const resolvedSubjects =
        input.assignedSubjects && input.assignedSubjects.length > 0
          ? input.assignedSubjects
          : (input.subjectIds ?? [])
              .map((sid) => subjects.find((s) => s.id === sid)?.name)
              .filter((v): v is string => Boolean(v));

      const validationErr = validateTeacherInput({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        specialization: cleanSpec,
        assignedSubjects: resolvedSubjects,
        avatarUrl: input.avatarUrl,
        requireExtendedFields: true,
        existingTeachers: teachers,
      });
      if (validationErr) {
        const reason = teachers.some((t) => t.email.trim().toLowerCase() === cleanEmail)
          ? "conflict"
          : "invalid_request";
        return failWorkspace(reason, validationErr);
      }

      const conflictingDemoAcct = DEMO_ACCOUNTS_LIST.find(
        (d) => d.user.identifier.trim().toLowerCase() === cleanEmail,
      );
      const conflictingReg = demoAuthAdapter
        .getRegistrationRequests()
        .find((r) => r.identifier.trim().toLowerCase() === cleanEmail);
      const conflictingNonTeacherInv = demoAuthAdapter
        .getAccountInvitations()
        .find(
          (i) =>
            i.recipientIdentifier.trim().toLowerCase() === cleanEmail &&
            i.targetRole !== "teacher",
        );
      if (conflictingDemoAcct || conflictingReg || conflictingNonTeacherInv) {
        return failWorkspace(
          "conflict",
          `An account with email "${cleanEmail}" already exists for another role or registration.`,
        );
      }

      const existingTeacherInv = demoAuthAdapter
        .getAccountInvitations()
        .find(
          (i) =>
            i.recipientIdentifier.trim().toLowerCase() === cleanEmail &&
            i.targetRole === "teacher",
        );

      const teacherId = existingTeacherInv?.teacherId || createUniqueTeacherId();
      const userId = `usr-${teacherId}`;
      const newTeacher: TeacherProfile = {
        id: teacherId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        specialization: cleanSpec,
        bio: cleanSpec,
        ...(input.qualification?.trim() ? { qualification: input.qualification.trim() } : {}),
        ...(input.experience?.trim() ? { experience: input.experience.trim() } : {}),
        ...(input.address?.trim() ? { address: input.address.trim() } : {}),
        ...(input.avatarUrl?.trim() ? { avatarUrl: input.avatarUrl.trim() } : {}),
        joiningDate: input.joiningDate?.trim() || kolkataToday(),
        assignedSubjects: resolvedSubjects,
        batches: [],
        userId,
        accountLinkStatus:
          existingTeacherInv?.activationStatus === "activated" ? "activated" : "invited",
        status: "active",
        updatedAt: new Date().toISOString(),
      };

      setDemoStorage(DEMO_STORAGE_KEYS.FACULTY, [...teachers, newTeacher]);

      let activationToken: string | undefined;
      let alreadyExisted = false;
      if (existingTeacherInv) {
        alreadyExisted = true;
        if (existingTeacherInv.activationStatus !== "activated") {
          activationToken = existingTeacherInv.invitationCode;
        }
      } else {
        const inv = await demoAuthAdapter.createAccountInvitation({
          studentId: "",
          teacherId,
          studentName: cleanName,
          targetRole: "teacher",
          identifier: cleanEmail,
        });
        activationToken = inv.invitationCode;
      }

      recordCreate({
        action: alreadyExisted ? "Link Existing Teacher Account" : "Register Faculty Member",
        type: "system",
        target: `${cleanName} (${cleanEmail})`,
        details: `Provisioned faculty profile ${cleanName} (${newTeacher.id.toUpperCase()}) for subjects: ${resolvedSubjects.join(", ")}.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "faculty",
        entityId: teacherId,
        outcome: "SUCCESS",
        changedFields: ["name", "email", "phone", "specialization", "assignedSubjects", "status"],
        sourcePortal: "academy-admin",
      });

      return {
        ok: true,
        data: {
          userId,
          teacherId,
          ...(activationToken ? { activationToken } : {}),
          alreadyExisted,
        },
      };
    },

    async updateTeacherProfile(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;

      const { teachers, batches, enrollments, subjects } = getDemoCollections();
      const existing = teachers.find((t) => t.id === input.teacherId);
      if (!existing) return failWorkspace("not_found", "Faculty record not found.");

      const cleanName = input.name.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanPhone = input.phone?.trim() ?? existing.phone ?? "";
      const cleanSpec = (input.specialization ?? input.bio ?? existing.specialization ?? existing.bio ?? "").trim();
      const nextSubjects =
        input.assignedSubjects !== undefined
          ? input.assignedSubjects
          : input.subjectIds !== undefined
            ? input.subjectIds
                .map((sid) => subjects.find((s) => s.id === sid)?.name)
                .filter((v): v is string => Boolean(v))
            : existing.assignedSubjects;

      const validationErr = validateTeacherInput({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        specialization: cleanSpec,
        assignedSubjects: nextSubjects,
        avatarUrl: input.avatarUrl ?? existing.avatarUrl,
        requireExtendedFields: Boolean(existing.phone || input.phone || existing.specialization || input.specialization),
        existingTeachers: teachers,
        excludeTeacherId: existing.id,
      });
      if (validationErr) {
        const reason = teachers.some(
          (t) => t.id !== existing.id && t.email.trim().toLowerCase() === cleanEmail,
        )
          ? "conflict"
          : "invalid_request";
        return failWorkspace(reason, validationErr);
      }

      if (cleanEmail !== existing.email.trim().toLowerCase()) {
        const conflictingDemoAcct = DEMO_ACCOUNTS_LIST.find(
          (d) =>
            d.user.identifier.trim().toLowerCase() === cleanEmail &&
            d.user.linkedTeacherId !== existing.id,
        );
        const conflictingReg = demoAuthAdapter
          .getRegistrationRequests()
          .find((r) => r.identifier.trim().toLowerCase() === cleanEmail);
        const conflictingInv = demoAuthAdapter
          .getAccountInvitations()
          .find(
            (i) =>
              i.recipientIdentifier.trim().toLowerCase() === cleanEmail &&
              i.teacherId !== existing.id,
          );
        if (conflictingDemoAcct || conflictingReg || conflictingInv) {
          return failWorkspace(
            "conflict",
            `Another account with email "${cleanEmail}" already exists.`,
          );
        }
      }

      const removedSubjectImpacts = findRemovedSubjectsWithActiveBatches({
        previousSubjects: existing.assignedSubjects,
        nextSubjects,
        teacherId: existing.id,
        batches,
        enrollments,
      });
      if (removedSubjectImpacts.length > 0 && !input.confirmSubjectRemoval) {
        const summary = removedSubjectImpacts
          .map((i) => `${i.batchName} (${i.subject}, ${i.activeStudentCount} active student${i.activeStudentCount === 1 ? "" : "s"})`)
          .join("; ");
        return failWorkspace(
          "conflict",
          `Removing subject affects existing assigned batches: ${summary}. Confirm removal or reassign batches first.`,
        );
      }

      const updatedTeacher: TeacherProfile = {
        ...existing,
        name: cleanName,
        email: cleanEmail,
        ...(cleanPhone ? { phone: cleanPhone } : { phone: undefined }),
        ...(cleanSpec ? { specialization: cleanSpec, bio: cleanSpec } : {}),
        ...(input.qualification !== undefined ? { qualification: input.qualification.trim() || undefined } : {}),
        ...(input.experience !== undefined ? { experience: input.experience.trim() || undefined } : {}),
        ...(input.address !== undefined ? { address: input.address.trim() || undefined } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl.trim() || undefined } : {}),
        ...(input.joiningDate !== undefined ? { joiningDate: input.joiningDate.trim() || undefined } : {}),
        assignedSubjects: nextSubjects,
        updatedAt: new Date().toISOString(),
      };

      setDemoStorage(
        DEMO_STORAGE_KEYS.FACULTY,
        teachers.map((t) => (t.id === existing.id ? updatedTeacher : t)),
      );

      if (cleanName !== existing.name && batches.some((b) => b.teacherId === existing.id)) {
        setDemoStorage(
          DEMO_STORAGE_KEYS.BATCHES,
          batches.map((b) =>
            b.teacherId === existing.id ? { ...b, teacherName: cleanName } : b,
          ),
        );
      }

      if (cleanEmail !== existing.email.trim().toLowerCase()) {
        const invs = demoAuthAdapter.getAccountInvitations();
        if (invs.some((i) => i.teacherId === existing.id)) {
          demoAuthAdapter.saveAccountInvitations(
            invs.map((i) =>
              i.teacherId === existing.id
                ? { ...i, studentName: cleanName, recipientIdentifier: cleanEmail }
                : i,
            ),
          );
        }
      }

      recordUpdate({
        action: "Update Faculty Profile",
        type: "system",
        target: `${updatedTeacher.name} (${updatedTeacher.id.toUpperCase()})`,
        details: `Updated faculty details (${updatedTeacher.email}) and subjects: ${updatedTeacher.assignedSubjects.join(", ")}.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "faculty",
        entityId: existing.id,
        outcome: "SUCCESS",
        changedFields: ["name", "email", "phone", "specialization", "assignedSubjects"],
        sourcePortal: "academy-admin",
      });

      return { ok: true, data: { updated: true } };
    },

    async toggleTeacherStatus(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;

      const { teachers } = getDemoCollections();
      const target = teachers.find((t) => t.id === input.teacherId);
      if (!target) return failWorkspace("not_found", "Faculty record not found.");

      const updated: TeacherProfile = {
        ...target,
        status: input.nextStatus,
        updatedAt: new Date().toISOString(),
      };
      setDemoStorage(
        DEMO_STORAGE_KEYS.FACULTY,
        teachers.map((t) => (t.id === target.id ? updated : t)),
      );

      recordUpdate({
        action: input.nextStatus === "inactive" ? "Deactivate Faculty Account" : "Reactivate Faculty Account",
        type: "security",
        target: `${target.name} (${target.id.toUpperCase()})`,
        details:
          input.nextStatus === "inactive"
            ? "Deactivated faculty login and preserved all historical batches, enrollments, fees, attendance, and audit records."
            : "Reactivated faculty account and restored permitted portal access.",
        performedBy: actor?.name || "Academy Administrator",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "faculty",
        entityId: target.id,
        outcome: "SUCCESS",
        changedFields: ["status"],
        diff: [{ fieldName: "status", before: target.status || "active", after: input.nextStatus }],
        sourcePortal: "academy-admin",
      });

      return { ok: true, data: { id: target.id, status: input.nextStatus } };
    },

    async deleteTeacherSafely(input) {
      const actor = actorOf();
      if (!actor) return failWorkspace("unauthorized");
      const roleDeny = checkDemoRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;

      const collections = getDemoCollections();
      const target = collections.teachers.find((t) => t.id === input.teacherId);
      if (!target) return failWorkspace("not_found", "Faculty record not found.");

      const report = computeTeacherDependencies({
        teacher: target,
        batches: collections.batches,
        enrollments: collections.enrollments,
        attendance: collections.attendance,
        timetable: collections.timetable,
        assessments: collections.assessments,
        mockExams: collections.mockExams,
        materials: collections.materials,
        classroomSessions: collections.classroomSessions,
        obligations: collections.obligations,
        payments: collections.payments,
        adjustments: collections.adjustments,
        destinations: collections.destinations,
        submissions: collections.submissions,
        auditLogs: collections.auditLogs,
      });

      if (!report.canHardDelete) {
        return {
          ok: false,
          reason: "conflict",
          error: `Cannot permanently delete ${target.name} while dependent records exist: ${report.blockingReasons.join(", ")}. Reassign batches or deactivate instead.`,
        };
      }

      setDemoStorage(
        DEMO_STORAGE_KEYS.FACULTY,
        collections.teachers.filter((t) => t.id !== target.id),
      );
      const remainingInvs = demoAuthAdapter
        .getAccountInvitations()
        .filter((i) => i.teacherId !== target.id);
      demoAuthAdapter.saveAccountInvitations(remainingInvs);

      recordDelete({
        action: "Remove Faculty Profile",
        type: "system",
        target: `${target.name} (${target.id.toUpperCase()})`,
        details: `Permanently removed unused faculty record (${target.email}) after verifying zero protected dependencies.`,
        performedBy: actor?.name || "Academy Administrator",
        actorRole: actor?.role ?? "academy-admin",
        entityType: "faculty",
        entityId: target.id,
        outcome: "SUCCESS",
        changedFields: ["isDeleted"],
        sourcePortal: "academy-admin",
      });

      return { ok: true, data: { deleted: true } };
    },

    issueCredentialHandoff() {
      return Promise.resolve(failWorkspace("unsupported_in_demo_mode"));
    },

    readDemoSnapshot() {
      const c = getDemoCollections();
      return {
        ok: true,
        data: {
          students: c.students,
          teachers: c.teachers,
          enrollments: c.enrollments,
          batches: c.batches,
          timetable: c.timetable,
          materials: c.materials,
          notices: c.notices,
          assessments: c.assessments,
          mockExams: c.mockExams,
          examResults: c.examResults,
          certificates: c.certificates,
          classroomSessions: c.classroomSessions,
          idCards: c.idCards,
          auditLogs: c.auditLogs,
          attendance: c.attendance,
          subjects: c.subjects,
        },
      };
    },

    subscribeDemoChanges(onChange) {
      return subscribeDemoStorageKeys(
        [
          DEMO_STORAGE_KEYS.TIMETABLE,
          DEMO_STORAGE_KEYS.ENROLLMENTS,
          DEMO_STORAGE_KEYS.BATCHES,
          DEMO_STORAGE_KEYS.FACULTY,
          DEMO_STORAGE_KEYS.ACADEMIC_SUBJECTS,
          DEMO_STORAGE_KEYS.ACADEMIC_CLASSES,
          DEMO_STORAGE_KEYS.ACADEMIC_BOARDS,
          DEMO_STORAGE_KEYS.STUDENTS,
          DEMO_STORAGE_KEYS.STUDY_MATERIALS,
          DEMO_STORAGE_KEYS.STUDY_MATERIAL_TYPES,
          DEMO_STORAGE_KEYS.HOMEWORK_ASSIGNMENTS,
          DEMO_STORAGE_KEYS.HOMEWORK_SUBMISSIONS,
          DEMO_STORAGE_KEYS.ASSESSMENTS,
        ],
        onChange
      );
    },

    async listClassroomSessions(params = {}) {
      const actor = actorOf();
      const { classroomSessions, enrollments, students } = getDemoCollections();
      if (actor?.role === "student" || actor?.role === "parent") {
        if (params.teacherId) return failWorkspace("forbidden");
        const scope = resolveDemoStudentScope(actor, students, params.studentId, true);
        if (!scope.ok) return scope;
        if (!scope.data) return { ok: true, data: [] };
        return { ok: true, data: getStudentOnlineClasses(scope.data, enrollments, classroomSessions) };
      }
      if (actor?.role === "teacher") {
        if (!actor.profileId) return failWorkspace("incomplete_setup");
        if (params.studentId || (params.teacherId && params.teacherId !== actor.profileId)) {
          return failWorkspace("forbidden");
        }
        return {
          ok: true,
          data: classroomSessions.filter((s) => s.teacherId === actor.profileId),
        };
      }
      if (!actor) {
        const guestStudentId = params.studentId || "std-101";
        if (params.teacherId || guestStudentId !== "std-101") return failWorkspace("forbidden");
        return { ok: true, data: getStudentOnlineClasses("std-101", enrollments, classroomSessions) };
      }
      if (params.studentId) {
        return {
          ok: true,
          data: getStudentOnlineClasses(params.studentId, enrollments, classroomSessions),
        };
      }
      if (params.teacherId) {
        return { ok: true, data: classroomSessions.filter((s) => s.teacherId === params.teacherId) };
      }
      return { ok: true, data: classroomSessions };
    },

    async saveClassroomSession(input) {
      const actor = actorOf();
      if (!actor || (actor.role !== "academy-admin" && actor.role !== "teacher")) {
        return failWorkspace("forbidden", "Only authorized faculty or administrators can manage online sessions.");
      }
      const { classroomSessions, batches, teachers } = getDemoCollections();
      if (actor.role === "teacher" && !actor.profileId) {
        return failWorkspace("incomplete_setup", "Teacher profile is not linked.");
      }
      if (actor.role === "teacher" && input.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "Teachers can schedule sessions only under their own profile.");
      }

      const validation = validateOnlineClassPayload({
        topic: input.topic,
        subject: input.subject,
        batch: input.batchName,
        meetingUrl: input.meetingUrl,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
      });
      if (!validation.isValid) {
        return failWorkspace("invalid_request", validation.error || "Invalid classroom session details.");
      }

      const targetBatch = batches.find(
        (b) => (input.batchId && b.id === input.batchId) || b.name === input.batchName
      );
      if (actor.role === "teacher") {
        const teacherRec = teachers.find((t) => t.id === actor.profileId);
        const batchOwned =
          targetBatch &&
          (targetBatch.teacherId === actor.profileId ||
            (teacherRec && teacherRec.batches.includes(targetBatch.name) && teacherRec.assignedSubjects.includes(targetBatch.subject)));
        const subjectAllowed = Boolean(teacherRec?.assignedSubjects.includes(input.subject));
        if (!batchOwned || !subjectAllowed) {
          return failWorkspace("forbidden", "You can manage online classes only for your assigned batches and subjects.");
        }
      }

      const cleanUrl = input.meetingUrl.trim();
      const provider =
        input.meetingProvider && input.meetingProvider !== "other"
          ? input.meetingProvider
          : detectMeetingProvider(cleanUrl);
      const teacherObj = teachers.find((t) => t.id === input.teacherId);
      const teacherName = teacherObj?.name || input.teacherName || "Faculty";
      const batchId = targetBatch?.id || input.batchId || input.batchName.toLowerCase().replace(/[^a-z0-9]/g, "-");
      const classGrade = targetBatch?.classGrade || input.classGrade || "Class X";

      if (input.sessionId) {
        const existing = classroomSessions.find((s) => s.id === input.sessionId);
        if (!existing) return failWorkspace("not_found", "Classroom session not found.");
        if (actor.role === "teacher" && existing.teacherId !== actor.profileId) {
          return failWorkspace("forbidden", "You cannot edit another teacher's online session.");
        }
        const updatedSession: ClassroomSession = {
          ...existing,
          topic: input.topic.trim(),
          subject: input.subject,
          subjectId: input.subjectId ?? existing.subjectId,
          batchName: targetBatch?.name ?? input.batchName,
          batchId,
          classGrade,
          teacherId: input.teacherId,
          teacherName,
          date: input.date,
          startTime: input.startTime,
          endTime: input.endTime,
          meetingProvider: provider,
          meetingUrl: cleanUrl,
          meetingLinkDemo: cleanUrl,
          instructions: (input.instructions ?? "").trim(),
          status: input.status ?? existing.status,
        };
        const nextSessions = classroomSessions.map((s) => (s.id === existing.id ? updatedSession : s));
        setDemoStorage(DEMO_STORAGE_KEYS.CLASSROOM_SESSIONS, nextSessions);
        recordUpdate({
          action: "Update Online Classroom Session",
          type: "enrollment",
          target: `${updatedSession.topic} (${updatedSession.batchName})`,
          details: `Updated online classroom session: "${updatedSession.topic}" (${updatedSession.subject}) on ${updatedSession.date}.`,
          performedBy: actor.name || (actor.role === "academy-admin" ? "Academy Administrator" : teacherName),
          actorRole: actor.role,
          entityType: "classroom-session",
          entityId: updatedSession.id,
          outcome: "SUCCESS",
          changedFields: ["topic", "subject", "batchName", "date", "meetingUrl", "status"],
          sourcePortal: actor.role,
        });
        return { ok: true, data: updatedSession };
      }

      const newSession: ClassroomSession = {
        id: `cls-online-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        topic: input.topic.trim(),
        subject: input.subject,
        subjectId: input.subjectId,
        batchName: targetBatch?.name ?? input.batchName,
        batchId,
        classGrade,
        teacherId: input.teacherId,
        teacherName,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        durationMinutes: 90,
        meetingProvider: provider,
        meetingUrl: cleanUrl,
        meetingLinkDemo: cleanUrl,
        instructions: (input.instructions ?? "").trim(),
        status: "scheduled",
      };
      setDemoStorage(DEMO_STORAGE_KEYS.CLASSROOM_SESSIONS, [newSession, ...classroomSessions]);
      recordCreate({
        action: "Schedule Online Classroom Session",
        type: "enrollment",
        target: `${newSession.topic} (${newSession.batchName})`,
        details: `Scheduled live classroom: "${newSession.topic}" for ${newSession.batchName} on ${newSession.date}.`,
        performedBy: actor.name || (actor.role === "academy-admin" ? "Academy Administrator" : teacherName),
        actorRole: actor.role,
        entityType: "classroom-session",
        entityId: newSession.id,
        outcome: "SUCCESS",
        changedFields: ["topic", "subject", "batchName", "date", "startTime", "endTime", "meetingUrl"],
        sourcePortal: actor.role,
      });
      return { ok: true, data: newSession };
    },

    async updateClassroomSessionStatus(input) {
      const actor = actorOf();
      if (!actor || (actor.role !== "academy-admin" && actor.role !== "teacher")) {
        return failWorkspace("forbidden");
      }
      const { classroomSessions } = getDemoCollections();
      const target = classroomSessions.find((s) => s.id === input.sessionId);
      if (!target) return failWorkspace("not_found");
      if (actor.role === "teacher" && target.teacherId !== actor.profileId) {
        return failWorkspace("forbidden", "You cannot modify another teacher's online session.");
      }
      if (input.status === "scheduled" && !isValidMeetingUrl(target.meetingUrl || target.meetingLinkDemo || "")) {
        return failWorkspace("invalid_request", "Cannot activate a session with an invalid or unapproved meeting URL.");
      }
      const updatedSession: ClassroomSession = { ...target, status: input.status };
      const nextSessions = classroomSessions.map((s) => (s.id === target.id ? updatedSession : s));
      setDemoStorage(DEMO_STORAGE_KEYS.CLASSROOM_SESSIONS, nextSessions);
      const logFn = input.status === "cancelled" ? recordDelete : recordUpdate;
      logFn({
        action:
          input.status === "cancelled"
            ? "Cancel Online Classroom Session"
            : input.status === "completed"
            ? "Complete Online Classroom Session"
            : "Reactivate Online Classroom Session",
        type: "enrollment",
        target: `${target.topic} (${target.batchName})`,
        details: `Changed classroom session status from ${target.status} to ${input.status}.`,
        performedBy: actor.name || "Staff Member",
        actorRole: actor.role,
        entityType: "classroom-session",
        entityId: target.id,
        outcome: "SUCCESS",
        changedFields: ["status"],
        sourcePortal: actor.role,
      });
      return { ok: true, data: updatedSession };
    },

    async listIdCards(params = {}) {
      const actor = actorOf();
      const { idCards, batches, enrollments } = getDemoCollections();
      let teacherStudentIds: Set<string> | undefined;
      if (actor?.role === "teacher" && actor.profileId) {
        const ownBatchIds = new Set(batches.filter((b) => b.teacherId === actor.profileId).map((b) => b.id));
        const ownBatchNames = new Set(batches.filter((b) => b.teacherId === actor.profileId).map((b) => b.name));
        teacherStudentIds = new Set(
          enrollments
            .filter(
              (e) =>
                e.status === "active" &&
                ((e.batchId && ownBatchIds.has(e.batchId)) || ownBatchNames.has(e.batchName))
            )
            .map((e) => e.studentId)
        );
      }
      const scoped = scopeIdCardsForActor(idCards, actor, {
        requestedStudentId: params.studentId,
        teacherStudentIds,
      });
      if (!scoped.ok) {
        return failWorkspace(scoped.reason);
      }
      return { ok: true, data: scoped.data };
    },

    async saveIdCards(updater) {
      const actor = actorOf();
      if (!actor || actor.role !== "academy-admin") {
        return failWorkspace("forbidden", "Only Academy Administrators can modify Student ID cards.");
      }
      const { idCards } = getDemoCollections();
      const candidate = updater(idCards);
      const formattedSeen = new Set<string>();
      for (const card of candidate) {
        const rangeErr = validateCardValidityRange(card.validFrom, card.validThru);
        if (rangeErr) return failWorkspace("invalid_request", rangeErr);
        const normId = card.studentFormattedId.trim().toLowerCase();
        if (!normId || formattedSeen.has(normId) || !isUniqueFormattedId(normId, candidate, card.id)) {
          return failWorkspace("conflict", `Duplicate formatted Student ID: ${card.studentFormattedId}`);
        }
        formattedSeen.add(normId);
      }
      const sanitized = sanitizeIdCardRecordsForStorage(candidate);
      setDemoStorage(DEMO_STORAGE_KEYS.STUDENT_ID_CARDS, sanitized);
      return { ok: true, data: sanitized };
    },
  };
}
