import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { clearAllDemoStorage, DEMO_STORAGE_KEYS, setDemoStorage, getDemoStorage } from "../src/lib/demoStorage.ts";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { getStudentTimetableSlots } from "../src/lib/timetableUtils.ts";
import { SAMPLE_BATCHES } from "../src/data/dashboardModulesData.ts";
import { SAMPLE_ENROLLMENTS, SAMPLE_STUDENTS, SAMPLE_TEACHERS } from "../src/data/enrollmentFeeData.ts";

const root = process.cwd();

const dirSrc = fs.readFileSync(path.join(root, "src/components/dashboard/DemoDirectoryModule.tsx"), "utf8");
assert.equal(dirSrc.includes("teacher.batches[0]"), false, "DirectoryModule must never fall back to teacher.batches[0]");
assert.equal(dirSrc.includes('"General Batch"'), false, "DirectoryModule must never fall back to General Batch");
assert.equal(dirSrc.includes('"Standard Batch"'), false, "DirectoryModule must never fall back to Standard Batch");
assert.equal(dirSrc.includes("batchId: selectedBatch?.id ?? sub.batchId ?? existingEnr?.batchId"), true, "handleSaveEdit must preserve exact batchId");
assert.equal(dirSrc.includes("existingEnr\n            ? existingEnr.status") || dirSrc.includes("existingEnr\r\n            ? existingEnr.status"), true, "handleSaveEdit must preserve existing enrollment status");
assert.equal(dirSrc.includes('Duplicate enrollment detected for'), true, "DirectoryModule must reject duplicate enrollments");

const setupSrc = fs.readFileSync(path.join(root, "src/components/dashboard/DemoAcademicSetupModule.tsx"), "utf8");
assert.equal(setupSrc.includes("hasBatch"), true, "handleCreateBatch must append batch name to teacher.batches even if teacher already has the subject");

const ttSrc = fs.readFileSync(path.join(root, "src/components/dashboard/TimetableModule.tsx"), "utf8");
assert.equal(ttSrc.includes('<option key={b.id} value={b.id}>{b.name}</option>'), true, "TimetableModule batch filter must use stable batch.id");
assert.equal(ttSrc.includes("No timetable sessions have been scheduled for"), true, "TimetableModule must explain unscheduled batches clearly");

const ddcSrc = fs.readFileSync(path.join(root, "src/components/dashboard/DemoDashboardContent.tsx"), "utf8");
assert.equal(ddcSrc.includes("DEMO_STORAGE_KEYS.BATCHES"), true, "DemoDashboardContent must read live batches from demoStorage");
assert.equal(ddcSrc.includes("enr.batchId !== teacherBatchFilter"), true, "DemoDashboardContent teacher filter must match batchId");

