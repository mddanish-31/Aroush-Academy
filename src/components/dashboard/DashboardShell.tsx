"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthContext";
import { ServerDashboardShell } from "./ServerDashboardShell";
import {
  UserRole,
  MetricItem,
  PaymentTransaction,
  FeePaymentStatus,
  StudentProfile,
  TeacherProfile,
  MonthlyFeeObligation,
  SubjectEnrollment,
  BatchDefinition,
  AttendanceRecord,
  AssessmentRecord,
  TimetableSlot,
  StudyMaterialItem,
} from "@/types";
import { MetricCard } from "./MetricCard";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { SAMPLE_ID_CARDS } from "@/data/studentIdCardsData";
import { StudentIdCardRecord } from "@/types";
import dynamic from "next/dynamic";
import { Users, Clock, Lock, CreditCard, BookOpen, Calendar, GraduationCap, X } from "lucide-react";

const DigitalIdCard = dynamic(() =>
  import("./DigitalIdCard").then((m) => m.DigitalIdCard)
);
const IdCardManagementModule = dynamic(() =>
  import("./IdCardManagementModule").then((m) => m.IdCardManagementModule)
);
const FeeReceiptModal = dynamic(() =>
  import("./FeeReceiptModal").then((m) => m.FeeReceiptModal)
);
const AttendanceModule = dynamic(() =>
  import("./AttendanceModule").then((m) => m.AttendanceModule)
);
const TimetableModule = dynamic(() =>
  import("./TimetableModule").then((m) => m.TimetableModule)
);
const AssessmentsModule = dynamic(() =>
  import("./AssessmentsModule").then((m) => m.AssessmentsModule)
);
const StudyMaterialsModule = dynamic(() =>
  import("./StudyMaterialsModule").then((m) => m.StudyMaterialsModule)
);
const NoticesModule = dynamic(() =>
  import("./NoticesModule").then((m) => m.NoticesModule)
);
const DirectoryModule = dynamic(() =>
  import("./DirectoryModule").then((m) => m.DirectoryModule)
);
const AcademicSetupModule = dynamic(() =>
  import("./AcademicSetupModule").then((m) => m.AcademicSetupModule)
);
const AuditLogsModule = dynamic(() =>
  import("./AuditLogsModule").then((m) => m.AuditLogsModule)
);
const ClassroomModule = dynamic(() =>
  import("./ClassroomModule").then((m) => m.ClassroomModule)
);
const RegistrationApprovalsModule = dynamic(() =>
  import("./RegistrationApprovalsModule").then((m) => m.RegistrationApprovalsModule)
);
const FeesModule = dynamic(() =>
  import("./FeesModule").then((m) => m.FeesModule)
);

import { useDemoStorage, DEMO_STORAGE_KEYS } from "@/lib/demoStorage";
import { calculateAttendanceStats } from "@/lib/attendanceCalculations";
import {
  SAMPLE_BATCHES,
  SAMPLE_ATTENDANCE,
  SAMPLE_ASSESSMENTS,
  SAMPLE_TIMETABLE,
  SAMPLE_MATERIALS,
} from "@/data/dashboardModulesData";
import {
  SAMPLE_TEACHERS,
  SAMPLE_STUDENTS,
  SAMPLE_ENROLLMENTS,
  SAMPLE_OBLIGATIONS,
  SAMPLE_PAYMENTS,
  buildEnrollmentSummaries,
} from "@/data/enrollmentFeeData";

interface DashboardShellProps {
  initialRole?: UserRole;
}

const IS_SERVER_AUTH_MODE = process.env.NEXT_PUBLIC_AUTH_MODE === "server" || process.env.NODE_ENV === "production";

const ROLE_NAV_ITEMS: Record<UserRole, string[]> = {
  developer: [],
  "academy-admin": [
    "Overview & Fee Ledger",
    ...(IS_SERVER_AUTH_MODE ? ["Registrations"] : []),
    "Registration Approvals",
    "Students & Faculty Directory",
    "Academic Setup & Batches",
    "Attendance Tracking",
    "Timetable & Rooms",
    "Online Classrooms",
    "Examinations",
    "Study Materials",
    "Notices & Circulars",
    "Digital Student IDs",
    "Audit Logs",
    "Website CMS",
  ],
  teacher: [
    "Overview",
    "Online Classroom",
    "My Students",
    "Attendance",
    "Timetable & Batches",
    "Test Series & Marks",
    "Study Materials",
    "Notices",
  ],
  student: [
    "Overview",
    "Online Classroom",
    "Enrolled Subjects",
    "Timetable & Schedule",
    "Attendance Record",
    "Tests & Marks",
    "Study Materials",
    "Notices & Circulars",
    "Fee Receipts & History",
    "Digital Student ID",
  ],
  parent: [
    "Overview",
    "Online Classroom",
    "Child's Subjects",
    "Timetable & Schedule",
    "Attendance Record",
    "Tests & Marks",
    "Study Materials",
    "Notices & Circulars",
    "Fee Receipts & Ledger",
    "Digital Student ID",
  ],
};

const ROLES_LIST: { id: UserRole; name: string }[] = [
  { id: "academy-admin", name: "Academy Admin" },
  { id: "teacher", name: "Teacher" },
  { id: "student", name: "Student" },
  { id: "parent", name: "Parent" },
];

export function DashboardShell(props: DashboardShellProps) {
  if (IS_SERVER_AUTH_MODE) return <ServerDashboardShell navigation={ROLE_NAV_ITEMS} />;
  return <DemoDashboardShell {...props} />;
}

