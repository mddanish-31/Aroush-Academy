import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildScopedCertAuditList,
  canAccessMockExam,
  canEditAssessmentMarks,
  canIssueCertificate,
  canManageAssessment,
  canRevokeCertificate,
  canSubmitMockExamAttempt,
  filterAssessmentsForRole,
  filterIssuedCertificatesForRole,
  filterMockExamsForRole,
  isAssessmentVisibleToStudent,
  isStudentEnrolledForAssessment,
  resolveAuthorizedStudentId,
  scopeAssessmentScoresForRole,
} from "../src/lib/assessmentVisibility.ts";
import {
  SAMPLE_ASSESSMENTS,
  SAMPLE_BATCHES,
  SAMPLE_ISSUED_CERTIFICATES,
} from "../src/data/dashboardModulesData.ts";
import {
  SAMPLE_ENROLLMENTS,
  SAMPLE_STUDENTS,
} from "../src/data/enrollmentFeeData.ts";
import { SAMPLE_EXAM_RESULTS, SAMPLE_MOCK_EXAMS } from "../src/data/mockExamData.ts";
import {
  DEMO_STORAGE_KEYS,
  clearAllDemoStorage,
  getDemoStorage,
  setDemoStorage,
} from "../src/lib/demoStorage.ts";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";

const root = process.cwd();

const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), "utf8");

{
  const authCtx = readSource("src/lib/auth/AuthContext.tsx");
  assert.equal(/^\s*import\s+\{[^}]*DEMO_ACCOUNTS[^}]*\}\s+from/m.test(authCtx), false);
  assert.equal(/^\s*import\s+\{[^}]*demoAuthAdapter[^}]*\}\s+from/m.test(authCtx), false);
  assert.equal(authCtx.includes('process.env.NODE_ENV !== "production"'), true);
  assert.equal(authCtx.includes('process.env.NEXT_PUBLIC_AUTH_MODE !== "server"'), true);
  assert.equal(
    /allowDemoQuickSignIn\s*=\s*!isServerMode\s*\|\|/.test(authCtx),
    false
  );
  assert.equal(
    /process\.env\.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS\s*===\s*"true"/.test(authCtx),
    false
  );

  const loginForm = readSource("src/components/auth/LoginForm.tsx");
  assert.equal(/^\s*import\s+\{[^}]*DEMO_ACCOUNTS[^}]*\}\s+from/m.test(loginForm), false);
  assert.equal(loginForm.includes("taha.rahman@student.aroush.in"), false);
  assert.equal(loginForm.includes("azhar.maths@aroush.academy"), false);
  assert.equal(loginForm.includes("9883011221"), false);
  assert.equal(loginForm.includes("9830000002"), false);
  assert.equal(
    /showDemoHelper\s*=\s*isDemoAuthMode\s*\|\|/.test(loginForm),
    false
  );
  assert.equal(
    /process\.env\.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS\s*===\s*"true"/.test(loginForm),
    false
  );

  const workspaceProvider = readSource("src/lib/workspace/WorkspaceProvider.tsx");
  assert.equal(/^\s*import\s+\{[^}]*DemoWorkspaceProvider[^}]*\}\s+from/m.test(workspaceProvider), false);
  assert.equal(workspaceProvider.includes('process.env.NODE_ENV === "production"'), true);

  const workspaceBarrel = readSource("src/lib/workspace/index.ts");
  assert.equal(workspaceBarrel.includes("demoAdapter"), false);
  assert.equal(workspaceBarrel.includes("DemoWorkspaceProvider"), false);

  const dashboardShell = readSource("src/components/dashboard/DashboardShell.tsx");
  assert.equal(dashboardShell.includes('process.env.NODE_ENV === "production"'), true);

  const feesMod = readSource("src/components/dashboard/FeesModule.tsx");
  assert.equal(feesMod.includes('process.env.NODE_ENV === "production"'), true);

  const directoryMod = readSource("src/components/dashboard/DemoDirectoryModule.tsx");
  assert.equal(directoryMod.includes("student2026"), false);

  const directoryWrapper = readSource("src/components/dashboard/DirectoryModule.tsx");
  assert.equal(directoryWrapper.includes("enrollmentFeeData"), false);
  assert.equal(directoryWrapper.includes('process.env.NODE_ENV === "production"'), true);

  const setupWrapper = readSource("src/components/dashboard/AcademicSetupModule.tsx");
  assert.equal(setupWrapper.includes("enrollmentFeeData"), false);
  assert.equal(setupWrapper.includes('process.env.NODE_ENV === "production"'), true);

  const activatePage = readSource("src/app/activate/page.tsx");
  assert.equal(/^\s*import\s+\{[^}]*SAMPLE_STUDENTS[^}]*\}\s+from/m.test(activatePage), false);

  const assessmentsMod = readSource("src/components/dashboard/AssessmentsModule.tsx");
  assert.equal(assessmentsMod.includes("issuedCertificates.length"), false);
  assert.equal(assessmentsMod.includes("certificateAssessments[0] || assessments[0]"), false);
  assert.equal(assessmentsMod.includes("buildScopedCertAuditList"), true);
  assert.equal(assessmentsMod.includes("filterIssuedCertificatesForRole"), true);
  assert.equal(assessmentsMod.includes("resolveAuthorizedStudentId"), true);
  assert.equal(assessmentsMod.includes("canEditAssessmentMarks"), true);
  assert.equal(assessmentsMod.includes("canSubmitMockExamAttempt"), true);
}