{
  clearAllDemoStorage();
  const newBatch = {
    id: "btc-999111",
    name: "batch uper",
    subject: "Mathematics",
    classGrade: "Class X",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    capacity: 25,
    enrolledCount: 0,
    schedule: "Mon, Wed (05:00 PM - 06:00 PM)",
    monthlyFee: 1500,
    status: "active",
  };
  setDemoStorage(DEMO_STORAGE_KEYS.BATCHES, [newBatch, ...SAMPLE_BATCHES]);

  const ayanStudent = {
    id: "std-199",
    name: "ayan",
    classGrade: "Class X",
    board: "ICSE",
    guardianName: "Guardian Ayan",
    guardianPhone: "9876543210",
    joiningDate: "2026-10-12",
    studentStatus: "active",
    accountLinkStatus: "unlinked",
  };
  setDemoStorage(DEMO_STORAGE_KEYS.STUDENTS, [ayanStudent, ...SAMPLE_STUDENTS]);

  const ayanEnrollment = {
    id: "enr-199-math-1",
    studentId: "std-199",
    studentName: "ayan",
    classGrade: "Class X",
    subjectId: "sub-math",
    subjectName: "Mathematics",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    batchId: "btc-999111",
    batchName: "batch uper",
    enrollmentDate: "2026-10-12",
    monthlyFeeAmount: 1500,
    status: "active",
  };
  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [...SAMPLE_ENROLLMENTS, ayanEnrollment]);

  const savedEnrollments = getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, []);
  const savedAyan = savedEnrollments.find((e) => e.studentId === "std-199");
  assert.equal(savedAyan.batchId, "btc-999111");
  assert.equal(savedAyan.batchName, "batch uper");
  const savedTaha = savedEnrollments.find((e) => e.studentId === "std-101" && e.subjectName === "Mathematics");
  assert.equal(savedTaha.batchName, "Batch Alpha (Class IX-X)");

  const azhar = createDemoWorkspaceAdapter(() => ({ userId: "u-t1", role: "teacher", profileId: "tch-azhar", name: "Azhar Sir" }));
  const alvi = createDemoWorkspaceAdapter(() => ({ userId: "u-t2", role: "teacher", profileId: "tch-alvi", name: "Dr. Tariq Alvi" }));
  const ayanAdapter = createDemoWorkspaceAdapter(() => ({ userId: "u-s1", role: "student", profileId: "std-199", allowedStudentIds: ["std-199"], name: "ayan" }));
  const ayanParent = createDemoWorkspaceAdapter(() => ({ userId: "u-p1", role: "parent", profileId: "par-199", allowedStudentIds: ["std-199"], name: "Guardian Ayan" }));
  const tahaAdapter = createDemoWorkspaceAdapter(() => ({ userId: "u-s2", role: "student", profileId: "std-101", allowedStudentIds: ["std-101"], name: "Taha Rahman" }));

  const azharAssign = await azhar.readAssignments();
  assert.equal(azharAssign.ok, true);
  assert.ok(azharAssign.data.batches.some((b) => b.id === "btc-999111" && b.name === "batch uper"));
  const azharUper = await azhar.readAssignments({ batchId: "btc-999111" });
  assert.equal(azharUper.ok, true);
  assert.deepEqual(azharUper.data.students.map((s) => s.id), ["std-199"]);

  assert.equal((await alvi.readAssignments({ batchId: "btc-999111" })).reason, "forbidden");
  const alviAll = await alvi.readAssignments();
  assert.equal(alviAll.ok, true);
  assert.equal(alviAll.data.students.some((s) => s.id === "std-199"), false);

  const ayanAssign = await ayanAdapter.readAssignments();
  assert.equal(ayanAssign.ok, true);
  assert.equal(ayanAssign.data.batches[0].id, "btc-999111");
  assert.equal(ayanAssign.data.batches[0].name, "batch uper");

  const parentAssign = await ayanParent.readAssignments({ studentId: "std-199" });
  assert.equal(parentAssign.ok, true);
  assert.equal(parentAssign.data.batches[0].id, "btc-999111");
  assert.equal(parentAssign.data.batches[0].name, "batch uper");
  assert.equal((await ayanParent.readAssignments({ studentId: "std-101" })).reason, "forbidden");

  const tahaAssign = await tahaAdapter.readAssignments();
  assert.equal(tahaAssign.ok, true);
  assert.equal(tahaAssign.data.batches.some((b) => b.id === "btc-999111"), false);

  const allSlots = getDemoStorage(DEMO_STORAGE_KEYS.TIMETABLE, []);
  assert.equal(allSlots.some((s) => s.batchId === "btc-999111" || s.batch === "batch uper"), false, "No automatic timetable sessions may be fabricated for a new batch");
  const ayanSlots = getStudentTimetableSlots("std-199", savedEnrollments, allSlots, [newBatch, ...SAMPLE_BATCHES]);
  assert.equal(ayanSlots.length, 0, "Student enrolled only in unscheduled batch uper must not see Batch Alpha timetable slots");

  const pausedEnrollment = { ...ayanEnrollment, status: "paused" };
  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [...SAMPLE_ENROLLMENTS, pausedEnrollment]);
  const ayanPaused = await ayanAdapter.readAssignments();
  assert.equal(ayanPaused.ok, true);
  assert.equal(ayanPaused.data.batches[0].enrollmentStatus, "paused");

  setDemoStorage(DEMO_STORAGE_KEYS.FACULTY, SAMPLE_TEACHERS);
  clearAllDemoStorage();
}

console.log("PASS: Phase batch/enrollment/timetable integrity, exact batchId persistence, isolation, and unscheduled empty-state checks verified");
