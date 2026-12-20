"use client";
import { Clock, BarChart3, FileText, TrendingUp, Award } from "lucide-react";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  UserRole,
  AssessmentRecord,
  AssessmentType,
  AssessmentStatus,
  MockExam,
  MockExamQuestion,
  ExamAttemptResult,
  AcademicCertificateData,
  IssuedCertificateRecord,
  CertificatePolicy,
  StudentProfile,
  TeacherProfile,
  BatchDefinition,
  SubjectEnrollment,
} from "@/types";
import type { AuthUser } from "@/lib/auth/authTypes";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ExamCertificateModal } from "./ExamCertificateModal";
import {
  buildScopedCertAuditList,
  canAccessMockExam,
  canConfigureAssessmentCert,
  canEditAssessmentMarks,
  canIssueCertificate,
  canManageAssessment,
  canManageAssessmentRole,
  canRevokeCertificate,
  canSubmitMockExamAttempt,
  filterAssessmentsForRole,
  filterIssuedCertificatesForRole,
  filterMockExamsForRole,
  isAssessmentVisibleToStudent,
  isEligibleForCertificate,
  isStudentEnrolledForAssessment,
  resolveAuthorizedStudentId,
  scopeAssessmentScoresForRole,
  validateAssessmentMark,
} from "@/lib/assessmentVisibility";
import { useAuth } from "@/lib/auth/AuthContext";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { WorkspaceAcademicSnapshot } from "@/lib/workspace";
import type * as DemoAssessmentBridge from "@/lib/workspace/demoAssessmentBridge";

type AuditParam = Parameters<typeof DemoAssessmentBridge.recordAuditEvent>[0];
type AuditTypedParam = Omit<AuditParam, "actionType">;