const stdA = SAMPLE_STUDENTS.find((s) => s.id === "std-101");
const std12 = SAMPLE_STUDENTS.find((s) => s.id === "std-103");
const exam4 = SAMPLE_ASSESSMENTS.find((a) => a.id === "exam-4");
const exam1 = SAMPLE_ASSESSMENTS.find((a) => a.id === "exam-1");
const exam2 = SAMPLE_ASSESSMENTS.find((a) => a.id === "exam-2");
const exam7 = SAMPLE_ASSESSMENTS.find((a) => a.id === "exam-7");

const certWithPeer = [
  ...SAMPLE_ISSUED_CERTIFICATES,
  {
    ...SAMPLE_ISSUED_CERTIFICATES[0],
    id: "cert-exam-4-std-102",
    certificateNumber: "AA-2026-MERIT-MAT-102",
    studentId: "std-102",
    studentName: "Ananya Verma",
    scoreObtained: 90,
    percentage: 90,
  },
];

const exam4WithPeerEligible = {
  ...exam4,
  studentScores: [
    { ...exam4.studentScores[0] },
    { ...exam4.studentScores[1], marksObtained: 90 },
  ],
};

{
  const studentAScope = {
    role: "student",
    targetStudent: stdA,
    enrollments: SAMPLE_ENROLLMENTS,
    batches: SAMPLE_BATCHES,
  };
  const auditA = buildScopedCertAuditList(
    exam4WithPeerEligible,
    certWithPeer,
    SAMPLE_STUDENTS,
    studentAScope
  );
  assert.equal(auditA.length, 1);
  assert.equal(auditA[0].student.id, "std-101");
  assert.equal(JSON.stringify(auditA).includes("std-102"), false);
  assert.equal(JSON.stringify(auditA).includes("Ananya Verma"), false);
  assert.equal(JSON.stringify(auditA).includes("AA-2026-MERIT-MAT-102"), false);

  const scoresA = scopeAssessmentScoresForRole(exam4WithPeerEligible, studentAScope);
  assert.deepEqual(scoresA.map((s) => s.studentId), ["std-101"]);

  const certsA = filterIssuedCertificatesForRole(certWithPeer, [exam4WithPeerEligible], studentAScope);
  assert.equal(certsA.length, 1);
  assert.equal(certsA[0].studentId, "std-101");
  assert.equal(certsA[0].certificateNumber, "AA-2026-MERIT-MAT-101");

  const authStudentA = {
    id: "demo-usr-student",
    name: "Taha Rahman",
    identifier: "std-a",
    role: "student",
    profileId: "std-101",
    linkedStudentId: "std-101",
    createdAt: "2026-01-01",
  };
  assert.equal(resolveAuthorizedStudentId("student", "std-102", authStudentA), "std-101");

  const authParentA = {
    id: "demo-usr-parent",
    name: "Parent A",
    identifier: "par-a",
    role: "parent",
    profileId: "std-101",
    linkedStudentId: "std-101",
    linkedStudentIds: ["std-101"],
    createdAt: "2026-01-01",
  };
  assert.equal(resolveAuthorizedStudentId("parent", "std-101", authParentA), "std-101");
  assert.equal(resolveAuthorizedStudentId("parent", "std-102", authParentA), null);
  assert.equal(resolveAuthorizedStudentId("parent", "std-103", authParentA), null);

  const authParentMulti = {
    ...authParentA,
    linkedStudentIds: ["std-101", "std-103"],
  };
  assert.equal(resolveAuthorizedStudentId("parent", "std-103", authParentMulti), "std-103");
  assert.equal(resolveAuthorizedStudentId("parent", "std-102", authParentMulti), null);

  const parentAScope = {
    role: "parent",
    targetStudent: stdA,
    enrollments: SAMPLE_ENROLLMENTS,
    batches: SAMPLE_BATCHES,
  };
  const parentAudit = buildScopedCertAuditList(
    exam4WithPeerEligible,
    certWithPeer,
    SAMPLE_STUDENTS,
    parentAScope
  );
  assert.equal(parentAudit.length, 1);
  assert.equal(parentAudit[0].student.id, "std-101");

  const unlinkedParentScope = {
    role: "parent",
    targetStudent: null,
    enrollments: SAMPLE_ENROLLMENTS,
    batches: SAMPLE_BATCHES,
  };
  assert.deepEqual(
    buildScopedCertAuditList(exam4WithPeerEligible, certWithPeer, SAMPLE_STUDENTS, unlinkedParentScope),
    []
  );
  assert.deepEqual(
    filterIssuedCertificatesForRole(certWithPeer, [exam4WithPeerEligible], unlinkedParentScope),
    []
  );

  const adminScope = {
    role: "academy-admin",
    enrollments: SAMPLE_ENROLLMENTS,
    batches: SAMPLE_BATCHES,
  };
  assert.equal(
    buildScopedCertAuditList(exam4WithPeerEligible, certWithPeer, SAMPLE_STUDENTS, adminScope).length,
    2
  );
  assert.equal(
    filterIssuedCertificatesForRole(certWithPeer, [exam4WithPeerEligible], adminScope).length,
    2
  );

  const teacherAzharScope = {
    role: "teacher",
    teacherId: "tch-azhar",
    enrollments: SAMPLE_ENROLLMENTS,
    batches: SAMPLE_BATCHES,
  };
  const teacherAzharAssessments = filterAssessmentsForRole(SAMPLE_ASSESSMENTS, teacherAzharScope);
  assert.equal(teacherAzharAssessments.some((a) => a.id === "exam-1"), true);
  assert.equal(teacherAzharAssessments.some((a) => a.id === "exam-2"), false);
  assert.equal(
    filterIssuedCertificatesForRole(
      [...certWithPeer, { ...certWithPeer[0], id: "cert-orphan", assessmentId: "exam-missing" }],
      SAMPLE_ASSESSMENTS,
      teacherAzharScope
    ).some((c) => c.id === "cert-orphan"),
    false
  );

  const otherBatchMathExam = {
    ...exam1,
    id: "exam-other-batch",
    batch: "Batch Higher Secondary (Class XI-XII)",
  };
  assert.equal(isAssessmentVisibleToStudent(otherBatchMathExam, stdA, SAMPLE_ENROLLMENTS, SAMPLE_BATCHES), false);
  assert.equal(isAssessmentVisibleToStudent(exam1, stdA, SAMPLE_ENROLLMENTS, SAMPLE_BATCHES), true);
  assert.equal(isStudentEnrolledForAssessment(otherBatchMathExam, "std-101", SAMPLE_ENROLLMENTS, SAMPLE_BATCHES), false);

  const physMock = SAMPLE_MOCK_EXAMS.find((m) => m.id === "mock-phys-102");
  const mathMock = SAMPLE_MOCK_EXAMS.find((m) => m.id === "mock-math-101");
  assert.equal(canAccessMockExam(physMock, "parent", stdA, undefined, SAMPLE_ENROLLMENTS, SAMPLE_BATCHES), false);
  assert.equal(
    canSubmitMockExamAttempt(physMock, "student", stdA, SAMPLE_ENROLLMENTS, SAMPLE_EXAM_RESULTS, SAMPLE_BATCHES),
    false
  );
  assert.equal(
    canSubmitMockExamAttempt(mathMock, "student", stdA, SAMPLE_ENROLLMENTS, SAMPLE_EXAM_RESULTS, SAMPLE_BATCHES),
    true
  );
  assert.equal(
    canAccessMockExam(mathMock, "student", std12, undefined, SAMPLE_ENROLLMENTS, SAMPLE_BATCHES),
    false
  );
  assert.equal(
    canAccessMockExam(mathMock, "teacher", null, "tch-alvi", SAMPLE_ENROLLMENTS, SAMPLE_BATCHES),
    false
  );
  assert.equal(
    filterMockExamsForRole(SAMPLE_MOCK_EXAMS, { role: "parent", targetStudent: stdA, enrollments: SAMPLE_ENROLLMENTS, batches: SAMPLE_BATCHES }).length,
    0
  );

  assert.equal(canManageAssessment("student", exam7, undefined), false);
  assert.equal(canManageAssessment("parent", exam7, undefined), false);
  assert.equal(canManageAssessment("teacher", exam7, "tch-alvi"), false);
  assert.equal(canManageAssessment("teacher", exam7, "tch-azhar"), true);
  assert.equal(canManageAssessment("academy-admin", exam7, undefined), true);

  assert.equal(canEditAssessmentMarks("teacher", exam1, "tch-azhar").allowed, false);
  assert.equal(canEditAssessmentMarks("academy-admin", exam1, undefined).allowed, false);
  assert.equal(canEditAssessmentMarks("teacher", exam7, "tch-azhar").allowed, true);
  assert.equal(canEditAssessmentMarks("teacher", exam7, "tch-alvi").allowed, false);

  assert.equal(canIssueCertificate("student", exam4, undefined, true), false);
  assert.equal(canIssueCertificate("parent", exam4, undefined, true), false);
  assert.equal(canIssueCertificate("teacher", exam4, "tch-alvi", true), false);
  assert.equal(canIssueCertificate("teacher", exam4, "tch-azhar", false), false);
  assert.equal(canIssueCertificate("teacher", exam4, "tch-azhar", true), true);
  assert.equal(canIssueCertificate("academy-admin", exam4, undefined, false), true);
  assert.equal(canIssueCertificate("academy-admin", exam7, undefined, true), false);

  assert.equal(canRevokeCertificate("student", exam4, undefined, true), false);
  assert.equal(canRevokeCertificate("teacher", exam4, "tch-alvi", true), false);
  assert.equal(canRevokeCertificate("teacher", exam4, "tch-azhar", false), false);
  assert.equal(canRevokeCertificate("teacher", exam4, "tch-azhar", true), true);
  assert.equal(canRevokeCertificate("academy-admin", exam4, undefined, false), true);
}

