import type { AcademicSubject } from "@/data/academicMasterData";
import type { AttendanceReadRecord } from "@/lib/attendance/attendanceTypes";
import type {
  AssessmentRecord,
  AttendanceRecord,
  AttendanceStatus,
  AuditLogEntry,
  BatchDefinition,
  ClassroomSession,
  DayOfWeek,
  ExamAttemptResult,
  IssuedCertificateRecord,
  MockExam,
  NoticeItem,
  StudentIdCardRecord,
  StudentProfile,
  StudyMaterialItem,
  SubjectEnrollment,
  TeacherProfile,
  TimetableSlot,
  UserRole,
} from "@/types";
import type { WorkspaceCapabilities, WorkspaceMode } from "./capabilities";

export type WorkspaceFailureReason =
  | "unauthorized"
  | "forbidden"
  | "conflict"
  | "invalid_request"
  | "incomplete_setup"
  | "not_found"
  | "unavailable"
  | "unsupported_in_server_mode"
  | "unsupported_in_demo_mode"
  | "payload_too_large"
  | "file_missing"
  | "token_expired"
  | "storage_readonly"
  | "server_error";

export type WorkspaceActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: WorkspaceFailureReason; error: string; status?: number };

export interface WorkspaceActorContext {
  userId?: string;
  role: UserRole;
  profileId?: string | null;
  allowedStudentIds?: string[];
  name?: string;
}

export interface WorkspaceBatchSummary {
  id: string;
  name: string;
  status?: string;
  classId?: string | null;
  className: string;
  boardId?: string | null;
  boardName?: string | null;
  subjectId?: string | null;
  subjectName: string;
  teacherId?: string;
  teacherName?: string;
  enrollmentStatus?: string;
  enrollmentId?: string;
  enrollmentDate?: string;
  monthlyFeePaise?: number;
}

export interface WorkspaceAssignmentRosterStudent {
  id: string;
  name: string;
  admissionNumber: string;
  batchId: string;
  className?: string;
  boardName?: string | null;
  joiningDate?: string;
  enrollmentDate?: string;
  enrollmentStatus?: string;
}

export interface WorkspaceAssignmentStudentProfile {
  id: string;
  name: string;
  admissionNumber?: string;
  className?: string;
  boardName?: string | null;
  joiningDate?: string;
  guardianName?: string;
  guardianPhone?: string;
  status?: string;
}

export interface WorkspaceAssignmentsData {
  batches: WorkspaceBatchSummary[];
  students: WorkspaceAssignmentRosterStudent[];
  studentId?: string;
  studentProfile?: WorkspaceAssignmentStudentProfile | null;
}

export interface WorkspaceAttendanceReadParams {
  studentId: string;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
}

export interface WorkspaceAttendancePage {
  records: AttendanceReadRecord[];
  legacyRecords?: AttendanceRecord[];
  summary: { totalClasses: number; attendedClasses: number; percentage: number };
  summaryScope: "page" | "all";
  nextCursor: string | null;
}

export interface WorkspaceAttendanceMarkInput {
  batchId: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  existingStatus?: AttendanceStatus;
  version?: string;
  reason?: string;
  remarks?: string;
}

export interface WorkspaceTimetableEvent {
  id: string;
  batchId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  status: string;
  version: string;
}

export interface WorkspacePostItem {
  id: string;
  batchId: string | null;
  batchIds?: string[];
  institutionWide?: boolean;
  allClassesBatches?: boolean;
  subjectId?: string | null;
  classId?: string | null;
  boardId?: string | null;
  boardName?: string | null;
  teacherId?: string | null;
  authorId?: string | null;
  kind: "material" | "homework" | "notice" | string;
  title: string;
  body: string;
  audience: string;
  status: "draft" | "published" | string;
  resourceType: string;
  priority?: "normal" | "urgent";
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  hasFile: boolean;
  canManage: boolean;
  downloadUrl: string | null;
  dueOn: string | null;
  dueTime?: string | null;
  maxMarks?: number | null;
  submissionType?: "text_and_file" | "file_only" | "text_only";
  archived?: boolean;
  publishedAt: string;
  updatedAt?: string;
  version?: string;
  batchName: string | null;
  subjectName: string | null;
  className: string | null;
  authorName: string;
}