function DemoDashboardShell({
  initialRole = "teacher",
}: DashboardShellProps) {
  const rolesList = ROLES_LIST;

  const { user, isAuthenticated, logout, registrationRequests } = useAuth();
  const searchParams = useSearchParams();
  const queryRole = searchParams
    ? (searchParams.get("role") as UserRole | null)
    : null;

  const resolvedRole: UserRole = useMemo(() => {
    if (
      isAuthenticated &&
      user?.role &&
      ROLES_LIST.some((r) => r.id === user.role)
    ) {
      return user.role;
    }
    if (
      !isAuthenticated &&
      queryRole &&
      ROLES_LIST.some((r) => r.id === queryRole)
    ) {
      return queryRole;
    }
    return initialRole;
  }, [isAuthenticated, user?.role, queryRole, initialRole]);

  const [prevResolvedRole, setPrevResolvedRole] =
    useState<UserRole>(resolvedRole);
  const [activeRole, setActiveRole] = useState<UserRole>(resolvedRole);
  const [activeTab, setActiveTab] = useState<string>(() =>
    resolvedRole === "academy-admin" ? "Overview & Fee Ledger" : "Overview",
  );

  const pendingRegistrationsCount = useMemo(
    () =>
      (registrationRequests || []).filter((r) => r.status === "pending").length,
    [registrationRequests],
  );

  
  if (resolvedRole !== prevResolvedRole) {
    setPrevResolvedRole(resolvedRole);
    setActiveRole(resolvedRole);
    if (
      resolvedRole === "academy-admin" &&
      (activeTab === "Overview" || activeTab === "Enrollments & Ledgers")
    ) {
      setActiveTab("Overview & Fee Ledger");
    } else if (
      resolvedRole !== "academy-admin" &&
      (activeTab === "Overview & Fee Ledger" || activeTab === "Audit Logs")
    ) {
      setActiveTab("Overview");
    }
  }

  
  if (isAuthenticated && activeRole !== resolvedRole) {
    setActiveRole(resolvedRole);
  }

  
  const isAcademyOverviewOrLedger =
    activeRole === "academy-admin" &&
    (activeTab === "Overview & Fee Ledger" ||
      activeTab === "Overview" ||
      activeTab === "Enrollments & Ledgers" ||
      activeTab === "Academy Enrollments" ||
      activeTab === "Subject Fee Ledgers");

  if (
    activeRole === "academy-admin" &&
    isAcademyOverviewOrLedger &&
    activeTab !== "Overview & Fee Ledger"
  ) {
    setActiveTab("Overview & Fee Ledger");
  }
  if (
    activeRole !== "academy-admin" &&
    (activeTab === "Overview & Fee Ledger" || activeTab === "Audit Logs")
  ) {
    setActiveTab("Overview");
  }
  if (
    activeRole === "teacher" &&
    ![
      "Overview",
      "Online Classroom",
      "My Students",
      "Attendance",
      "Timetable & Batches",
      "Test Series & Marks",
      "Test Series",
      "Study Materials",
      "Curriculum",
      "Notices",
      "Live Classrooms",
    ].includes(activeTab)
  ) {
    setActiveTab("Overview");
  }

  
  const [selectedTeacherId, setSelectedTeacherId] =
    useState<string>("tch-azhar");

  
  const [payments] = useDemoStorage<PaymentTransaction[]>(
    DEMO_STORAGE_KEYS.PAYMENTS,
    SAMPLE_PAYMENTS,
  );

  
  const [students] = useDemoStorage<StudentProfile[]>(
    DEMO_STORAGE_KEYS.STUDENTS,
    SAMPLE_STUDENTS,
  );
  const [enrollments] = useDemoStorage<SubjectEnrollment[]>(
    DEMO_STORAGE_KEYS.ENROLLMENTS,
    SAMPLE_ENROLLMENTS,
  );
  const [obligations] = useDemoStorage<MonthlyFeeObligation[]>(
    DEMO_STORAGE_KEYS.OBLIGATIONS,
    SAMPLE_OBLIGATIONS,
  );
  const [faculty] = useDemoStorage<TeacherProfile[]>(
    DEMO_STORAGE_KEYS.FACULTY,
    SAMPLE_TEACHERS,
  );
  const [batches] = useDemoStorage<BatchDefinition[]>(
    DEMO_STORAGE_KEYS.BATCHES,
    SAMPLE_BATCHES,
  );
  const [attendanceRecords] = useDemoStorage<AttendanceRecord[]>(
    DEMO_STORAGE_KEYS.ATTENDANCE,
    SAMPLE_ATTENDANCE,
  );
  const [assessments] = useDemoStorage<AssessmentRecord[]>(
    DEMO_STORAGE_KEYS.ASSESSMENTS,
    SAMPLE_ASSESSMENTS,
  );
  const [timetableSlots] = useDemoStorage<TimetableSlot[]>(
    DEMO_STORAGE_KEYS.TIMETABLE,
    SAMPLE_TIMETABLE,
  );
  const [studyMaterials] = useDemoStorage<StudyMaterialItem[]>(
    DEMO_STORAGE_KEYS.STUDY_MATERIALS,
    SAMPLE_MATERIALS,
  );
  const [idCardRecords, setIdCardRecords] = useDemoStorage<StudentIdCardRecord[]>(
    DEMO_STORAGE_KEYS.STUDENT_ID_CARDS,
    SAMPLE_ID_CARDS,
  );

  const [teacherSearchQuery, setTeacherSearchQuery] = useState<string>("");
  const [teacherBatchFilter, setTeacherBatchFilter] = useState<string>("all");
  const [selectedTeacherStudentModal, setSelectedTeacherStudentModal] = useState<{
    student: StudentProfile;
    enrollment: Omit<SubjectEnrollment, "monthlyFeeAmount">;
  } | null>(null);

  
  const [historyModal, setHistoryModal] = useState<{
    isOpen: boolean;
    studentName: string;
    subjectName: string;
    monthLabel: string;
    feeAmount: number;
    paidAmount: number;
    balance: number;
    status: FeePaymentStatus;
    payments: PaymentTransaction[];
  } | null>(null);

  
  const [selectedStudentId, setSelectedStudentId] = useState<string>("std-101");
  const [selectedParentStudentId, setSelectedParentStudentId] = useState<string>("");

  
  const [receiptModal, setReceiptModal] = useState<{
    isOpen: boolean;
    transaction: PaymentTransaction;
    obligation: MonthlyFeeObligation;
    student: StudentProfile;
    enrollment: SubjectEnrollment;
    remainingBalanceAfterPayment: number;
  } | null>(null);

  
  const [idCardModalStudent, setIdCardModalStudent] =
    useState<StudentProfile | null>(null);
  const [idCardModalRecord, setIdCardModalRecord] =
    useState<StudentIdCardRecord | null>(null);
  const [autoPrintIdCard, setAutoPrintIdCard] = useState<boolean>(false);

  const openIdCardModal = (
    student: StudentProfile,
    autoPrint = false,
    cardRecord?: StudentIdCardRecord,
  ) => {
    const resolvedRecord =
      cardRecord || idCardRecords.find((c) => c.studentId === student.id) || null;
    const canPrintForRole =
      activeRole === "academy-admin" ||
      activeRole === "teacher" ||
      resolvedRecord?.status === "approved";
    setIdCardModalStudent(student);
    setIdCardModalRecord(resolvedRecord);
    setAutoPrintIdCard(autoPrint && canPrintForRole);
  };


  
  useEffect(() => {
    if (!historyModal && !selectedTeacherStudentModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setHistoryModal(null);
        setSelectedTeacherStudentModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [historyModal, selectedTeacherStudentModal]);

  
  const currentTeacher = useMemo(() => {
    if (isAuthenticated && activeRole === "teacher") {
      const linkedId = user?.linkedTeacherId || user?.profileId;
      if (linkedId) {
        const found = faculty.find((t) => t.id === linkedId);
        if (found) return found;
      }
    }
    return (
      faculty.find((t) => t.id === selectedTeacherId) ||
      faculty[0] ||
      SAMPLE_TEACHERS[0]
    );
  }, [
    isAuthenticated,
    activeRole,
    user?.linkedTeacherId,
    user?.profileId,
    selectedTeacherId,
    faculty,
  ]);

  const teacherEnrollments = useMemo(() => {
    return enrollments
      .filter((e) => e.teacherId === currentTeacher.id)
      .map((e) => ({
        id: e.id,
        studentId: e.studentId,
        studentName: e.studentName,
        classGrade: e.classGrade,
        subjectName: e.subjectName,
        teacherId: e.teacherId,
        teacherName: e.teacherName,
        batchName: e.batchName,
        batchId: e.batchId,
        enrollmentDate: e.enrollmentDate,
        status: e.status,
      }));
  }, [enrollments, currentTeacher.id]);

  const teacherBatches = useMemo(() => {
    return batches.filter(
      (b) =>
        b.teacherId === currentTeacher.id ||
        currentTeacher.batches.includes(b.name),
    );
  }, [batches, currentTeacher.id, currentTeacher.batches]);

  const teacherTimetable = useMemo(() => {
    return timetableSlots.filter(
      (s) => s.teacherId === currentTeacher.id && s.status === "active",
    );
  }, [timetableSlots, currentTeacher.id]);

  const teacherAttendanceRecords = useMemo(() => {
    return attendanceRecords.filter((a) => a.teacherId === currentTeacher.id);
  }, [attendanceRecords, currentTeacher.id]);

  const teacherAssessments = useMemo(() => {
    return assessments.filter((a) => a.teacherId === currentTeacher.id);
  }, [assessments, currentTeacher.id]);

  const teacherMaterials = useMemo(() => {
    return studyMaterials.filter((m) => m.teacherId === currentTeacher.id);
  }, [studyMaterials, currentTeacher.id]);

  const teacherTeachingKPIs = useMemo(() => {
    const uniqueStudentIds = new Set(teacherEnrollments.map((e) => e.studentId));
    const totalMarks = teacherAttendanceRecords.length;
    const attendedMarks = teacherAttendanceRecords.filter(
      (r) => r.status === "present" || r.status === "late",
    ).length;
    const attendanceRate =
      totalMarks > 0 ? Math.round((attendedMarks / totalMarks) * 100) : 0;
    const publishedMaterialsCount = teacherMaterials.filter(
      (m) => !m.status || m.status === "published",
    ).length;

    return {
      studentCount: uniqueStudentIds.size,
      enrollmentCount: teacherEnrollments.length,
      batchCount: teacherBatches.length,
      weeklyClassesCount: teacherTimetable.length,
      attendanceRate,
      attendanceTotal: totalMarks,
      assessmentCount: teacherAssessments.length,
      materialCount: publishedMaterialsCount,
    };
  }, [
    teacherEnrollments,
    teacherBatches,
    teacherTimetable,
    teacherAttendanceRecords,
    teacherAssessments,
    teacherMaterials,
  ]);

  const allSummaries = useMemo(() => {
    return buildEnrollmentSummaries(enrollments, obligations, payments);
  }, [enrollments, obligations, payments]);



  
  const currentStudent = useMemo<StudentProfile | null>(() => {
    if (isAuthenticated && activeRole === "student") {
      const linkedId = user?.linkedStudentId || user?.profileId;
      if (!linkedId) return null;
      return students.find((s) => s.id === linkedId) || null;
    }
    return (
      students.find((s) => s.id === selectedStudentId) || null
    );
  }, [
    isAuthenticated,
    activeRole,
    user,
    students,
    selectedStudentId,
  ]);

  const studentEnrollments = useMemo(() => {
    if (!currentStudent) return [];
    return enrollments.filter(
      (e) => e.studentId === currentStudent.id && e.status === "active",
    );
  }, [enrollments, currentStudent]);

  const studentSummaries = useMemo(() => {
    if (!currentStudent) return [];
    return allSummaries.filter(
      (s) => s.enrollment.studentId === currentStudent.id,
    );
  }, [allSummaries, currentStudent]);

  const studentPayments = useMemo(() => {
    if (!currentStudent) return [];
    return payments.filter((p) => p.studentId === currentStudent.id);
  }, [payments, currentStudent]);

  const studentKPIs = useMemo(() => {
    const subjectsCount = studentEnrollments.length;
    const target = studentSummaries.reduce(
      (acc, curr) => acc + curr.currentMonthObligation.feeAmount,
      0,
    );
    const paid = studentSummaries.reduce(
      (acc, curr) => acc + curr.currentMonthPaid,
      0,
    );
    const balance = studentSummaries.reduce(
      (acc, curr) => acc + curr.currentMonthBalance,
      0,
    );
    return { subjectsCount, target, paid, balance };
  }, [studentEnrollments, studentSummaries]);

  
  const studentAttendanceStats = useMemo(() => {
    if (!currentStudent) {
      return { totalClasses: 0, attendedClasses: 0, absentClasses: 0, present: 0, late: 0, excused: 0, percentage: 0 };
    }
    return calculateAttendanceStats(
      attendanceRecords.filter((r) => r.studentId === currentStudent.id),
    );
  }, [attendanceRecords, currentStudent]);

  const parentLinkedStudents = useMemo<StudentProfile[]>(() => {
    if (isAuthenticated && activeRole === "parent") {
      const linkedIds =
        user?.linkedStudentIds ||
        (user?.linkedStudentId
          ? [user.linkedStudentId]
          : user?.profileId
            ? [user.profileId]
            : []);
      if (linkedIds && linkedIds.length > 0) {
        return students.filter((s) => linkedIds.includes(s.id));
      }
      return [];
    }
    const defaultWard = students.find((s) => s.id === "std-101");
    return defaultWard ? [defaultWard] : [];
  }, [isAuthenticated, activeRole, user, students]);

  const parentStudent = useMemo<StudentProfile | null>(() => {
    if (parentLinkedStudents.length === 0) return null;
    if (selectedParentStudentId) {
      const chosen = parentLinkedStudents.find((s) => s.id === selectedParentStudentId);
      if (chosen) return chosen;
    }
    return parentLinkedStudents[0] || null;
  }, [parentLinkedStudents, selectedParentStudentId]);

  const parentEnrollments = useMemo(() => {
    if (!parentStudent) return [];
    return enrollments.filter((e) => e.studentId === parentStudent.id && e.status === "active");
  }, [enrollments, parentStudent]);

  const parentSummaries = useMemo(() => {
    if (!parentStudent) return [];
    return allSummaries.filter(
      (s) => s.enrollment.studentId === parentStudent.id,
    );
  }, [allSummaries, parentStudent]);

  const parentPayments = useMemo(() => {
    if (!parentStudent) return [];
    return payments.filter((p) => p.studentId === parentStudent.id);
  }, [payments, parentStudent]);

  const parentKPIs = useMemo(() => {
    const paid = parentSummaries.reduce((acc, curr) => acc + curr.currentMonthPaid, 0);
    const balance = parentSummaries.reduce((acc, curr) => acc + curr.currentMonthBalance, 0);
    const attendanceStats = parentStudent
      ? calculateAttendanceStats(attendanceRecords.filter((r) => r.studentId === parentStudent.id))
      : { totalClasses: 0, attendedClasses: 0, absentClasses: 0, present: 0, late: 0, excused: 0, percentage: 0 };
    return { paid, balance, attendanceStats };
  }, [parentSummaries, parentStudent, attendanceRecords]);

  const adminMetrics = useMemo<MetricItem[]>(() => {
    const activeStudentsCount = students.filter((s) => s.studentStatus !== "inactive").length;
    const activeEnrollmentsCount = enrollments.filter((e) => e.status === "active").length;
    const activeFacultyCount = faculty.filter((f) => f.status === "active").length;
    const totalCollected = allSummaries.reduce((acc, s) => acc + s.currentMonthPaid, 0);
    const totalBalance = allSummaries.reduce((acc, s) => acc + s.currentMonthBalance, 0);
    const overallAtt = calculateAttendanceStats(attendanceRecords);

    return [
      {
        id: "admin-students",
        label: "Active Students",
        value: `${activeStudentsCount}`,
        delta: `${activeEnrollmentsCount} Subject Enrolments`,
        deltaType: "positive",
      },
      {
        id: "admin-faculty",
        label: "Active Faculty",
        value: `${activeFacultyCount}`,
        delta: `${batches.length} Configured Batches`,
        deltaType: "neutral",
      },
      {
        id: "admin-fees",
        label: "Fee Collections",
        value: `₹${totalCollected.toLocaleString()}`,
        delta: totalBalance === 0 ? "All Dues Cleared" : `₹${totalBalance.toLocaleString()} Pending`,
        deltaType: totalBalance === 0 ? "positive" : "warning",
      },
      {
        id: "admin-attendance",
        label: "Attendance Compliance",
        value: overallAtt.totalClasses > 0 ? `${Math.round(overallAtt.percentage)}%` : "N/A",
        delta: `${overallAtt.totalClasses} Logged Sessions`,
        deltaType: overallAtt.percentage >= 80 ? "positive" : "neutral",
      },
    ];
  }, [students, enrollments, faculty, batches, allSummaries, attendanceRecords]);

  
  const openReceiptModal = (tx: PaymentTransaction) => {
    const obligation = obligations.find((o) => o.id === tx.obligationId) || {
      id: tx.obligationId,
      enrollmentId: tx.enrollmentId,
      studentId: tx.studentId,
      studentName: "",
      subjectName: "",
      teacherId: "",
      month: "2026-10",
      monthLabel: "October 2026",
      feeAmount: tx.amount,
      dueDate: "2026-10-15",
    };
    const enrollment = enrollments.find((e) => e.id === tx.enrollmentId) || {
      id: tx.enrollmentId,
      studentId: tx.studentId,
      studentName: "",
      classGrade: "Class X",
      subjectName: "Subject",
      teacherId: "tch-azhar",
      teacherName: "Faculty",
      batchName: "Batch Alpha",
      enrollmentDate: "2026-04-10",
      monthlyFeeAmount: tx.amount,
      status: "active" as const,
    };
    const student =
      students.find((s) => s.id === tx.studentId) ||
      currentStudent ||
      students[0] ||
      SAMPLE_STUDENTS[0];

    const txsForObligation = payments.filter(
      (p) => p.obligationId === obligation.id,
    );
    const totalPaid = txsForObligation.reduce((sum, p) => sum + p.amount, 0);
    const remaining = Math.max(0, obligation.feeAmount - totalPaid);

    setReceiptModal({
      isOpen: true,
      transaction: tx,
      obligation,
      student,
      enrollment,
      remainingBalanceAfterPayment: remaining,
    });
  };

  const currentNav = ROLE_NAV_ITEMS[activeRole] || ROLE_NAV_ITEMS["teacher"];

  const getStatusBadge = (status: FeePaymentStatus) => {
    switch (status) {
      case "paid":
        return (
          <Badge variant="success" size="sm">
            Paid
          </Badge>
        );
      case "partially-paid":
        return (
          <Badge variant="warning" size="sm">
            Partial
          </Badge>
        );
      case "overdue":
        return (
          <Badge variant="danger" size="sm">
            Overdue
          </Badge>
        );
      case "unpaid":
      default:
        return (
          <Badge variant="neutral" size="sm">
            Unpaid
          </Badge>
        );
    }
  };

  return (
    <div
      style={{
        minHeight: "calc(100vh - 68px)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        className="mobile-context-bar"
        style={{
          display: "none",
          backgroundColor: "var(--color-surface-muted)",
          borderBottom: "1px solid var(--color-border)",
          padding: "var(--space-2) var(--space-4)",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "var(--space-2)",
        }}
      >
        <span
          style={{
            fontSize: "11px",
            fontWeight: 600,
            color: "var(--color-neutral-dark)",
          }}
        >
          {rolesList.find((r) => r.id === activeRole)?.name} View:
        </span>
        {activeRole === "teacher" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontSize: "9px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                color: "var(--color-primary)",
                backgroundColor: "var(--color-surface-muted)",
                padding: "2px 6px",
                borderRadius: "var(--radius-sm)",
              }}
            >
              Demo Simulation
            </span>
            <label
              htmlFor="mobile-teacher-select"
              style={{
                fontSize: "11px",
                color: "var(--color-neutral-dark)",
                whiteSpace: "nowrap",
              }}
            >
              Simulated Faculty:
            </label>
            <select
              id="mobile-teacher-select"
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              aria-label="Demo Tool: Switch simulated instructor (does not alter logged-in account)"
              title="Demonstration control: changes view isolation without changing logged-in account"
              style={{
                fontSize: "var(--text-xs)",
                padding: "4px 8px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                maxWidth: "180px",
              }}
            >
              {faculty.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.assignedSubjects?.[0] || "Faculty"})
                </option>
              ))}
            </select>
          </div>
        )}
        {activeRole === "student" && (
          <select
            id="student-switcher-select"
            aria-label="Simulated student account"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            style={{
              fontSize: "var(--text-xs)",
              padding: "4px 8px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-surface)",
              color: "var(--color-primary)",
            }}
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.classGrade})
              </option>
            ))}
          </select>
        )}
        {activeRole === "parent" && (
          parentLinkedStudents.length > 1 ? (
            <select
              aria-label="Select linked ward"
              value={parentStudent?.id || ""}
              onChange={(e) => setSelectedParentStudentId(e.target.value)}
              style={{
                fontSize: "var(--text-xs)",
                padding: "4px 8px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                fontWeight: 600,
              }}
            >
              {parentLinkedStudents.map((ward) => {
                const wardFormattedId =
                  idCardRecords.find((c) => c.studentId === ward.id)?.studentFormattedId ||
                  `AA-2026-${ward.id.replace("std-", "")}`;
                return (
                  <option key={ward.id} value={ward.id}>
                    Ward: {ward.name} ({wardFormattedId})
                  </option>
                );
              })}
            </select>
          ) : (
            <span
              style={{
                fontSize: "11px",
                color: "var(--color-primary)",
                fontWeight: 600,
              }}
            >
              {parentStudent
                ? `Ward: ${parentStudent.name} (${
                    idCardRecords.find((c) => c.studentId === parentStudent.id)?.studentFormattedId ||
                    `AA-2026-${parentStudent.id.replace("std-", "")}`
                  })`
                : "Ward: Unlinked"}
            </span>
          )
        )}
      </div>

      <nav
        className="mobile-dashboard-nav"
        aria-label="Mobile dashboard module navigation"
        style={{
          display: "none",
          backgroundColor: "var(--color-surface)",
          borderBottom: "1px solid var(--color-border)",
          padding: "var(--space-2) var(--space-4)",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--space-2)",
            marginBottom: "6px",
          }}
        >
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "var(--color-neutral-dark)",
            }}
          >
            Module:{" "}
            <strong style={{ color: "var(--color-primary)" }}>
              {activeTab}
            </strong>
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <label
              htmlFor="mobile-module-select"
              style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}
            >
              Jump to module:
            </label>
            <select
              id="mobile-module-select"
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value)}
              aria-label="Jump to module"
              style={{
                fontSize: "var(--text-xs)",
                padding: "3px 8px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface-muted)",
                color: "var(--color-primary)",
                fontWeight: 600,
                cursor: "pointer",
                maxWidth: "180px",
              }}
            >
              {currentNav.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Dashboard modules tabs"
          className="mobile-nav-scroll-strip"
          style={{
            display: "flex",
            gap: "6px",
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
            paddingBottom: "2px",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            width: "100%",
          }}
        >
          {currentNav.map((item) => {
            const isActive = activeTab === item;
            return (
              <button
                key={item}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(item)}
                style={{
                  fontSize: "12px",
                  fontWeight: isActive ? 600 : 500,
                  padding: "5px 12px",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: isActive
                    ? "var(--brand-brick)"
                    : "var(--color-surface)",
                  color: isActive ? "var(--brand-white)" : "var(--color-primary)",
                  border: "1px solid",
                  borderColor: isActive
                    ? "var(--brand-brick)"
                    : "var(--color-border)",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  cursor: "pointer",
                  transition: "all var(--transition-fast)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span>{item}</span>
                {item === "Registration Approvals" &&
                  pendingRegistrationsCount > 0 && (
                    <span
                      style={{
                        backgroundColor: isActive
                          ? "var(--brand-white)"
                          : "var(--brand-brick)",
                        color: isActive ? "var(--brand-brick-dark)" : "var(--brand-white)",
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "1px 6px",
                        borderRadius: "var(--radius-sm)",
                      }}
                    >
                      {pendingRegistrationsCount}
                    </span>
                  )}
              </button>
            );
          })}
        </div>
      </nav>

      <div style={{ display: "flex", flex: 1 }}>
        <aside
          role="navigation"
          aria-label="Dashboard navigation"
          style={{
            width: "250px",
            backgroundColor: "var(--sidebar-bg)",
            borderRight: "1px solid var(--sidebar-border)",
            padding: "var(--space-6) var(--space-4)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-5)",
            color: "var(--sidebar-text)",
          }}
          className="dashboard-sidebar"
        >
          <div>
            <span
              style={{
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--sidebar-text-muted)",
                fontWeight: 600,
              }}
            >
              {isAuthenticated ? "Active Workspace" : "Workspace Preview"}
            </span>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginTop: "4px",
              }}
            >
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "var(--radius-full)",
                  backgroundColor: isAuthenticated
                    ? "var(--brand-brick)"
                    : "var(--brand-limestone)",
                }}
              />
              <span
                style={{
                  fontSize: "var(--text-sm)",
                  fontWeight: 700,
                  color: "var(--sidebar-text)",
                }}
              >
                {rolesList.find((r) => r.id === activeRole)?.name}{" "}
                {!isAuthenticated ? "(Guest Preview)" : ""}
              </span>
            </div>

            {activeRole === "teacher" && (
              <div
                style={{
                  marginTop: "var(--space-3)",
                  padding: "var(--space-3)",
                  backgroundColor: "var(--sidebar-surface)",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--sidebar-border)",
                }}
              >
                {isAuthenticated ? (
                  <>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: "var(--sidebar-text-muted)",
                        textTransform: "uppercase",
                      }}
                    >
                      Authenticated Faculty
                    </span>
                    <strong
                      style={{
                        fontSize: "var(--text-xs)",
                        color: "var(--sidebar-text)",
                        display: "block",
                        marginTop: "2px",
                      }}
                    >
                      {currentTeacher.name}
                    </strong>
                    <span
                      style={{
                        fontSize: "10px",
                        color: "var(--sidebar-text-muted)",
                        display: "block",
                        marginTop: "2px",
                      }}
                    >
                      Specialization:{" "}
                      {currentTeacher.assignedSubjects.join(", ")}
                    </span>
                  </>
                ) : (
                  <>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: "4px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "9px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                          color: "var(--sidebar-active-text)",
                          backgroundColor: "var(--sidebar-active-bg)",
                          padding: "2px 6px",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        Demo Simulation
                      </span>
                      <span
                        style={{
                          fontSize: "10px",
                          color: "var(--sidebar-text-muted)",
                        }}
                      >
                        Guest preview
                      </span>
                    </div>
                    <label
                      htmlFor="teacher-select"
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "var(--sidebar-text)",
                        display: "block",
                        marginBottom: "4px",
                      }}
                    >
                      Demo Tool - Switch Simulated Faculty:
                    </label>
                    <select
                      id="teacher-select"
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                      aria-label="Demo Tool: Switch simulated instructor"
                      style={{
                        width: "100%",
                        fontSize: "var(--text-xs)",
                        padding: "6px 8px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--color-border)",
                        backgroundColor: "var(--color-surface)",
                        color: "var(--color-primary)",
                        fontWeight: 500,
                      }}
                    >
                      {faculty.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({(t.assignedSubjects || []).join(", ")})
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            )}

            {activeRole === "student" && (
              <div
                style={{
                  marginTop: "var(--space-3)",
                  padding: "var(--space-3)",
                  backgroundColor: "var(--sidebar-surface)",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--sidebar-border)",
                }}
              >
                {isAuthenticated ? (
                  <>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: "var(--sidebar-text-muted)",
                        textTransform: "uppercase",
                      }}
                    >
                      Authenticated Student Record
                    </span>
                    {currentStudent ? (
                      <>
                        <strong
                          style={{
                            fontSize: "var(--text-xs)",
                            color: "var(--sidebar-text)",
                            display: "block",
                            marginTop: "2px",
                          }}
                        >
                          {currentStudent.name}
                        </strong>
                        <span
                          style={{
                            fontSize: "10px",
                            color: "var(--sidebar-text-muted)",
                            display: "block",
                            marginTop: "2px",
                          }}
                        >
                          ID: {currentStudent.id.toUpperCase()} &bull;{" "}
                          {currentStudent.classGrade} ({currentStudent.board})
                        </span>
                      </>
                    ) : (
                      <div
                        style={{
                          fontSize: "11px",
                          color: "#F8D49A",
                          marginTop: "2px",
                          fontWeight: 600,
                        }}
                      >
                        Unlinked Account (No Student Record)
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <label
                      htmlFor="student-select"
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "var(--sidebar-text-muted)",
                        display: "block",
                        marginBottom: "4px",
                      }}
                    >
                      Demonstrate Student View:
                    </label>
                    <select
                      id="student-select"
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      style={{
                        width: "100%",
                        fontSize: "var(--text-xs)",
                        padding: "6px 8px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--color-border)",
                        backgroundColor: "var(--color-surface)",
                        color: "var(--color-primary)",
                        fontWeight: 500,
                      }}
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.classGrade})
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            )}

            {activeRole === "parent" && (
              <div
                style={{
                  marginTop: "var(--space-3)",
                  padding: "var(--space-3)",
                  backgroundColor: "var(--sidebar-surface)",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--sidebar-border)",
                }}
              >
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    color: "var(--sidebar-text-muted)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    display: "block",
                  }}
                >
                  {isAuthenticated
                    ? "Linked Ward Account"
                    : "Demo Guardian Link"}
                </span>
                {parentStudent ? (
                  <>
                    <strong
                      style={{
                        fontSize: "var(--text-xs)",
                        color: "var(--sidebar-text)",
                        display: "block",
                        marginTop: "2px",
                      }}
                    >
                      {parentStudent.name}
                    </strong>
                    <span
                      style={{
                        fontSize: "10px",
                        color: "var(--sidebar-text-muted)",
                        display: "block",
                        marginTop: "2px",
                      }}
                    >
                      Ward ID: {parentStudent.id.toUpperCase()} &bull;{" "}
                      {parentStudent.classGrade}
                    </span>
                  </>
                ) : (
                  <span
                    style={{
                      fontSize: "11px",
                      color: "#F8D49A",
                      display: "block",
                      marginTop: "2px",
                      fontWeight: 600,
                    }}
                  >
                    Unresolved Guardian Link
                  </span>
                )}
              </div>
            )}
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {currentNav.map((item) => (
              <button
                key={item}
                onClick={() => setActiveTab(item)}
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  fontSize: "var(--text-sm)",
                  borderRadius: "var(--radius-md)",
                  backgroundColor:
                    activeTab === item ? "var(--sidebar-active-bg)" : "transparent",
                  color:
                    activeTab === item
                      ? "var(--sidebar-active-text)"
                      : "var(--sidebar-text-muted)",
                  fontWeight: activeTab === item ? 600 : 500,
                  transition: "all var(--transition-fast)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span>{item}</span>
                {item === "Registration Approvals" &&
                  pendingRegistrationsCount > 0 && (
                    <span
                      style={{
                        backgroundColor: "var(--brand-brick)",
                        color: "var(--brand-white)",
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "1px 6px",
                        borderRadius: "var(--radius-sm)",
                      }}
                    >
                      {pendingRegistrationsCount}
                    </span>
                  )}
              </button>
            ))}
          </nav>

          <div
            style={{
              marginTop: "auto",
              borderTop: "1px solid var(--sidebar-border)",
              paddingTop: "var(--space-4)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2)",
            }}
          >
            {isAuthenticated ? (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                }}
                style={{
                  fontSize: "var(--text-xs)",
                  color: "var(--sidebar-danger)",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  cursor: "pointer",
                  textAlign: "left",
                  padding: 0,
                  background: "none",
                  border: "none",
                }}
                aria-label="Sign out of demo session"
              >
                ← Sign Out of Demo Session
              </button>
            ) : (
              <Link
                href={`/login?role=${activeRole}`}
                style={{
                  fontSize: "var(--text-xs)",
                  color: "var(--sidebar-text)",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                Sign In with Demo Persona →
              </Link>
            )}
            <Link
              href="/"
              style={{
                fontSize: "var(--text-xs)",
                color: "var(--sidebar-text-muted)",
                display: "flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              ← Back to Public Website
            </Link>
          </div>
        </aside>

        <main
          className="dashboard-content-area"
          style={{
            flex: 1,
            padding: "var(--space-8)",
            backgroundColor: "var(--color-bg)",
            overflowY: "auto",
          }}
        >
          <div style={{ maxWidth: "1160px", margin: "0 auto" }}>
            {!isAuthenticated && (
              <div
                style={{
                  backgroundColor: "var(--brand-sage-light)",
                  border: "1px solid var(--color-accent-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-3) var(--space-4)",
                  marginBottom: "var(--space-6)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "var(--space-2)",
                }}
                role="note"
                aria-label="Guest Preview notice"
              >
                <div
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--color-primary)",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Guest Preview Mode:</strong> You are viewing a
                  demonstration preview of the{" "}
                  {rolesList.find((r) => r.id === activeRole)?.name} workspace
                  as an unauthenticated guest. Sign in with an academy account
                  to access your official records.
                </div>
                <Link
                  href={`/login?role=${activeRole}`}
                  style={{
                    fontSize: "var(--text-xs)",
                    fontWeight: 600,
                    color: "var(--color-primary)",
                    whiteSpace: "nowrap",
                  }}
                >
                  Sign In to {rolesList.find((r) => r.id === activeRole)?.name}{" "}
                  →
                </Link>
              </div>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: "var(--space-6)",
                flexWrap: "wrap",
                gap: "var(--space-3)",
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  Portals / {rolesList.find((r) => r.id === activeRole)?.name} /{" "}
                  {activeTab}
                </span>
                <h1 style={{ fontSize: "var(--text-2xl)", marginTop: "2px" }}>
                  {activeRole === "teacher"
                    ? `${currentTeacher.name} • ${activeTab}`
                    : activeRole === "academy-admin"
                      ? `Academy Admin • ${activeTab}`
                      : `${activeTab}`}
                  {!isAuthenticated && (
                    <span
                      style={{
                        fontSize: "var(--text-sm)",
                        fontWeight: 500,
                        color: "var(--color-neutral-dark)",
                        marginLeft: "var(--space-2)",
                      }}
                    >
                      (Guest Preview)
                    </span>
                  )}
                </h1>
                {activeRole === "teacher" && (
                  <span
                    style={{
                      fontSize: "var(--text-xs)",
                      color: "var(--color-text-secondary)",
                      fontWeight: 500,
                    }}
                  >
                    Assigned: {currentTeacher.assignedSubjects.join(", ")}{" "}
                    &bull; {currentTeacher.batches.join(" & ")}
                  </span>
                )}
              </div>
              <Badge variant="neutral" size="md">
                {activeRole === "teacher"
                  ? "Teaching Workspace Mode"
                  : "Subject-Wise Architecture Mode"}
              </Badge>
            </div>

            {(activeRole !== "academy-admin" || isAcademyOverviewOrLedger) && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "var(--space-4)",
                  marginBottom: "var(--space-6)",
                }}
              >
                {activeRole === "teacher" ? (
                  <>
                    <MetricCard
                      metric={{
                        id: "t-stu",
                        label: "Assigned Students",
                        value: `${teacherTeachingKPIs.studentCount} Students`,
                        delta: `${teacherTeachingKPIs.enrollmentCount} Subject Enrollments`,
                        deltaType: "positive",
                      }}
                    />
                    <MetricCard
                      metric={{
                        id: "t-bat",
                        label: "Active Batches & Classes",
                        value: `${teacherTeachingKPIs.batchCount} Batches`,
                        delta: `${teacherTeachingKPIs.weeklyClassesCount} Weekly Sessions`,
                        deltaType: "neutral",
                      }}
                    />
                    <MetricCard
                      metric={{
                        id: "t-att",
                        label: "Attendance Marked",
                        value: `${teacherTeachingKPIs.attendanceRate}%`,
                        delta: `${teacherTeachingKPIs.attendanceTotal} Session Marks`,
                        deltaType: "positive",
                      }}
                    />
                    <MetricCard
                      metric={{
                        id: "t-res",
                        label: "Tests & Materials",
                        value: `${teacherTeachingKPIs.assessmentCount} Tests`,
                        delta: `${teacherTeachingKPIs.materialCount} Published Resources`,
                        deltaType: "neutral",
                      }}
                    />
                  </>
                ) : activeRole === "student" ? (
                  currentStudent ? (
                    <>
                      <MetricCard
                        metric={{
                          id: "s-subs",
                          label: "Enrolled Subjects",
                          value: `${studentKPIs.subjectsCount} Subjects`,
                          delta:
                            studentEnrollments
                              .map((e) => e.subjectName)
                              .join(" & ") || "None",
                          deltaType: "positive",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "s-tgt",
                          label: "October Fee Obligation",
                          value: `₹${studentKPIs.target.toLocaleString()}`,
                          delta: "October 2026",
                          deltaType: "neutral",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "s-paid",
                          label: "October Cleared",
                          value: `₹${studentKPIs.paid.toLocaleString()}`,
                          delta:
                            studentKPIs.balance === 0
                              ? "100% Cleared"
                              : `₹${studentKPIs.balance} Pending`,
                          deltaType:
                            studentKPIs.balance === 0 ? "positive" : "warning",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "s-att",
                          label: "Academic Attendance",
                          value:
                            studentAttendanceStats.totalClasses > 0
                              ? `${Math.round(studentAttendanceStats.percentage)}%`
                              : "N/A",
                          delta:
                            studentAttendanceStats.totalClasses > 0
                              ? `${studentAttendanceStats.attendedClasses}/${studentAttendanceStats.totalClasses} Sessions`
                              : "No Sessions Logged",
                          deltaType:
                            studentAttendanceStats.percentage >= 80
                              ? "positive"
                              : "neutral",
                        }}
                      />
                    </>
                  ) : (
                    <>
                      <MetricCard
                        metric={{
                          id: "s-rec",
                          label: "Academic Student Record",
                          value: "Unlinked",
                          delta: "Admin Action Required",
                          deltaType: "warning",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "s-tgt",
                          label: "October Fee Obligation",
                          value: "₹0",
                          delta: "No Active Enrollments",
                          deltaType: "neutral",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "s-paid",
                          label: "October Cleared",
                          value: "₹0",
                          delta: "Unlinked Portal",
                          deltaType: "neutral",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "s-att",
                          label: "Academic Attendance",
                          value: "N/A",
                          delta: "Awaiting Record Binding",
                          deltaType: "neutral",
                        }}
                      />
                    </>
                  )
                ) : activeRole === "parent" ? (
                  parentStudent ? (
                    <>
                      <MetricCard
                        metric={{
                          id: "p-ward",
                          label: "Linked Ward",
                          value: parentStudent.name,
                          delta: `${parentStudent.classGrade} • ${parentStudent.board}`,
                          deltaType: "positive",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "p-subs",
                          label: "Ward's Subjects",
                          value: `${parentEnrollments.length} Enrolled`,
                          delta:
                            parentEnrollments
                              .map((e) => e.subjectName)
                              .join(" & ") || "None",
                          deltaType: "positive",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "p-fees",
                          label: "October Fee Standing",
                          value: `₹${parentKPIs.paid.toLocaleString()} Paid`,
                          delta:
                            parentKPIs.balance === 0
                              ? "₹0 Outstanding"
                              : `₹${parentKPIs.balance.toLocaleString()} Pending`,
                          deltaType: parentKPIs.balance === 0 ? "positive" : "warning",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "p-att",
                          label: "Monthly Attendance",
                          value:
                            parentKPIs.attendanceStats.totalClasses > 0
                              ? `${Math.round(parentKPIs.attendanceStats.percentage)}%`
                              : "N/A",
                          delta: `${parentKPIs.attendanceStats.excused} Excused Leaves`,
                          deltaType:
                            parentKPIs.attendanceStats.percentage >= 80
                              ? "positive"
                              : "neutral",
                        }}
                      />
                    </>
                  ) : (
                    <>
                      <MetricCard
                        metric={{
                          id: "p-ward",
                          label: "Linked Ward",
                          value: "Unresolved",
                          delta: "Admin Link Required",
                          deltaType: "warning",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "p-subs",
                          label: "Ward's Subjects",
                          value: "0 Enrolled",
                          delta: "Awaiting Association",
                          deltaType: "neutral",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "p-fees",
                          label: "October Fee Standing",
                          value: "₹0",
                          delta: "No Associated Ward",
                          deltaType: "neutral",
                        }}
                      />
                      <MetricCard
                        metric={{
                          id: "p-att",
                          label: "Monthly Attendance",
                          value: "N/A",
                          delta: "No Records",
                          deltaType: "neutral",
                        }}
                      />
                    </>
                  )
                ) : (
                  adminMetrics.map((m) => (
                    <MetricCard key={m.id} metric={m} />
                  ))
                )}
              </div>
            )}

            {activeRole === "teacher" && (
              <>
                {(activeTab === "Overview" || activeTab === "My Students") && (
                  <Card padding="lg" style={{ marginBottom: "var(--space-6)" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "var(--space-4)",
                        flexWrap: "wrap",
                        gap: "var(--space-2)",
                      }}
                    >
                      <div>
                        <h2 style={{ fontSize: "var(--text-lg)" }}>
                          {activeTab === "My Students"
                            ? `My Assigned Students (${currentTeacher.assignedSubjects.join(", ")})`
                            : `Teaching Workspace & Assigned Students (${currentTeacher.assignedSubjects.join(", ")})`}
                        </h2>
                        <p
                          style={{
                            fontSize: "var(--text-xs)",
                            color: "var(--color-neutral-dark)",
                            margin: "2px 0 0",
                          }}
                        >
                          Assigned teaching roster: Only students enrolled in your
                          subjects and batches are visible here.
                        </p>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          gap: "var(--space-2)",
                          flexWrap: "wrap",
                        }}
                      >
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("Online Classroom")}
                        >
                          Online Classroom
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("Attendance")}
                        >
                          Attendance
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("Test Series & Marks")}
                        >
                          Test Series &amp; Marks
                        </Button>
                        <Button
                          variant={
                            activeTab === "My Students"
                              ? "primary"
                              : "secondary"
                          }
                          size="sm"
                          onClick={() => setActiveTab("My Students")}
                        >
                          My Students
                        </Button>
                      </div>
                    </div>

                    {activeTab === "My Students" && (
                      <>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "var(--space-3)",
                            marginBottom: "var(--space-4)",
                            alignItems: "center",
                          }}
                        >
                          <input
                            type="text"
                            aria-label="Search assigned students"
                            placeholder="Search student by name, ID, or class..."
                            value={teacherSearchQuery}
                            onChange={(e) => setTeacherSearchQuery(e.target.value)}
                            style={{
                              flex: "1 1 220px",
                              padding: "8px 12px",
                              borderRadius: "var(--radius-sm)",
                              border: "1px solid var(--color-input-border)",
                              backgroundColor: "var(--color-surface)",
                              fontSize: "var(--text-xs)",
                            }}
                          />
                          <select
                            aria-label="Filter assigned students by batch"
                            value={teacherBatchFilter}
                            onChange={(e) => setTeacherBatchFilter(e.target.value)}
                            style={{
                              padding: "8px 12px",
                              borderRadius: "var(--radius-sm)",
                              border: "1px solid var(--color-input-border)",
                              backgroundColor: "var(--color-surface)",
                              fontSize: "var(--text-xs)",
                            }}
                          >
                            <option value="all">All Assigned Batches</option>
                            {Array.from(new Set(teacherEnrollments.map((e) => e.batchName))).map((batchName) => (
                              <option key={batchName} value={batchName}>
                                {batchName}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div tabIndex={0} role="region" aria-label="Assigned students roster table" style={{ overflowX: "auto" }}>
                          <table
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                              fontSize: "var(--text-sm)",
                              textAlign: "left",
                            }}
                          >
                            <thead>
                              <tr
                                style={{
                                  borderBottom: "1px solid var(--color-border)",
                                  color: "var(--color-neutral-dark)",
                                  fontSize: "11px",
                                  textTransform: "uppercase",
                                }}
                              >
                                <th style={{ padding: "10px 12px" }}>Student ID</th>
                                <th style={{ padding: "10px 12px" }}>Student Name</th>
                                <th style={{ padding: "10px 12px" }}>Class / Board</th>
                                <th style={{ padding: "10px 12px" }}>Subject &amp; Batch</th>
                                <th style={{ padding: "10px 12px" }}>Enrolled Since</th>
                                <th style={{ padding: "10px 12px" }}>Attendance</th>
                                <th style={{ padding: "10px 12px" }}>Status</th>
                                <th
                                  style={{
                                    padding: "10px 12px",
                                    textAlign: "right",
                                  }}
                                >
                                  Academic Profile
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {teacherEnrollments
                                .filter((enr) => {
                                  if (teacherBatchFilter !== "all" && enr.batchName !== teacherBatchFilter) {
                                    return false;
                                  }
                                  if (teacherSearchQuery.trim()) {
                                    const q = teacherSearchQuery.toLowerCase();
                                    const formattedId = `aa-2026-${enr.studentId.replace("std-", "")}`;
                                    return (
                                      enr.studentName.toLowerCase().includes(q) ||
                                      enr.classGrade.toLowerCase().includes(q) ||
                                      enr.subjectName.toLowerCase().includes(q) ||
                                      formattedId.includes(q)
                                    );
                                  }
                                  return true;
                                })
                                .map((enr) => {
                                  const studentObj = students.find((s) => s.id === enr.studentId);
                                  const studentAtt = teacherAttendanceRecords.filter(
                                    (r) =>
                                      r.studentId === enr.studentId &&
                                      r.subject.toLowerCase() === enr.subjectName.toLowerCase(),
                                  );
                                  const attendedCount = studentAtt.filter(
                                    (r) => r.status === "present" || r.status === "late",
                                  ).length;
                                  const attPct =
                                    studentAtt.length > 0
                                      ? Math.round((attendedCount / studentAtt.length) * 100)
                                      : null;

                                  return (
                                    <tr
                                      key={enr.id}
                                      style={{
                                        borderBottom:
                                          "1px solid var(--color-border-subtle)",
                                      }}
                                    >
                                      <td
                                        style={{
                                          padding: "12px",
                                          fontFamily: "var(--font-mono)",
                                          fontSize: "var(--text-xs)",
                                          color: "var(--color-primary)",
                                          fontWeight: 600,
                                        }}
                                      >
                                        AA-2026-{enr.studentId.replace("std-", "")}
                                      </td>
                                      <td
                                        style={{
                                          padding: "12px",
                                          fontWeight: 600,
                                          color: "var(--color-primary)",
                                        }}
                                      >
                                        {enr.studentName}
                                      </td>
                                      <td
                                        style={{
                                          padding: "12px",
                                          color: "var(--color-neutral-dark)",
                                        }}
                                      >
                                        {enr.classGrade}
                                        {studentObj?.board ? ` (${studentObj.board})` : ""}
                                      </td>
                                      <td style={{ padding: "12px" }}>
                                        <span
                                          style={{
                                            fontWeight: 600,
                                            color: "var(--color-primary)",
                                          }}
                                        >
                                          {enr.subjectName}
                                        </span>
                                        <div
                                          style={{
                                            fontSize: "11px",
                                            color: "var(--color-neutral-dark)",
                                          }}
                                        >
                                          {enr.batchName}
                                        </div>
                                      </td>
                                      <td
                                        style={{
                                          padding: "12px",
                                          color: "var(--color-neutral-dark)",
                                          fontSize: "var(--text-xs)",
                                        }}
                                      >
                                        {enr.enrollmentDate}
                                      </td>
                                      <td style={{ padding: "12px", fontSize: "var(--text-xs)" }}>
                                        {attPct !== null ? (
                                          <span style={{ fontWeight: 600, color: attPct >= 75 ? "var(--color-success)" : "var(--color-warning)" }}>
                                            {attPct}% ({attendedCount}/{studentAtt.length})
                                          </span>
                                        ) : (
                                          <span style={{ color: "var(--color-neutral-dark)" }}>No sessions</span>
                                        )}
                                      </td>
                                      <td style={{ padding: "12px" }}>
                                        <Badge variant="success" size="sm">
                                          {enr.status === "active" ? "Active" : enr.status}
                                        </Badge>
                                      </td>
                                      <td
                                        style={{
                                          padding: "12px",
                                          textAlign: "right",
                                        }}
                                      >
                                        {studentObj && (
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={() =>
                                              setSelectedTeacherStudentModal({
                                                student: studentObj,
                                                enrollment: enr,
                                              })
                                            }
                                          >
                                            View Academic Profile
                                          </Button>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}

                    {activeTab === "Overview" && (
                      <div tabIndex={0} role="region" aria-label="Assigned students academic overview table" style={{ overflowX: "auto" }}>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "var(--text-sm)",
                            textAlign: "left",
                          }}
                        >
                          <thead>
                            <tr
                              style={{
                                borderBottom: "1px solid var(--color-border)",
                                color: "var(--color-neutral-dark)",
                                fontSize: "11px",
                                textTransform: "uppercase",
                              }}
                            >
                              <th style={{ padding: "10px 12px" }}>
                                Student &amp; Subject
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Batch &amp; Grade
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Attendance Standing
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Latest Assessment
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Enrollment Status
                              </th>
                              <th
                                style={{
                                  padding: "10px 12px",
                                  textAlign: "right",
                                }}
                              >
                                Teaching Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {teacherEnrollments.map((enr) => {
                              const studentObj = students.find((s) => s.id === enr.studentId);
                              const studentAtt = teacherAttendanceRecords.filter(
                                (r) =>
                                  r.studentId === enr.studentId &&
                                  r.subject.toLowerCase() === enr.subjectName.toLowerCase(),
                              );
                              const attendedCount = studentAtt.filter(
                                (r) => r.status === "present" || r.status === "late",
                              ).length;
                              const attPct =
                                studentAtt.length > 0
                                  ? Math.round((attendedCount / studentAtt.length) * 100)
                                  : null;

                              let latestScoreText = "Pending evaluation";
                              for (const exam of teacherAssessments) {
                                if (exam.subject.toLowerCase() !== enr.subjectName.toLowerCase()) continue;
                                const sc = exam.studentScores.find((s) => s.studentId === enr.studentId);
                                if (sc) {
                                  const pct = Math.round((sc.marksObtained / (exam.totalMarks || 1)) * 100);
                                  latestScoreText = `${sc.marksObtained} / ${exam.totalMarks} (${pct}%)`;
                                  break;
                                }
                              }

                              return (
                                <tr
                                  key={enr.id}
                                  style={{
                                    borderBottom:
                                      "1px solid var(--color-border-subtle)",
                                  }}
                                >
                                  <td style={{ padding: "12px" }}>
                                    <div
                                      style={{
                                        fontWeight: 600,
                                        color: "var(--color-primary)",
                                      }}
                                    >
                                      {enr.studentName}
                                    </div>
                                    <span
                                      style={{
                                        fontSize: "11px",
                                        color: "var(--color-text-secondary)",
                                        fontWeight: 500,
                                      }}
                                    >
                                      {enr.subjectName} &bull; AA-2026-{enr.studentId.replace("std-", "")}
                                    </span>
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <div style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>
                                      {enr.classGrade}
                                      {studentObj?.board ? ` (${studentObj.board})` : ""}
                                    </div>
                                    <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                      {enr.batchName}
                                    </div>
                                  </td>
                                  <td style={{ padding: "12px", fontSize: "var(--text-xs)" }}>
                                    {attPct !== null ? (
                                      <Badge variant={attPct >= 75 ? "success" : "warning"} size="sm">
                                        {attPct}% ({attendedCount}/{studentAtt.length})
                                      </Badge>
                                    ) : (
                                      <span style={{ color: "var(--color-neutral-dark)" }}>No marks yet</span>
                                    )}
                                  </td>
                                  <td style={{ padding: "12px", fontSize: "var(--text-xs)", fontWeight: 500 }}>
                                    {latestScoreText}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <Badge variant="success" size="sm">
                                      {enr.status === "active" ? "Active" : enr.status}
                                    </Badge>
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      textAlign: "right",
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: "flex",
                                        gap: "6px",
                                        justifyContent: "flex-end",
                                        flexWrap: "wrap",
                                      }}
                                    >
                                      {studentObj && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() =>
                                            setSelectedTeacherStudentModal({
                                              student: studentObj,
                                              enrollment: enr,
                                            })
                                          }
                                        >
                                          Profile
                                        </Button>
                                      )}
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => setActiveTab("Attendance")}
                                      >
                                        Attendance
                                      </Button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>
                )}

                {activeTab === "Overview" && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                      gap: "var(--space-6)",
                      marginBottom: "var(--space-8)",
                    }}
                  >
                    <Card padding="lg">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "var(--space-3)",
                          gap: "var(--space-2)",
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <Calendar size={18} style={{ color: "var(--brand-brick)" }} aria-hidden="true" />
                          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                            Weekly Class Routine ({teacherTimetable.length})
                          </h3>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("Timetable & Batches")}
                        >
                          Full Timetable
                        </Button>
                      </div>
                      {teacherTimetable.length === 0 ? (
                        <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                          No weekly classes scheduled for your batches yet.
                        </p>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                          {teacherTimetable.slice(0, 4).map((slot) => (
                            <div
                              key={slot.id}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "8px",
                                padding: "8px 10px",
                                borderRadius: "var(--radius-sm)",
                                backgroundColor: "var(--color-surface-muted)",
                                border: "1px solid var(--color-border-subtle)",
                                fontSize: "var(--text-xs)",
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                                  {slot.dayOfWeek} &bull; {slot.time}
                                </div>
                                <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                                  {slot.subject} &bull; {slot.batch}
                                </div>
                              </div>
                              <span style={{ fontSize: "11px", color: "var(--color-text-secondary)", fontWeight: 600 }}>
                                {slot.room}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>

                    <Card padding="lg">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "var(--space-3)",
                          gap: "var(--space-2)",
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <BookOpen size={18} style={{ color: "var(--brand-brick)" }} aria-hidden="true" />
                          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                            Academic Modules &amp; Quick Tools
                          </h3>
                        </div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "var(--text-xs)" }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 12px",
                            backgroundColor: "var(--color-surface-muted)",
                            borderRadius: "var(--radius-sm)",
                          }}
                        >
                          <div>
                            <strong style={{ color: "var(--color-primary)" }}>Test Series &amp; Evaluation</strong>
                            <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                              {teacherAssessments.length} assigned assessments
                            </div>
                          </div>
                          <Button variant="secondary" size="sm" onClick={() => setActiveTab("Test Series & Marks")}>
                            Open Tests
                          </Button>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 12px",
                            backgroundColor: "var(--color-surface-muted)",
                            borderRadius: "var(--radius-sm)",
                          }}
                        >
                          <div>
                            <strong style={{ color: "var(--color-primary)" }}>Study Materials Library</strong>
                            <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                              {teacherMaterials.length} uploaded resources
                            </div>
                          </div>
                          <Button variant="secondary" size="sm" onClick={() => setActiveTab("Study Materials")}>
                            Open Materials
                          </Button>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 12px",
                            backgroundColor: "var(--color-surface-muted)",
                            borderRadius: "var(--radius-sm)",
                          }}
                        >
                          <div>
                            <strong style={{ color: "var(--color-primary)" }}>Faculty Notices &amp; Circulars</strong>
                            <div style={{ color: "var(--color-neutral-dark)", fontSize: "11px" }}>
                              Academic bulletins &amp; exam updates
                            </div>
                          </div>
                          <Button variant="secondary" size="sm" onClick={() => setActiveTab("Notices")}>
                            View Notices
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </div>
                )}

                {activeTab === "Attendance" && (
                  <AttendanceModule
                    role="teacher"
                    currentTeacherId={currentTeacher.id}
                  />
                )}
                {activeTab === "Timetable & Batches" && (
                  <TimetableModule
                    role="teacher"
                    currentTeacherId={currentTeacher.id}
                  />
                )}
                {(activeTab === "Test Series & Marks" ||
                  activeTab === "Test Series") && (
                  <AssessmentsModule
                    role="teacher"
                    currentTeacherId={currentTeacher.id}
                  />
                )}
                {(activeTab === "Study Materials" ||
                  activeTab === "Curriculum") && (
                  <StudyMaterialsModule
                    role="teacher"
                    currentTeacherId={currentTeacher.id}
                  />
                )}
                {activeTab === "Notices" && (
                  <NoticesModule
                    role="teacher"
                    currentTeacherName={currentTeacher.name}
                  />
                )}
                {(activeTab === "Online Classroom" ||
                  activeTab === "Live Classrooms") && (
                  <ClassroomModule
                    role="teacher"
                    currentTeacherId={currentTeacher.id}
                  />
                )}
              </>
            )}

            {activeRole === "academy-admin" && (
              <>
                {(activeTab === "Registration Approvals" ||
                    activeTab === "Pending Registrations") && (
                    <RegistrationApprovalsModule />
                  )}

                {isAcademyOverviewOrLedger && pendingRegistrationsCount > 0 && (
                  <div
                    style={{
                      backgroundColor: "var(--color-warning-bg)",
                      border: "1px solid var(--color-warning-border)",
                      borderRadius: "var(--radius-md)",
                      padding: "var(--space-3) var(--space-4)",
                      marginBottom: "var(--space-5)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "var(--space-3)",
                    }}
                    role="alert"
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-3)",
                      }}
                    >
                      <Clock size={20} />
                      <div>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: "var(--text-xs)",
                            color: "var(--color-primary)",
                          }}
                        >
                          {pendingRegistrationsCount} Registration Application
                          {pendingRegistrationsCount > 1 ? "s" : ""} Awaiting
                          Review
                        </div>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "var(--color-neutral-dark)",
                          }}
                        >
                          New student and parent accounts cannot sign in until
                          authorized by an administrator.
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setActiveTab("Registration Approvals")}
                      style={{ fontSize: "11px", padding: "4px 12px" }}
                    >
                      Review Applications →
                    </Button>
                  </div>
                )}

                {isAcademyOverviewOrLedger && (
                  <FeesModule role="academy-admin" />
                )}

                {activeTab === "Students & Faculty Directory" && (
                  <DirectoryModule
                    onOpenDigitalId={(studentOrId) => {
                      const student =
                        typeof studentOrId === "string"
                          ? students.find((st) => st.id === studentOrId) ||
                            SAMPLE_STUDENTS.find((st) => st.id === studentOrId)
                          : studentOrId;
                      if (student) {
                        setSelectedStudentId(student.id);
                        openIdCardModal(student, false);
                      }
                    }}
                    onViewFeeLedger={() =>
                      setActiveTab("Overview & Fee Ledger")
                    }
                  />
                )}
                {(activeTab === "Academic Setup & Batches" ||
                  activeTab === "Academic Setup" ||
                  activeTab === "Batches Management" ||
                  activeTab === "Faculty & Batches") && <AcademicSetupModule />}
                {activeTab === "Attendance Tracking" && (
                  <AttendanceModule role="academy-admin" />
                )}
                {activeTab === "Timetable & Rooms" && (
                  <TimetableModule role="academy-admin" />
                )}
                {(activeTab === "Online Classrooms" ||
                  activeTab === "Live Classroom Sessions") && (
                  <ClassroomModule role="academy-admin" />
                )}
                {activeTab === "Examinations" && (
                  <AssessmentsModule role="academy-admin" />
                )}
                {(activeTab === "Study Materials" ||
                  activeTab === "Curriculum & Study Materials") && (
                  <StudyMaterialsModule role="academy-admin" />
                )}
                {activeTab === "Notices & Circulars" && (
                  <NoticesModule role="academy-admin" />
                )}
                {activeTab === "Audit Logs" && <AuditLogsModule role={activeRole} />}
                {(activeTab === "Website CMS" || activeTab === "Website Content") && (
                  <Card>
                    <h2>Website CMS</h2>
                    <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
                      Manage homepage sections, pages, navigation, classes, teachers, enquiries, design palette, media library, and SEO settings.
                    </p>
                    <Button href="/cms">Open Website CMS</Button>
                  </Card>
                )}
                {(activeTab === "Digital Student IDs" ||
                  activeTab === "Digital IDs") && (
                  <IdCardManagementModule
                    students={students}
                    enrollments={enrollments}
                    idCardRecords={idCardRecords}
                    onUpdateIdCards={setIdCardRecords}
                    onOpenPrintModal={(student, card) =>
                      openIdCardModal(student, true, card)
                    }
                    actorName="Academy Administrator"
                  />
                )}

              </>
            )}

            {activeRole === "student" &&
              (!currentStudent ? (
                <Card
                  padding="lg"
                  style={{ textAlign: "center", margin: "var(--space-6) 0" }}
                >
                  <div style={{ marginBottom: "var(--space-2)" }}><Lock size={40} style={{ margin: "0 auto var(--space-2)" }} /></div>
                  <h3
                    style={{
                      fontSize: "var(--text-lg)",
                      fontWeight: 700,
                      margin: "0 0 var(--space-2)",
                    }}
                  >
                    Unlinked Student Portal Account
                  </h3>
                  <p
                    style={{
                      fontSize: "var(--text-sm)",
                      color: "var(--color-neutral-dark)",
                      maxWidth: "540px",
                      margin: "0 auto var(--space-4)",
                      lineHeight: 1.5,
                    }}
                  >
                    Your authenticated account (
                    {user?.email || user?.identifier || "student session"}) is
                    not currently linked to an academic student record. In
                    compliance with AROUSH Academy isolation requirements,
                    access to live classrooms, tests, marks, study materials,
                    fee receipts, and digital student IDs is strictly reserved
                    for verified academic admission records.
                  </p>
                  <div
                    style={{
                      display: "inline-flex",
                      padding: "8px 16px",
                      backgroundColor: "var(--color-surface-muted)",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--color-border)",
                      fontSize: "12px",
                      color: "var(--color-primary)",
                    }}
                  >
                    Administrative Action: Request the Academy Admin to link
                    your login account to your student admission ID in the
                    Student Directory.
                  </div>
                </Card>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-6)",
                    marginBottom: "var(--space-8)",
                  }}
                >
                  <Card padding="md">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "var(--space-3)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-3)",
                        }}
                      >
                        <div
                          style={{
                            width: "48px",
                            height: "48px",
                            borderRadius: "var(--radius-full)",
                            backgroundColor: "var(--color-surface-muted)",
                            color: "var(--color-primary)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 700,
                            fontSize: "18px",
                          }}
                        >
                          {currentStudent.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)}
                        </div>
                        <div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                            }}
                          >
                            <h2
                              style={{
                                fontSize: "var(--text-lg)",
                                fontWeight: 700,
                                margin: 0,
                              }}
                            >
                              {currentStudent.name}
                            </h2>
                            <Badge variant="success" size="sm">
                              Active Student
                            </Badge>
                          </div>
                          <div
                            style={{
                              fontSize: "var(--text-xs)",
                              color: "var(--color-neutral-dark)",
                              marginTop: "2px",
                            }}
                          >
                            ID:{" "}
                            <strong style={{ color: "var(--color-primary)" }}>
                              AA-2026-{currentStudent.id.replace("std-", "")}
                            </strong>{" "}
                            &bull; {currentStudent.classGrade} (
                            {currentStudent.board}) &bull; Enrolled since{" "}
                            {currentStudent.joiningDate}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "var(--space-2)",
                          flexWrap: "wrap",
                        }}
                      >
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setActiveTab("Online Classroom")}
                          type="button"
                        >
                          Online Classroom
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("Tests & Marks")}
                          type="button"
                        >
                          Mock Exams
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openIdCardModal(currentStudent, false)}
                          type="button"
                        >
                          Preview &amp; Print Digital ID
                        </Button>
                      </div>
                    </div>
                  </Card>

                  {(activeTab === "Overview" ||
                    activeTab === "Enrolled Subjects") && (
                    <Card padding="lg">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "var(--space-4)",
                          flexWrap: "wrap",
                          gap: "var(--space-2)",
                        }}
                      >
                        <div>
                          <h3
                            style={{
                              fontSize: "var(--text-base)",
                              fontWeight: 700,
                              margin: 0,
                            }}
                          >
                            Enrolled Subjects &amp; Fee Status (
                            {studentEnrollments.length})
                          </h3>
                          <p
                            style={{
                              fontSize: "var(--text-xs)",
                              color: "var(--color-neutral-dark)",
                              margin: "2px 0 0",
                            }}
                          >
                            Each subject enrollment is managed independently
                            with its assigned instructor, batch, and fee
                            schedule.
                          </p>
                        </div>
                      </div>

                      <div tabIndex={0} role="region" aria-label="Dashboard fee ledger table" style={{ overflowX: "auto" }}>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "var(--text-sm)",
                            textAlign: "left",
                          }}
                        >
                          <thead>
                            <tr
                              style={{
                                borderBottom: "1px solid var(--color-border)",
                                color: "var(--color-neutral-dark)",
                                fontSize: "11px",
                                textTransform: "uppercase",
                              }}
                            >
                              <th style={{ padding: "10px 12px" }}>Subject</th>
                              <th style={{ padding: "10px 12px" }}>
                                Faculty &amp; Batch
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Enrolled Date
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Monthly Fee
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Oct 2026 Status
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Oct Paid / Due
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Sep 2026 Status
                              </th>
                              <th
                                style={{
                                  padding: "10px 12px",
                                  textAlign: "right",
                                }}
                              >
                                Subject Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {studentSummaries.map((summary) => {
                              const {
                                enrollment,
                                currentMonthObligation,
                                currentMonthPaid,
                                currentMonthBalance,
                                currentMonthStatus,
                                previousMonthPaid = 0,
                                previousMonthStatus = "paid",
                              } = summary;

                              return (
                                <tr
                                  key={enrollment.id}
                                  style={{
                                    borderBottom:
                                      "1px solid var(--color-border-subtle)",
                                  }}
                                >
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontWeight: 700,
                                      color: "var(--color-primary)",
                                    }}
                                  >
                                    {enrollment.subjectName}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <div
                                      style={{
                                        fontWeight: 600,
                                        color: "var(--color-primary)",
                                      }}
                                    >
                                      {enrollment.teacherName}
                                    </div>
                                    <div
                                      style={{
                                        fontSize: "11px",
                                        color: "var(--color-neutral-dark)",
                                      }}
                                    >
                                      {enrollment.batchName}
                                    </div>
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontSize: "var(--text-xs)",
                                      color: "var(--color-neutral-dark)",
                                    }}
                                  >
                                    {enrollment.enrollmentDate}
                                  </td>
                                  <td
                                    style={{ padding: "12px", fontWeight: 600 }}
                                  >
                                    ₹
                                    {enrollment.monthlyFeeAmount.toLocaleString()}
                                    /mo
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    {getStatusBadge(currentMonthStatus)}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <span
                                      style={{
                                        fontWeight: 600,
                                        color:
                                          currentMonthPaid > 0
                                            ? "var(--color-success)"
                                            : "inherit",
                                      }}
                                    >
                                      ₹{currentMonthPaid.toLocaleString()}
                                    </span>
                                    {currentMonthBalance > 0 && (
                                      <div
                                        style={{
                                          fontSize: "11px",
                                          color: "var(--color-warning)",
                                          fontWeight: 500,
                                        }}
                                      >
                                        Bal: ₹
                                        {currentMonthBalance.toLocaleString()}{" "}
                                        (Due {currentMonthObligation.dueDate})
                                      </div>
                                    )}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <div
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                      }}
                                    >
                                      {getStatusBadge(previousMonthStatus)}
                                      <span
                                        style={{
                                          fontSize: "11px",
                                          color: "var(--color-neutral-dark)",
                                        }}
                                      >
                                        ₹{previousMonthPaid.toLocaleString()}
                                      </span>
                                    </div>
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      textAlign: "right",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    <div
                                      style={{
                                        display: "flex",
                                        justifyContent: "flex-end",
                                        gap: "6px",
                                        alignItems: "center",
                                      }}
                                    >
                                      {currentMonthBalance > 0 && (
                                        <Button
                                          variant="primary"
                                          size="sm"
                                          onClick={() =>
                                            setActiveTab("Fee Receipts & History")
                                          }
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "5px",
                                            padding: "5px 12px",
                                            fontSize: "11px",
                                            fontWeight: 600,
                                            borderRadius: "var(--radius-sm)",
                                            backgroundColor:
                                              "var(--color-primary)",
                                            borderColor: "var(--color-primary)",
                                          }}
                                        >
                                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <rect x="2" y="5" width="20" height="14" rx="2" />
                                            <line x1="2" y1="10" x2="22" y2="10" />
                                          </svg>
                                          <span>Pay Now · ₹{currentMonthBalance.toLocaleString("en-IN")}</span>
                                        </Button>
                                      )}
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() =>
                                          setHistoryModal({
                                            isOpen: true,
                                            studentName: enrollment.studentName,
                                            subjectName: enrollment.subjectName,
                                            monthLabel:
                                              currentMonthObligation.monthLabel,
                                            feeAmount:
                                              currentMonthObligation.feeAmount,
                                            paidAmount: currentMonthPaid,
                                            balance: currentMonthBalance,
                                            status: currentMonthStatus,
                                            payments:
                                              summary.currentMonthPayments,
                                          })
                                        }
                                      >
                                        Fee History
                                      </Button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  )}

                  {activeTab === "Overview" && (
                    <Card padding="lg">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "var(--space-4)",
                          flexWrap: "wrap",
                          gap: "var(--space-2)",
                        }}
                      >
                        <div>
                          <h3
                            style={{
                              fontSize: "var(--text-base)",
                              fontWeight: 700,
                              margin: 0,
                            }}
                          >
                            Payment History &amp; Official Fee Receipts (
                            {studentPayments.length})
                          </h3>
                          <p
                            style={{
                              fontSize: "var(--text-xs)",
                              color: "var(--color-neutral-dark)",
                              margin: "2px 0 0",
                            }}
                          >
                            Instant receipt access for all recorded classroom
                            and online payments. Unpaid obligations do not have
                            receipts.
                          </p>
                        </div>
                      </div>

                      {studentPayments.length === 0 ? (
                        <div
                          style={{
                            padding: "var(--space-6)",
                            textAlign: "center",
                            color: "var(--color-neutral-dark)",
                          }}
                        >
                          No recorded payment transactions found for this
                          student.
                        </div>
                      ) : (
                        <div tabIndex={0} role="region" aria-label="Dashboard fee ledger table" style={{ overflowX: "auto" }}>
                          <table
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                              fontSize: "var(--text-sm)",
                              textAlign: "left",
                            }}
                          >
                            <thead>
                              <tr
                                style={{
                                  borderBottom: "1px solid var(--color-border)",
                                  color: "var(--color-neutral-dark)",
                                  fontSize: "11px",
                                  textTransform: "uppercase",
                                }}
                              >
                                <th style={{ padding: "10px 12px" }}>Date</th>
                                <th style={{ padding: "10px 12px" }}>
                                  Subject Reference
                                </th>
                                <th style={{ padding: "10px 12px" }}>
                                  Receipt / Ref No
                                </th>
                                <th style={{ padding: "10px 12px" }}>Amount</th>
                                <th style={{ padding: "10px 12px" }}>
                                  Payment Method
                                </th>
                                <th style={{ padding: "10px 12px" }}>
                                  Collected By
                                </th>
                                <th
                                  style={{
                                    padding: "10px 12px",
                                    textAlign: "right",
                                  }}
                                >
                                  Receipt Action
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {studentPayments.map((tx) => {
                                const enr = enrollments.find(
                                  (e) => e.id === tx.enrollmentId,
                                );
                                return (
                                  <tr
                                    key={tx.id}
                                    style={{
                                      borderBottom:
                                        "1px solid var(--color-border-subtle)",
                                    }}
                                  >
                                    <td
                                      style={{
                                        padding: "12px",
                                        fontSize: "var(--text-xs)",
                                      }}
                                    >
                                      {tx.paymentDate}
                                    </td>
                                    <td
                                      style={{
                                        padding: "12px",
                                        fontWeight: 600,
                                      }}
                                    >
                                      {enr?.subjectName || "Subject"}
                                      <div
                                        style={{
                                          fontSize: "11px",
                                          color: "var(--color-neutral-dark)",
                                          fontWeight: 400,
                                        }}
                                      >
                                        {enr?.teacherName}
                                      </div>
                                    </td>
                                    <td
                                      style={{
                                        padding: "12px",
                                        fontFamily: "var(--font-mono)",
                                        fontSize: "11px",
                                        color: "var(--color-primary)",
                                      }}
                                    >
                                      {tx.referenceId}
                                    </td>
                                    <td
                                      style={{
                                        padding: "12px",
                                        fontWeight: 700,
                                        color: "var(--color-success)",
                                      }}
                                    >
                                      ₹{tx.amount.toLocaleString()}
                                    </td>
                                    <td style={{ padding: "12px" }}>
                                      <div
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: "4px",
                                        }}
                                      >
                                        <Badge
                                          variant={
                                            tx.paymentMethod === "cash"
                                              ? "neutral"
                                              : "accent"
                                          }
                                          size="sm"
                                        >
                                          {tx.paymentMethod.toUpperCase()}
                                        </Badge>
                                        {!tx.isGatewayVerified && (
                                          <span
                                            style={{
                                              fontSize: "10px",
                                              color:
                                                "var(--color-neutral-dark)",
                                            }}
                                          >
                                            [Manual Entry]
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td
                                      style={{
                                        padding: "12px",
                                        fontSize: "var(--text-xs)",
                                        color: "var(--color-neutral-dark)",
                                      }}
                                    >
                                      {tx.collectedByName}
                                    </td>
                                    <td
                                      style={{
                                        padding: "12px",
                                        textAlign: "right",
                                      }}
                                    >
                                      <Button
                                        variant="accent"
                                        size="sm"
                                        onClick={() => openReceiptModal(tx)}
                                      >
                                        View &amp; Print Receipt
                                      </Button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </Card>
                  )}

                  {(activeTab === "Overview" ||
                    activeTab === "Digital Student ID") &&
                    (() => {
                      const studentCardRecord = idCardRecords.find(
                        (c) => c.studentId === currentStudent.id,
                      );
                      const isCardApproved =
                        studentCardRecord?.status === "approved";

                      if (!isCardApproved) {
                        return (
                          <Card padding="lg">
                            <div
                              style={{
                                textAlign: "center",
                                padding: "40px 20px",
                              }}
                            >
                              <div
                                style={{
                                  marginBottom: "12px",
                                }}
                              >
                                <CreditCard size={40} style={{ margin: "0 auto 12px" }} />
                              </div>
                              <h3
                                style={{
                                  fontSize: "var(--text-lg)",
                                  fontWeight: 700,
                                  margin: "0 0 6px",
                                  color: "var(--color-primary)",
                                }}
                              >
                                Your student ID card has not been issued yet.
                              </h3>
                              <p
                                style={{
                                  fontSize: "var(--text-xs)",
                                  color: "var(--color-neutral-dark)",
                                  maxWidth: "480px",
                                  margin: "0 auto 16px",
                                  lineHeight: 1.5,
                                }}
                              >
                                {studentCardRecord?.status === "pending-approval"
                                  ? "Your official academy identity card has been submitted and is currently pending administrative approval. Once verified by the registry, your credential will appear here."
                                  : studentCardRecord?.status === "draft"
                                  ? "Your identity credentials are currently being prepared by the administration. You will be able to preview and print your verified ID once issued."
                                  : studentCardRecord?.status === "inactive"
                                  ? "Your student ID card is currently inactive or has been revoked. Please contact the administrative office at Park Circus for reissue."
                                  : "No ID card record has been authored for your enrollment yet. Please request digital credential issuance from the academy office."}
                              </p>
                              <Badge
                                variant={
                                  studentCardRecord?.status === "pending-approval"
                                    ? "warning"
                                    : studentCardRecord?.status === "draft"
                                    ? "accent"
                                    : "neutral"
                                }
                              >
                                Status:{" "}
                                {studentCardRecord?.status
                                  ? studentCardRecord.status.toUpperCase()
                                  : "NOT CREATED"}
                              </Badge>
                            </div>
                          </Card>
                        );
                      }

                      return (
                        <Card padding="lg">
                          <div style={{ marginBottom: "var(--space-4)" }}>
                            <h3
                              style={{
                                fontSize: "var(--text-base)",
                                fontWeight: 700,
                                margin: 0,
                              }}
                            >
                              Official Digital Student Identity Card
                            </h3>
                            <p
                              style={{
                                fontSize: "var(--text-xs)",
                                color: "var(--color-neutral-dark)",
                                margin: "2px 0 0",
                              }}
                            >
                              Certified AROUSH Academy credential. Valid for campus
                              entry, laboratory access, and examination sessions.
                            </p>
                          </div>

                          <div
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              padding: "var(--space-2) 0",
                            }}
                          >
                            <DigitalIdCard
                              student={currentStudent}
                              enrollments={studentEnrollments}
                              cardRecord={studentCardRecord}
                              onPrint={() =>
                                openIdCardModal(
                                  currentStudent,
                                  true,
                                  studentCardRecord,
                                )
                              }
                            />
                          </div>
                        </Card>
                      );
                    })()}


                  {activeTab === "Online Classroom" && (
                    <ClassroomModule
                      role="student"
                      currentStudentId={currentStudent.id}
                    />
                  )}
                  {activeTab === "Timetable & Schedule" && (
                    <TimetableModule
                      role="student"
                      currentStudentId={currentStudent.id}
                    />
                  )}
                  {activeTab === "Attendance Record" && (
                    <AttendanceModule
                      role="student"
                      currentStudentId={currentStudent.id}
                    />
                  )}
                  {activeTab === "Tests & Marks" && (
                    <AssessmentsModule
                      role="student"
                      currentStudentId={currentStudent.id}
                    />
                  )}
                  {activeTab === "Study Materials" && (
                    <StudyMaterialsModule
                      role="student"
                      currentStudentId={currentStudent.id}
                    />
                  )}
                  {activeTab === "Notices & Circulars" && (
                    <NoticesModule role="student" />
                  )}
                  {activeTab === "Fee Receipts & History" && (
                    <FeesModule
                      role="student"
                      studentId={currentStudent.id}
                    />
                  )}
                </div>
              ))}

            {activeRole === "parent" &&
              (!parentStudent ? (
                activeTab === "Fee Receipts & Ledger" ? (
                  <FeesModule
                    role="parent"
                    parentStudent={null}
                  />
                ) : (
                <Card
                  padding="lg"
                  style={{ textAlign: "center", margin: "var(--space-6) 0" }}
                >
                  <div
                    style={{ marginBottom: "var(--space-2)" }}
                  >
                    <Users size={40} style={{ margin: "0 auto var(--space-2)" }} />
                  </div>
                  <h3
                    style={{
                      fontSize: "var(--text-lg)",
                      fontWeight: 700,
                      margin: "0 0 var(--space-2)",
                    }}
                  >
                    Unresolved Guardian-to-Ward Association
                  </h3>
                  <p
                    style={{
                      fontSize: "var(--text-sm)",
                      color: "var(--color-neutral-dark)",
                      maxWidth: "540px",
                      margin: "0 auto var(--space-4)",
                      lineHeight: 1.5,
                    }}
                  >
                    Your authenticated guardian account (
                    {user?.email || user?.identifier || "parent session"}) does
                    not currently have any associated student records in the
                    academy database. Under AROUSH Academy security policies,
                    parental access to class attendance, test results, fee
                    obligations, and identity cards is strictly isolated to
                    verified children.
                  </p>
                  <div
                    style={{
                      display: "inline-flex",
                      padding: "8px 16px",
                      backgroundColor: "var(--color-surface-muted)",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--color-border)",
                      fontSize: "12px",
                      color: "var(--color-primary)",
                    }}
                  >
                    Administrative Action: Contact the Academy Admin to link
                    your guardian profile to your child&apos;s student record.
                  </div>
                </Card>
                )
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-6)",
                    marginBottom: "var(--space-8)",
                  }}
                >
                  <Card
                    padding="md"
                    style={{ borderLeft: "4px solid var(--color-accent)" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "var(--space-3)",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <Badge variant="accent" size="sm">
                            Guardian Account
                          </Badge>
                          <span
                            style={{
                              fontSize: "var(--text-xs)",
                              color: "var(--color-neutral-dark)",
                            }}
                          >
                            Demo Parent-to-Student Association
                          </span>
                        </div>
                        <h2
                          style={{
                            fontSize: "var(--text-lg)",
                            fontWeight: 700,
                            margin: "4px 0 2px",
                          }}
                        >
                          {isAuthenticated && user?.name
                            ? user.name
                            : parentStudent.guardianName}{" "}
                          &bull; Guardian of {parentStudent.name}
                        </h2>
                        <div
                          style={{
                            fontSize: "var(--text-xs)",
                            color: "var(--color-neutral-dark)",
                          }}
                        >
                          Linked Student ID:{" "}
                          <strong style={{ color: "var(--color-primary)" }}>
                            {idCardRecords.find((c) => c.studentId === parentStudent.id)
                              ?.studentFormattedId ||
                              `AA-2026-${parentStudent.id.replace("std-", "")}`}
                          </strong>{" "}
                          &bull; {parentStudent.classGrade} (
                          {parentStudent.board}) &bull; Contact:{" "}
                          {parentStudent.guardianPhone}
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "var(--space-2)" }}>
                        <Button
                          variant="accent"
                          size="sm"
                          disabled={
                            idCardRecords.find((c) => c.studentId === parentStudent.id)?.status !==
                            "approved"
                          }
                          onClick={() => openIdCardModal(parentStudent, true)}
                          type="button"
                        >
                          {idCardRecords.find((c) => c.studentId === parentStudent.id)?.status ===
                          "approved"
                            ? "Print Student ID"
                            : "ID Pending Approval"}
                        </Button>
                      </div>
                    </div>
                  </Card>

                  {(activeTab === "Overview" ||
                    activeTab === "Child's Subjects") && (
                    <Card padding="lg">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "var(--space-4)",
                          flexWrap: "wrap",
                          gap: "var(--space-2)",
                        }}
                      >
                        <div>
                          <h3
                            style={{
                              fontSize: "var(--text-base)",
                              fontWeight: 700,
                              margin: 0,
                            }}
                          >
                            {parentStudent.name}&apos;s Enrolled Subjects &amp;
                            Fee Status ({parentEnrollments.length})
                          </h3>
                          <p
                            style={{
                              fontSize: "var(--text-xs)",
                              color: "var(--color-neutral-dark)",
                              margin: "2px 0 0",
                            }}
                          >
                            Monthly tuition status across all enrolled subject
                            faculties.
                          </p>
                        </div>
                      </div>

                      <div tabIndex={0} role="region" aria-label="Dashboard fee ledger table" style={{ overflowX: "auto" }}>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "var(--text-sm)",
                            textAlign: "left",
                          }}
                        >
                          <thead>
                            <tr
                              style={{
                                borderBottom: "1px solid var(--color-border)",
                                color: "var(--color-neutral-dark)",
                                fontSize: "11px",
                                textTransform: "uppercase",
                              }}
                            >
                              <th style={{ padding: "10px 12px" }}>Subject</th>
                              <th style={{ padding: "10px 12px" }}>
                                Assigned Faculty
                              </th>
                              <th style={{ padding: "10px 12px" }}>Batch</th>
                              <th style={{ padding: "10px 12px" }}>
                                Monthly Obligation
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Oct 2026 Status
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Oct Paid / Due
                              </th>
                              <th style={{ padding: "10px 12px" }}>
                                Sep 2026 Status
                              </th>
                              <th
                                style={{
                                  padding: "10px 12px",
                                  textAlign: "right",
                                }}
                              >
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {parentSummaries.map((summary) => {
                              const {
                                enrollment,
                                currentMonthObligation,
                                currentMonthPaid,
                                currentMonthBalance,
                                currentMonthStatus,
                                previousMonthPaid = 0,
                                previousMonthStatus = "paid",
                              } = summary;

                              return (
                                <tr
                                  key={enrollment.id}
                                  style={{
                                    borderBottom:
                                      "1px solid var(--color-border-subtle)",
                                  }}
                                >
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontWeight: 700,
                                      color: "var(--color-primary)",
                                    }}
                                  >
                                    {enrollment.subjectName}
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontWeight: 600,
                                      color: "var(--color-primary)",
                                    }}
                                  >
                                    {enrollment.teacherName}
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontSize: "var(--text-xs)",
                                      color: "var(--color-neutral-dark)",
                                    }}
                                  >
                                    {enrollment.batchName}
                                  </td>
                                  <td
                                    style={{ padding: "12px", fontWeight: 600 }}
                                  >
                                    ₹
                                    {enrollment.monthlyFeeAmount.toLocaleString()}
                                    /mo
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    {getStatusBadge(currentMonthStatus)}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <span
                                      style={{
                                        fontWeight: 600,
                                        color: "var(--color-success)",
                                      }}
                                    >
                                      ₹{currentMonthPaid.toLocaleString()}
                                    </span>
                                    {currentMonthBalance > 0 && (
                                      <div
                                        style={{
                                          fontSize: "11px",
                                          color: "var(--color-warning)",
                                        }}
                                      >
                                        Pending: ₹
                                        {currentMonthBalance.toLocaleString()}{" "}
                                        (Due {currentMonthObligation.dueDate})
                                      </div>
                                    )}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <div
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                      }}
                                    >
                                      {getStatusBadge(previousMonthStatus)}
                                      <span
                                        style={{
                                          fontSize: "11px",
                                          color: "var(--color-neutral-dark)",
                                        }}
                                      >
                                        ₹{previousMonthPaid.toLocaleString()}
                                      </span>
                                    </div>
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      textAlign: "right",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {currentMonthBalance > 0 ? (
                                      <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() =>
                                          setActiveTab("Fee Receipts & Ledger")
                                        }
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: "5px",
                                          padding: "5px 12px",
                                          fontSize: "11px",
                                          fontWeight: 600,
                                          borderRadius: "var(--radius-sm)",
                                          backgroundColor:
                                            "var(--color-primary)",
                                          borderColor: "var(--color-primary)",
                                        }}
                                      >
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                          <rect x="2" y="5" width="20" height="14" rx="2" />
                                          <line x1="2" y1="10" x2="22" y2="10" />
                                        </svg>
                                        <span>Pay Now · ₹{currentMonthBalance.toLocaleString("en-IN")}</span>
                                      </Button>
                                    ) : (
                                      <Badge variant="success" size="sm">
                                        Paid
                                      </Badge>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  )}

                  {activeTab === "Overview" && (
                    <Card padding="lg">
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "var(--space-4)",
                          flexWrap: "wrap",
                          gap: "var(--space-2)",
                        }}
                      >
                        <div>
                          <h3
                            style={{
                              fontSize: "var(--text-base)",
                              fontWeight: 700,
                              margin: 0,
                            }}
                          >
                            Payment Records &amp; Downloadable Receipts (
                            {parentPayments.length})
                          </h3>
                          <p
                            style={{
                              fontSize: "var(--text-xs)",
                              color: "var(--color-neutral-dark)",
                              margin: "2px 0 0",
                            }}
                          >
                            Official vouchers for completed payments. Print or
                            save as PDF directly.
                          </p>
                        </div>
                      </div>

                      <div tabIndex={0} role="region" aria-label="Dashboard fee ledger table" style={{ overflowX: "auto" }}>
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "var(--text-sm)",
                            textAlign: "left",
                          }}
                        >
                          <thead>
                            <tr
                              style={{
                                borderBottom: "1px solid var(--color-border)",
                                color: "var(--color-neutral-dark)",
                                fontSize: "11px",
                                textTransform: "uppercase",
                              }}
                            >
                              <th style={{ padding: "10px 12px" }}>Date</th>
                              <th style={{ padding: "10px 12px" }}>Subject</th>
                              <th style={{ padding: "10px 12px" }}>
                                Receipt Reference
                              </th>
                              <th style={{ padding: "10px 12px" }}>Amount</th>
                              <th style={{ padding: "10px 12px" }}>Method</th>
                              <th style={{ padding: "10px 12px" }}>
                                Collected By
                              </th>
                              <th
                                style={{
                                  padding: "10px 12px",
                                  textAlign: "right",
                                }}
                              >
                                Download Receipt
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {parentPayments.map((tx) => {
                              const enr = enrollments.find(
                                (e) => e.id === tx.enrollmentId,
                              );
                              return (
                                <tr
                                  key={tx.id}
                                  style={{
                                    borderBottom:
                                      "1px solid var(--color-border-subtle)",
                                  }}
                                >
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontSize: "var(--text-xs)",
                                    }}
                                  >
                                    {tx.paymentDate}
                                  </td>
                                  <td
                                    style={{ padding: "12px", fontWeight: 600 }}
                                  >
                                    {enr?.subjectName || "Subject"}
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontFamily: "var(--font-mono)",
                                      fontSize: "11px",
                                    }}
                                  >
                                    {tx.referenceId}
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontWeight: 700,
                                      color: "var(--color-success)",
                                    }}
                                  >
                                    ₹{tx.amount.toLocaleString()}
                                  </td>
                                  <td style={{ padding: "12px" }}>
                                    <div
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "4px",
                                      }}
                                    >
                                      <Badge
                                        variant={
                                          tx.paymentMethod === "cash"
                                            ? "neutral"
                                            : "accent"
                                        }
                                        size="sm"
                                      >
                                        {tx.paymentMethod.toUpperCase()}
                                      </Badge>
                                      {!tx.isGatewayVerified && (
                                        <span
                                          style={{
                                            fontSize: "10px",
                                            color: "var(--color-neutral-dark)",
                                          }}
                                        >
                                          [Manual Entry]
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      fontSize: "var(--text-xs)",
                                      color: "var(--color-neutral-dark)",
                                    }}
                                  >
                                    {tx.collectedByName}
                                  </td>
                                  <td
                                    style={{
                                      padding: "12px",
                                      textAlign: "right",
                                    }}
                                  >
                                    <Button
                                      variant="accent"
                                      size="sm"
                                      onClick={() => openReceiptModal(tx)}
                                    >
                                      Print Official Receipt
                                    </Button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  )}

                  {(activeTab === "Overview" ||
                    activeTab === "Digital Student ID") &&
                    (() => {
                      const wardCardRecord = idCardRecords.find(
                        (c) => c.studentId === parentStudent.id,
                      );
                      const isCardApproved =
                        wardCardRecord?.status === "approved";

                      if (!isCardApproved) {
                        return (
                          <Card padding="lg">
                            <div
                              style={{
                                textAlign: "center",
                                padding: "40px 20px",
                              }}
                            >
                              <div
                                style={{
                                  marginBottom: "12px",
                                }}
                              >
                                <CreditCard size={40} style={{ margin: "0 auto 12px" }} />
                              </div>
                              <h3
                                style={{
                                  fontSize: "var(--text-lg)",
                                  fontWeight: 700,
                                  margin: "0 0 6px",
                                  color: "var(--color-primary)",
                                }}
                              >
                                No official student ID card has been issued for{" "}
                                {parentStudent.name} yet.
                              </h3>
                              <p
                                style={{
                                  fontSize: "var(--text-xs)",
                                  color: "var(--color-neutral-dark)",
                                  maxWidth: "480px",
                                  margin: "0 auto 16px",
                                  lineHeight: 1.5,
                                }}
                              >
                                {wardCardRecord?.status === "pending-approval"
                                  ? "The student ID card for your ward is awaiting final administrative verification. It will become accessible here as soon as it is approved."
                                  : wardCardRecord?.status === "draft"
                                  ? "Identity card information for your ward is currently being processed by the administrative office."
                                  : wardCardRecord?.status === "inactive"
                                  ? "The student ID card for this student is currently marked inactive or revoked."
                                  : "The academy has not yet created an identity card record for this student. Please contact the administrative office to request issuance."}
                              </p>
                              <Badge
                                variant={
                                  wardCardRecord?.status === "pending-approval"
                                    ? "warning"
                                    : wardCardRecord?.status === "draft"
                                    ? "accent"
                                    : "neutral"
                                }
                              >
                                Status:{" "}
                                {wardCardRecord?.status
                                  ? wardCardRecord.status.toUpperCase()
                                  : "NOT CREATED"}
                              </Badge>
                            </div>
                          </Card>
                        );
                      }

                      return (
                        <Card padding="lg">
                          <div style={{ marginBottom: "var(--space-4)" }}>
                            <h3
                              style={{
                                fontSize: "var(--text-base)",
                                fontWeight: 700,
                                margin: 0,
                              }}
                            >
                              {parentStudent.name}&apos;s Digital Student ID
                              Card
                            </h3>
                            <p
                              style={{
                                fontSize: "var(--text-xs)",
                                color: "var(--color-neutral-dark)",
                                margin: "2px 0 0",
                              }}
                            >
                              Official verified credential for{" "}
                              {parentStudent.name} ({parentStudent.classGrade} ·{" "}
                              {parentStudent.board}). Use browser print to save
                              as PDF.
                            </p>
                          </div>

                          <div
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              padding: "var(--space-2) 0",
                            }}
                          >
                            <DigitalIdCard
                              student={parentStudent}
                              enrollments={parentEnrollments}
                              cardRecord={wardCardRecord}
                              onPrint={() =>
                                openIdCardModal(
                                  parentStudent,
                                  true,
                                  wardCardRecord,
                                )
                              }
                            />
                          </div>
                        </Card>
                      );
                    })()}


                  {activeTab === "Online Classroom" && (
                    <ClassroomModule
                      role="parent"
                      currentStudentId={parentStudent.id}
                    />
                  )}
                  {activeTab === "Timetable & Schedule" && (
                    <TimetableModule
                      role="parent"
                      currentStudentId={parentStudent.id}
                    />
                  )}
                  {activeTab === "Attendance Record" && (
                    <AttendanceModule
                      role="parent"
                      currentStudentId={parentStudent.id}
                    />
                  )}
                  {activeTab === "Tests & Marks" && (
                    <AssessmentsModule
                      role="parent"
                      currentStudentId={parentStudent.id}
                    />
                  )}
                  {activeTab === "Study Materials" && (
                    <StudyMaterialsModule
                      role="parent"
                      currentStudentId={parentStudent.id}
                    />
                  )}
                  {activeTab === "Notices & Circulars" && (
                    <NoticesModule role="parent" />
                  )}
                  {activeTab === "Fee Receipts & Ledger" && (
                    <FeesModule
                      role="parent"
                      parentStudent={parentStudent}
                    />
                  )}
                </div>
              ))}
          </div>
        </main>
      </div>

      {selectedTeacherStudentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Academic profile for ${selectedTeacherStudentModal.student.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTeacherStudentModal(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "var(--space-4)",
            zIndex: 100,
          }}
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-xl)",
              maxWidth: "560px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
              padding: "var(--space-6)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "var(--space-3)",
                marginBottom: "var(--space-4)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                <GraduationCap size={20} style={{ color: "var(--color-accent)" }} />
                <div>
                  <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                    {selectedTeacherStudentModal.student.name}
                  </h3>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                    AA-2026-{selectedTeacherStudentModal.student.id.replace("std-", "")} -{" "}
                    {selectedTeacherStudentModal.student.classGrade} ({selectedTeacherStudentModal.student.board})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeacherStudentModal(null)}
                aria-label="Close modal"
                style={{
                  color: "var(--color-neutral-dark)",
                  cursor: "pointer",
                  background: "transparent",
                  border: "none",
                  padding: "4px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={18} />
              </button>
            </div>

            {(() => {
              const { student, enrollment } = selectedTeacherStudentModal;
              const subjectAttendance = teacherAttendanceRecords.filter(
                (r) =>
                  r.studentId === student.id &&
                  r.subject.toLowerCase() === enrollment.subjectName.toLowerCase(),
              );
              const attendedSessions = subjectAttendance.filter(
                (r) => r.status === "present" || r.status === "late",
              ).length;
              const attendanceRate =
                subjectAttendance.length > 0
                  ? Math.round((attendedSessions / subjectAttendance.length) * 100)
                  : null;
              const subjectAssessments = teacherAssessments.filter(
                (a) =>
                  a.subject.toLowerCase() === enrollment.subjectName.toLowerCase() &&
                  (!a.batch || a.batch === enrollment.batchName),
              );
              const studentScores = subjectAssessments
                .map((assessment) => {
                  const score = assessment.studentScores.find((r) => r.studentId === student.id);
                  if (!score) return null;
                  return {
                    id: assessment.id,
                    title: assessment.title,
                    date: assessment.date,
                    marksObtained: score.marksObtained,
                    totalMarks: assessment.totalMarks,
                    status: score.status,
                    feedback: score.feedback,
                  };
                })
                .filter((item): item is NonNullable<typeof item> => item !== null);

              return (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                  <div
                    style={{
                      padding: "var(--space-3)",
                      backgroundColor: "var(--color-surface-muted)",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--color-border-subtle)",
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                      gap: "var(--space-3)",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                        Assigned Subject
                      </div>
                      <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)" }}>
                        {enrollment.subjectName}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                        Batch
                      </div>
                      <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)" }}>
                        {enrollment.batchName}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                        Joined Academy
                      </div>
                      <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)" }}>
                        {student.joiningDate}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
                        Subject Attendance
                      </div>
                      <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-accent)" }}>
                        {attendanceRate !== null
                          ? `${attendanceRate}% (${attendedSessions}/${subjectAttendance.length})`
                          : "No sessions marked"}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 style={{ fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)", margin: "0 0 var(--space-2)" }}>
                      Recent Academic Assessments
                    </h4>
                    {studentScores.length === 0 ? (
                      <div
                        style={{
                          padding: "var(--space-3)",
                          borderRadius: "var(--radius-md)",
                          border: "1px dashed var(--color-border)",
                          fontSize: "var(--text-xs)",
                          color: "var(--color-neutral-dark)",
                        }}
                      >
                        No graded test records yet for {enrollment.subjectName}.
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                        {studentScores.map((entry) => (
                          <div
                            key={entry.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "var(--space-2)",
                              padding: "var(--space-2) var(--space-3)",
                              borderRadius: "var(--radius-md)",
                              border: "1px solid var(--color-border-subtle)",
                              backgroundColor: "var(--color-surface)",
                            }}
                          >
                            <div>
                              <div style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--color-primary)" }}>
                                {entry.title}
                              </div>
                              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                {entry.date}
                                {entry.feedback ? ` - ${entry.feedback}` : ""}
                              </div>
                            </div>
                            <Badge variant="accent" size="sm">
                              {entry.status === "absent"
                                ? "Absent"
                                : entry.status === "pending"
                                  ? "Pending"
                                  : `${entry.marksObtained}/${entry.totalMarks}`}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: "var(--space-2)",
                      flexWrap: "wrap",
                      marginTop: "var(--space-2)",
                    }}
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      onClick={() => {
                        setSelectedTeacherStudentModal(null);
                        setActiveTab("Attendance");
                      }}
                    >
                      Open Attendance
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      onClick={() => {
                        setSelectedTeacherStudentModal(null);
                        setActiveTab("Test Series & Marks");
                      }}
                    >
                      Open Test Series &amp; Marks
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      type="button"
                      onClick={() => setSelectedTeacherStudentModal(null)}
                    >
                      Close
                    </Button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {historyModal && historyModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryModal(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "var(--space-4)",
            zIndex: 100,
          }}
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-xl)",
              maxWidth: "600px",
              width: "100%",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
              padding: "var(--space-6)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-3)",
              }}
            >
              <div>
                <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700 }}>
                  Payment Audit History
                </h3>
                <span
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  {historyModal.studentName} &bull; {historyModal.subjectName} (
                  {historyModal.monthLabel})
                </span>
              </div>
              <button
                type="button"
                aria-label="Close fee history"
                onClick={() => setHistoryModal(null)}
                style={{
                  fontSize: "var(--text-lg)",
                  color: "var(--color-neutral-dark)",
                  cursor: "pointer",
                  background: "transparent",
                  border: "none",
                  padding: "4px",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "var(--space-2)",
                padding: "var(--space-3)",
                backgroundColor: "var(--color-surface-muted)",
                borderRadius: "var(--radius-md)",
                marginBottom: "var(--space-4)",
                textAlign: "center",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  Obligation
                </div>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 700 }}>
                  ₹{historyModal.feeAmount.toLocaleString()}
                </div>
              </div>
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  Total Paid
                </div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 700,
                    color: "var(--color-success)",
                  }}
                >
                  ₹{historyModal.paidAmount.toLocaleString()}
                </div>
              </div>
              <div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "var(--color-neutral-dark)",
                  }}
                >
                  Remaining Balance
                </div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 700,
                    color:
                      historyModal.balance > 0
                        ? "var(--color-warning)"
                        : "var(--color-neutral-dark)",
                  }}
                >
                  ₹{historyModal.balance.toLocaleString()}
                </div>
              </div>
            </div>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <span
                style={{
                  fontSize: "var(--text-xs)",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: "var(--color-neutral-dark)",
                }}
              >
                Individual Transaction Records ({historyModal.payments.length})
              </span>

              {historyModal.payments.length === 0 ? (
                <p
                  style={{
                    fontSize: "var(--text-xs)",
                    color: "var(--color-text-secondary)",
                    marginTop: "8px",
                  }}
                >
                  No payment transactions recorded for this monthly obligation
                  yet.
                </p>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    marginTop: "8px",
                  }}
                >
                  {historyModal.payments.map((tx) => (
                    <div
                      key={tx.id}
                      style={{
                        padding: "10px 12px",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-md)",
                        backgroundColor: "var(--color-surface)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <strong
                            style={{
                              fontSize: "var(--text-sm)",
                              color: "var(--color-primary)",
                            }}
                          >
                            ₹{tx.amount.toLocaleString()}
                          </strong>
                          <Badge
                            variant={
                              tx.paymentMethod === "cash" ? "neutral" : "accent"
                            }
                            size="sm"
                          >
                            {tx.paymentMethod.toUpperCase()}
                          </Badge>
                          {!tx.isGatewayVerified && (
                            <span
                              style={{
                                fontSize: "10px",
                                color: "var(--color-neutral-dark)",
                              }}
                            >
                              [Manual Entry]
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "var(--color-neutral-dark)",
                            marginTop: "2px",
                          }}
                        >
                          Ref: {tx.referenceId} &bull; Collected by:{" "}
                          {tx.collectedByName}
                        </div>
                        {tx.notes && (
                          <div
                            style={{
                              fontSize: "10px",
                              color: "var(--color-text-secondary)",
                              marginTop: "1px",
                            }}
                          >
                            Notes: {tx.notes}
                          </div>
                        )}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "var(--text-xs)",
                            color: "var(--color-neutral-dark)",
                          }}
                        >
                          {tx.paymentDate}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openReceiptModal(tx)}
                        >
                          Receipt
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHistoryModal(null)}
              >
                Close Audit Log
              </Button>
            </div>
          </div>
        </div>
      )}

      {receiptModal && receiptModal.isOpen && (
        <FeeReceiptModal
          isOpen={receiptModal.isOpen}
          onClose={() => setReceiptModal(null)}
          transaction={receiptModal.transaction}
          obligation={receiptModal.obligation}
          student={receiptModal.student}
          enrollment={receiptModal.enrollment}
          remainingBalanceAfterPayment={
            receiptModal.remainingBalanceAfterPayment
          }
        />
      )}

      {idCardModalStudent && (
        <DigitalIdCard
          student={idCardModalStudent}
          enrollments={enrollments.filter(
            (e) => e.studentId === idCardModalStudent.id,
          )}
          cardRecord={
            idCardModalRecord ||
            idCardRecords.find((c) => c.studentId === idCardModalStudent.id)
          }
          onClose={() => {
            setIdCardModalStudent(null);
            setIdCardModalRecord(null);
            setAutoPrintIdCard(false);
          }}
          isModal={true}
          autoPrint={autoPrintIdCard}
          onAutoPrintComplete={() => setAutoPrintIdCard(false)}
        />
      )}


      <style jsx>{`
        .mobile-nav-scroll-strip::-webkit-scrollbar {
          display: none;
        }
        @media (max-width: 768px) {
          .dashboard-sidebar {
            display: none !important;
          }
          .mobile-context-bar {
            display: flex !important;
          }
          .mobile-dashboard-nav {
            display: block !important;
          }
          .dashboard-content-area {
            padding: var(--space-4) !important;
          }
        }
      `}</style>
    </div>
  );
}
