import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  clearAllDemoStorage,
  DEMO_STORAGE_KEYS,
  getDemoStorage,
  setDemoStorage,
} from "../src/lib/demoStorage.ts";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { createServerWorkspaceAdapter } from "../src/lib/workspace/index.ts";
import {
  countBatchOccupiedSeats,
  getEligibleBatchesForEnrollment,
  getEligibleServerBatches,
  isBatchMatchingBoard,
  isTeacherValidForBatchAndSubject,
} from "../src/lib/batchScheduleUtils.ts";
import { DEFAULT_CLASSES } from "../src/data/academicMasterData.ts";
import {
  getEligibleFacultyForSubject,
  isBatchMatchingClass,
  isBatchMatchingSubject,
  SAMPLE_BATCHES,
} from "../src/data/dashboardModulesData.ts";
import {
  SAMPLE_ENROLLMENTS,
  SAMPLE_STUDENTS,
  SAMPLE_TEACHERS,
} from "../src/data/enrollmentFeeData.ts";

const root = process.cwd();
for (const relPath of [
  "src/lib/batchScheduleUtils.ts",
  "src/data/dashboardModulesData.ts",
  "src/components/dashboard/DemoDirectoryModule.tsx",
  "src/components/dashboard/DemoAcademicSetupModule.tsx",
  "src/components/dashboard/ServerDirectoryView.tsx",
]) {
  const content = fs.readFileSync(path.join(root, relPath), "utf8");
  assert.equal(/[\u2013\u2014]/.test(content), false, `${relPath} must not contain en or em dashes`);
}
const utilsContent = fs.readFileSync(path.join(root, "src/lib/batchScheduleUtils.ts"), "utf8");
assert.equal(/(^|\s)\/\/|\/\*/m.test(utilsContent.replace(/https?:\/\//g, "")), false, "batchScheduleUtils.ts must not contain code comments");

const batchUper = {
  id: "btc-uper-test",
  name: "batch uper",
  subject: "Mathematics",
  classGrade: "Class IX",
  teacherId: "tch-azhar",
  teacherName: "Azhar Sir",
  capacity: 25,
  enrolledCount: 0,
  schedule: "Mon, Wed, Fri (04:30 PM - 06:00 PM)",
  monthlyFee: 1500,
  status: "active",
};

const batchCbseOnly = {
  id: "btc-cbse-only",
  name: "Batch CBSE Only",
  subject: "Mathematics",
  classGrade: "Class IX",
  board: "CBSE",
  teacherId: "tch-azhar",
  teacherName: "Azhar Sir",
  capacity: 25,
  enrolledCount: 0,
  schedule: "Tue, Thu (04:30 PM - 06:00 PM)",
  monthlyFee: 1500,
  status: "active",
};

const secondMathTeacher = {
  id: "tch-ksen",
  name: "Prof. K. Sen",
  assignedSubjects: ["Mathematics"],
  batches: ["Batch Sen IX"],
  email: "k.sen@aroush.academy",
  status: "active",
};

const batchSenMath = {
  id: "btc-sen-ix",
  name: "Batch Sen IX",
  subject: "Mathematics",
  classGrade: "Class IX",
  teacherId: "tch-ksen",
  teacherName: "Prof. K. Sen",
  capacity: 20,
  enrolledCount: 0,
  schedule: "Sat, Sun (10:00 AM - 12:00 PM)",
  monthlyFee: 1550,
  status: "active",
};

const batchChemExtra = {
  id: "btc-chem-ix",
  name: "Batch Chemistry Intensive (Class IX)",
  subject: "Chemistry",
  classGrade: "Class IX",
  teacherId: "tch-alvi",
  teacherName: "Dr. Tariq Alvi",
  capacity: 15,
  enrolledCount: 0,
  schedule: "Tue, Thu (06:00 PM - 07:30 PM)",
  monthlyFee: 1450,
  status: "active",
};

const batchFullMath = {
  id: "btc-full-ix",
  name: "Batch Full Math IX",
  subject: "Mathematics",
  classGrade: "Class IX",
  teacherId: "tch-azhar",
  teacherName: "Azhar Sir",
  capacity: 1,
  enrolledCount: 1,
  schedule: "Sun (09:00 AM - 11:00 AM)",
  monthlyFee: 1500,
  status: "active",
};

const batchArchivedMath = {
  id: "btc-arch-ix",
  name: "Batch Upcoming Math IX",
  subject: "Mathematics",
  classGrade: "Class IX",
  teacherId: "tch-azhar",
  teacherName: "Azhar Sir",
  capacity: 25,
  enrolledCount: 0,
  schedule: "Fri (03:00 PM - 04:00 PM)",
  monthlyFee: 1500,
  status: "upcoming",
};

const allBatches = [
  batchUper,
  ...SAMPLE_BATCHES,
  batchCbseOnly,
  batchSenMath,
  batchChemExtra,
  batchFullMath,
  batchArchivedMath,
];
const allFaculty = [...SAMPLE_TEACHERS, secondMathTeacher];
const extraFullEnrollment = {
  id: "enr-full-holder",
  studentId: "std-901",
  studentName: "Full Seat Holder",
  classGrade: "Class IX",
  subjectId: "sub-math",
  subjectName: "Mathematics",
  teacherId: "tch-azhar",
  teacherName: "Azhar Sir",
  batchId: "btc-full-ix",
  batchName: "Batch Full Math IX",
  enrollmentDate: "2026-10-12",
  monthlyFeeAmount: 1500,
  status: "active",
};
const pausedFullBatchEnrollment = {
  id: "enr-paused-slot",
  studentId: "std-902",
  studentName: "Paused Seat",
  classGrade: "Class IX",
  subjectId: "sub-math",
  subjectName: "Mathematics",
  teacherId: "tch-azhar",
  teacherName: "Azhar Sir",
  batchId: "btc-uper-test",
  batchName: "batch uper",
  enrollmentDate: "2026-10-12",
  monthlyFeeAmount: 1500,
  status: "paused",
};
const allEnrollments = [...SAMPLE_ENROLLMENTS, extraFullEnrollment, pausedFullBatchEnrollment];

{
  const resAll = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "ICSE",
    subjectName: "Mathematics",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  const idsAll = resAll.matchingBatches.map((b) => b.id);
  assert.ok(idsAll.includes("btc-alpha"), "Scenario 1: Batch Alpha must appear for Class IX ICSE Mathematics");
  assert.ok(idsAll.includes("btc-uper-test"), "Scenario 1: batch uper must appear for Class IX ICSE Mathematics");
  assert.ok(idsAll.includes("btc-sen-ix"), "All eligible math faculty batches appear when no faculty filter is set");
  assert.equal(idsAll.includes("btc-cbse-only"), false, "Scenario 5: CBSE batch must not appear for ICSE");
  assert.equal(idsAll.includes("btc-full-ix"), false, "Scenario 8: Full batch (1/1) must be excluded");
  assert.equal(idsAll.includes("btc-arch-ix"), false, "Unavailable/upcoming batch must be excluded");
  assert.equal(idsAll.includes("btc-hs"), false, "Class XII batch must not appear for Class IX");
  assert.equal(idsAll.includes("btc-sci"), false, "Physics & Chemistry batch must not appear for Mathematics");
  assert.equal(resAll.fullMatchingCount, 1);

  const resAzhar = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "ICSE",
    subjectName: "Mathematics",
    teacherId: "tch-azhar",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  assert.deepEqual(
    resAzhar.matchingBatches.map((b) => b.id).sort(),
    ["btc-alpha", "btc-uper-test"].sort(),
    "Scenario 1 + 7: Class IX + ICSE + Mathematics + Azhar Sir must show both Batch Alpha and batch uper",
  );
  assert.equal(countBatchOccupiedSeats(batchUper, allEnrollments), 0, "Paused enrollment must not occupy seat");

  const resSen = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "ICSE",
    subjectName: "Mathematics",
    teacherId: "tch-ksen",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  assert.deepEqual(
    resSen.matchingBatches.map((b) => b.id),
    ["btc-sen-ix"],
    "Scenario 7: Switching faculty to Prof. K. Sen refreshes batches to Prof. K. Sen batches only",
  );
}

{
  const resPhysics = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "ICSE",
    subjectName: "Physics",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  assert.deepEqual(
    resPhysics.matchingBatches.map((b) => b.id),
    ["btc-sci"],
    "Scenario 2: Physics must show only eligible Physics batches",
  );

  const resChem = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "ICSE",
    subjectName: "Chemistry",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  assert.deepEqual(
    resChem.matchingBatches.map((b) => b.id).sort(),
    ["btc-chem-ix", "btc-sci"].sort(),
    "Scenario 3: Chemistry must show all eligible Chemistry batches",
  );
}

{
  const resClass12 = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class XII",
    board: "ICSE",
    subjectName: "Mathematics",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  assert.deepEqual(
    resClass12.matchingBatches.map((b) => b.id),
    ["btc-hs"],
    "Scenario 4: Class XII must exclude Class IX batches",
  );
  assert.equal(isBatchMatchingClass(batchUper, "Class XII"), false);
  assert.equal(isBatchMatchingClass(batchUper, "IX"), true);
  assert.equal(isBatchMatchingSubject({ ...batchUper, subject: "" }, "Mathematics"), false);
}

{
  const resCbse = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "CBSE",
    subjectName: "Mathematics",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
  });
  assert.ok(resCbse.matchingBatches.some((b) => b.id === "btc-cbse-only"), "Scenario 5: CBSE batch included under CBSE");
  const icseOnlyClasses = [
    { id: "cls-8", name: "Class VIII", supportedBoards: ["ICSE"], isActive: true },
  ];
  const resUnsupportedBoard = getEligibleBatchesForEnrollment({
    batches: [
      { ...batchUper, id: "btc-viii", name: "Batch VIII", classGrade: "Class VIII" },
    ],
    enrollments: allEnrollments,
    classGrade: "Class VIII",
    board: "CBSE",
    subjectName: "Mathematics",
    academicClasses: icseOnlyClasses,
    faculty: allFaculty,
  });
  assert.equal(resUnsupportedBoard.matchingBatches.length, 0);
  assert.equal(resUnsupportedBoard.boardMismatch, true);
  assert.equal(isBatchMatchingBoard(batchCbseOnly, "ICSE", DEFAULT_CLASSES, "Class IX"), false);
  assert.equal(isBatchMatchingBoard(batchCbseOnly, "CBSE", DEFAULT_CLASSES, "Class IX"), true);
}

{
  const mathTeachers = getEligibleFacultyForSubject(allFaculty, "Mathematics");
  assert.equal(mathTeachers.some((t) => t.id === "tch-alvi"), false, "Non-math teacher excluded from Mathematics");
  assert.equal(isTeacherValidForBatchAndSubject(batchUper, secondMathTeacher, "Mathematics"), false, "Wrong teacher for batch rejected without silent substitution");
  assert.equal(isTeacherValidForBatchAndSubject(batchUper, SAMPLE_TEACHERS[0], "Mathematics"), true);
  assert.equal(
    isTeacherValidForBatchAndSubject(batchUper, { ...SAMPLE_TEACHERS[0], status: "inactive" }, "Mathematics"),
    false,
  );
}

{
  const editSameStudentFull = getEligibleBatchesForEnrollment({
    batches: allBatches,
    enrollments: allEnrollments,
    classGrade: "Class IX",
    board: "ICSE",
    subjectName: "Mathematics",
    teacherId: "tch-azhar",
    academicClasses: DEFAULT_CLASSES,
    faculty: allFaculty,
    excludeEnrollmentIds: new Set(["enr-full-holder"]),
  });
  assert.ok(
    editSameStudentFull.matchingBatches.some((b) => b.id === "btc-full-ix"),
    "Scenario 9: Existing student keeps their seat eligible in Edit Profile",
  );
}

{
  clearAllDemoStorage();
  setDemoStorage(DEMO_STORAGE_KEYS.BATCHES, [batchUper, ...SAMPLE_BATCHES]);
  setDemoStorage(DEMO_STORAGE_KEYS.STUDENTS, [
    {
      id: "std-301",
      name: "Ayan Filtered",
      classGrade: "Class IX",
      board: "ICSE",
      guardianName: "Tariq Filtered",
      guardianPhone: "9876500111",
      joiningDate: "2026-10-12",
      studentStatus: "active",
      accountLinkStatus: "unlinked",
    },
    ...SAMPLE_STUDENTS,
  ]);
  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [
    ...SAMPLE_ENROLLMENTS,
    {
      id: "enr-301-math",
      studentId: "std-301",
      studentName: "Ayan Filtered",
      classGrade: "Class IX",
      subjectId: "sub-math",
      subjectName: "Mathematics",
      teacherId: "tch-azhar",
      teacherName: "Azhar Sir",
      batchId: "btc-uper-test",
      batchName: "batch uper",
      enrollmentDate: "2026-10-12",
      monthlyFeeAmount: 1500,
      status: "active",
    },
  ]);

  const saved = getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, []);
  const savedAyan = saved.find((e) => e.id === "enr-301-math");
  assert.equal(savedAyan?.batchId, "btc-uper-test", "Scenario 10: Exact batchId persisted");

  const ayanAdapter = createDemoWorkspaceAdapter(() => ({
    role: "student",
    userId: "std-301",
    name: "Ayan Filtered",
    profileId: "std-301",
    allowedStudentIds: ["std-301"],
  }));
  const ayanAssign = await ayanAdapter.readAssignments();
  assert.equal(ayanAssign.ok, true);
  assert.deepEqual(
    ayanAssign.data.batches.map((b) => b.id),
    ["btc-uper-test"],
    "Scenario 11: Student portal resolves exact enrolled batchId",
  );

  const azharAdapter = createDemoWorkspaceAdapter(() => ({
    role: "teacher",
    userId: "tch-azhar",
    name: "Azhar Sir",
    profileId: "tch-azhar",
  }));
  const azharAssign = await azharAdapter.readAssignments({ batchId: "btc-uper-test" });
  assert.equal(azharAssign.ok, true);
  assert.deepEqual(
    azharAssign.data.students.map((s) => s.id),
    ["std-301"],
    "Scenario 11: Teacher batch filter isolates Ayan Filtered in batch uper",
  );

  const parentAdapter = createDemoWorkspaceAdapter(() => ({
    role: "parent",
    userId: "par-301",
    name: "Tariq Filtered",
    profileId: "par-301",
    allowedStudentIds: ["std-301"],
  }));
  const parentAssign = await parentAdapter.readAssignments({ studentId: "std-301" });
  assert.equal(parentAssign.ok, true);
  assert.deepEqual(
    parentAssign.data.batches.map((b) => b.id),
    ["btc-uper-test"],
    "Scenario 11: Parent portal resolves exact ward batchId",
  );
  clearAllDemoStorage();
}