export interface WorkspaceHomeworkHistoryEntry {
  id: string;
  action: "submitted" | "resubmitted" | "under-review" | "reviewed";
  answerText?: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  marksAwarded?: number | null;
  feedback?: string | null;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface WorkspaceHomeworkSubmission {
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
  status: string;
  feedback: string | null;
  marksAwarded?: number | null;
  reviewedByName?: string | null;
  history?: WorkspaceHomeworkHistoryEntry[];
  submittedAt: string;
  reviewedAt: string | null;
  updatedAt?: string;
  version?: string;
}

export interface WorkspaceAssessmentItem {
  id: string;
  batchId: string;
  title: string;
  maxMarks: number;
  status: string;
  publishedAt: string | null;
}

export interface WorkspaceAssessmentMark {
  assessmentId: string;
  studentId: string;
  marks: number;
}

export interface WorkspaceRemarkItem {
  id: string;
  batchId?: string;
  studentName?: string;
  body: string;
  createdAt: string;
}

export interface WorkspaceAcademicDayMark {
  id: string;
  studentId: string;
  status: string;
  version: string;
}

export interface WorkspaceAcademicCatalog {
  subjects: { id: string; name: string; applicableClassIds?: string[] }[];
  classes: { id: string; name: string; supportedBoards?: string[] }[];
  boards: { id: string; name: string }[];
  teachers: { id: string; name: string; assignedSubjects: string[]; status?: string }[];
  resourceTypes: string[];
  student?: {
    id: string;
    name: string;
    classGrade: string;
    board?: string;
    enrolledSubjects: string[];
    enrolledBatches: string[];
    enrolledBatchIds: string[];
  } | null;
}

export interface WorkspaceTimetablePageInfo {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
  from: string;
  to: string | null;
}

export interface WorkspaceCursorPageInfo {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface WorkspacePostsPageInfo extends WorkspaceCursorPageInfo {
  kind?: "notice" | "material" | "homework";
  byKind?: Record<"notice" | "material" | "homework", WorkspaceCursorPageInfo>;
}

export interface WorkspaceAcademicSnapshot {
  batches: WorkspaceBatchSummary[];
  posts: WorkspacePostItem[];
  postsPage?: WorkspacePostsPageInfo;
  submissions: WorkspaceHomeworkSubmission[];
  submissionsPage?: WorkspaceCursorPageInfo;
  events: WorkspaceTimetableEvent[];
  eventsPage?: WorkspaceTimetablePageInfo;
  assessments: WorkspaceAssessmentItem[];
  marks: WorkspaceAssessmentMark[];
  remarks: WorkspaceRemarkItem[];
  roster: { id: string; name: string; admissionNumber: string }[];
  batchRosters?: { batchId: string; id: string; name: string; admissionNumber: string }[];
  rosterAttendanceSummary?: { batchId: string; studentId: string; total: number; attended: number }[];
  dayMarks: WorkspaceAcademicDayMark[];
  selectedBatch: string | null;
  date: string;
  catalog?: WorkspaceAcademicCatalog;
}

export interface WorkspaceSetupNamedItem {
  id: string;
  name: string;
  is_active?: boolean;
  code?: string;
  status?: string;
}

export interface WorkspaceSetupTeacher extends WorkspaceSetupNamedItem {
  user_id?: string | null;
  email?: string;
  phone?: string | null;
  bio?: string | null;
  updated_at?: string;
  account_status?: string | null;
}

export interface WorkspaceSetupBatch extends WorkspaceSetupNamedItem {
  class_id: string;
  board_id: string | null;
  subject_id: string;
  teacher_id: string;
  capacity: number;
  updated_at: string;
}

export interface WorkspaceSetupStudent extends WorkspaceSetupNamedItem {
  admission_number: string;
  class_id: string;
  board_id: string;
  joining_date?: string;
  guardian_name?: string;
  updated_at: string;
}

export interface WorkspaceSetupEnrollment {
  id: string;
  student_id: string;
  batch_id: string;
  status: string;
  monthly_fee_paise?: number;
  updated_at: string;
}

export interface WorkspaceSetupData {
  classes: WorkspaceSetupNamedItem[];
  boards: WorkspaceSetupNamedItem[];
  subjects: WorkspaceSetupNamedItem[];
  teachers: WorkspaceSetupTeacher[];
  students: WorkspaceSetupStudent[];
  teacherSubjects: { teacher_id: string; subject_id: string }[];
  batches: WorkspaceSetupBatch[];
  enrollments: WorkspaceSetupEnrollment[];
}

export interface WorkspaceRegistrationRow {
  id: string;
  name: string;
  identifier: string;
  role: string;
  classId?: string | null;
  boardId?: string | null;
  classGrade?: string | null;
  wardName?: string | null;
  guardianName?: string | null;
  guardianIdentifier?: string | null;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
  status: "pending" | "approved" | "rejected";
  linkStatus?: "linked" | "unlinked" | "requires_review";
  linkedStudentId?: string;
  linkedStudentIds?: string[];
  rejectionReason?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
}

export interface WorkspaceRegistrationsData {
  registrations: WorkspaceRegistrationRow[];
  parentAccounts: { id: string; name: string; phone: string }[];
  classes: { id: string; name: string }[];
  boards: { id: string; name: string }[];
}

export interface WorkspaceFeeObligation {
  id: string;
  enrollmentId: string;
  studentId: string;
  studentName: string;
  periodKey: string;
  amountPaise: number;
  dueOn: string;
  balancePaise: number;
}

export interface WorkspaceFeeReceipt {
  receiptNumber: string;
  paymentId: string;
  studentName: string;
  amountPaise: number;
  method: string;
  collectedOn: string;
}

export interface WorkspaceFeeSubmission {
  id: string;
  obligationId: string;
  studentId?: string;
  amountPaise: number;
  referenceId: string;
  transferOn: string;
  status?: string;
  reviewReason?: string | null;
  reusedReference?: boolean;
}

export interface WorkspaceFeeAdjustmentItem {
  id: string;
  obligationId: string;
  kind: string;
  amountPaise: number;
  reason: string;
}

export interface WorkspaceFeePaymentItem {
  id: string;
  obligationId: string;
  method: string;
  amountPaise: number;
  collectedOn: string;
}

export interface WorkspacePayeeConfig {
  name: string;
  upiId: string | null;
  phone: string | null;
}

export interface WorkspaceFeesData {
  obligations: WorkspaceFeeObligation[];
  receipts: WorkspaceFeeReceipt[];
  submissions: WorkspaceFeeSubmission[];
  pending: WorkspaceFeeSubmission[];
  adjustments: WorkspaceFeeAdjustmentItem[];
  payments: WorkspaceFeePaymentItem[];
  enrollments: { id: string; studentId: string; studentName: string }[];
  payee: WorkspacePayeeConfig | null;
  payeeVersion?: string | null;
  hasMore: boolean;
  pendingHasMore: boolean;
  enrollmentHasMore: boolean;
}

export interface WorkspaceAuditItem {
  id: string;
  performedByName: string;
  actorRole: string;
  action: string;
  actionType: string;
  category: string;
  target: string;
  details: string;
  sourcePortal: string;
  timestamp: string;
}

export interface WorkspaceAccountSummary {
  id: string;
  name: string;
  identifier: string;
  role: string;
  status: string;
}

export interface WorkspaceDataProvider {
  readonly mode: WorkspaceMode;
  readonly capabilities: WorkspaceCapabilities;