{
  clearAllDemoStorage();
  setDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, structuredClone(SAMPLE_ASSESSMENTS));
  setDemoStorage(DEMO_STORAGE_KEYS.ISSUED_CERTIFICATES, structuredClone(certWithPeer));
  setDemoStorage(DEMO_STORAGE_KEYS.AUDIT_LOGS, []);

  const guestAdapter = createDemoWorkspaceAdapter(() => null);
  const studentAdapter = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-101",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));
  const parentAdapter = createDemoWorkspaceAdapter(() => ({
    userId: "u-par-101",
    role: "parent",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Mrs. Amina Rahman",
  }));
  const otherTeacherAdapter = createDemoWorkspaceAdapter(() => ({
    userId: "u-tch-alvi",
    role: "teacher",
    profileId: "tch-alvi",
    name: "Dr. Tariq Alvi",
  }));
  const ownerTeacherAdapter = createDemoWorkspaceAdapter(() => ({
    userId: "u-tch-azhar",
    role: "teacher",
    profileId: "tch-azhar",
    name: "Azhar Sir",
  }));
  const adminAdapter = createDemoWorkspaceAdapter(() => ({
    userId: "u-admin",
    role: "academy-admin",
    profileId: "adm-central",
    name: "Academy Administrator",
  }));

  const guestAcad = await guestAdapter.readAcademic();
  assert.equal(guestAcad.ok, true);
  assert.deepEqual(guestAcad.data.assessments, []);
  assert.deepEqual(guestAcad.data.marks, []);

  const stdAcad = await studentAdapter.readAcademic();
  assert.equal(stdAcad.ok, true);
  assert.equal(stdAcad.data.assessments.some((a) => a.id === "exam-7"), false);
  assert.equal(stdAcad.data.marks.every((m) => m.studentId === "std-101"), true);
  assert.equal(stdAcad.data.marks.some((m) => m.studentId === "std-102"), false);

  const parDenied = await parentAdapter.readAcademic({ studentId: "std-102" });
  assert.equal(parDenied.ok, false);
  assert.equal(parDenied.reason, "forbidden");

  const parOk = await parentAdapter.readAcademic({ studentId: "std-101" });
  assert.equal(parOk.ok, true);
  assert.equal(parOk.data.marks.every((m) => m.studentId === "std-101"), true);

  const tchAlviAcad = await otherTeacherAdapter.readAcademic();
  assert.equal(tchAlviAcad.ok, true);
  assert.equal(tchAlviAcad.data.assessments.some((a) => a.id === "exam-1"), false);
  assert.equal(tchAlviAcad.data.assessments.some((a) => a.id === "exam-2"), true);
  assert.equal(
    tchAlviAcad.data.marks.some((m) => m.assessmentId === "exam-1"),
    false
  );

  const snapshotBefore = JSON.stringify(getDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, []));

  assert.equal((await guestAdapter.createAssessment({ batchId: "btc-alpha", title: "X", maxMarks: 20 })).reason, "unauthorized");
  assert.equal((await studentAdapter.createAssessment({ batchId: "btc-alpha", title: "X", maxMarks: 20 })).reason, "forbidden");
  assert.equal((await parentAdapter.createAssessment({ batchId: "btc-alpha", title: "X", maxMarks: 20 })).reason, "forbidden");
  assert.equal((await otherTeacherAdapter.createAssessment({ batchId: "btc-alpha", title: "X", maxMarks: 20 })).reason, "forbidden");

  assert.equal((await studentAdapter.saveAssessmentMark({ assessmentId: "exam-7", studentId: "std-101", marks: 30 })).reason, "forbidden");
  assert.equal((await parentAdapter.saveAssessmentMark({ assessmentId: "exam-7", studentId: "std-101", marks: 30 })).reason, "forbidden");
  assert.equal((await otherTeacherAdapter.saveAssessmentMark({ assessmentId: "exam-7", studentId: "std-101", marks: 30 })).reason, "forbidden");
  assert.equal((await ownerTeacherAdapter.saveAssessmentMark({ assessmentId: "exam-7", studentId: "std-104", marks: 30 })).reason, "forbidden");
  assert.equal((await ownerTeacherAdapter.saveAssessmentMark({ assessmentId: "exam-7", studentId: "std-101", marks: 41 })).reason, "invalid_request");
  assert.equal((await ownerTeacherAdapter.saveAssessmentMark({ assessmentId: "exam-7", studentId: "std-101", marks: -1 })).reason, "invalid_request");
  assert.equal((await ownerTeacherAdapter.saveAssessmentMark({ assessmentId: "exam-1", studentId: "std-101", marks: 10 })).reason, "conflict");
  assert.equal((await adminAdapter.saveAssessmentMark({ assessmentId: "exam-1", studentId: "std-101", marks: 10 })).reason, "conflict");

  assert.equal((await studentAdapter.publishAssessment({ id: "exam-7", confirm: true })).reason, "forbidden");
  assert.equal((await parentAdapter.publishAssessment({ id: "exam-7", confirm: true })).reason, "forbidden");
  assert.equal((await otherTeacherAdapter.publishAssessment({ id: "exam-7", confirm: true })).reason, "forbidden");
  assert.equal((await ownerTeacherAdapter.publishAssessment({ id: "exam-7", confirm: false })).reason, "invalid_request");
  assert.equal((await ownerTeacherAdapter.publishAssessment({ id: "exam-1", confirm: true })).reason, "conflict");

  assert.equal(
    JSON.stringify(getDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, [])),
    snapshotBefore
  );
  assert.equal(getDemoStorage(DEMO_STORAGE_KEYS.AUDIT_LOGS, []).length, 0);

  const created = await ownerTeacherAdapter.createAssessment({
    batchId: "btc-alpha",
    title: "Algebra Quiz Draft",
    maxMarks: 50,
  });
  assert.equal(created.ok, true);

  const markSaved = await ownerTeacherAdapter.saveAssessmentMark({
    assessmentId: created.data.id,
    studentId: "std-101",
    marks: 45,
  });
  assert.equal(markSaved.ok, true);

  const published = await ownerTeacherAdapter.publishAssessment({
    id: created.data.id,
    confirm: true,
  });
  assert.equal(published.ok, true);

  const postPublishEdit = await ownerTeacherAdapter.saveAssessmentMark({
    assessmentId: created.data.id,
    studentId: "std-101",
    marks: 10,
  });
  assert.equal(postPublishEdit.ok, false);
  assert.equal(postPublishEdit.reason, "conflict");

  const storedAfter = getDemoStorage(DEMO_STORAGE_KEYS.ASSESSMENTS, []);
  const createdExam = storedAfter.find((a) => a.id === created.data.id);
  assert.equal(createdExam.status, "published");
  assert.equal(createdExam.studentScores.find((s) => s.studentId === "std-101").marksObtained, 45);
  assert.equal(getDemoStorage(DEMO_STORAGE_KEYS.AUDIT_LOGS, []).length, 3);

  assert.equal(exam2.teacherId, "tch-alvi");
  clearAllDemoStorage();
}

console.log("Phase 2K.1 security regression checks passed.");