function formatServerDate(value: string | null | undefined): string {
  if (!value) return "Draft";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface AssessmentsModuleProps {
  role: UserRole;
  currentTeacherId?: string;
  currentTeacherName?: string;
  currentStudentId?: string;
  currentStudentName?: string;
  studentClassGrade?: string;
  studentBoard?: string;
  guardianName?: string;
  allowedStudentIds?: string[];
}

export function AssessmentsModule({
  role,
  currentTeacherId = "tch-azhar",
  currentTeacherName,
  currentStudentId = "std-101",
  currentStudentName,
  studentClassGrade,
  studentBoard,
  guardianName,
  allowedStudentIds,
}: AssessmentsModuleProps) {
  const { user: authUser, serverAuth } = useAuth();
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;
  const isServerTeacher = isServerMode && role === "teacher";
  const isServerAdminReadOnly = isServerMode && role === "academy-admin";

  const [activeTab, setActiveTab] = useState<"overview" | "tests" | "results" | "certificates">("overview");

  const demoBridgeRef = useRef<typeof DemoAssessmentBridge | null>(null);
  const [assessments, setAssessmentsState] = useState<AssessmentRecord[]>([]);
  const [mockExams, setMockExamsState] = useState<MockExam[]>([]);
  const [examResults, setExamResultsState] = useState<ExamAttemptResult[]>([]);
  const [issuedCertificates, setIssuedCertificatesState] = useState<IssuedCertificateRecord[]>([]);
  const [allowTeacherCertControl, setAllowTeacherCertControlState] = useState<boolean>(true);
  const [students, setStudentsState] = useState<StudentProfile[]>([]);
  const [faculty, setFacultyState] = useState<TeacherProfile[]>([]);
  const [batches, setBatchesState] = useState<BatchDefinition[]>([]);
  const [enrollments, setEnrollmentsState] = useState<SubjectEnrollment[]>([]);
  const [serverBatchIdByAssessmentId, setServerBatchIdByAssessmentId] = useState<Record<string, string>>({});
  const [serverRosterByBatchId, setServerRosterByBatchId] = useState<Record<string, { id: string; name: string; admissionNumber: string }[]>>({});
  const [catalogSubjects, setCatalogSubjects] = useState<string[]>([]);
  const [catalogClasses, setCatalogClasses] = useState<string[]>([]);
  const [demoReady, setDemoReady] = useState<boolean>(isServerMode);
  const [serverLoading, setServerLoading] = useState<boolean>(isServerMode);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverRevision, setServerRevision] = useState<number>(0);
  const [serverSaving, setServerSaving] = useState<boolean>(false);
  const [formBatchId, setFormBatchId] = useState<string>("");
  const [confirmPublishExam, setConfirmPublishExam] = useState<AssessmentRecord | null>(null);

  const assessmentsRef = useRef<AssessmentRecord[]>(assessments);
  const mockExamsRef = useRef<MockExam[]>(mockExams);
  const examResultsRef = useRef<ExamAttemptResult[]>(examResults);
  const issuedCertificatesRef = useRef<IssuedCertificateRecord[]>(issuedCertificates);
  const allowTeacherCertControlRef = useRef<boolean>(allowTeacherCertControl);

  useEffect(() => {
    assessmentsRef.current = assessments;
  }, [assessments]);
  useEffect(() => {
    mockExamsRef.current = mockExams;
  }, [mockExams]);
  useEffect(() => {
    examResultsRef.current = examResults;
  }, [examResults]);
  useEffect(() => {
    issuedCertificatesRef.current = issuedCertificates;
  }, [issuedCertificates]);
  useEffect(() => {
    allowTeacherCertControlRef.current = allowTeacherCertControl;
  }, [allowTeacherCertControl]);

  const setAssessments = useCallback((updater: React.SetStateAction<AssessmentRecord[]>) => {
    const next = typeof updater === "function" ? updater(assessmentsRef.current) : updater;
    assessmentsRef.current = next;
    setAssessmentsState(next);
    if (!isServerMode && demoBridgeRef.current) {
      demoBridgeRef.current.saveDemoAssessmentKey(demoBridgeRef.current.DEMO_ASSESSMENT_KEYS.assessments, next);
    }
  }, [isServerMode]);

  const setMockExams = useCallback((updater: React.SetStateAction<MockExam[]>) => {
    const next = typeof updater === "function" ? updater(mockExamsRef.current) : updater;
    mockExamsRef.current = next;
    setMockExamsState(next);
    if (!isServerMode && demoBridgeRef.current) {
      demoBridgeRef.current.saveDemoAssessmentKey(demoBridgeRef.current.DEMO_ASSESSMENT_KEYS.mockExams, next);
    }
  }, [isServerMode]);

  const setExamResults = useCallback((updater: React.SetStateAction<ExamAttemptResult[]>) => {
    const next = typeof updater === "function" ? updater(examResultsRef.current) : updater;
    examResultsRef.current = next;
    setExamResultsState(next);
    if (!isServerMode && demoBridgeRef.current) {
      demoBridgeRef.current.saveDemoAssessmentKey(demoBridgeRef.current.DEMO_ASSESSMENT_KEYS.examResults, next);
    }
  }, [isServerMode]);

  const setIssuedCertificates = useCallback((updater: React.SetStateAction<IssuedCertificateRecord[]>) => {
    const next = typeof updater === "function" ? updater(issuedCertificatesRef.current) : updater;
    issuedCertificatesRef.current = next;
    setIssuedCertificatesState(next);
    if (!isServerMode && demoBridgeRef.current) {
      demoBridgeRef.current.saveDemoAssessmentKey(demoBridgeRef.current.DEMO_ASSESSMENT_KEYS.issuedCertificates, next);
    }
  }, [isServerMode]);

  const setAllowTeacherCertControl = useCallback((updater: React.SetStateAction<boolean>) => {
    const next = typeof updater === "function" ? updater(allowTeacherCertControlRef.current) : updater;
    allowTeacherCertControlRef.current = next;
    setAllowTeacherCertControlState(next);
    if (!isServerMode && demoBridgeRef.current) {
      demoBridgeRef.current.saveDemoAssessmentKey(demoBridgeRef.current.DEMO_ASSESSMENT_KEYS.allowTeacherCertControl, next);
    }
  }, [isServerMode]);

  const recordCreate = useCallback((params: AuditTypedParam) => {
    if (!isServerMode) demoBridgeRef.current?.recordCreate(params);
  }, [isServerMode]);

  const recordUpdate = useCallback((params: AuditTypedParam) => {
    if (!isServerMode) demoBridgeRef.current?.recordUpdate(params);
  }, [isServerMode]);

  const recordAuditEvent = useCallback((params: AuditParam) => {
    if (!isServerMode) demoBridgeRef.current?.recordAuditEvent(params);
  }, [isServerMode]);

  useEffect(() => {
    if (
      isServerMode ||
      process.env.NODE_ENV === "production" ||
      process.env.NEXT_PUBLIC_AUTH_MODE === "server"
    ) {
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const hydrate = (bridge: typeof DemoAssessmentBridge) => {
      const bundle = bridge.loadDemoAssessmentBundle();
      assessmentsRef.current = bundle.assessments;
      mockExamsRef.current = bundle.mockExams;
      examResultsRef.current = bundle.examResults;
      issuedCertificatesRef.current = bundle.issuedCertificates;
      allowTeacherCertControlRef.current = bundle.allowTeacherCertControl;
      setAssessmentsState(bundle.assessments);
      setMockExamsState(bundle.mockExams);
      setExamResultsState(bundle.examResults);
      setIssuedCertificatesState(bundle.issuedCertificates);
      setAllowTeacherCertControlState(bundle.allowTeacherCertControl);
      setStudentsState(bundle.students);
      setFacultyState(bundle.faculty);
      setBatchesState(bundle.batches);
      setEnrollmentsState(bundle.enrollments);
      setCatalogSubjects(bundle.subjects.map((s) => s.name).filter(Boolean));
      setCatalogClasses(bundle.classes.map((c) => c.name).filter(Boolean));
    };

    void import("@/lib/workspace/demoAssessmentBridge").then((bridge) => {
      if (!active) return;
      demoBridgeRef.current = bridge;
      hydrate(bridge);
      setDemoReady(true);
      unsubscribe = bridge.subscribeDemoAssessmentKeys(() => {
        if (active) hydrate(bridge);
      });
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [isServerMode]);

  const applyServerSnapshot = useCallback((snap: WorkspaceAcademicSnapshot) => {
    const batchMap = new Map(snap.batches.map((b) => [b.id, b]));
    const rosterByBatch: Record<string, { id: string; name: string; admissionNumber: string }[]> = {};
    const studentMap = new Map<string, StudentProfile>();
    const enrollmentList: SubjectEnrollment[] = [];
    const facultyMap = new Map<string, TeacherProfile>();

    const mappedBatches: BatchDefinition[] = snap.batches.map((b) => {
      if (b.teacherId && !facultyMap.has(b.teacherId)) {
        facultyMap.set(b.teacherId, {
          id: b.teacherId,
          name: b.teacherName || "Faculty",
          assignedSubjects: b.subjectName ? [b.subjectName] : [],
          batches: [b.name],
          email: "",
          status: "active",
        });
      }
      return {
        id: b.id,
        name: b.name,
        subject: b.subjectName || "General",
        classGrade: b.className || "All Classes",
        board: b.boardName || undefined,
        teacherId: b.teacherId || "",
        teacherName: b.teacherName || "Faculty",
        capacity: 0,
        enrolledCount: 0,
        schedule: "",
        monthlyFee: 0,
        status: b.status === "upcoming" ? "upcoming" : "active",
      };
    });

    if (role === "teacher" && currentTeacherId && !facultyMap.has(currentTeacherId)) {
      facultyMap.set(currentTeacherId, {
        id: currentTeacherId,
        name: currentTeacherName || "Teacher",
        assignedSubjects: [],
        batches: [],
        email: "",
        status: "active",
      });
    }

    const rawRosters = snap.batchRosters && snap.batchRosters.length > 0
      ? snap.batchRosters
      : snap.selectedBatch
        ? snap.roster.map((r) => ({ ...r, batchId: snap.selectedBatch as string }))
        : [];

    for (const row of rawRosters) {
      if (!rosterByBatch[row.batchId]) rosterByBatch[row.batchId] = [];
      rosterByBatch[row.batchId].push({
        id: row.id,
        name: row.name,
        admissionNumber: row.admissionNumber,
      });
      const batch = batchMap.get(row.batchId);
      if (!studentMap.has(row.id)) {
        const boardRaw = batch?.boardName || "ICSE";
        const normalizedBoard: "ICSE" | "CBSE" | "West Bengal Board" =
          boardRaw === "CBSE" || boardRaw === "West Bengal Board" ? boardRaw : "ICSE";
        studentMap.set(row.id, {
          id: row.id,
          name: row.name,
          classGrade: batch?.className || "General",
          board: normalizedBoard,
          guardianName: "-",
          guardianPhone: "",
          joiningDate: "",
          studentStatus: "active",
        });
      }
      enrollmentList.push({
        id: `${row.batchId}:${row.id}`,
        studentId: row.id,
        studentName: row.name,
        classGrade: batch?.className || "General",
        subjectId: batch?.subjectId || undefined,
        subjectName: batch?.subjectName || "General",
        teacherId: batch?.teacherId || "",
        teacherName: batch?.teacherName || "Faculty",
        batchName: batch?.name || row.batchId,
        batchId: row.batchId,
        enrollmentDate: "",
        monthlyFeeAmount: 0,
        status: "active",
      });
    }

    if ((role === "student" || role === "parent") && currentStudentId) {
      const boardRaw = studentBoard || snap.batches[0]?.boardName || "ICSE";
      const normalizedBoard: "ICSE" | "CBSE" | "West Bengal Board" =
        boardRaw === "CBSE" || boardRaw === "West Bengal Board" ? boardRaw : "ICSE";
      if (!studentMap.has(currentStudentId)) {
        studentMap.set(currentStudentId, {
          id: currentStudentId,
          name: currentStudentName || "Student",
          classGrade: studentClassGrade || snap.batches[0]?.className || "General",
          board: normalizedBoard,
          guardianName: guardianName || "-",
          guardianPhone: "",
          joiningDate: "",
          studentStatus: "active",
        });
      }
      for (const b of snap.batches) {
        enrollmentList.push({
          id: `${b.id}:${currentStudentId}`,
          studentId: currentStudentId,
          studentName: currentStudentName || "Student",
          classGrade: b.className || "General",
          subjectId: b.subjectId || undefined,
          subjectName: b.subjectName || "General",
          teacherId: b.teacherId || "",
          teacherName: b.teacherName || "Faculty",
          batchName: b.name,
          batchId: b.id,
          enrollmentDate: "",
          monthlyFeeAmount: 0,
          status: "active",
        });
      }
    }

    const batchIdByAssessment: Record<string, string> = {};
    const marksByAssessment = new Map<string, typeof snap.marks>();
    for (const m of snap.marks) {
      const list = marksByAssessment.get(m.assessmentId) ?? [];
      list.push(m);
      marksByAssessment.set(m.assessmentId, list);
    }

    const mappedAssessments: AssessmentRecord[] = snap.assessments.map((a) => {
      batchIdByAssessment[a.id] = a.batchId;
      const b = batchMap.get(a.batchId);
      const aMarks = marksByAssessment.get(a.id) ?? [];
      return {
        id: a.id,
        title: a.title,
        subject: b?.subjectName || "General",
        batch: b?.name || a.batchId,
        classGrade: b?.className || "General",
        date: formatServerDate(a.publishedAt),
        totalMarks: a.maxMarks,
        teacherId: b?.teacherId || "",
        type: "regular-class-test",
        status: a.status === "published" ? "published" : "draft",
        certificatePolicy: { enabled: false, minPercentage: 75, certificateType: "merit" },
        studentScores: aMarks.map((m) => ({
          studentId: m.studentId,
          studentName: studentMap.get(m.studentId)?.name || "Student",
          marksObtained: m.marks,
          status: "evaluated",
        })),
      };
    });

    setServerBatchIdByAssessmentId(batchIdByAssessment);
    setServerRosterByBatchId(rosterByBatch);
    setBatchesState(mappedBatches);
    setCatalogSubjects(
      Array.from(
        new Set(
          [
            ...(snap.catalog?.subjects.map((s) => s.name) ?? []),
            ...snap.batches.map((b) => b.subjectName),
          ].filter((v): v is string => Boolean(v && v.trim()))
        )
      )
    );
    setCatalogClasses(
      Array.from(
        new Set(
          [
            ...(snap.catalog?.classes.map((c) => c.name) ?? []),
            ...snap.batches.map((b) => b.className),
          ].filter((v): v is string => Boolean(v && v.trim()))
        )
      )
    );
    setStudentsState(Array.from(studentMap.values()));
    setFacultyState(Array.from(facultyMap.values()));
    setEnrollmentsState(enrollmentList);
    setAssessmentsState(mappedAssessments);
    assessmentsRef.current = mappedAssessments;
    setMockExamsState([]);
    setExamResultsState([]);
    setIssuedCertificatesState([]);
  }, [role, currentTeacherId, currentTeacherName, currentStudentId, currentStudentName, studentClassGrade, studentBoard, guardianName]);

  useEffect(() => {
    if (!isServerMode) return;
    const controller = new AbortController();
    let active = true;

    void Promise.resolve().then(() => {
      if (!active || controller.signal.aborted) return;
      if ((role === "student" || role === "parent") && !currentStudentId) {
        setServerLoading(false);
        setServerError(null);
        setAssessmentsState([]);
        return;
      }
      setServerLoading(true);
      setServerError(null);
      void workspace.readAcademic({
        studentId: role === "parent" ? currentStudentId : undefined,
        signal: controller.signal,
      }).then((res) => {
        if (!active || controller.signal.aborted) return;
        if (!res.ok) {
          setServerError(res.error || "Unable to load assessment records.");
          setServerLoading(false);
          return;
        }
        applyServerSnapshot(res.data);
        setServerLoading(false);
      }).catch(() => {
        if (!active || controller.signal.aborted) return;
        setServerError("Unable to load assessment records.");
        setServerLoading(false);
      });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isServerMode, role, currentStudentId, workspace, serverRevision, applyServerSnapshot]);

  
  const [filterSubject, setFilterSubject] = useState<string>("all");
  const [filterBatch, setFilterBatch] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  
  const [inspectedStudentId, setInspectedStudentId] = useState<string>(currentStudentId);

  
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  }, []);

  
  const [activeCertificate, setActiveCertificate] = useState<AcademicCertificateData | null>(null);
  const [activeCertIsIssued, setActiveCertIsIssued] = useState<boolean>(false);

  
  const currentTeacher = useMemo(() => {
    if (role !== "teacher") return null;
    return faculty.find((t) => t.id === currentTeacherId) || null;
  }, [faculty, role, currentTeacherId]);

  
  const teacherEnrollments = useMemo(() => {
    if (role === "teacher") {
      return enrollments.filter((e) => e.teacherId === currentTeacherId);
    }
    return enrollments;
  }, [enrollments, role, currentTeacherId]);

  const teacherStudents = useMemo(() => {
    if (role === "teacher") {
      const studentIds = new Set(teacherEnrollments.map((e) => e.studentId));
      return students.filter((s) => studentIds.has(s.id));
    }
    return students;
  }, [students, role, teacherEnrollments]);

  const teacherBatches = useMemo(() => {
    if (role === "teacher") {
      return batches.filter((b) => b.teacherId === currentTeacherId);
    }
    return batches;
  }, [batches, role, currentTeacherId]);

  const workspaceSubjectOptions = useMemo(() => {
    const combined = Array.from(
      new Set(
        [
          ...catalogSubjects,
          ...batches.map((b) => b.subject),
          ...assessments.map((a) => a.subject),
        ].filter((v): v is string => Boolean(v && v.trim() && v !== "General"))
      )
    );
    return combined;
  }, [catalogSubjects, batches, assessments]);

  const workspaceClassOptions = useMemo(() => {
    const combined = Array.from(
      new Set(
        [
          ...catalogClasses,
          ...batches.map((b) => b.classGrade),
        ].filter((v): v is string => Boolean(v && v.trim() && v !== "All Classes" && v !== "General"))
      )
    );
    return combined;
  }, [catalogClasses, batches]);

  const activeServerTeacherBatches = useMemo(
    () => teacherBatches.filter((b) => b.status === "active"),
    [teacherBatches]
  );

  const effectiveFormBatchId = useMemo(
    () =>
      formBatchId && activeServerTeacherBatches.some((b) => b.id === formBatchId)
        ? formBatchId
        : activeServerTeacherBatches[0]?.id ?? "",
    [activeServerTeacherBatches, formBatchId]
  );

  const effectiveAuthUser = useMemo<AuthUser | null>(() => {
    if (!isServerMode) return authUser;
    if (serverAuth.status !== "authenticated") return null;
    const identity = serverAuth.user;
    return {
      id: identity.id,
      name: identity.name,
      identifier: identity.identifier,
      role: identity.role,
      createdAt: "",
      profileId: identity.profile?.id,
      linkedStudentId: identity.role === "student" ? identity.profile?.id : undefined,
      linkedStudentIds: identity.role === "parent" ? identity.children.map((c) => c.id) : undefined,
    };
  }, [isServerMode, authUser, serverAuth]);

  const targetStudentId = useMemo(() => {
    if (role === "student" || role === "parent") {
      return resolveAuthorizedStudentId(role, currentStudentId, effectiveAuthUser, allowedStudentIds);
    }
    if (role === "teacher") {
      return teacherStudents.some((s) => s.id === inspectedStudentId)
        ? inspectedStudentId
        : teacherStudents[0]?.id || null;
    }
    if (role === "academy-admin") {
      return students.some((s) => s.id === inspectedStudentId)
        ? inspectedStudentId
        : students[0]?.id || null;
    }
    return inspectedStudentId || null;
  }, [role, currentStudentId, effectiveAuthUser, allowedStudentIds, teacherStudents, students, inspectedStudentId]);

  const targetStudent = useMemo(() => {
    if (!targetStudentId) return null;
    return students.find((s) => s.id === targetStudentId) || null;
  }, [students, targetStudentId]);

  const scopeParams = useMemo(
    () => ({
      role,
      teacherId: currentTeacherId,
      targetStudent,
      enrollments,
      batches,
      allowEnrolledBatchClass: isServerMode,
    }),
    [role, currentTeacherId, targetStudent, enrollments, batches, isServerMode]
  );

  
  const canTeacherConfigureCert = useMemo(
    () => canConfigureAssessmentCert(role, allowTeacherCertControl),
    [role, allowTeacherCertControl]
  );

  
  
  
  const [examViewState, setExamViewState] = useState<"list" | "instructions" | "taking" | "result">("list");
  const [selectedExam, setSelectedExam] = useState<MockExam | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, number | null>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<string, boolean>>({});
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [activeResult, setActiveResult] = useState<ExamAttemptResult | null>(null);

  const [isConfirmStartOpen, setIsConfirmStartOpen] = useState<boolean>(false);
  const [isConfirmSubmitOpen, setIsConfirmSubmitOpen] = useState<boolean>(false);
  const isSubmittedRef = useRef<boolean>(false);
  const examStartTimeRef = useRef<number>(0);

  
  const [isAuthorModalOpen, setIsAuthorModalOpen] = useState<boolean>(false);
  const [authoringExamId, setAuthoringExamId] = useState<string | null>(null);
  const [authorTitle, setAuthorTitle] = useState<string>("");
  const [authorSubject, setAuthorSubject] = useState<string>("Mathematics");
  const [authorClassGrade, setAuthorClassGrade] = useState<string>("Class X");
  const [authorBatchName, setAuthorBatchName] = useState<string>("Batch Alpha (Class IX-X)");
  const [authorDuration, setAuthorDuration] = useState<number>(20);
  const [authorPassingMarks, setAuthorPassingMarks] = useState<string>("8");
  const [authorQuestions, setAuthorQuestions] = useState<MockExamQuestion[]>([]);
  const [authorError, setAuthorError] = useState<string | null>(null);

  
  
  
  const [isAssessmentModalOpen, setIsAssessmentModalOpen] = useState<boolean>(false);
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState<string>("");
  const [formSubject, setFormSubject] = useState<string>("Mathematics");
  const [formBatch, setFormBatch] = useState<string>("Batch Alpha (Class IX-X)");
  const [formClassGrade, setFormClassGrade] = useState<string>("Class X");
  const [formDate, setFormDate] = useState<string>("2026-10-25");
  const [formTotalMarks, setFormTotalMarks] = useState<number>(50);
  const [formTeacherId, setFormTeacherId] = useState<string>(currentTeacherId);
  const [formType, setFormType] = useState<AssessmentType>("regular-class-test");
  const [formStatus, setFormStatus] = useState<AssessmentStatus>("draft");
  
  const [formCertEnabled, setFormCertEnabled] = useState<boolean>(false);
  const [formCertMinPercentage, setFormCertMinPercentage] = useState<number>(75);
  const [formCertTitle, setFormCertTitle] = useState<string>("");
  const [formCertType, setFormCertType] = useState<"merit" | "mock-completion">("merit");
  const [formError, setFormError] = useState<string | null>(null);

  
  
  
  const [isRecordModalOpen, setIsRecordModalOpen] = useState<boolean>(false);
  const [recordExamId, setRecordExamId] = useState<string>(assessments[0]?.id || "");
  const [recordStudentId, setRecordStudentId] = useState<string>(() => teacherStudents[0]?.id || students[0]?.id || "");
  const [recordMarksInput, setRecordMarksInput] = useState<string>("45");
  const [recordFeedbackInput, setRecordFeedbackInput] = useState<string>("");
  const [recordStatusInput, setRecordStatusInput] = useState<"evaluated" | "absent" | "pending">("evaluated");
  const [recordError, setRecordError] = useState<string | null>(null);

  const serverDraftAssessments = useMemo(
    () =>
      assessments.filter(
        (ex) => ex.status === "draft" && (role !== "teacher" || ex.teacherId === currentTeacherId)
      ),
    [assessments, role, currentTeacherId]
  );

  const effectiveRecordExamId = useMemo(() => {
    if (!isServerMode) return recordExamId;
    return recordExamId && serverDraftAssessments.some((ex) => ex.id === recordExamId)
      ? recordExamId
      : serverDraftAssessments[0]?.id ?? "";
  }, [isServerMode, recordExamId, serverDraftAssessments]);

  const effectiveRecordRoster = useMemo(() => {
    const bId = serverBatchIdByAssessmentId[effectiveRecordExamId];
    return bId ? (serverRosterByBatchId[bId] ?? []) : [];
  }, [effectiveRecordExamId, serverBatchIdByAssessmentId, serverRosterByBatchId]);

  const effectiveRecordStudentId = useMemo(() => {
    if (!isServerMode) return recordStudentId;
    return recordStudentId && effectiveRecordRoster.some((s) => s.id === recordStudentId)
      ? recordStudentId
      : effectiveRecordRoster[0]?.id ?? "";
  }, [isServerMode, recordStudentId, effectiveRecordRoster]);

  
  
  
  const [isConfirmIssueOpen, setIsConfirmIssueOpen] = useState<boolean>(false);
  const [pendingIssueCandidate, setPendingIssueCandidate] = useState<{
    assessment: AssessmentRecord;
    student: { id: string; name: string; classGrade: string; board: string };
    marksObtained: number;
    totalMarks: number;
    percentage: number;
  } | null>(null);

  
  const [isConfirmRevokeOpen, setIsConfirmRevokeOpen] = useState<boolean>(false);
  const [pendingRevokeCert, setPendingRevokeCert] = useState<IssuedCertificateRecord | null>(null);
  const [revokeReasonInput, setRevokeReasonInput] = useState<string>("Score recalculated / Administrative review");

  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsAssessmentModalOpen(false);
        setIsRecordModalOpen(false);
        setIsAuthorModalOpen(false);
        setIsConfirmIssueOpen(false);
        setIsConfirmRevokeOpen(false);
        setIsConfirmStartOpen(false);
        setIsConfirmSubmitOpen(false);
        setConfirmPublishExam(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  
  
  
  const roleAssessments = useMemo(
    () => filterAssessmentsForRole(assessments, scopeParams),
    [assessments, scopeParams]
  );

  const visibleIssuedCertificates = useMemo(
    () => filterIssuedCertificatesForRole(issuedCertificates, assessments, scopeParams),
    [issuedCertificates, assessments, scopeParams]
  );

  const visibleMockExams = useMemo(
    () => filterMockExamsForRole(mockExams, scopeParams),
    [mockExams, scopeParams]
  );

  const visibleAssessments = useMemo(() => {
    return roleAssessments.filter((exam) => {
      if (filterSubject !== "all" && exam.subject !== filterSubject) return false;

      if (filterBatch !== "all" && exam.batch !== filterBatch) return false;

      if (filterType !== "all" && (exam.type || "regular-class-test") !== filterType) return false;

      if (filterStatus !== "all" && (exam.status || "published") !== filterStatus) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = exam.title.toLowerCase().includes(q);
        const matchesSubj = exam.subject.toLowerCase().includes(q);
        const matchesBatch = exam.batch.toLowerCase().includes(q);
        if (!matchesTitle && !matchesSubj && !matchesBatch) return false;
      }

      return true;
    });
  }, [roleAssessments, filterSubject, filterBatch, filterType, filterStatus, searchQuery]);

  
  
  
  const overviewMetrics = useMemo(() => {
    const totalAssessments = visibleAssessments.length;

    
    const todayStr = new Date().toISOString().split("T")[0];
    const upcomingCount = visibleAssessments.filter(
      (a) => a.status === "scheduled" || (a.date >= todayStr && a.status === "draft")
    ).length;

    
    const pendingPublicationCount = visibleAssessments.filter(
      (a) => a.status === "draft" || a.status === "completed"
    ).length;

    const activeIssuedCount = visibleIssuedCertificates.filter(
      (c) => c.status === "issued"
    ).length;

    return {
      totalAssessments,
      upcomingCount,
      pendingPublicationCount,
      activeIssuedCount,
    };
  }, [visibleAssessments, visibleIssuedCertificates]);

  
  
  
  const studentResultsLedger = useMemo(() => {
    if (!targetStudent) return [];

    const records: Array<{
      id: string;
      assessmentId: string;
      title: string;
      subject: string;
      type: AssessmentType;
      date: string;
      marksObtained: number;
      totalMarks: number;
      percentage: number;
      status: "Distinction" | "First Class" | "Passed" | "Needs Improvement";
      feedback?: string;
      facultyName: string;
      teacherId: string;
      isPublished: boolean;
      certPolicyEnabled: boolean;
      certThreshold: number;
      isEligibleForCert: boolean;
      issuedCertificate?: IssuedCertificateRecord;
    }> = [];

    roleAssessments.forEach((exam) => {
      if (filterSubject !== "all" && exam.subject !== filterSubject) return;

      const scopedScores = scopeAssessmentScoresForRole(exam, scopeParams);
      const scoreEntry = scopedScores.find((sc) => sc.studentId === targetStudent.id);
      if (scoreEntry && scoreEntry.status === "evaluated") {
        const pct = exam.totalMarks > 0 ? Math.round((scoreEntry.marksObtained / exam.totalMarks) * 100) : 0;
        const certPolicy = exam.certificatePolicy || { enabled: false, minPercentage: 75 };
        const isEligible = isEligibleForCertificate(exam, scoreEntry.marksObtained);

        const issuedCert = visibleIssuedCertificates.find(
          (c) => c.assessmentId === exam.id && c.studentId === targetStudent.id && c.status === "issued"
        );

        let standing: "Distinction" | "First Class" | "Passed" | "Needs Improvement" = "Passed";
        if (pct >= 85) standing = "Distinction";
        else if (pct >= 70) standing = "First Class";
        else if (pct < 40) standing = "Needs Improvement";

        const teacher = faculty.find((t) => t.id === exam.teacherId);

        records.push({
          id: `res-${exam.id}`,
          assessmentId: exam.id,
          title: exam.title,
          subject: exam.subject,
          type: exam.type || "regular-class-test",
          date: exam.date,
          marksObtained: scoreEntry.marksObtained,
          totalMarks: exam.totalMarks,
          percentage: pct,
          status: standing,
          feedback: scoreEntry.feedback,
          facultyName: teacher ? teacher.name : "Lead Faculty",
          teacherId: exam.teacherId,
          isPublished: exam.status === "published",
          certPolicyEnabled: Boolean(certPolicy.enabled),
          certThreshold: certPolicy.minPercentage,
          isEligibleForCert: isEligible,
          issuedCertificate: issuedCert,
        });
      }
    });

    return records;
  }, [roleAssessments, scopeParams, filterSubject, targetStudent, visibleIssuedCertificates, faculty]);

  
  const resultsSummary = useMemo(() => {
    const totalCount = studentResultsLedger.length;
    if (totalCount === 0) {
      return {
        totalEvaluated: 0,
        totalMarksObtained: 0,
        totalMarksMax: 0,
        cumulativePercentage: 0,
        subjectStats: {} as Record<string, { obtained: number; max: number; pct: number; count: number }>,
      };
    }

    const totalMarksObtained = studentResultsLedger.reduce((acc, r) => acc + r.marksObtained, 0);
    const totalMarksMax = studentResultsLedger.reduce((acc, r) => acc + r.totalMarks, 0);
    const cumulativePercentage = totalMarksMax > 0 ? Math.round((totalMarksObtained / totalMarksMax) * 100) : 0;

    const subjectStats: Record<string, { obtained: number; max: number; pct: number; count: number }> = {};
    studentResultsLedger.forEach((r) => {
      if (!subjectStats[r.subject]) {
        subjectStats[r.subject] = { obtained: 0, max: 0, pct: 0, count: 0 };
      }
      subjectStats[r.subject].obtained += r.marksObtained;
      subjectStats[r.subject].max += r.totalMarks;
      subjectStats[r.subject].count += 1;
    });

    Object.keys(subjectStats).forEach((subj) => {
      const s = subjectStats[subj];
      s.pct = s.max > 0 ? Math.round((s.obtained / s.max) * 100) : 0;
    });

    return {
      totalEvaluated: totalCount,
      totalMarksObtained,
      totalMarksMax,
      cumulativePercentage,
      subjectStats,
    };
  }, [studentResultsLedger]);

  
  
  
  const certificateAssessments = useMemo(() => {
    return roleAssessments.filter((exam) => Boolean(exam.certificatePolicy?.enabled));
  }, [roleAssessments]);

  const [selectedCertAssessmentId, setSelectedCertAssessmentId] = useState<string>(
    certificateAssessments[0]?.id || ""
  );

  const activeCertAssessment = useMemo(() => {
    return (
      certificateAssessments.find((a) => a.id === selectedCertAssessmentId) ||
      certificateAssessments[0] ||
      null
    );
  }, [selectedCertAssessmentId, certificateAssessments]);

  const certAuditList = useMemo(
    () =>
      buildScopedCertAuditList(
        activeCertAssessment,
        visibleIssuedCertificates,
        students,
        scopeParams
      ),
    [activeCertAssessment, visibleIssuedCertificates, students, scopeParams]
  );

  
  
  
  const handleOpenIssueConfirm = (candidate: {
    student: { id: string; name: string; classGrade: string; board: string };
    marksObtained: number;
    totalMarks: number;
    percentage: number;
  }) => {
    if (!activeCertAssessment) return;
    if (!canIssueCertificate(role, activeCertAssessment, currentTeacherId, allowTeacherCertControl)) {
      showToast("Permission denied: You are not authorized to issue certificates for this assessment.");
      return;
    }
    setPendingIssueCandidate({
      assessment: activeCertAssessment,
      ...candidate,
    });
    setIsConfirmIssueOpen(true);
  };

  const handleConfirmIssueCertificate = () => {
    if (!pendingIssueCandidate) return;
    const { assessment, student } = pendingIssueCandidate;
    const liveAssessment = assessments.find((a) => a.id === assessment.id);
    if (!liveAssessment) {
      showToast("Assessment not found.");
      setIsConfirmIssueOpen(false);
      setPendingIssueCandidate(null);
      return;
    }
    if (!canIssueCertificate(role, liveAssessment, currentTeacherId, allowTeacherCertControl)) {
      showToast("Permission denied: You are not authorized to issue certificates for this assessment.");
      setIsConfirmIssueOpen(false);
      setPendingIssueCandidate(null);
      return;
    }
    const liveScore = liveAssessment.studentScores.find((sc) => sc.studentId === student.id);
    if (
      !liveScore ||
      liveScore.status !== "evaluated" ||
      !isEligibleForCertificate(liveAssessment, liveScore.marksObtained)
    ) {
      showToast("Student is not eligible for a certificate on this assessment.");
      setIsConfirmIssueOpen(false);
      setPendingIssueCandidate(null);
      return;
    }
    const liveTotalMarks = liveAssessment.totalMarks;
    const liveMarksObtained = liveScore.marksObtained;
    const livePercentage =
      liveTotalMarks > 0 ? Math.round((liveMarksObtained / liveTotalMarks) * 100) : 0;

    
    const alreadyIssued = issuedCertificates.some(
      (c) => c.assessmentId === liveAssessment.id && c.studentId === student.id && c.status === "issued"
    );
    if (alreadyIssued) {
      showToast(`A certificate has already been issued to ${student.name} for this assessment.`);
      setIsConfirmIssueOpen(false);
      setPendingIssueCandidate(null);
      return;
    }

    const certPolicy = liveAssessment.certificatePolicy;
    const certNum = `AA-2026-${liveAssessment.subject.slice(0, 3).toUpperCase()}-${student.id.replace("std-", "")}-${Date.now().toString().slice(-4)}`;
    const teacher = faculty.find((t) => t.id === liveAssessment.teacherId) || currentTeacher;
    const actorDisplayName =
      role === "academy-admin" ? "Academy Administrator" : currentTeacher?.name || "Authorized Faculty";

    const newCert: IssuedCertificateRecord = {
      id: `cert-${liveAssessment.id}-${student.id}-${Date.now()}`,
      certificateNumber: certNum,
      certificateType: certPolicy?.certificateType || "merit",
      title: certPolicy?.certificateTitle || "Certificate of Academic Distinction",
      studentId: student.id,
      studentName: student.name,
      classGrade: student.classGrade,
      board: student.board,
      subject: liveAssessment.subject,
      assessmentId: liveAssessment.id,
      assessmentName: liveAssessment.title,
      assessmentDate: liveAssessment.date,
      scoreObtained: liveMarksObtained,
      totalMarks: liveTotalMarks,
      percentage: livePercentage,
      criteriaMet: `Scored ${livePercentage}% (Configured Policy Requirement: >= ${certPolicy?.minPercentage || 75}%)`,
      issuedDate: new Date().toISOString().split("T")[0],
      issuedBy: role === "academy-admin" ? "Directorate of Examinations" : actorDisplayName,
      issuedByRole: role,
      facultyName: teacher?.name || actorDisplayName,
      status: "issued",
    };

    setIssuedCertificates((prev) => [newCert, ...prev]);

    recordCreate({
      action: "Issue Examination Certificate",
      type: "enrollment",
      target: `${student.name} · ${certNum}`,
      details: `Issued academic certificate #${certNum} to ${student.name} for ${liveAssessment.title} (Score: ${livePercentage}%). Issued by: ${newCert.issuedBy}.`,
      performedBy: actorDisplayName,
      actorRole: role,
      entityType: "certificate",
      entityId: newCert.id,
      outcome: "SUCCESS",
      changedFields: ["status", "certificateNumber", "percentage"],
      sourcePortal: role,
    });

    setIsConfirmIssueOpen(false);
    setPendingIssueCandidate(null);
    showToast(`Issued Certificate ${certNum} to ${student.name}!`);
  };

  const handleOpenRevokeConfirm = (cert: IssuedCertificateRecord) => {
    const liveExam = assessments.find((a) => a.id === cert.assessmentId);
    if (!canRevokeCertificate(role, liveExam, currentTeacherId, allowTeacherCertControl)) {
      showToast("Permission denied: You are not authorized to revoke this certificate.");
      return;
    }
    setPendingRevokeCert(cert);
    setRevokeReasonInput("Administrative score adjustment / Faculty review");
    setIsConfirmRevokeOpen(true);
  };

  const handleConfirmRevoke = () => {
    if (!pendingRevokeCert) return;
    const liveCert = issuedCertificates.find((c) => c.id === pendingRevokeCert.id);
    if (!liveCert || liveCert.status !== "issued") {
      setIsConfirmRevokeOpen(false);
      setPendingRevokeCert(null);
      return;
    }
    const liveExam = assessments.find((a) => a.id === liveCert.assessmentId);
    if (!canRevokeCertificate(role, liveExam, currentTeacherId, allowTeacherCertControl)) {
      showToast("Permission denied: You are not authorized to revoke this certificate.");
      setIsConfirmRevokeOpen(false);
      setPendingRevokeCert(null);
      return;
    }
    const actorDisplayName =
      role === "academy-admin" ? "Academy Administrator" : currentTeacher?.name || "Authorized Faculty";
    setIssuedCertificates((prev) =>
      prev.map((c) =>
        c.id === liveCert.id
          ? {
              ...c,
              status: "revoked",
              revokedDate: new Date().toISOString().split("T")[0],
              revokedBy: actorDisplayName,
              revocationReason: revokeReasonInput.trim() || "Policy correction",
            }
          : c
      )
    );

    recordAuditEvent({
      action: "Revoke Examination Certificate",
      actionType: "CANCEL",
      type: "enrollment",
      target: `${liveCert.studentName} · ${liveCert.certificateNumber}`,
      details: `Revoked certificate #${liveCert.certificateNumber} for ${liveCert.studentName}. Reason: ${revokeReasonInput.trim() || "Policy correction"}.`,
      performedBy: actorDisplayName,
      actorRole: role,
      entityType: "certificate",
      entityId: liveCert.id,
      outcome: "SUCCESS",
      changedFields: ["status", "revocationReason"],
      diff: [{ fieldName: "status", before: "issued", after: "revoked" }],
      sourcePortal: role,
    });

    setIsConfirmRevokeOpen(false);
    showToast(`Revoked certificate ${liveCert.certificateNumber}. Status updated to Revoked.`);
    setPendingRevokeCert(null);
  };

  const handlePreviewCertificateModal = (cert: IssuedCertificateRecord | AcademicCertificateData, isIssued = true) => {
    const certAssessmentId = "assessmentId" in cert ? cert.assessmentId : undefined;
    const exam = certAssessmentId
      ? assessments.find((a) => a.id === certAssessmentId)
      : assessments.find((a) => a.title === cert.assessmentName && a.subject === cert.subject);
    if (role === "student" || role === "parent") {
      if (!targetStudent || cert.studentId !== targetStudent.id) return;
      if (!exam || !isAssessmentVisibleToStudent(exam, targetStudent, enrollments, batches)) return;
    } else if (role === "teacher") {
      if (!exam || exam.teacherId !== currentTeacherId) return;
    }
    setActiveCertificate(cert);
    setActiveCertIsIssued(isIssued);
  };

  
  
  
  const handleTogglePublishStatus = (exam: AssessmentRecord, newStatus: AssessmentStatus) => {
    const liveExam = assessments.find((a) => a.id === exam.id);
    if (isServerMode) {
      if (!isServerTeacher || !liveExam || liveExam.status !== "draft" || newStatus !== "published") {
        showToast("Only the assigned teacher can publish a draft assessment in Server Mode.");
        return;
      }
      setConfirmPublishExam(liveExam);
      return;
    }
    if (!liveExam || !canManageAssessment(role, liveExam, currentTeacherId)) {
      showToast("Permission denied: You are not authorized to change this assessment status.");
      return;
    }
    if (
      newStatus !== "draft" &&
      newStatus !== "scheduled" &&
      newStatus !== "completed" &&
      newStatus !== "published"
    ) {
      return;
    }
    setAssessments((prev) =>
      prev.map((a) => (a.id === liveExam.id ? { ...a, status: newStatus } : a))
    );
    recordUpdate({
      action: newStatus === "published" ? "Publish Assessment" : "Unpublish Assessment",
      type: "enrollment",
      target: `${liveExam.title} · ${liveExam.subject}`,
      details: `${newStatus === "published" ? "Published" : "Unpublished"} assessment "${liveExam.title}" (${liveExam.subject}). Status changed to ${newStatus}.`,
      performedBy: role === "academy-admin" ? "Academy Administrator" : (currentTeacher?.name || "Teacher"),
      actorRole: role,
      entityType: "assessment",
      entityId: liveExam.id,
      outcome: "SUCCESS",
      changedFields: ["status"],
      diff: [{ fieldName: "status", before: liveExam.status || "draft", after: newStatus }],
      sourcePortal: role,
    });
    showToast(
      newStatus === "published"
        ? `Published assessment "${liveExam.title}". Now visible to enrolled students.`
        : `Unpublished assessment "${liveExam.title}". Reverted to draft.`
    );
  };

  
  
  
  const handleConfirmServerPublish = async () => {
    if (!confirmPublishExam || !isServerTeacher || serverSaving) return;
    setServerSaving(true);
    try {
      const res = await workspace.publishAssessment({ id: confirmPublishExam.id, confirm: true });
      if (!res.ok) {
        showToast(res.error || "Unable to publish assessment. Ensure all enrolled students have saved marks.");
        return;
      }
      setConfirmPublishExam(null);
      setServerRevision((r) => r + 1);
      showToast(`Published assessment "${confirmPublishExam.title}".`);
    } catch {
      showToast("Unable to publish assessment right now.");
    } finally {
      setServerSaving(false);
    }
  };

  const handleOpenCreateAssessmentModal = (examToEdit?: AssessmentRecord) => {
    if (isServerMode && (!isServerTeacher || examToEdit)) {
      showToast(
        examToEdit
          ? "Server assessment settings cannot be edited after creation. Use Enter Marks to score drafts."
          : "Only teachers can create assessments in Server Mode."
      );
      return;
    }
    if (!canManageAssessmentRole(role)) {
      showToast("Permission denied: Students and parents cannot manage assessments.");
      return;
    }
    if (examToEdit) {
      if (!canManageAssessment(role, examToEdit, currentTeacherId)) {
        showToast("Permission denied: You can only edit assessments assigned to you.");
        return;
      }
      setEditingAssessmentId(examToEdit.id);
      setFormTitle(examToEdit.title);
      setFormSubject(examToEdit.subject);
      setFormBatch(examToEdit.batch);
      setFormClassGrade(examToEdit.classGrade);
      setFormDate(examToEdit.date);
      setFormTotalMarks(examToEdit.totalMarks);
      setFormTeacherId(examToEdit.teacherId);
      setFormType(examToEdit.type || "regular-class-test");
      setFormStatus(examToEdit.status || "draft");
      const policy = examToEdit.certificatePolicy;
      setFormCertEnabled(Boolean(policy?.enabled));
      setFormCertMinPercentage(policy?.minPercentage ?? 75);
      setFormCertTitle(policy?.certificateTitle || "");
      setFormCertType(policy?.certificateType || "merit");
    } else {
      setEditingAssessmentId(null);
      setFormTitle("");
      setFormSubject(currentTeacher?.assignedSubjects[0] || "Mathematics");
      setFormBatch(teacherBatches[0]?.name || currentTeacher?.batches[0] || "Batch Alpha (Class IX-X)");
      setFormBatchId(activeServerTeacherBatches[0]?.id || teacherBatches[0]?.id || batches[0]?.id || "");
      setFormClassGrade(teacherBatches[0]?.classGrade || "Class X");
      setFormDate(new Date().toISOString().split("T")[0]);
      setFormTotalMarks(50);
      setFormTeacherId(role === "teacher" ? currentTeacherId : faculty[0]?.id || "tch-azhar");
      setFormType("regular-class-test");
      setFormStatus("draft");
      
      setFormCertEnabled(false);
      setFormCertMinPercentage(75);
      setFormCertTitle("Certificate of Academic Distinction");
      setFormCertType("merit");
    }
    setFormError(null);
    setIsAssessmentModalOpen(true);
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isServerMode) {
      if (!isServerTeacher) {
        setFormError("Only teachers can create assessments in Server Mode.");
        return;
      }
      if (!effectiveFormBatchId) {
        setFormError("Select an active assigned batch.");
        return;
      }
      if (!formTitle.trim()) {
        setFormError("Assessment title is required.");
        return;
      }
      const roundedMarks = Math.round(formTotalMarks);
      if (!Number.isInteger(roundedMarks) || roundedMarks < 1 || roundedMarks > 1000) {
        setFormError("Maximum marks must be a whole number between 1 and 1000.");
        return;
      }
      setServerSaving(true);
      setFormError(null);
      try {
        const res = await workspace.createAssessment({
          batchId: effectiveFormBatchId,
          title: formTitle.trim(),
          maxMarks: roundedMarks,
        });
        if (!res.ok) {
          setFormError(res.error || "Unable to create assessment.");
          return;
        }
        setIsAssessmentModalOpen(false);
        setServerRevision((r) => r + 1);
        showToast(`Created draft assessment "${formTitle.trim()}".`);
      } catch {
        setFormError("Unable to create assessment right now.");
      } finally {
        setServerSaving(false);
      }
      return;
    }
    if (!canManageAssessmentRole(role)) {
      setFormError("Permission denied: You are not authorized to create or modify assessments.");
      return;
    }
    if (!formTitle.trim()) {
      setFormError("Assessment title is required.");
      return;
    }
    if (!Number.isFinite(formTotalMarks) || formTotalMarks <= 0) {
      setFormError("Maximum marks must be greater than 0.");
      return;
    }
    if (
      canTeacherConfigureCert &&
      formCertEnabled &&
      (formCertMinPercentage < 1 || formCertMinPercentage > 100)
    ) {
      setFormError("Certificate qualifying threshold must be between 1% and 100%.");
      return;
    }

    if (role === "teacher") {
      if (formTeacherId !== currentTeacherId) {
        setFormError("You can only assign assessments to yourself.");
        return;
      }
      const selectedBatch = batches.find((b) => b.name === formBatch || b.id === formBatch);
      if (selectedBatch && selectedBatch.teacherId !== currentTeacherId) {
        setFormError("You can only manage assessments for batches assigned to you.");
        return;
      }
    }

    if (editingAssessmentId) {
      const existing = assessments.find((a) => a.id === editingAssessmentId);
      if (!existing) {
        setFormError("Assessment not found.");
        return;
      }
      if (!canManageAssessment(role, existing, currentTeacherId)) {
        setFormError("Permission denied: You can only edit assessments assigned to you.");
        return;
      }
      if (existing.status === "published" && role === "teacher") {
        setFormError("Published assessments must be unpublished to draft before editing settings.");
        return;
      }
      const nextCertPolicy: CertificatePolicy = canTeacherConfigureCert
        ? {
            enabled: formCertEnabled,
            minPercentage: formCertMinPercentage,
            certificateTitle: formCertTitle.trim() || undefined,
            certificateType: formCertType,
          }
        : existing.certificatePolicy || {
            enabled: false,
            minPercentage: 75,
            certificateType: "merit",
          };
      setAssessments((prev) =>
        prev.map((a) => {
          if (a.id === editingAssessmentId) {
            return {
              ...a,
              title: formTitle.trim(),
              subject: formSubject,
              batch: formBatch,
              classGrade: formClassGrade,
              date: formDate,
              totalMarks: formTotalMarks,
              teacherId: role === "teacher" ? currentTeacherId : formTeacherId,
              type: formType,
              status: formStatus,
              certificatePolicy: nextCertPolicy,
            };
          }
          return a;
        })
      );
      recordUpdate({
        action: "Update Assessment",
        type: "enrollment",
        target: `${formTitle.trim()} · ${formSubject}`,
        details: `Updated assessment definition for ${formSubject} (${formBatch}). Total Marks: ${formTotalMarks}, Status: ${formStatus}.`,
        performedBy: role === "academy-admin" ? "Academy Administrator" : (currentTeacher?.name || "Teacher"),
        actorRole: role,
        entityType: "assessment",
        entityId: editingAssessmentId,
        outcome: "SUCCESS",
        changedFields: ["title", "subject", "batch", "totalMarks", "status", "certificatePolicy"],
        sourcePortal: role,
      });
      showToast(`Updated assessment "${formTitle.trim()}".`);
    } else {
      const nextCertPolicy: CertificatePolicy = canTeacherConfigureCert
        ? {
            enabled: formCertEnabled,
            minPercentage: formCertMinPercentage,
            certificateTitle: formCertTitle.trim() || undefined,
            certificateType: formCertType,
          }
        : {
            enabled: false,
            minPercentage: 75,
            certificateType: "merit",
          };
      const newAssessment: AssessmentRecord = {
        id: `exam-${Date.now()}`,
        title: formTitle.trim(),
        subject: formSubject,
        batch: formBatch,
        classGrade: formClassGrade,
        date: formDate,
        totalMarks: formTotalMarks,
        teacherId: role === "teacher" ? currentTeacherId : formTeacherId,
        type: formType,
        status: formStatus,
        certificatePolicy: nextCertPolicy,
        studentScores: [],
      };
      setAssessments((prev) => [newAssessment, ...prev]);
      recordCreate({
        action: "Create Assessment",
        type: "enrollment",
        target: `${formTitle.trim()} · ${formSubject}`,
        details: `Created new assessment for ${formSubject} (${formBatch}). Max Marks: ${formTotalMarks}, Grade: ${formClassGrade}.`,
        performedBy: role === "academy-admin" ? "Academy Administrator" : (currentTeacher?.name || "Teacher"),
        actorRole: role,
        entityType: "assessment",
        entityId: newAssessment.id,
        outcome: "SUCCESS",
        changedFields: ["title", "subject", "batch", "totalMarks", "type", "status"],
        sourcePortal: role,
      });
      showToast(`Created new assessment "${formTitle.trim()}".`);
    }

    setIsAssessmentModalOpen(false);
  };

  
  
  
  const handleOpenRecordMarksModal = (assessment?: AssessmentRecord) => {
    if (isServerMode && !isServerTeacher) {
      showToast("Only teachers can enter marks in Server Mode.");
      return;
    }
    if (!canManageAssessmentRole(role)) {
      showToast("Permission denied: Students and parents cannot record marks.");
      return;
    }
    let nextExamId = recordExamId;
    if (assessment) {
      if (isServerMode && assessment.status !== "draft") {
        showToast("Published assessment marks are locked in Server Mode.");
        return;
      }
      const access = canEditAssessmentMarks(role, assessment, currentTeacherId);
      if (!access.allowed) {
        showToast(access.reason || "Permission denied.");
        return;
      }
      nextExamId = assessment.id;
      setRecordExamId(assessment.id);
    } else if (visibleAssessments.length > 0) {
      const editable = visibleAssessments.find(
        (a) => (!isServerMode || a.status === "draft") && canEditAssessmentMarks(role, a, currentTeacherId).allowed
      );
      if (isServerMode && !editable) {
        showToast("No draft assessments are open for mark entry.");
        return;
      }
      nextExamId = editable?.id || visibleAssessments[0].id;
      setRecordExamId(nextExamId);
    }
    if (isServerMode) {
      const bId = serverBatchIdByAssessmentId[nextExamId];
      const roster = bId ? (serverRosterByBatchId[bId] ?? []) : [];
      const firstStudentId = roster[0]?.id || "";
      setRecordStudentId(firstStudentId);
      const liveExam = assessments.find((a) => a.id === nextExamId);
      const existingScore = liveExam?.studentScores.find((sc) => sc.studentId === firstStudentId);
      setRecordMarksInput(existingScore ? String(existingScore.marksObtained) : "");
    } else {
      setRecordStudentId(teacherStudents[0]?.id || "");
      setRecordMarksInput("40");
    }
    setRecordFeedbackInput("");
    setRecordStatusInput("evaluated");
    setRecordError(null);
    setIsRecordModalOpen(true);
  };

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetExamId = isServerMode ? effectiveRecordExamId : recordExamId;
    const targetStudentIdForSave = isServerMode ? effectiveRecordStudentId : recordStudentId;
    const targetExam = assessments.find((a) => a.id === targetExamId);
    if (!targetExam) {
      setRecordError("Assessment not found.");
      return;
    }

    if (isServerMode) {
      if (!isServerTeacher) {
        setRecordError("Only teachers can record marks in Server Mode.");
        return;
      }
      if (targetExam.status !== "draft") {
        setRecordError("Published assessments are locked and cannot accept mark changes.");
        return;
      }
      if (!targetStudentIdForSave) {
        setRecordError("Select an enrolled student.");
        return;
      }
      const parsed = Number(recordMarksInput);
      if (recordMarksInput.trim() === "" || !Number.isInteger(parsed) || parsed < 0 || parsed > targetExam.totalMarks) {
        setRecordError(`Marks obtained must be a whole number between 0 and ${targetExam.totalMarks}.`);
        return;
      }
      setServerSaving(true);
      setRecordError(null);
      try {
        const res = await workspace.saveAssessmentMark({
          assessmentId: targetExam.id,
          studentId: targetStudentIdForSave,
          marks: parsed,
        });
        if (!res.ok) {
          setRecordError(res.error || "Unable to save marks.");
          return;
        }
        setIsRecordModalOpen(false);
        setServerRevision((r) => r + 1);
        const stdName = students.find((s) => s.id === targetStudentIdForSave)?.name || "student";
        showToast(`Saved ${parsed}/${targetExam.totalMarks} for ${stdName}.`);
      } catch {
        setRecordError("Unable to save marks right now.");
      } finally {
        setServerSaving(false);
      }
      return;
    }

    const editAccess = canEditAssessmentMarks(role, targetExam, currentTeacherId);
    if (!editAccess.allowed) {
      setRecordError(editAccess.reason || "Permission denied.");
      return;
    }

    const marksNum = parseFloat(recordMarksInput);
    if (!validateAssessmentMark(marksNum, targetExam.totalMarks)) {
      setRecordError(`Marks obtained must be between 0 and ${targetExam.totalMarks}.`);
      return;
    }

    const student = students.find((s) => s.id === recordStudentId);
    if (!student) {
      setRecordError("Selected student was not found.");
      return;
    }

    const isStudentEnrolledInBatch = isStudentEnrolledForAssessment(
      targetExam,
      student.id,
      enrollments,
      batches
    );
    if (!isStudentEnrolledInBatch) {
      setRecordError(
        `${student.name} does not have an active enrolment in ${targetExam.subject} (${targetExam.batch}).`
      );
      return;
    }

    const previousScore = targetExam.studentScores.find((sc) => sc.studentId === recordStudentId);

    setAssessments((prev) =>
      prev.map((exam) => {
        if (exam.id === recordExamId) {
          const updatedScores = exam.studentScores.filter((sc) => sc.studentId !== recordStudentId);
          updatedScores.push({
            studentId: recordStudentId,
            studentName: student.name,
            marksObtained: marksNum,
            status: recordStatusInput,
            feedback: recordFeedbackInput.trim() || undefined,
          });
          return {
            ...exam,
            studentScores: updatedScores,
          };
        }
        return exam;
      })
    );

    setIsRecordModalOpen(false);
    recordUpdate({
      action: "Record Student Marks",
      type: "enrollment",
      target: `${student.name} · ${targetExam.title}`,
      details: `Recorded marks ${marksNum}/${targetExam.totalMarks} (${recordStatusInput}) for ${student.name} in ${targetExam.title}.`,
      performedBy: role === "academy-admin" ? "Academy Administrator" : (currentTeacher?.name || "Teacher"),
      actorRole: role,
      entityType: "marks",
      entityId: `marks-${targetExam.id}-${student.id}`,
      outcome: "SUCCESS",
      changedFields: ["marksObtained", "status", "feedback"],
      diff: [{
        fieldName: "marksObtained",
        before: previousScore ? String(previousScore.marksObtained) : "unrecorded",
        after: String(marksNum),
      }],
      sourcePortal: role,
    });
    showToast(`Recorded score of ${marksNum}/${targetExam.totalMarks} for ${student.name}.`);
  };

  
  
  
  const calculateResult = useCallback(
    (exam: MockExam, answers: Record<string, number | null>, submissionType: "manual" | "timeout"): ExamAttemptResult => {
      let scoreObtained = 0;
      let correctCount = 0;
      let incorrectCount = 0;
      let unansweredCount = 0;

      exam.questions.forEach((q) => {
        const chosen = answers[q.id];
        if (chosen === undefined || chosen === null) {
          unansweredCount++;
        } else if (chosen === q.correctOptionIndex) {
          correctCount++;
          scoreObtained += q.marks;
        } else {
          incorrectCount++;
        }
      });

      const percentage = exam.totalMarks > 0 ? Math.round((scoreObtained / exam.totalMarks) * 100) : 0;
      const isPassed = exam.passingMarks !== undefined ? scoreObtained >= exam.passingMarks : undefined;
      const timeTaken = Math.max(1, Math.round((Date.now() - examStartTimeRef.current) / 1000));

      return {
        examId: exam.id,
        studentId: targetStudent?.id || "",
        studentName: targetStudent?.name || "Candidate",
        totalQuestions: exam.questions.length,
        totalMarks: exam.totalMarks,
        scoreObtained,
        percentage,
        correctCount,
        incorrectCount,
        unansweredCount,
        passingMarks: exam.passingMarks,
        isPassed,
        timeTakenSeconds: timeTaken,
        submittedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        submissionType,
        answers,
        reviewFlags,
      };
    },
    [targetStudent, reviewFlags]
  );

  const handleFinalSubmit = useCallback(
    (submissionType: "manual" | "timeout") => {
      if (isSubmittedRef.current || !selectedExam) return;
      if (role !== "student") {
        isSubmittedRef.current = true;
        setIsConfirmSubmitOpen(false);
        setExamViewState("list");
        showToast("Preview closed. Only enrolled students can submit mock examination attempts.");
        return;
      }
      if (
        !canSubmitMockExamAttempt(
          selectedExam,
          role,
          targetStudent,
          enrollments,
          examResults,
          batches
        )
      ) {
        isSubmittedRef.current = true;
        setIsConfirmSubmitOpen(false);
        setExamViewState("list");
        showToast("Submission rejected: You are ineligible or have already submitted this examination.");
        return;
      }
      isSubmittedRef.current = true;

      const result = calculateResult(selectedExam, userAnswers, submissionType);
      const stdId = targetStudent?.id || "";
      const stdName = targetStudent?.name || "Candidate";
      if (!stdId) return;

      setExamResults((prev) => [result, ...prev]);
      setActiveResult(result);
      setIsConfirmSubmitOpen(false);
      setExamViewState("result");

      setAssessments((prev) =>
        prev.map((exam) => {
          if (exam.linkedMockExamId === selectedExam.id || exam.id === selectedExam.id) {
            if (exam.studentScores.some((sc) => sc.studentId === stdId)) {
              return exam;
            }
            return {
              ...exam,
              studentScores: [
                ...exam.studentScores,
                {
                  studentId: stdId,
                  studentName: stdName,
                  marksObtained: result.scoreObtained,
                  status: "evaluated",
                  feedback: `Automated mock exam submission (${result.percentage}%).`,
                },
              ],
            };
          }
          return exam;
        })
      );

      recordCreate({
        action: "Submit Mock Examination",
        type: "enrollment",
        target: `${stdName} · ${selectedExam.title}`,
        details: `Online examination attempt submitted. Score: ${result.scoreObtained}/${selectedExam.totalMarks} (${result.percentage}%), Correct: ${result.correctCount}/${result.totalQuestions}, Type: ${submissionType}.`,
        performedBy: stdName,
        actorRole: "student",
        entityType: "mock-attempt",
        entityId: `attempt-${selectedExam.id}-${stdId}`,
        outcome: "SUCCESS",
        changedFields: ["scoreObtained", "percentage", "correctCount", "submissionType"],
        sourcePortal: "student",
      });

      showToast(
        submissionType === "timeout"
          ? "Exam timer reached 00:00. Responses auto-submitted."
          : "Exam submitted successfully! Scorecard generated."
      );
    },
    [selectedExam, role, targetStudent, enrollments, examResults, batches, userAnswers, calculateResult, setExamResults, setAssessments, recordCreate, showToast]
  );

  
  useEffect(() => {
    if (examViewState !== "taking" || !selectedExam) return;

    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!isSubmittedRef.current) {
            handleFinalSubmit("timeout");
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [examViewState, selectedExam, handleFinalSubmit]);

  const formatTimer = (totalSecs: number) => {
    const safeSecs = Math.max(0, totalSecs);
    const mins = Math.floor(safeSecs / 60);
    const secs = safeSecs % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleOpenInstructions = (exam: MockExam) => {
    if (!canAccessMockExam(exam, role, targetStudent, currentTeacherId, enrollments, batches)) {
      showToast("Permission denied: You are not authorized to access this mock examination.");
      return;
    }
    if (
      role === "student" &&
      !canSubmitMockExamAttempt(exam, role, targetStudent, enrollments, examResults, batches)
    ) {
      showToast("You have already submitted an attempt for this mock examination.");
      return;
    }
    setSelectedExam(exam);
    setExamViewState("instructions");
  };

  const handleStartExamConfirmed = () => {
    if (!selectedExam) return;
    if (!canAccessMockExam(selectedExam, role, targetStudent, currentTeacherId, enrollments, batches)) {
      setIsConfirmStartOpen(false);
      setExamViewState("list");
      showToast("Permission denied: You are not authorized to start this mock examination.");
      return;
    }
    if (
      role === "student" &&
      !canSubmitMockExamAttempt(selectedExam, role, targetStudent, enrollments, examResults, batches)
    ) {
      setIsConfirmStartOpen(false);
      setExamViewState("list");
      showToast("Retake not permitted: An attempt has already been submitted.");
      return;
    }
    setIsConfirmStartOpen(false);
    isSubmittedRef.current = false;
    examStartTimeRef.current = Date.now();

    const initialAnswers: Record<string, number | null> = {};
    const initialFlags: Record<string, boolean> = {};
    selectedExam.questions.forEach((q) => {
      initialAnswers[q.id] = null;
      initialFlags[q.id] = false;
    });

    setUserAnswers(initialAnswers);
    setReviewFlags(initialFlags);
    setCurrentQuestionIndex(0);
    setTimeRemaining(selectedExam.durationMinutes * 60);
    setExamViewState("taking");
  };

  
  const handleOpenAuthorModal = (examToEdit?: MockExam) => {
    if (!canManageAssessmentRole(role)) {
      showToast("Permission denied: Students and parents cannot author mock examinations.");
      return;
    }
    if (examToEdit) {
      if (role === "teacher" && examToEdit.teacherId !== currentTeacherId) {
        showToast("Permission denied: You can only edit mock examinations assigned to you.");
        return;
      }
      setAuthoringExamId(examToEdit.id);
      setAuthorTitle(examToEdit.title);
      setAuthorSubject(examToEdit.subject);
      setAuthorClassGrade(examToEdit.classGrade);
      setAuthorBatchName(examToEdit.batchName);
      setAuthorDuration(examToEdit.durationMinutes);
      setAuthorPassingMarks(examToEdit.passingMarks !== undefined ? String(examToEdit.passingMarks) : "");
      setAuthorQuestions([...examToEdit.questions]);
    } else {
      setAuthoringExamId(null);
      setAuthorTitle("");
      setAuthorSubject(currentTeacher?.assignedSubjects[0] || "Mathematics");
      setAuthorClassGrade(teacherBatches[0]?.classGrade || "Class X");
      setAuthorBatchName(teacherBatches[0]?.name || currentTeacher?.batches[0] || "Batch Alpha (Class IX-X)");
      setAuthorDuration(20);
      setAuthorPassingMarks("8");
      setAuthorQuestions([
        {
          id: `q-new-${Date.now()}-1`,
          questionNumber: 1,
          questionText: "Sample Question: What is the discriminant formula for quadratic equation ax² + bx + c = 0?",
          options: ["b² - 4ac", "b² + 4ac", "-b / 2a", "2a / b"],
          correctOptionIndex: 0,
          marks: 4,
          explanation: "The discriminant is D = b² - 4ac.",
        },
      ]);
    }
    setAuthorError(null);
    setIsAuthorModalOpen(true);
  };

  const handleSaveAuthorExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAssessmentRole(role)) {
      setAuthorError("Permission denied: Only authorized faculty or administrators can author mock examinations.");
      return;
    }
    if (!authorTitle.trim()) {
      setAuthorError("Exam title cannot be empty.");
      return;
    }
    if (authorQuestions.length === 0) {
      setAuthorError("An exam must have at least one question.");
      return;
    }
    if (
      authorQuestions.some(
        (q) =>
          !Number.isFinite(q.marks) ||
          q.marks <= 0 ||
          q.correctOptionIndex < 0 ||
          q.correctOptionIndex >= q.options.length
      )
    ) {
      setAuthorError("Each question must have positive marks and a valid correct option.");
      return;
    }
    if (role === "teacher") {
      const selectedBatch = batches.find((b) => b.name === authorBatchName || b.id === authorBatchName);
      if (selectedBatch && selectedBatch.teacherId !== currentTeacherId) {
        setAuthorError("You can only author mock examinations for batches assigned to you.");
        return;
      }
      if (authoringExamId) {
        const existingMock = mockExams.find((ex) => ex.id === authoringExamId);
        if (!existingMock || existingMock.teacherId !== currentTeacherId) {
          setAuthorError("Permission denied: You can only edit mock examinations assigned to you.");
          return;
        }
      }
    }

    const calculatedTotalMarks = authorQuestions.reduce((acc, q) => acc + q.marks, 0);
    const parsedPassing = authorPassingMarks.trim() !== "" ? parseFloat(authorPassingMarks) : undefined;
    if (
      parsedPassing !== undefined &&
      (!Number.isFinite(parsedPassing) || parsedPassing < 0 || parsedPassing > calculatedTotalMarks)
    ) {
      setAuthorError(`Passing marks must be between 0 and ${calculatedTotalMarks}.`);
      return;
    }
    const existingMock = authoringExamId
      ? mockExams.find((ex) => ex.id === authoringExamId)
      : undefined;
    const ownerTeacher =
      role === "teacher"
        ? currentTeacher
        : faculty.find((t) => t.id === (existingMock?.teacherId || formTeacherId)) || null;
    if (role === "teacher" && !ownerTeacher) {
      setAuthorError("Teacher profile not found.");
      return;
    }
    const ownerTeacherId = role === "teacher" ? currentTeacherId : ownerTeacher?.id || "adm-central";
    const ownerTeacherName = ownerTeacher?.name || "Academy Administrator";

    const examData: MockExam = {
      id: authoringExamId || `mock-custom-${Date.now()}`,
      title: authorTitle.trim(),
      subject: authorSubject,
      classGrade: authorClassGrade,
      batchName: authorBatchName,
      teacherId: ownerTeacherId,
      teacherName: ownerTeacherName,
      durationMinutes: Math.max(1, authorDuration),
      totalMarks: calculatedTotalMarks,
      passingMarks: parsedPassing,
      instructions: [
        `Official mock exam for ${authorSubject} (${authorClassGrade}).`,
        `Complete all ${authorQuestions.length} questions before the ${authorDuration}-minute timer expires.`,
        "Answers evaluated deterministically.",
      ],
      questions: authorQuestions.map((q, idx) => ({ ...q, questionNumber: idx + 1 })),
      status: "published",
    };

    if (authoringExamId) {
      setMockExams((prev) => prev.map((ex) => (ex.id === authoringExamId ? examData : ex)));
      recordUpdate({
        action: "Update Mock Exam",
        type: "enrollment",
        target: `${examData.title} · ${examData.subject}`,
        details: `Updated mock exam questions and timing (${examData.durationMinutes}m, ${examData.questions.length} questions, ${examData.totalMarks} marks).`,
        performedBy: role === "academy-admin" ? "Academy Administrator" : (currentTeacher?.name || "Teacher"),
        actorRole: role,
        entityType: "mock-exam",
        entityId: examData.id,
        outcome: "SUCCESS",
        changedFields: ["title", "durationMinutes", "totalMarks", "questions"],
        sourcePortal: role,
      });
      showToast(`Updated mock exam "${examData.title}".`);
    } else {
      setMockExams((prev) => [examData, ...prev]);
      
      const linkedRecord: AssessmentRecord = {
        id: `exam-online-${Date.now()}`,
        title: examData.title,
        subject: examData.subject,
        batch: examData.batchName,
        classGrade: examData.classGrade,
        date: new Date().toISOString().split("T")[0],
        totalMarks: examData.totalMarks,
        teacherId: examData.teacherId,
        type: "online-mock-exam",
        status: "published",
        linkedMockExamId: examData.id,
        certificatePolicy: {
          enabled: false,
          minPercentage: 75,
          certificateTitle: "Online Mock Examination Certificate",
        },
        studentScores: [],
      };
      setAssessments((prev) => [linkedRecord, ...prev]);
      recordCreate({
        action: "Author Mock Exam",
        type: "enrollment",
        target: `${examData.title} · ${examData.subject}`,
        details: `Published new online mock exam for ${examData.subject} (${examData.classGrade}). Duration: ${examData.durationMinutes}m, Total Marks: ${examData.totalMarks}.`,
        performedBy: role === "academy-admin" ? "Academy Administrator" : (currentTeacher?.name || "Teacher"),
        actorRole: role,
        entityType: "mock-exam",
        entityId: examData.id,
        outcome: "SUCCESS",
        changedFields: ["title", "subject", "durationMinutes", "totalMarks", "status"],
        sourcePortal: role,
      });
      showToast(`Published mock exam "${examData.title}" and integrated into assessments.`);
    }

    setIsAuthorModalOpen(false);
  };

  
  
  
  if (examViewState === "instructions" && selectedExam) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <Card padding="lg" style={{ borderLeft: "4px solid var(--color-accent)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "6px" }}>
                <Badge variant="accent" size="sm">{selectedExam.subject}</Badge>
                <Badge variant="neutral" size="sm">{selectedExam.classGrade}</Badge>
                <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>{selectedExam.batchName}</span>
              </div>
              <h2 style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}>
                {selectedExam.title}
              </h2>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "4px" }}>
                Instructor: <strong>{selectedExam.teacherName}</strong> &bull; Examination Blueprint & Candidate Rules
              </p>
            </div>

            <Button variant="secondary" size="sm" onClick={() => setExamViewState("list")}>
              ← Back to Assessment Desk
            </Button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: "var(--space-3)",
              marginBottom: "var(--space-6)",
            }}
          >
            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Duration</div>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)" }}>
                {selectedExam.durationMinutes} Mins
              </div>
            </div>

            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Questions</div>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)" }}>
                {selectedExam.questions.length} MCQs
              </div>
            </div>

            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Maximum Marks</div>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-accent)" }}>
                {selectedExam.totalMarks} Marks
              </div>
            </div>

            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Passing Criteria</div>
              <div style={{ fontSize: "var(--text-base)", fontWeight: 700, color: selectedExam.passingMarks !== undefined ? "var(--color-success)" : "var(--color-neutral-dark)" }}>
                {selectedExam.passingMarks !== undefined ? `${selectedExam.passingMarks} Marks (${Math.round((selectedExam.passingMarks / selectedExam.totalMarks) * 100)}%)` : "Diagnostic Only"}
              </div>
            </div>
          </div>

          <div style={{ marginBottom: "var(--space-6)" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-2)" }}>
              Official Instructions:
            </h3>
            <ul style={{ fontSize: "var(--text-xs)", lineHeight: 1.8, paddingLeft: "18px", color: "var(--color-primary)" }}>
              {selectedExam.instructions.map((inst, i) => (
                <li key={i}>{inst}</li>
              ))}
              <li><strong>Question Palette:</strong> The palette grid shows whether each question is answered (green), marked for review (purple), or unanswered (gray).</li>
              <li><strong>Automatic Timeout:</strong> When the countdown timer reaches 00:00, responses are automatically submitted.</li>
            </ul>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-3)" }}>
            <Button variant="secondary" onClick={() => setExamViewState("list")}>
              Return to Catalog
            </Button>
            <Button variant="primary" onClick={() => setIsConfirmStartOpen(true)}>
              Start Mock Exam →
            </Button>
          </div>
        </Card>

        {isConfirmStartOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsConfirmStartOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "var(--color-overlay)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "var(--space-4)",
            }}
          >
            <Card padding="lg" style={{ maxWidth: "440px", width: "100%" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-2)" }}>
                Begin Online Examination?
              </h3>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.5, marginBottom: "var(--space-4)" }}>
                The <strong>{selectedExam.durationMinutes}-minute</strong> countdown timer will start immediately upon confirmation.
              </p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Button variant="secondary" size="sm" onClick={() => setIsConfirmStartOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" onClick={handleStartExamConfirmed}>
                  Yes, Begin Exam
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    );
  }

  if (examViewState === "taking" && selectedExam) {
    const currentQ = selectedExam.questions[currentQuestionIndex];
    const totalQCount = selectedExam.questions.length;
    const answeredCount = Object.values(userAnswers).filter((ans) => ans !== null && ans !== undefined).length;
    const unansweredCount = totalQCount - answeredCount;
    const markedCount = Object.values(reviewFlags).filter(Boolean).length;
    const isCurrentMarked = currentQ ? reviewFlags[currentQ.id] : false;
    const selectedOptionIndex = currentQ ? userAnswers[currentQ.id] : null;
    const isTimerCritical = timeRemaining < 120;

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div
          style={{
            backgroundColor: "var(--brand-sage-deep)",
            color: "var(--brand-white)",
            borderRadius: "var(--radius-lg)",
            padding: "var(--space-4) var(--space-6)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
        >
          <div>
            <div style={{ fontSize: "11px", color: "var(--brand-limestone)", textTransform: "uppercase" }}>
              {selectedExam.subject} &bull; {selectedExam.classGrade}
            </div>
            <div style={{ fontSize: "var(--text-base)", fontWeight: 700 }}>
              {selectedExam.title}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
            <div
              style={{
                backgroundColor: isTimerCritical ? "var(--color-danger)" : "var(--brand-ink)",
                border: "1px solid var(--brand-limestone)",
                padding: "6px 14px",
                borderRadius: "var(--radius-md)",
                fontSize: "var(--text-lg)",
                fontWeight: 800,
                letterSpacing: "1px",
              }}
            >
              <Clock size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} /> {formatTimer(timeRemaining)}
            </div>

            <Button
              variant="accent"
              size="sm"
              onClick={() => setIsConfirmSubmitOpen(true)}
            >
              Finish &amp; Submit Exam
            </Button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: "var(--space-4)" }}>
          {currentQ && (
            <Card padding="lg">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
                <span style={{ fontSize: "var(--text-sm)", fontWeight: 700 }}>
                  Question {currentQuestionIndex + 1} of {totalQCount}
                </span>
                <Badge variant="accent" size="sm">
                  {currentQ.marks} Marks
                </Badge>
              </div>

              <div style={{ fontSize: "var(--text-base)", fontWeight: 600, color: "var(--color-primary)", marginBottom: "var(--space-6)", lineHeight: 1.6 }}>
                {currentQ.questionText}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", marginBottom: "var(--space-6)" }}>
                {currentQ.options.map((opt, optIdx) => {
                  const isSelected = selectedOptionIndex === optIdx;
                  const letter = String.fromCharCode(65 + optIdx);

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => setUserAnswers((prev) => ({ ...prev, [currentQ.id]: optIdx }))}
                      style={{
                        padding: "12px 16px",
                        borderRadius: "var(--radius-md)",
                        border: isSelected ? "2px solid var(--brand-brick)" : "1px solid var(--color-border)",
                        backgroundColor: isSelected ? "var(--brand-limestone-subtle)" : "var(--color-surface)",
                        textAlign: "left",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        fontSize: "var(--text-sm)",
                      }}
                    >
                      <span
                        style={{
                          width: "24px",
                          height: "24px",
                          borderRadius: "50%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: isSelected ? "var(--brand-brick)" : "var(--color-surface-muted)",
                          color: isSelected ? "var(--brand-white)" : "var(--color-primary)",
                          fontWeight: 700,
                          fontSize: "12px",
                        }}
                      >
                        {letter}
                      </span>
                      <span style={{ fontWeight: isSelected ? 600 : 400 }}>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setUserAnswers((prev) => ({ ...prev, [currentQ.id]: null }))}
                >
                  Clear Selection
                </Button>

                <div style={{ display: "flex", gap: "var(--space-2)" }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setReviewFlags((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))}
                  >
                    {isCurrentMarked ? "Marked for Review" : "Mark for Review"}
                  </Button>

                  {currentQuestionIndex > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCurrentQuestionIndex((prev) => prev - 1)}
                    >
                      ← Previous
                    </Button>
                  )}

                  {currentQuestionIndex < totalQCount - 1 ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setCurrentQuestionIndex((prev) => prev + 1)}
                    >
                      Next Question →
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setIsConfirmSubmitOpen(true)}
                    >
                      Review &amp; Submit →
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card padding="md">
            <h4 style={{ fontSize: "var(--text-xs)", fontWeight: 700, textTransform: "uppercase", marginBottom: "var(--space-3)" }}>
              Question Palette
            </h4>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6px", marginBottom: "var(--space-4)" }}>
              {selectedExam.questions.map((q, idx) => {
                const isCurrent = idx === currentQuestionIndex;
                const isAns = userAnswers[q.id] !== null && userAnswers[q.id] !== undefined;
                const isMrk = reviewFlags[q.id];

                let bg = "var(--color-surface-muted)";
                let color = "var(--color-primary)";
                if (isAns) {
                  bg = "var(--color-success)";
                  color = "var(--brand-white)";
                } else if (isMrk) {
                  bg = "var(--brand-brick)";
                  color = "var(--brand-white)";
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentQuestionIndex(idx)}
                    style={{
                      height: "36px",
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: bg,
                      color,
                      border: isCurrent ? "2px solid var(--brand-ink)" : "1px solid var(--color-border)",
                      fontWeight: 700,
                      cursor: "pointer",
                      fontSize: "12px",
                    }}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "2px", backgroundColor: "var(--color-success)" }} />
                <span>Answered ({answeredCount})</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "2px", backgroundColor: "var(--brand-brick)" }} />
                <span>Marked for Review ({markedCount})</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "2px", backgroundColor: "var(--color-surface-muted)", border: "1px solid var(--color-border)" }} />
                <span>Unanswered ({unansweredCount})</span>
              </div>
            </div>
          </Card>
        </div>

        {isConfirmSubmitOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsConfirmSubmitOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "var(--color-overlay)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "var(--space-4)",
            }}
          >
            <Card padding="lg" style={{ maxWidth: "480px", width: "100%" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-2)" }}>
                Confirm Final Examination Submission
              </h3>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.5, marginBottom: "var(--space-4)" }}>
                Are you sure you wish to submit your mock examination now? You will not be able to modify your answers once submitted.
              </p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Button variant="secondary" size="sm" onClick={() => setIsConfirmSubmitOpen(false)}>
                  Return to Exam
                </Button>
                <Button variant="primary" size="sm" onClick={() => handleFinalSubmit("manual")}>
                  Confirm &amp; Submit
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    );
  }

  if (examViewState === "result" && activeResult) {
    const exam = mockExams.find((e) => e.id === activeResult.examId) || selectedExam;

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <Card padding="lg" style={{ borderTop: "4px solid var(--color-accent)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "6px" }}>
                <Badge variant="accent" size="sm">Mock Exam Scorecard</Badge>
                <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Submitted: {activeResult.submittedAt}</span>
              </div>
              <h2 style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}>
                {exam ? exam.title : "Performance Review"}
              </h2>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "4px" }}>
                Candidate: <strong>{activeResult.studentName}</strong> &bull; Total Time Taken: {Math.floor(activeResult.timeTakenSeconds / 60)}m {activeResult.timeTakenSeconds % 60}s
              </p>
            </div>

            <Button variant="secondary" size="sm" onClick={() => setExamViewState("list")}>
              ← Back to Assessment Desk
            </Button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: "var(--space-3)",
              marginBottom: "var(--space-6)",
            }}
          >
            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "14px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Score</div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-accent)" }}>
                {activeResult.scoreObtained} / {activeResult.totalMarks}
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                {activeResult.percentage}% Score
              </div>
            </div>

            <div style={{ backgroundColor: "var(--color-success-bg)", padding: "14px", borderRadius: "var(--radius-md)", textAlign: "center", border: "1px solid var(--color-success-border)" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Correct</div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-success)" }}>
                {activeResult.correctCount} / {activeResult.totalQuestions}
              </div>
            </div>

            <div style={{ backgroundColor: "var(--color-danger-bg)", padding: "14px", borderRadius: "var(--radius-md)", textAlign: "center", border: "1px solid var(--color-danger-border)" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Incorrect</div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-danger)" }}>
                {activeResult.incorrectCount}
              </div>
            </div>

            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "14px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Outcome</div>
              <div style={{ fontSize: "var(--text-base)", fontWeight: 700, color: activeResult.isPassed ? "var(--color-success)" : "var(--color-primary)" }}>
                {activeResult.isPassed !== undefined ? (activeResult.isPassed ? "PASSED" : "NEEDS PRACTICE") : "EVALUATED"}
              </div>
            </div>
          </div>

          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-3)" }}>
            Diagnostic Solution Review &amp; Explanations
          </h3>

          {exam && (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              {exam.questions.map((q, idx) => {
                const userChoice = activeResult.answers[q.id];
                const isCorrect = userChoice === q.correctOptionIndex;
                const isUnanswered = userChoice === null || userChoice === undefined;

                return (
                  <Card
                    key={q.id}
                    padding="sm"
                    style={{
                      borderLeft: isCorrect ? "4px solid var(--color-success)" : isUnanswered ? "4px solid var(--color-neutral)" : "4px solid var(--color-danger)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                      <span style={{ fontSize: "var(--text-xs)", fontWeight: 700 }}>Question {idx + 1}</span>
                      <Badge variant={isCorrect ? "success" : isUnanswered ? "neutral" : "warning"} size="sm">
                        {isCorrect ? `Correct (+${q.marks})` : isUnanswered ? "- Unanswered (0)" : "Incorrect (0)"}
                      </Badge>
                    </div>
                    <p style={{ fontSize: "var(--text-xs)", fontWeight: 600, margin: "0 0 6px" }}>{q.questionText}</p>
                    {q.explanation && (
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", backgroundColor: "var(--color-surface-muted)", padding: "6px 10px", borderRadius: "var(--radius-sm)" }}>
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    );
  }

  
  
  
  if (!isServerMode && !demoReady) {
    return (
      <Card padding="md">
        <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
          Loading assessments...
        </p>
      </Card>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
      {actionNotice && (
        <div
          role="status"
          style={{
            backgroundColor: "var(--brand-sage-deep)",
            color: "var(--brand-white)",
            padding: "10px 16px",
            borderRadius: "var(--radius-md)",
            fontSize: "var(--text-xs)",
            fontWeight: 600,
            textAlign: "center",
            boxShadow: "var(--shadow-md)",
            borderLeft: "4px solid var(--color-success)",
          }}
        >
          {actionNotice}
        </div>
      )}

      <Card padding="md">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                {role === "parent"
                  ? "Ward's Assessment Management & Performance Reports"
                  : role === "student"
                  ? "Academic Assessments & Examination Records"
                  : role === "teacher"
                  ? "Faculty Assessment Desk & Examination Ledger"
                  : "Academy Assessment Management & Examination Directorate"}
              </h2>
              <Badge variant="accent" size="sm">
                Session 2026-27
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              Practical coaching-academy assessment system with configurable certificate policies, marks recording, and student progress reports.
            </p>
          </div>

          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {(!isServerMode ? (role === "teacher" || role === "academy-admin") : isServerTeacher) && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isServerMode && serverLoading}
                  onClick={() => handleOpenCreateAssessmentModal()}
                >
                  + Create Assessment
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isServerMode && serverLoading}
                  onClick={() => handleOpenRecordMarksModal()}
                >
                  + Record Marks
                </Button>
              </>
            )}
            {role === "teacher" && caps.supportsOnlineMcqExams && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleOpenAuthorModal()}
              >
                + Create Mock Exam
              </Button>
            )}
          </div>
        </div>
        {isServerAdminReadOnly && (
          <div
            style={{
              marginTop: "var(--space-3)",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-surface-muted)",
              fontSize: "var(--text-xs)",
              color: "var(--color-neutral-dark)",
            }}
          >
            Read-only oversight: Teachers create draft assessments, record student marks, and publish final results.
          </div>
        )}
        {isServerMode && serverLoading && (
          <div style={{ marginTop: "var(--space-3)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            Loading assessment records...
          </div>
        )}
        {isServerMode && serverError && (
          <div
            role="alert"
            style={{
              marginTop: "var(--space-3)",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-error-border)",
              backgroundColor: "var(--color-error-bg)",
              color: "var(--color-error)",
              fontSize: "var(--text-xs)",
            }}
          >
            {serverError}
          </div>
        )}

        <div
          style={{
            display: "flex",
            gap: "var(--space-2)",
            marginTop: "var(--space-4)",
            borderTop: "1px solid var(--color-border)",
            paddingTop: "var(--space-3)",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--text-xs)",
              fontWeight: activeTab === "overview" ? 700 : 500,
              backgroundColor: activeTab === "overview" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeTab === "overview" ? "var(--brand-white)" : "var(--color-primary)",
              border: "1px solid var(--color-border)",
              cursor: "pointer",
            }}
          >
            <BarChart3 size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} /> Overview
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("tests")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--text-xs)",
              fontWeight: activeTab === "tests" ? 700 : 500,
              backgroundColor: activeTab === "tests" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeTab === "tests" ? "var(--brand-white)" : "var(--color-primary)",
              border: "1px solid var(--color-border)",
              cursor: "pointer",
            }}
          >
            <FileText size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} /> Tests &amp; Marks ({visibleAssessments.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("results")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--text-xs)",
              fontWeight: activeTab === "results" ? 700 : 500,
              backgroundColor: activeTab === "results" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeTab === "results" ? "var(--brand-white)" : "var(--color-primary)",
              border: "1px solid var(--color-border)",
              cursor: "pointer",
            }}
          >
            <TrendingUp size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} /> Results &amp; Reports ({studentResultsLedger.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("certificates")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--text-xs)",
              fontWeight: activeTab === "certificates" ? 700 : 500,
              backgroundColor: activeTab === "certificates" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeTab === "certificates" ? "var(--brand-white)" : "var(--color-primary)",
              border: "1px solid var(--color-border)",
              cursor: "pointer",
            }}
          >
            <Award size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} />{" "}
            {caps.supportsExamCertificates
              ? `Certificate Management (${certificateAssessments.length} Active Policies)`
              : "Certificates"}
          </button>
        </div>
      </Card>

      <Card padding="sm">
        <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center", flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 600 }}>Subject:</span>
              <select
                aria-label="Subject"
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)" }}
              >
                <option value="all">All Subjects</option>
                {workspaceSubjectOptions.map((subjectName) => (
                  <option key={subjectName} value={subjectName}>{subjectName}</option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 600 }}>Batch:</span>
              <select
                aria-label="Filter by batch"
                value={filterBatch}
                onChange={(e) => setFilterBatch(e.target.value)}
                style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)" }}
              >
                <option value="all">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.name}>{b.name}</option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 600 }}>Type:</span>
              <select
                aria-label="Filter by type"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)" }}
              >
                <option value="all">All Categories</option>
                <option value="regular-class-test">Regular Class Test</option>
                <option value="periodic-unit-test">Periodic Unit Test</option>
                <option value="board-mock-test">Board Preparation Mock</option>
                <option value="online-mock-exam">Online Mock Exam</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 600 }}>Status:</span>
              <select
                aria-label="Filter by status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                style={{ fontSize: "11px", padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)" }}
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="published">Published</option>
              </select>
            </div>

            <div style={{ minWidth: "160px", flex: "1 1 140px" }}>
              <input
                type="text"
                placeholder="Search assessments..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  padding: "4px 8px",
                  fontSize: "11px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border)",
                }}
              />
            </div>
          </div>

          {(role === "teacher" || role === "academy-admin") && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontWeight: 600 }}>
                Candidate View:
              </span>
              <select
                aria-label="Select candidate view"
                value={inspectedStudentId}
                onChange={(e) => setInspectedStudentId(e.target.value)}
                style={{
                  fontSize: "11px",
                  padding: "4px 8px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border)",
                  fontWeight: 600,
                }}
              >
                {(role === "teacher" ? teacherStudents : students).map((std) => (
                  <option key={std.id} value={std.id}>
                    {std.name} ({std.classGrade})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Card>

      {activeTab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)" }}>
            <Card padding="md">
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 700 }}>
                Total Assessments
              </div>
              <div style={{ fontSize: "var(--text-2xl)", fontWeight: 800, color: "var(--color-primary)", marginTop: "4px" }}>
                {overviewMetrics.totalAssessments}
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                Active curriculum assessments
              </div>
            </Card>

            <Card padding="md">
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 700 }}>
                Upcoming Tests
              </div>
              <div style={{ fontSize: "var(--text-2xl)", fontWeight: 800, color: "var(--color-primary)", marginTop: "4px" }}>
                {overviewMetrics.upcomingCount}
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                Scheduled or upcoming dates
              </div>
            </Card>

            <Card padding="md">
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 700 }}>
                Pending Publication
              </div>
              <div style={{ fontSize: "var(--text-2xl)", fontWeight: 800, color: "var(--color-primary)", marginTop: "4px" }}>
                {overviewMetrics.pendingPublicationCount}
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                Drafts or pending results
              </div>
            </Card>

            <Card padding="md">
              <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 700 }}>
                {caps.supportsExamCertificates ? "Certificates Issued" : "Published Results"}
              </div>
              <div style={{ fontSize: "var(--text-2xl)", fontWeight: 800, color: "var(--color-success)", marginTop: "4px" }}>
                {caps.supportsExamCertificates
                  ? overviewMetrics.activeIssuedCount
                  : visibleAssessments.filter((a) => a.status === "published").length}
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                {caps.supportsExamCertificates ? "Verified honors awarded" : "Released to students & parents"}
              </div>
            </Card>
          </div>

          {role === "academy-admin" && caps.supportsExamCertificates && (
            <Card padding="sm" style={{ borderLeft: "4px solid var(--brand-brick)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
                <div>
                  <strong style={{ fontSize: "var(--text-xs)" }}>Faculty Certificate Policy Authorization:</strong>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginLeft: "6px" }}>
                    Control whether authorized teachers may toggle certificate issuance policies on their assigned tests.
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Badge variant={allowTeacherCertControl ? "success" : "neutral"} size="sm">
                    {allowTeacherCertControl ? "Teachers Permitted" : "Admin Only"}
                  </Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (role !== "academy-admin") return;
                      const nextState = !allowTeacherCertControl;
                      setAllowTeacherCertControl(nextState);
                      recordUpdate({
                        action: "Update Certificate Policy Permission",
                        type: "system",
                        target: "Teacher Certificate Permission",
                        details: `Changed teacher certificate configuration permission to: ${nextState ? "Permitted" : "Restricted to Admin"}.`,
                        performedBy: "Academy Administrator",
                        actorRole: "academy-admin",
                        entityType: "setting",
                        entityId: "setting-teacher-cert-control",
                        outcome: "SUCCESS",
                        diff: [{ fieldName: "allowTeacherCertControl", before: String(allowTeacherCertControl), after: String(nextState) }],
                        sourcePortal: "academy-admin",
                      });
                      showToast(`Teacher certificate configuration is now ${nextState ? "Permitted" : "Restricted to Admin"}.`);
                    }}
                  >
                    {allowTeacherCertControl ? "Restrict to Admin" : "Allow Teachers"}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          <Card padding="md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <div>
                <h3 style={{ fontSize: "var(--text-sm)", fontWeight: 700, margin: 0 }}>
                  Recent Assessments &amp; Evaluation Status
                </h3>
                <p style={{ fontSize: "11px", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  Overview of assessment schedule, format, and configured certificate policy status.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setActiveTab("tests")}>
                View All Tests →
              </Button>
            </div>

            <div tabIndex={0} role="region" aria-label="Assessment ledger table" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                <thead>
                  <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)" }}>
                    <th style={{ padding: "8px 12px" }}>Title &amp; Format</th>
                    <th style={{ padding: "8px 12px" }}>Subject</th>
                    <th style={{ padding: "8px 12px" }}>Batch</th>
                    <th style={{ padding: "8px 12px" }}>Date</th>
                    <th style={{ padding: "8px 12px" }}>Status</th>
                    <th style={{ padding: "8px 12px" }}>Certificate Policy</th>
                    <th style={{ padding: "8px 12px", textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleAssessments.slice(0, 5).map((exam) => {
                    const certEnabled = Boolean(exam.certificatePolicy?.enabled);
                    const threshold = exam.certificatePolicy?.minPercentage ?? 75;

                    return (
                      <tr key={exam.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                        <td style={{ padding: "10px 12px" }}>
                          <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{exam.title}</div>
                          <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "capitalize" }}>
                            {(exam.type || "regular-class-test").replace(/-/g, " ")} &bull; Max {exam.totalMarks} Marks
                          </div>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Badge variant="accent" size="sm">{exam.subject}</Badge>
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>
                          {exam.batch}
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>
                          {exam.date}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Badge
                            variant={exam.status === "published" ? "success" : exam.status === "draft" ? "neutral" : "accent"}
                            size="sm"
                          >
                            {exam.status || "published"}
                          </Badge>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          {!caps.supportsExamCertificates ? (
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              Not enabled
                            </span>
                          ) : certEnabled ? (
                            <Badge variant="success" size="sm">
                              Certificates Enabled (≥{threshold}%)
                            </Badge>
                          ) : (
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                              Certificates Disabled (Class Test)
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>
                          {(!isServerMode ? (role === "teacher" || role === "academy-admin") : (isServerTeacher && exam.status === "draft")) ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenRecordMarksModal(exam)}
                            >
                              Marks Ledger
                            </Button>
                          ) : isServerMode && exam.status === "published" && (role === "teacher" || role === "academy-admin") ? (
                            <Badge variant="neutral" size="sm">Locked</Badge>
                          ) : caps.supportsOnlineMcqExams && exam.type === "online-mock-exam" && role === "student" ? (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                const mock = mockExams.find((m) => m.id === exam.linkedMockExamId || m.id === exam.id);
                                if (mock) handleOpenInstructions(mock);
                              }}
                            >
                              Take Exam →
                            </Button>
                          ) : exam.type === "online-mock-exam" && role === "parent" ? (
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              Student Attempt Only
                            </span>
                          ) : (
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {activeTab === "tests" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
              Assessment Catalog &amp; Marks Management ({visibleAssessments.length})
            </h3>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
              {role === "teacher" ? `Showing assessments managed by ${currentTeacher?.name || "you"}` : "Showing academy assessment records"}
            </span>
          </div>

          {visibleAssessments.length === 0 ? (
            <Card padding="lg" style={{ textAlign: "center", color: "var(--color-neutral-dark)" }}>
              <p>No assessments match the current filter criteria.</p>
              <Button
                variant="secondary"
                size="sm"
                style={{ marginTop: "var(--space-2)" }}
                onClick={() => {
                  setFilterSubject("all");
                  setFilterBatch("all");
                  setFilterType("all");
                  setFilterStatus("all");
                  setSearchQuery("");
                }}
              >
                Reset Filters
              </Button>
            </Card>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "var(--space-4)" }}>
              {visibleAssessments.map((exam) => {
                const isTeacherOwner = role === "teacher" && exam.teacherId === currentTeacherId;
                const canEdit = isServerMode ? isTeacherOwner && exam.status === "draft" : (role === "academy-admin" || isTeacherOwner);
                const certEnabled = Boolean(exam.certificatePolicy?.enabled);
                const certThreshold = exam.certificatePolicy?.minPercentage ?? 75;
                const scopedScoresForCard = scopeAssessmentScoresForRole(exam, scopeParams);
                const evaluatedCount = scopedScoresForCard.filter((s) => s.status === "evaluated").length;
                const serverBatchId = serverBatchIdByAssessmentId[exam.id];
                const serverBatchTotal = serverBatchId ? (serverRosterByBatchId[serverBatchId]?.length ?? 0) : 0;

                return (
                  <div
                    key={exam.id}
                    style={{
                      backgroundColor: "var(--color-surface)",
                      borderRadius: "var(--radius-lg)",
                      border: "1px solid var(--color-border)",
                      padding: "var(--space-4)",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: "var(--space-3)",
                      boxShadow: "var(--shadow-sm)",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px" }}>
                        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          <Badge variant="accent" size="sm">{exam.subject}</Badge>
                          <Badge
                            variant={
                              exam.type === "board-mock-test"
                                ? "warning"
                                : exam.type === "online-mock-exam"
                                ? "success"
                                : "neutral"
                            }
                            size="sm"
                          >
                            {(exam.type || "regular-class-test").replace(/-/g, " ")}
                          </Badge>
                        </div>
                        <Badge
                          variant={exam.status === "published" ? "success" : exam.status === "draft" ? "neutral" : "accent"}
                          size="sm"
                        >
                          {exam.status || "published"}
                        </Badge>
                      </div>

                      <h4 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 6px", color: "var(--color-primary)" }}>
                        {exam.title}
                      </h4>

                      <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.6 }}>
                        <div>Date: <strong>{exam.date}</strong> &bull; Total Marks: <strong>{exam.totalMarks}</strong></div>
                        <div>Batch: {exam.batch} &bull; Class: <strong>{exam.classGrade}</strong></div>
                        <div>
                          Evaluator: <strong>{faculty.find((f) => f.id === exam.teacherId)?.name || "Faculty"}</strong>
                        </div>
                      </div>

                      {caps.supportsExamCertificates && (
                      <div
                        style={{
                          marginTop: "var(--space-3)",
                          padding: "6px 10px",
                          borderRadius: "var(--radius-sm)",
                          backgroundColor: certEnabled ? "var(--color-success-bg)" : "var(--color-surface-muted)",
                          border: certEnabled ? "1px solid var(--color-success-border)" : "1px solid var(--color-border)",
                          fontSize: "11px",
                        }}
                      >
                        {certEnabled ? (
                          <div style={{ color: "var(--color-success)", fontWeight: 600 }}>
                            Certificate Policy: <strong>Active (≥{certThreshold}%)</strong>
                            <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", fontWeight: 400 }}>
                              {exam.certificatePolicy?.certificateTitle || "Merit Certificate"}
                            </div>
                          </div>
                        ) : (
                          <div style={{ color: "var(--color-neutral-dark)" }}>
                            Certificates: <strong>Disabled</strong> (Standard Marks Only)
                          </div>
                        )}
                      </div>
                      )}

                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "6px" }}>
                        {role === "student" || role === "parent" ? (
                          <>
                            Your Status:{" "}
                            <strong>{evaluatedCount > 0 ? "Evaluated" : "Pending Evaluation"}</strong>
                          </>
                        ) : isServerMode ? (
                          <>
                            Evaluation Progress:{" "}
                            <strong>
                              {evaluatedCount} / {serverBatchTotal} enrolled student(s)
                            </strong>{" "}
                            scored
                          </>
                        ) : (
                          <>
                            Evaluation Progress: <strong>{evaluatedCount} evaluated score(s)</strong> recorded
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderTop: "1px solid var(--color-border)",
                        paddingTop: "var(--space-3)",
                        gap: "var(--space-2)",
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        {canEdit && !isServerMode && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenCreateAssessmentModal(exam)}
                              style={{
                                fontSize: "11px",
                                color: "var(--color-neutral-dark)",
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                fontWeight: 600,
                                padding: "4px",
                              }}
                            >
                              Edit Settings
                            </button>
                            {exam.status === "published" ? (
                              <button
                                type="button"
                                onClick={() => handleTogglePublishStatus(exam, "draft")}
                                style={{
                                  fontSize: "11px",
                                  color: "var(--color-warning)",
                                  background: "none",
                                  border: "none",
                                  cursor: "pointer",
                                  fontWeight: 600,
                                  padding: "4px",
                                }}
                                title="Unpublish this assessment to make it a draft (hidden from students)"
                              >
                                Unpublish
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleTogglePublishStatus(exam, "published")}
                                style={{
                                  fontSize: "11px",
                                  color: "var(--color-success)",
                                  background: "none",
                                  border: "none",
                                  cursor: "pointer",
                                  fontWeight: 600,
                                  padding: "4px",
                                }}
                                title="Publish this assessment to make it visible to enrolled students"
                              >
                                Publish →
                              </button>
                            )}
                          </>
                        )}
                        {canEdit && isServerMode && exam.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => handleTogglePublishStatus(exam, "published")}
                            style={{
                              fontSize: "11px",
                              color: "var(--color-success)",
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              fontWeight: 600,
                              padding: "4px",
                            }}
                            title="Publish this assessment once all enrolled students have saved marks"
                          >
                            Publish Results
                          </button>
                        )}
                        {isServerMode && exam.status === "published" && (role === "teacher" || role === "academy-admin") && (
                          <Badge variant="neutral" size="sm">Published &amp; Locked</Badge>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: "6px" }}>
                        {caps.supportsOnlineMcqExams && exam.type === "online-mock-exam" && role !== "parent" ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              const mock = visibleMockExams.find((m) => m.id === exam.linkedMockExamId || m.id === exam.id);
                              if (mock) handleOpenInstructions(mock);
                              else showToast("Mock examination details not found.");
                            }}
                          >
                            {role === "student" ? "Take Mock Exam →" : "Preview Exam Engine →"}
                          </Button>
                        ) : exam.type === "online-mock-exam" && role === "parent" ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setActiveTab("results")}
                          >
                            View Child Result →
                          </Button>
                        ) : canEdit ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleOpenRecordMarksModal(exam)}
                          >
                            Enter Marks →
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setActiveTab("results")}
                          >
                            View Result →
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "results" && (
        !targetStudent ? (
          <Card padding="lg" style={{ textAlign: "center", color: "var(--color-neutral-dark)", margin: "var(--space-4) 0" }}>
            <h4 style={{ fontSize: "var(--text-base)", fontWeight: 600, marginBottom: "var(--space-2)" }}>No Student Linked</h4>
            <p style={{ fontSize: "var(--text-xs)", margin: 0 }}>
              There is currently no student record associated with this account to display assessment results.
            </p>
          </Card>
        ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <Card padding="lg" style={{ borderLeft: "4px solid var(--brand-brick)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                  <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                    {targetStudent.name} &bull; Academic Assessment Record
                  </h3>
                  <Badge variant="accent" size="sm">{targetStudent.classGrade}</Badge>
                  <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                    {targetStudent.board} &bull; Guardian: {targetStudent.guardianName}
                  </span>
                </div>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                  Evaluated scores across regular class tests, periodic unit tests, and board preparation mocks.
                </p>
              </div>

              <div style={{ textAlign: "right" }}>
                <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Overall Average</span>
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 800, color: resultsSummary.cumulativePercentage >= 75 ? "var(--color-success)" : "var(--color-primary)" }}>
                  {resultsSummary.cumulativePercentage}%
                </div>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                gap: "var(--space-3)",
                marginBottom: "var(--space-4)",
              }}
            >
              <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
                <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Evaluated Tests</div>
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)" }}>
                  {resultsSummary.totalEvaluated}
                </div>
              </div>

              <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
                <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Marks Obtained</div>
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-accent)" }}>
                  {resultsSummary.totalMarksObtained} / {resultsSummary.totalMarksMax}
                </div>
              </div>

              {Object.keys(resultsSummary.subjectStats).map((subj) => {
                const item = resultsSummary.subjectStats[subj];
                return (
                  <div key={subj} style={{ backgroundColor: "var(--brand-limestone-subtle)", border: "1px solid var(--color-border)", padding: "12px", borderRadius: "var(--radius-md)", textAlign: "center" }}>
                    <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>{subj}</div>
                    <div style={{ fontSize: "var(--text-base)", fontWeight: 700, color: "var(--color-primary)" }}>
                      {item.obtained}/{item.max} ({item.pct}%)
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card padding="md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <div>
                <h4 style={{ fontSize: "var(--text-sm)", fontWeight: 700, margin: 0 }}>
                  Itemized Assessment Scorecard ({studentResultsLedger.length})
                </h4>
                <p style={{ fontSize: "11px", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  Detailed results showing marks obtained, calculated percentages, faculty diagnostics, and publication status.
                </p>
              </div>
            </div>

            {studentResultsLedger.length === 0 ? (
              <div style={{ padding: "var(--space-6)", textAlign: "center", color: "var(--color-neutral-dark)", fontSize: "var(--text-xs)" }}>
                No evaluated test records available for {targetStudent.name} under the selected filters.
              </div>
            ) : (
              <div tabIndex={0} role="region" aria-label="Assessment ledger table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                  <thead>
                    <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)" }}>
                      <th style={{ padding: "8px 12px" }}>Subject</th>
                      <th style={{ padding: "8px 12px" }}>Assessment Title</th>
                      <th style={{ padding: "8px 12px" }}>Format</th>
                      <th style={{ padding: "8px 12px" }}>Date</th>
                      <th style={{ padding: "8px 12px" }}>Marks Obtained</th>
                      <th style={{ padding: "8px 12px" }}>Percentage</th>
                      <th style={{ padding: "8px 12px" }}>Standing</th>
                      <th style={{ padding: "8px 12px" }}>Teacher Feedback</th>
                      <th style={{ padding: "8px 12px", textAlign: "right" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentResultsLedger.map((record) => (
                      <tr key={record.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                        <td style={{ padding: "10px 12px" }}>
                          <Badge variant="accent" size="sm">{record.subject}</Badge>
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 600, color: "var(--color-primary)" }}>
                          {record.title}
                          {record.certPolicyEnabled && (
                            <div style={{ fontSize: "10px", color: "var(--color-success)", fontWeight: 600, marginTop: "2px" }}>
                              Certificate Qualified (Policy ≥ {record.certThreshold}%)
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Badge variant="neutral" size="sm">
                            {record.type.replace(/-/g, " ")}
                          </Badge>
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>
                          {record.date}
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 700, color: "var(--color-primary)" }}>
                          {record.marksObtained} / {record.totalMarks}
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 700, color: record.percentage >= 75 ? "var(--color-success)" : "inherit" }}>
                          {record.percentage}%
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Badge variant={record.percentage >= 75 ? "success" : "neutral"} size="sm">
                            {record.status}
                          </Badge>
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)", maxWidth: "200px" }}>
                          {record.feedback || "-"}
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>
                          {record.issuedCertificate ? (
                            <button
                              type="button"
                              onClick={() => handlePreviewCertificateModal(record.issuedCertificate!)}
                              style={{
                                padding: "3px 8px",
                                borderRadius: "var(--radius-sm)",
                                fontSize: "10px",
                                fontWeight: 700,
                                backgroundColor: "var(--color-success-bg)",
                                color: "var(--color-success)",
                                border: "1px solid var(--color-success-border)",
                                cursor: "pointer",
                              }}
                            >
                              View Issued Cert
                            </button>
                          ) : (
                            <Badge variant={record.isPublished ? "success" : "neutral"} size="sm">
                              {record.isPublished ? "Published" : "Draft"}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
        )
      )}

      {activeTab === "certificates" && !caps.supportsExamCertificates && (
        <Card padding="lg" style={{ borderLeft: "4px solid var(--color-border)" }}>
          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 6px" }}>
            Examination Certificates Not Enabled
          </h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0, lineHeight: 1.5 }}>
            Digital merit certificate issuance and certificate policy templates are not backed by the production database yet.
            Use Tests &amp; Marks and Results &amp; Reports for verified draft assessments, mark entry, and published scorecards.
          </p>
        </Card>
      )}

      {activeTab === "certificates" && caps.supportsExamCertificates && (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
          <Card padding="md" style={{ borderLeft: "4px solid var(--color-success)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <div>
                <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 4px" }}>
                  Coaching Assessment Certificate Directorate
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0, lineHeight: 1.5 }}>
                  Certificates are <strong>NOT automatically issued</strong> for every class test. Each assessment has an independently configurable policy.
                  Board-preparation mock tests and designated honors tests can have certificate issuance enabled with custom percentage thresholds.
                </p>
              </div>

              {role === "academy-admin" && (
                <Badge variant={allowTeacherCertControl ? "success" : "neutral"} size="sm">
                  Faculty Config: {allowTeacherCertControl ? "Enabled" : "Admin Only"}
                </Badge>
              )}
            </div>
          </Card>

          <Card padding="sm">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "var(--text-xs)", fontWeight: 700 }}>
                  Select Assessment Policy:
                </span>
                <select
                  aria-label="Select Assessment Policy"
                  value={selectedCertAssessmentId}
                  onChange={(e) => setSelectedCertAssessmentId(e.target.value)}
                  style={{
                    fontSize: "var(--text-xs)",
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border)",
                    fontWeight: 600,
                  }}
                >
                  {certificateAssessments.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.subject} &bull; Policy: ≥{ex.certificatePolicy?.minPercentage}%)
                    </option>
                  ))}
                  {certificateAssessments.length === 0 && (
                    <option value="">No assessments currently have certificates enabled</option>
                  )}
                </select>
              </div>

              {activeCertAssessment && canTeacherConfigureCert && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleOpenCreateAssessmentModal(activeCertAssessment)}
                >
                  Configure Assessment Policy
                </Button>
              )}
            </div>
          </Card>

          {activeCertAssessment && activeCertAssessment.certificatePolicy?.enabled ? (
            <Card padding="md">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                    <Badge variant="success" size="sm">Certificates Enabled</Badge>
                    <Badge variant="accent" size="sm">{activeCertAssessment.subject}</Badge>
                    <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>{activeCertAssessment.batch}</span>
                  </div>
                  <h4 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                    {activeCertAssessment.title}
                  </h4>
                  <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "4px" }}>
                    Certificate Title: <strong>{activeCertAssessment.certificatePolicy.certificateTitle || "Certificate of Academic Distinction"}</strong> &bull; Minimum Qualifying Score: <strong style={{ color: "var(--color-success)" }}>≥ {activeCertAssessment.certificatePolicy.minPercentage}%</strong>
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>Policy Rule</div>
                  <div style={{ fontSize: "var(--text-base)", fontWeight: 700, color: "var(--color-primary)" }}>
                    Threshold: ≥ {activeCertAssessment.certificatePolicy.minPercentage}%
                  </div>
                </div>
              </div>

              <div tabIndex={0} role="region" aria-label="Assessment ledger table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                  <thead>
                    <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)" }}>
                      <th style={{ padding: "8px 12px" }}>Candidate Name</th>
                      <th style={{ padding: "8px 12px" }}>Class / Board</th>
                      <th style={{ padding: "8px 12px" }}>Score Obtained</th>
                      <th style={{ padding: "8px 12px" }}>Percentage</th>
                      <th style={{ padding: "8px 12px" }}>Eligibility Audit</th>
                      <th style={{ padding: "8px 12px" }}>Issuance State</th>
                      <th style={{ padding: "8px 12px", textAlign: "right" }}>Authorized Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {certAuditList.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: "16px", textAlign: "center", color: "var(--color-neutral-dark)" }}>
                          No student marks recorded for this assessment yet.
                        </td>
                      </tr>
                    ) : (
                      certAuditList.map((item) => (
                        <tr key={item.student.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                          <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                            {item.student.name}
                          </td>
                          <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>
                            {item.student.classGrade} ({item.student.board})
                          </td>
                          <td style={{ padding: "10px 12px", fontWeight: 700 }}>
                            {item.marksObtained} / {item.totalMarks}
                          </td>
                          <td style={{ padding: "10px 12px", fontWeight: 700, color: item.isEligible ? "var(--color-success)" : "inherit" }}>
                            {item.percentage}%
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            {item.isEligible ? (
                              <Badge variant="success" size="sm">
                                Qualified (≥{activeCertAssessment.certificatePolicy!.minPercentage}%)
                              </Badge>
                            ) : (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", fontStyle: "italic" }}>
                                Ineligible (&lt; {activeCertAssessment.certificatePolicy!.minPercentage}%)
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            {item.issuedCert ? (
                              <Badge variant="success" size="sm">
                                Issued ({item.issuedCert.certificateNumber})
                              </Badge>
                            ) : item.revokedCert ? (
                              <Badge variant="warning" size="sm">
                                Revoked
                              </Badge>
                            ) : item.isEligible ? (
                              <Badge variant="accent" size="sm">
                                Pending Issuance
                              </Badge>
                            ) : (
                              <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>Not Offered</span>
                            )}
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "right" }}>
                            {item.issuedCert ? (
                              <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handlePreviewCertificateModal(item.issuedCert!)}
                                >
                                  Print / PDF
                                </Button>
                                {(role === "academy-admin" || (role === "teacher" && canTeacherConfigureCert)) && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    style={{ color: "var(--color-danger)", borderColor: "var(--color-danger-border)" }}
                                    onClick={() => handleOpenRevokeConfirm(item.issuedCert!)}
                                  >
                                    Revoke
                                  </Button>
                                )}
                              </div>
                            ) : item.isEligible ? (
                              (role === "academy-admin" || (role === "teacher" && canTeacherConfigureCert)) ? (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleOpenIssueConfirm(item)}
                                >
                                  Confirm &amp; Issue →
                                </Button>
                              ) : (
                                <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Awaiting Admin</span>
                              )
                            ) : (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <Card padding="lg" style={{ textAlign: "center", color: "var(--color-neutral-dark)" }}>
              <p>No assessment selected or certificates are disabled for the selected assessment.</p>
              {(role === "academy-admin" || role === "teacher") && (
                <Button
                  variant="primary"
                  size="sm"
                  style={{ marginTop: "var(--space-2)" }}
                  onClick={() => handleOpenCreateAssessmentModal()}
                >
                  + Create Assessment with Certificates Enabled
                </Button>
              )}
            </Card>
          )}

          <Card padding="md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <div>
                <h4 style={{ fontSize: "var(--text-sm)", fontWeight: 700, margin: 0 }}>
                  Official Certificates Ledger ({visibleIssuedCertificates.length})
                </h4>
                <p style={{ fontSize: "11px", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  Record of verified certificates issued during this academic session.
                </p>
              </div>
            </div>

            {visibleIssuedCertificates.length === 0 ? (
              <div style={{ padding: "var(--space-6)", textAlign: "center", color: "var(--color-neutral-dark)", fontSize: "var(--text-xs)" }}>
                No certificates have been issued yet. Configure an assessment certificate policy and issue to qualifying candidates.
              </div>
            ) : (
              <div tabIndex={0} role="region" aria-label="Assessment ledger table" style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left" }}>
                  <thead>
                    <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)" }}>
                      <th style={{ padding: "8px 12px" }}>Certificate ID</th>
                      <th style={{ padding: "8px 12px" }}>Candidate</th>
                      <th style={{ padding: "8px 12px" }}>Assessment</th>
                      <th style={{ padding: "8px 12px" }}>Score &amp; %</th>
                      <th style={{ padding: "8px 12px" }}>Issued Date</th>
                      <th style={{ padding: "8px 12px" }}>Issued By</th>
                      <th style={{ padding: "8px 12px" }}>Status</th>
                      <th style={{ padding: "8px 12px", textAlign: "right" }}>Document</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleIssuedCertificates.map((cert) => (
                      <tr key={cert.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                        <td style={{ padding: "10px 12px", fontWeight: 700, color: "var(--color-primary)" }}>
                          {cert.certificateNumber}
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                          {cert.studentName}
                          <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", fontWeight: 400 }}>
                            {cert.classGrade} &bull; {cert.board}
                          </div>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <div>{cert.assessmentName}</div>
                          <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>{cert.subject}</div>
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 700, color: "var(--color-success)" }}>
                          {cert.scoreObtained}/{cert.totalMarks} ({cert.percentage}%)
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>
                          {cert.issuedDate}
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--color-neutral-dark)" }}>
                          {cert.issuedBy}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Badge variant={cert.status === "issued" ? "success" : "warning"} size="sm">
                            {cert.status === "issued" ? "Active / Issued" : "Revoked"}
                          </Badge>
                        </td>
                        <td style={{ padding: "10px 12px", textAlign: "right" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handlePreviewCertificateModal(cert, cert.status === "issued")}
                          >
                            Preview / PDF →
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {isAssessmentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAssessmentModalOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "var(--space-4)",
          }}
        >
          <Card padding="lg" style={{ maxWidth: "600px", width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-3)" }}>
              <div>
                <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  {editingAssessmentId ? "Edit Assessment & Policy" : "Create New Assessment"}
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  Configure assessment parameters, schedule, maximum marks, and certificate eligibility policy.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAssessmentModalOpen(false)}
                style={{ background: "none", border: "none", fontSize: "18px", cursor: "pointer", color: "var(--color-neutral-dark)" }}
              >
                &times;
              </button>
            </div>

            {formError && (
              <div style={{ backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: "var(--radius-sm)", padding: "8px 12px", fontSize: "11px", color: "var(--color-danger)", marginBottom: "var(--space-3)" }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveAssessment}>
              <div style={{ marginBottom: "var(--space-3)" }}>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Test Title *</label>
                <input
                  type="text"
                  required
                  maxLength={isServerMode ? 160 : undefined}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Class X Mathematics Quadratic Equations Unit Test"
                  style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                />
              </div>

              {isServerMode ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Assigned Active Batch *</label>
                    <select
                      aria-label="Assigned Active Batch"
                      required
                      value={effectiveFormBatchId}
                      onChange={(e) => setFormBatchId(e.target.value)}
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                    >
                      {activeServerTeacherBatches.map((b) => (
                        <option key={b.id} value={b.id}>{b.name} ({b.subject} - {b.classGrade})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Maximum Marks *</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      required
                      value={formTotalMarks}
                      onChange={(e) => setFormTotalMarks(parseInt(e.target.value, 10) || 0)}
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                    />
                  </div>
                </div>
              ) : (
              <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Category / Type</label>
                  <select
                    aria-label="Category / Type"
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as AssessmentType)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    <option value="regular-class-test">Regular Class Test (No Cert Default)</option>
                    <option value="periodic-unit-test">Periodic Unit Test</option>
                    <option value="board-mock-test">Board Preparation Mock Test</option>
                    <option value="online-mock-exam">Online Mock Examination</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Subject</label>
                  <select
                    aria-label="Subject"
                    value={workspaceSubjectOptions.includes(formSubject) ? formSubject : (workspaceSubjectOptions[0] ?? formSubject)}
                    onChange={(e) => setFormSubject(e.target.value)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    {(workspaceSubjectOptions.length > 0 ? workspaceSubjectOptions : [formSubject]).map((subjectName) => (
                      <option key={subjectName} value={subjectName}>{subjectName}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Batch / Class</label>
                  <select
                    aria-label="Batch / Class"
                    value={formBatch}
                    onChange={(e) => {
                      setFormBatch(e.target.value);
                      const matching = batches.find((b) => b.name === e.target.value);
                      if (matching) setFormClassGrade(matching.classGrade);
                    }}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.name}>{b.name} ({b.classGrade})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Examination Date</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Maximum Marks *</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={formTotalMarks}
                    onChange={(e) => setFormTotalMarks(parseInt(e.target.value) || 0)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Assigned Teacher</label>
                  <select
                    aria-label="Assigned Teacher"
                    value={formTeacherId}
                    onChange={(e) => setFormTeacherId(e.target.value)}
                    disabled={role === "teacher"} 
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    {faculty.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} ({t.assignedSubjects.join(", ")})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Result Status</label>
                  <select
                    aria-label="Result Status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as AssessmentStatus)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    <option value="draft">Draft (Unpublished)</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="published">Published</option>
                  </select>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: formCertEnabled ? "var(--color-success-bg)" : "var(--color-surface-muted)",
                  border: formCertEnabled ? "1px solid var(--color-success-border)" : "1px solid var(--color-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-3)",
                  marginBottom: "var(--space-4)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <input
                    type="checkbox"
                    id="formCertEnabled"
                    checked={formCertEnabled}
                    disabled={!canTeacherConfigureCert}
                    onChange={(e) => setFormCertEnabled(e.target.checked)}
                    style={{ width: "16px", height: "16px", accentColor: "var(--brand-brick)", cursor: "pointer" }}
                  />
                  <label htmlFor="formCertEnabled" style={{ fontSize: "var(--text-xs)", fontWeight: 700, cursor: "pointer" }}>
                    Enable Certificate Issuance Policy for this Assessment
                  </label>
                </div>

                {!canTeacherConfigureCert && (
                  <div style={{ fontSize: "10px", color: "var(--color-warning)", marginBottom: "6px" }}>
                    Note: Certificate policy configuration has been restricted by the Academy Administrator.
                  </div>
                )}

                {formCertEnabled && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginTop: "var(--space-2)" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>
                        Minimum Qualifying Percentage (%):
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required={formCertEnabled}
                        value={formCertMinPercentage}
                        onChange={(e) => setFormCertMinPercentage(parseInt(e.target.value) || 0)}
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                      />
                      <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
                        e.g. 75% for merit, 80% for board preparation distinction.
                      </span>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>
                        Certificate Title / Honor:
                      </label>
                      <input
                        type="text"
                        value={formCertTitle}
                        onChange={(e) => setFormCertTitle(e.target.value)}
                        placeholder="e.g. Certificate of Academic Distinction"
                        style={{ width: "100%", padding: "5px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                      />
                    </div>
                  </div>
                )}
              </div>
              </>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsAssessmentModalOpen(false)} disabled={serverSaving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={serverSaving}>
                  {serverSaving ? "Saving..." : editingAssessmentId ? "Save Changes" : "Create Assessment"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {isRecordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsRecordModalOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "var(--space-4)",
          }}
        >
          <Card padding="lg" style={{ maxWidth: "480px", width: "100%" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-2)" }}>
              Record Assessment Marks
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginBottom: "var(--space-4)" }}>
              Enter student score and diagnostic feedback. Percentages and certificate eligibility will update automatically.
            </p>

            {recordError && (
              <div style={{ backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: "var(--radius-sm)", padding: "8px 12px", fontSize: "11px", color: "var(--color-danger)", marginBottom: "var(--space-3)" }}>
                {recordError}
              </div>
            )}

            <form onSubmit={handleSaveMarks}>
              <div style={{ marginBottom: "var(--space-3)" }}>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Target Assessment:</label>
                <select
                  aria-label="Target Assessment"
                  value={isServerMode ? effectiveRecordExamId : recordExamId}
                  onChange={(e) => {
                    const nextExamId = e.target.value;
                    setRecordExamId(nextExamId);
                    if (isServerMode) {
                      const bId = serverBatchIdByAssessmentId[nextExamId];
                      const roster = bId ? (serverRosterByBatchId[bId] ?? []) : [];
                      const nextStd = roster[0]?.id || "";
                      setRecordStudentId(nextStd);
                      const liveExam = assessments.find((a) => a.id === nextExamId);
                      const existingScore = liveExam?.studentScores.find((sc) => sc.studentId === nextStd);
                      setRecordMarksInput(existingScore ? String(existingScore.marksObtained) : "");
                    }
                  }}
                  style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                >
                  {(isServerMode ? serverDraftAssessments : visibleAssessments).map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.subject} &bull; Max {ex.totalMarks})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: "var(--space-3)" }}>
                <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Student:</label>
                <select
                  aria-label="Student"
                  value={isServerMode ? effectiveRecordStudentId : recordStudentId}
                  onChange={(e) => {
                    const nextStd = e.target.value;
                    setRecordStudentId(nextStd);
                    if (isServerMode) {
                      const liveExam = assessments.find((a) => a.id === effectiveRecordExamId);
                      const existingScore = liveExam?.studentScores.find((sc) => sc.studentId === nextStd);
                      setRecordMarksInput(existingScore ? String(existingScore.marksObtained) : "");
                    }
                  }}
                  style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                >
                  {isServerMode
                    ? effectiveRecordRoster.map((std) => (
                        <option key={std.id} value={std.id}>
                          {std.name} ({std.admissionNumber})
                        </option>
                      ))
                    : teacherStudents.map((std) => (
                        <option key={std.id} value={std.id}>
                          {std.name} ({std.classGrade} &bull; {std.board})
                        </option>
                      ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: isServerMode ? "1fr" : "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Marks Obtained *</label>
                  <input
                    type="number"
                    min={0}
                    max={assessments.find((a) => a.id === (isServerMode ? effectiveRecordExamId : recordExamId))?.totalMarks}
                    step={isServerMode ? 1 : 0.5}
                    required
                    value={recordMarksInput}
                    onChange={(e) => setRecordMarksInput(e.target.value)}
                    style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>

                {!isServerMode && (
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Evaluation State</label>
                    <select
                      aria-label="Evaluation State"
                      value={recordStatusInput}
                      onChange={(e) => setRecordStatusInput(e.target.value as "evaluated" | "absent" | "pending")}
                      style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                    >
                      <option value="evaluated">Evaluated</option>
                      <option value="absent">Absent</option>
                      <option value="pending">Pending Review</option>
                    </select>
                  </div>
                )}
              </div>

              {!isServerMode && (
                <div style={{ marginBottom: "var(--space-4)" }}>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Teacher Diagnostic Feedback</label>
                  <input
                    type="text"
                    value={recordFeedbackInput}
                    onChange={(e) => setRecordFeedbackInput(e.target.value)}
                    placeholder="e.g. Excellent conceptual rigor; practice numerical calculations"
                    style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsRecordModalOpen(false)} disabled={serverSaving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={serverSaving}>
                  {serverSaving ? "Saving..." : "Save Marks Entry"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {confirmPublishExam && isServerTeacher && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm publish assessment"
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 60,
            padding: "var(--space-4)",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !serverSaving) setConfirmPublishExam(null);
          }}
        >
          <Card padding="lg" style={{ maxWidth: "460px", width: "100%" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 8px" }}>
              Publish Assessment Results
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 12px", lineHeight: 1.5 }}>
              Publishing <strong>{confirmPublishExam.title}</strong> locks all student marks permanently and releases them to students and linked parents.
            </p>
            <p style={{ fontSize: "var(--text-xs)", margin: "0 0 16px" }}>
              Scored students:{" "}
              <strong>
                {confirmPublishExam.studentScores.length} /{" "}
                {serverRosterByBatchId[serverBatchIdByAssessmentId[confirmPublishExam.id] || ""]?.length ?? 0}
              </strong>
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button type="button" variant="secondary" size="sm" disabled={serverSaving} onClick={() => setConfirmPublishExam(null)}>
                Cancel
              </Button>
              <Button type="button" variant="primary" size="sm" disabled={serverSaving} onClick={() => { void handleConfirmServerPublish(); }}>
                {serverSaving ? "Publishing..." : "Confirm Publish"}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {isConfirmIssueOpen && pendingIssueCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsConfirmIssueOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "var(--space-4)",
          }}
        >
          <Card padding="lg" style={{ maxWidth: "480px", width: "100%" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-2)", color: "var(--color-primary)" }}>
              Confirm Certificate Issuance
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.5, marginBottom: "var(--space-3)" }}>
              You are about to issue an official academic achievement certificate in accordance with this assessment&apos;s verified policy.
            </p>

            <div style={{ backgroundColor: "var(--color-surface-muted)", padding: "12px", borderRadius: "var(--radius-md)", fontSize: "var(--text-xs)", marginBottom: "var(--space-4)", display: "flex", flexDirection: "column", gap: "6px" }}>
              <div>Candidate: <strong>{pendingIssueCandidate.student.name}</strong> ({pendingIssueCandidate.student.classGrade})</div>
              <div>Assessment: <strong>{pendingIssueCandidate.assessment.title}</strong></div>
              <div>Score: <strong>{pendingIssueCandidate.marksObtained} / {pendingIssueCandidate.totalMarks} ({pendingIssueCandidate.percentage}%)</strong></div>
              <div>Policy Threshold: <strong style={{ color: "var(--color-success)" }}>≥ {pendingIssueCandidate.assessment.certificatePolicy?.minPercentage}%</strong></div>
              <div>Certificate Title: <strong>{pendingIssueCandidate.assessment.certificatePolicy?.certificateTitle || "Certificate of Academic Distinction"}</strong></div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button variant="secondary" size="sm" onClick={() => setIsConfirmIssueOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirmIssueCertificate}>
                Confirm &amp; Issue Certificate
              </Button>
            </div>
          </Card>
        </div>
      )}

      {isConfirmRevokeOpen && pendingRevokeCert && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsConfirmRevokeOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "var(--space-4)",
          }}
        >
          <Card padding="lg" style={{ maxWidth: "480px", width: "100%" }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, marginBottom: "var(--space-2)", color: "var(--color-danger)" }}>
              Revoke Issued Certificate?
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", lineHeight: 1.5, marginBottom: "var(--space-3)" }}>
              Are you sure you wish to revoke certificate <strong>{pendingRevokeCert.certificateNumber}</strong> for <strong>{pendingRevokeCert.studentName}</strong>?
              The certificate will be recorded as Revoked in the ledger.
            </p>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>
                Revocation Reason / Administrative Justification:
              </label>
              <input
                type="text"
                value={revokeReasonInput}
                onChange={(e) => setRevokeReasonInput(e.target.value)}
                style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button variant="secondary" size="sm" onClick={() => setIsConfirmRevokeOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" style={{ backgroundColor: "var(--color-danger)", border: "none" }} onClick={handleConfirmRevoke}>
                Confirm Revocation
              </Button>
            </div>
          </Card>
        </div>
      )}

      {isAuthorModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAuthorModalOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "var(--space-4)",
          }}
        >
          <Card padding="lg" style={{ maxWidth: "680px", width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-3)" }}>
              <div>
                <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  {authoringExamId ? "Edit Mock Examination & MCQ Bank" : "Create New Online Mock Examination"}
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  Configure syllabus parameters, duration, questions, deterministic answer key, and explanations.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAuthorModalOpen(false)}
                style={{ background: "none", border: "none", fontSize: "18px", cursor: "pointer", color: "var(--color-neutral-dark)" }}
              >
                &times;
              </button>
            </div>

            {authorError && (
              <div style={{ backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: "var(--radius-sm)", padding: "8px 12px", fontSize: "11px", color: "var(--color-danger)", marginBottom: "var(--space-3)" }}>
                {authorError}
              </div>
            )}

            <form onSubmit={handleSaveAuthorExam}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Exam Title *</label>
                  <input
                    type="text"
                    required
                    value={authorTitle}
                    onChange={(e) => setAuthorTitle(e.target.value)}
                    placeholder="e.g. Class X Mathematics Speed Mock Trial"
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Subject</label>
                  <select
                    aria-label="Subject"
                    value={workspaceSubjectOptions.includes(authorSubject) ? authorSubject : (workspaceSubjectOptions[0] ?? authorSubject)}
                    onChange={(e) => setAuthorSubject(e.target.value)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    {(workspaceSubjectOptions.length > 0 ? workspaceSubjectOptions : [authorSubject]).map((subjectName) => (
                      <option key={subjectName} value={subjectName}>{subjectName}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Class Grade</label>
                  <select
                    aria-label="Class Grade"
                    value={workspaceClassOptions.includes(authorClassGrade) ? authorClassGrade : (workspaceClassOptions[0] ?? authorClassGrade)}
                    onChange={(e) => setAuthorClassGrade(e.target.value)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  >
                    {(workspaceClassOptions.length > 0 ? workspaceClassOptions : [authorClassGrade]).map((clsName) => (
                      <option key={clsName} value={clsName}>{clsName}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Duration (Minutes) *</label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    required
                    value={authorDuration}
                    onChange={(e) => setAuthorDuration(parseInt(e.target.value) || 1)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "11px", fontWeight: 600, marginBottom: "4px" }}>Passing Marks (Optional)</label>
                  <input
                    type="number"
                    min={0}
                    value={authorPassingMarks}
                    onChange={(e) => setAuthorPassingMarks(e.target.value)}
                    placeholder="Leave blank if diagnostic"
                    style={{ width: "100%", padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)", marginBottom: "var(--space-3)" }}>
                <span style={{ fontSize: "var(--text-xs)", fontWeight: 700, textTransform: "uppercase" }}>
                  Questions ({authorQuestions.length}) &bull; Total Marks: {authorQuestions.reduce((a, b) => a + b.marks, 0)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthorQuestions((prev) => [
                      ...prev,
                      {
                        id: `q-custom-${Date.now()}-${prev.length + 1}`,
                        questionNumber: prev.length + 1,
                        questionText: "",
                        options: ["Option A", "Option B", "Option C", "Option D"],
                        correctOptionIndex: 0,
                        marks: 4,
                        explanation: "",
                      },
                    ]);
                  }}
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    color: "var(--color-accent)",
                    background: "none",
                    border: "1px solid var(--color-accent-border)",
                    padding: "4px 8px",
                    borderRadius: "var(--radius-sm)",
                    cursor: "pointer",
                  }}
                >
                  + Add Question
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", marginBottom: "var(--space-4)" }}>
                {authorQuestions.map((q, qIndex) => (
                  <div
                    key={q.id}
                    style={{
                      backgroundColor: "var(--color-surface-muted)",
                      padding: "12px",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--color-border)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <span style={{ fontSize: "var(--text-xs)", fontWeight: 700 }}>
                        Question {qIndex + 1}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <label style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Marks:</label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={q.marks}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 1;
                            setAuthorQuestions((prev) =>
                              prev.map((item, idx) => (idx === qIndex ? { ...item, marks: val } : item))
                            );
                          }}
                          style={{ width: "50px", padding: "2px 6px", fontSize: "11px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)" }}
                        />
                        {authorQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAuthorQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
                            }}
                            style={{
                              background: "none",
                              border: "none",
                              color: "var(--color-danger)",
                              fontSize: "11px",
                              cursor: "pointer",
                            }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={q.questionText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAuthorQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIndex ? { ...item, questionText: val } : item))
                        );
                      }}
                      placeholder="Enter question statement..."
                      style={{
                        width: "100%",
                        padding: "6px 8px",
                        fontSize: "var(--text-xs)",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--color-input-border)",
                        marginBottom: "8px",
                        fontFamily: "inherit",
                      }}
                    />

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", marginBottom: "8px" }}>
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={q.correctOptionIndex === optIdx}
                            onChange={() => {
                              setAuthorQuestions((prev) =>
                                prev.map((item, idx) => (idx === qIndex ? { ...item, correctOptionIndex: optIdx } : item))
                              );
                            }}
                            title="Mark as correct answer"
                            style={{ accentColor: "var(--brand-brick)" }}
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAuthorQuestions((prev) =>
                                prev.map((item, idx) => {
                                  if (idx !== qIndex) return item;
                                  const updatedOpts = [...item.options];
                                  updatedOpts[optIdx] = val;
                                  return { ...item, options: updatedOpts };
                                })
                              );
                            }}
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                            style={{
                              flex: 1,
                              padding: "4px 8px",
                              fontSize: "11px",
                              borderRadius: "var(--radius-sm)",
                              border: q.correctOptionIndex === optIdx ? "1px solid var(--color-success)" : "1px solid var(--color-input-border)",
                              backgroundColor: q.correctOptionIndex === optIdx ? "var(--color-success-bg)" : "var(--brand-white)",
                            }}
                          />
                        </div>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={q.explanation || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAuthorQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIndex ? { ...item, explanation: val } : item))
                        );
                      }}
                      placeholder="Diagnostic solution / explanation..."
                      style={{
                        width: "100%",
                        padding: "4px 8px",
                        fontSize: "11px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--color-input-border)",
                      }}
                    />
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsAuthorModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  {authoringExamId ? "Update Exam" : "Publish Mock Exam"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {activeCertificate && (
        <ExamCertificateModal
          isOpen={
            role === "student" || role === "parent"
              ? Boolean(
                  targetStudent &&
                    activeCertificate.studentId === targetStudent.id &&
                    (() => {
                      const certAssessmentId =
                        "assessmentId" in activeCertificate
                          ? (activeCertificate as { assessmentId?: string }).assessmentId
                          : undefined;
                      const exam = certAssessmentId
                        ? assessments.find((a) => a.id === certAssessmentId)
                        : assessments.find(
                            (a) =>
                              a.title === activeCertificate.assessmentName &&
                              a.subject === activeCertificate.subject,
                          );
                      return exam
                        ? isAssessmentVisibleToStudent(
                            exam,
                            targetStudent,
                            enrollments,
                            batches,
                          )
                        : false;
                    })(),
                )
              : Boolean(activeCertificate)
          }
          onClose={() => setActiveCertificate(null)}
          certificate={activeCertificate}
          isIssued={activeCertIsIssued}
        />
      )}
    </div>
  );
}