  readAssignments(params?: {
    batchId?: string;
    studentId?: string;
    signal?: AbortSignal;
  }): Promise<WorkspaceActionResult<WorkspaceAssignmentsData>>;

  readStudentAttendance(
    params: WorkspaceAttendanceReadParams,
    signal?: AbortSignal
  ): Promise<WorkspaceActionResult<WorkspaceAttendancePage>>;

  markAttendance(
    input: WorkspaceAttendanceMarkInput
  ): Promise<WorkspaceActionResult<{ id: string; status: AttendanceStatus; updatedAt?: string; unchanged?: boolean }>>;

  readAcademic(params?: {
    studentId?: string;
    batchId?: string;
    date?: string;
    eventsFrom?: string;
    eventsTo?: string;
    eventsCursor?: string;
    eventsLimit?: number;
    postKind?: "notice" | "material" | "homework";
    postsCursor?: string;
    postsLimit?: number;
    submissionsCursor?: string;
    submissionsLimit?: number;
    signal?: AbortSignal;
  }): Promise<WorkspaceActionResult<WorkspaceAcademicSnapshot>>;

  createTimetableEvent(input: {
    batchId: string;
    title: string;
    startsAt: string;
    endsAt: string;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  cancelTimetableEvent(input: {
    id: string;
    version: string;
    reason: string;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  saveDemoTimetableSlot?(input: {
    id?: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    teacherId: string;
    subject: string;
    batchId?: string;
    batch: string;
    scheduleType: "recurring" | "specific_date";
    specificDate?: string;
    status: "active" | "cancelled";
  }): Promise<WorkspaceActionResult<TimetableSlot>>;

  toggleDemoTimetableSlotStatus?(input: {
    id: string;
  }): Promise<WorkspaceActionResult<TimetableSlot>>;

  deleteDemoTimetableSlot?(input: {
    id: string;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  publishNotice(input: {
    title: string;
    body: string;
    audience: "all" | "teachers" | "students" | "parents";
    batchId?: string;
    category?: NoticeItem["category"];
    priority?: "normal" | "urgent";
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  uploadAcademicPost(input: {
    kind: "material" | "homework";
    batchId?: string | null;
    batchIds?: string[];
    title: string;
    body: string;
    resourceType: string;
    status?: "published" | "draft";
    audience?: "all" | "students" | "parents" | "teachers";
    institutionWide?: boolean;
    allClassesBatches?: boolean;
    subjectName?: string;
    classGrade?: string;
    boardName?: string;
    teacherId?: string;
    uploadedBy?: string;
    dueOn?: string | null;
    dueTime?: string | null;
    maxMarks?: number | null;
    submissionType?: "text_and_file" | "file_only" | "text_only";
    file?: File | null;
    requestKey?: string;
  }): Promise<WorkspaceActionResult<{ id: string; createdIds?: string[] }>>;

  updateAcademicPost(input: {
    id: string;
    title?: string;
    body?: string;
    batchId?: string | null;
    batchIds?: string[];
    resourceType?: string;
    status?: "published" | "draft";
    audience?: "all" | "students" | "parents" | "teachers";
    institutionWide?: boolean;
    allClassesBatches?: boolean;
    subjectName?: string;
    classGrade?: string;
    boardName?: string;
    teacherId?: string;
    dueOn?: string | null;
    dueTime?: string | null;
    maxMarks?: number | null;
    submissionType?: "text_and_file" | "file_only" | "text_only";
    archived?: boolean;
    removeFile?: boolean;
    file?: File | null;
    version?: string;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  deleteAcademicPost(
    id: string
  ): Promise<WorkspaceActionResult<{ id: string; storageCleanupComplete?: boolean; storageCleanupFailedCount?: number }>>;

  saveResourceTypes?(types: string[]): Promise<WorkspaceActionResult<string[]>>;

  downloadAcademicResource(input: {
    id: string;
    downloadUrl?: string | null;
    fileName?: string | null;
    mimeType?: string | null;
    inline?: boolean;
    scope?: "material" | "submission";
    studentId?: string;
  }): Promise<
    WorkspaceActionResult<{
      objectUrl?: string;
      blob?: Blob;
      fileName: string;
      mimeType?: string;
    }>
  >;

  submitHomework(input: {
    postId: string;
    answerText: string;
    file?: File | null;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  reviewHomework(input: {
    submissionId: string;
    feedback?: string;
    status?: "under-review" | "reviewed";
    marksAwarded?: number | null;
    version?: string;
  }): Promise<WorkspaceActionResult<{ id: string; status?: string; marksAwarded?: number | null; version?: string }>>;

  createRemark(input: {
    batchId: string;
    studentId: string;
    body: string;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  createAssessment(input: {
    batchId: string;
    title: string;
    maxMarks: number;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  saveAssessmentMark(input: {
    assessmentId: string;
    studentId: string;
    marks: number;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  publishAssessment(input: {
    id: string;
    confirm: boolean;
  }): Promise<WorkspaceActionResult<{ id: string }>>;

  readSetup(signal?: AbortSignal): Promise<WorkspaceActionResult<WorkspaceSetupData>>;
  createSetupItem(payload: Record<string, unknown>): Promise<WorkspaceActionResult<Record<string, unknown>>>;
  updateSetupItem(payload: Record<string, unknown>): Promise<WorkspaceActionResult<Record<string, unknown>>>;

  listRegistrations(signal?: AbortSignal): Promise<WorkspaceActionResult<WorkspaceRegistrationsData>>;
  approveRegistration(input: {
    id: string;
    parentUserId?: string;
    linkedStudentId?: string;
    linkedStudentIds?: string[];
  }): Promise<WorkspaceActionResult<{ studentId?: string; admissionNumber?: string; activationToken?: string }>>;
  rejectRegistration(input: {
    id: string;
    reason: string;
  }): Promise<WorkspaceActionResult<{ rejected: boolean }>>;

  readFees(
    params?: {
      studentId?: string;
      page?: number;
      pendingPage?: number;
      enrollmentPage?: number;
    },
    signal?: AbortSignal
  ): Promise<WorkspaceActionResult<WorkspaceFeesData>>;
  createFeeObligation(input: {
    enrollmentId: string;
    periodKey: string;
    amountPaise: number;
    dueOn: string;
    requestKey?: string;
  }): Promise<WorkspaceActionResult<{ item: Record<string, unknown> }>>;
  recordCashPayment(input: {
    obligationId: string;
    amountPaise: number;
    collectedOn: string;
    requestKey?: string;
  }): Promise<WorkspaceActionResult<{ receipt: WorkspaceFeeReceipt }>>;
  recordFeeAdjustment(input: {
    obligationId: string;
    kind: "discount" | "waiver";
    amountPaise: number;
    reason: string;
    requestKey?: string;
  }): Promise<WorkspaceActionResult<{ item: Record<string, unknown> }>>;
  submitUpiPayment(input: {
    studentId?: string;
    obligationId: string;
    amountPaise: number;
    transferOn: string;
    referenceId: string;
    requestKey?: string;
  }): Promise<WorkspaceActionResult<{ item: Record<string, unknown> }>>;
  reviewUpiSubmission(input: {
    id: string;
    decision: "verify" | "reject";
    confirmVerification?: boolean;
    reason?: string;
  }): Promise<WorkspaceActionResult<{ receipt: WorkspaceFeeReceipt | null; status: string }>>;
  updatePayee(input: {
    name: string;
    upiId?: string;
    phone?: string;
    adminPassword: string;
    version: string | null;
  }): Promise<WorkspaceActionResult<{ updated: boolean; value?: WorkspacePayeeConfig; version?: string | null }>>;
  getUpiQrUrl(params: {
    obligationId: string;
    amountPaise: number;
    page?: number;
    studentId?: string;
  }): WorkspaceActionResult<string>;

  readAuditLogs(
    params?: { category?: string; search?: string },
    signal?: AbortSignal
  ): Promise<WorkspaceActionResult<WorkspaceAuditItem[]>>;

  listAccounts(signal?: AbortSignal): Promise<WorkspaceActionResult<WorkspaceAccountSummary[]>>;
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<WorkspaceActionResult<{ changed: boolean }>>;
  provisionTeacher(input: {
    name: string;
    email: string;
    phone?: string;
    bio?: string;
    specialization?: string;
    qualification?: string;
    experience?: string;
    address?: string;
    avatarUrl?: string;
    joiningDate?: string;
    assignedSubjects?: string[];
    subjectIds?: string[];
  }): Promise<WorkspaceActionResult<{ userId?: string; teacherId?: string; activationToken?: string; alreadyExisted?: boolean }>>;
  updateTeacherProfile?(input: {
    teacherId: string;
    name: string;
    email: string;
    phone?: string;
    bio?: string;
    specialization?: string;
    qualification?: string;
    experience?: string;
    address?: string;
    avatarUrl?: string;
    joiningDate?: string;
    assignedSubjects?: string[];
    subjectIds?: string[];
    confirmSubjectRemoval?: boolean;
    version?: string;
  }): Promise<WorkspaceActionResult<{ updated: boolean }>>;
  toggleTeacherStatus?(input: {
    teacherId: string;
    nextStatus: "active" | "inactive";
    version?: string;
  }): Promise<WorkspaceActionResult<{ id: string; status: "active" | "inactive" }>>;
  deleteTeacherSafely?(input: {
    teacherId: string;
    version?: string;
  }): Promise<WorkspaceActionResult<{ deleted: boolean; blockingReasons?: string[] }>>;
  issueCredentialHandoff(input: {
    userId: string;
    purpose: "activation" | "recovery";
    adminPassword: string;
  }): Promise<WorkspaceActionResult<{ token: string }>>;

  readDemoSnapshot?(): WorkspaceActionResult<{
    students: StudentProfile[];
    teachers: TeacherProfile[];
    enrollments: SubjectEnrollment[];
    batches: BatchDefinition[];
    timetable: TimetableSlot[];
    materials: StudyMaterialItem[];
    notices: NoticeItem[];
    assessments: AssessmentRecord[];
    mockExams: MockExam[];
    examResults: ExamAttemptResult[];
    certificates: IssuedCertificateRecord[];
    classroomSessions: ClassroomSession[];
    idCards: StudentIdCardRecord[];
    auditLogs: AuditLogEntry[];
    attendance?: AttendanceRecord[];
    subjects?: AcademicSubject[];
  }>;

  subscribeDemoChanges?(onChange: () => void): () => void;

  listClassroomSessions(params?: {
    studentId?: string;
    teacherId?: string;
  }): Promise<WorkspaceActionResult<ClassroomSession[]>>;

  saveClassroomSession?(input: {
    sessionId?: string;
    topic: string;
    subject: string;
    subjectId?: string;
    batchName: string;
    batchId?: string;
    classGrade?: string;
    teacherId: string;
    teacherName?: string;
    date: string;
    startTime: string;
    endTime: string;
    meetingUrl: string;
    meetingProvider?: ClassroomSession["meetingProvider"];
    instructions?: string;
    status?: ClassroomSession["status"];
  }): Promise<WorkspaceActionResult<ClassroomSession>>;

  updateClassroomSessionStatus?(input: {
    sessionId: string;
    status: "scheduled" | "completed" | "cancelled";
  }): Promise<WorkspaceActionResult<ClassroomSession>>;

  listIdCards(params?: {
    studentId?: string;
  }): Promise<WorkspaceActionResult<StudentIdCardRecord[]>>;

  saveIdCards(
    updater: (prev: StudentIdCardRecord[]) => StudentIdCardRecord[]
  ): Promise<WorkspaceActionResult<StudentIdCardRecord[]>>;
}