{
  const serverBatches = [
    {
      id: "sb-1",
      name: "IX ICSE Math A",
      class_id: "cls-9",
      board_id: "brd-icse",
      subject_id: "sub-math",
      teacher_id: "tch-1",
      capacity: 25,
      status: "active",
    },
    {
      id: "sb-full",
      name: "IX ICSE Math Full",
      class_id: "cls-9",
      board_id: "brd-icse",
      subject_id: "sub-math",
      teacher_id: "tch-1",
      capacity: 1,
      status: "active",
    },
    {
      id: "sb-cbse",
      name: "IX CBSE Math",
      class_id: "cls-9",
      board_id: "brd-cbse",
      subject_id: "sub-math",
      teacher_id: "tch-1",
      capacity: 25,
      status: "active",
    },
    {
      id: "sb-phys",
      name: "IX ICSE Physics",
      class_id: "cls-9",
      board_id: "brd-icse",
      subject_id: "sub-phys",
      teacher_id: "tch-2",
      capacity: 25,
      status: "active",
    },
    {
      id: "sb-inactive-teacher",
      name: "IX ICSE Inactive Teacher",
      class_id: "cls-9",
      board_id: "brd-icse",
      subject_id: "sub-math",
      teacher_id: "tch-inactive",
      capacity: 25,
      status: "active",
    },
  ];
  const serverRes = getEligibleServerBatches({
    batches: serverBatches,
    enrollments: [{ batch_id: "sb-full", status: "active" }],
    classId: "cls-9",
    boardId: "brd-icse",
    subjectId: "sub-math",
    activeTeacherIds: new Set(["tch-1", "tch-2"]),
  });
  assert.deepEqual(
    serverRes.eligibleBatches.map((b) => b.id),
    ["sb-1"],
    "Scenario 12: Server batch eligibility filters by class, board, subject, active teacher, and non-full capacity",
  );
  assert.equal(serverRes.fullCount, 1);

  const serverAdapter = createServerWorkspaceAdapter(
    () => ({ role: "academy-admin", userId: "a1", name: "Admin" }),
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
    },
  );
  const unauthRead = await serverAdapter.readSetup();
  assert.equal(unauthRead.ok, false, "Scenario 12: Server adapter never falls back to demo fixtures on failure");
}

console.log("PASS: verify-batch-dropdown-filter (all 12 batch filtering scenarios and hygiene checks passed)");
