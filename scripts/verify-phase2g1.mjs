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
import { getStudentTimetableSlots } from "../src/lib/timetableUtils.ts";
import {
  countBatchOccupiedSeats,
  formatBatchWeeklyScheduleSummary,
  hasBatchCapacityForEnrollments,
  parseBatchScheduleSummary,
  previewBatchTimetableSessions,
  reassignDemoBatchTeacher,
} from "../src/lib/batchScheduleUtils.ts";
import { SAMPLE_BATCHES, SAMPLE_TIMETABLE } from "../src/data/dashboardModulesData.ts";
import { SAMPLE_ENROLLMENTS, SAMPLE_STUDENTS, SAMPLE_TEACHERS } from "../src/data/enrollmentFeeData.ts";

const root = process.cwd();
const helperSrc = fs.readFileSync(path.join(root, "src/lib/batchScheduleUtils.ts"), "utf8");
assert.equal(/[\u2013\u2014]/.test(helperSrc), false, "batchScheduleUtils.ts must not contain literal en/em dashes");
assert.equal(/(^|\s)\/\/|\/\*/m.test(helperSrc.replace(/https?:\/\//g, "")), false, "batchScheduleUtils.ts must not contain code comments");

{
  clearAllDemoStorage();
  const uperBatch = {
    id: "btc-uper-2026",
    name: "batch uper",
    subject: "Mathematics",
    classGrade: "Class X",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    capacity: 25,
    enrolledCount: 0,
    schedule: "Mon, Wed, Fri (06:15 PM - 07:30 PM)",
    monthlyFee: 1500,
    status: "active",
  };
  const allBatches = [uperBatch, ...SAMPLE_BATCHES];
  setDemoStorage(DEMO_STORAGE_KEYS.BATCHES, allBatches);
  setDemoStorage(DEMO_STORAGE_KEYS.STUDENTS, [
    {
      id: "std-199",
      name: "ayan",
      classGrade: "Class X",
      board: "ICSE",
      guardianName: "Tariq Ayan",
      guardianPhone: "9876543210",
      joiningDate: "2026-10-12",
      studentStatus: "active",
      accountLinkStatus: "unlinked",
    },
    ...SAMPLE_STUDENTS,
  ]);

  const activeAyan = {
    id: "enr-199-uper",
    studentId: "std-199",
    studentName: "ayan",
    classGrade: "Class X",
    subjectId: "sub-math",
    subjectName: "Mathematics",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    batchId: "btc-uper-2026",
    batchName: "batch uper",
    enrollmentDate: "2026-10-12",
    monthlyFeeAmount: 1500,
    status: "active",
  };
  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [...SAMPLE_ENROLLMENTS, activeAyan]);

  assert.equal(countBatchOccupiedSeats(uperBatch, getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [])), 1);

  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [
    ...SAMPLE_ENROLLMENTS,
    { ...activeAyan, status: "paused" },
  ]);
  assert.equal(countBatchOccupiedSeats(uperBatch, getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [])), 0);

  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [
    ...SAMPLE_ENROLLMENTS,
    { ...activeAyan, status: "completed" },
  ]);
  assert.equal(countBatchOccupiedSeats(uperBatch, getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [])), 0);

  const fullBatch = { ...uperBatch, id: "btc-cap1", name: "Cap One", capacity: 1 };
  const capOneEnrollments = [{ ...activeAyan, batchId: "btc-cap1", batchName: "Cap One", status: "active" }];
  assert.equal(hasBatchCapacityForEnrollments(fullBatch, capOneEnrollments, 1).allowed, false);
  assert.equal(
    hasBatchCapacityForEnrollments(fullBatch, capOneEnrollments, 1, new Set([activeAyan.id])).allowed,
    true,
  );

  setDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, [...SAMPLE_ENROLLMENTS, activeAyan]);

  assert.equal(
    formatBatchWeeklyScheduleSummary(["Friday", "Monday", "Wednesday"], "18:15", "19:30"),
    "Mon, Wed, Fri (06:15 PM - 07:30 PM)"
  );
  assert.deepEqual(
    parseBatchScheduleSummary("Monday, Wednesday, Friday 04:30 PM \u2013 06:00 PM"),
    { days: ["Monday", "Wednesday", "Friday"], startTime: "16:30", endTime: "18:00" }
  );

  const conflictPreview = previewBatchTimetableSessions({
    batch: uperBatch,
    days: ["Monday", "Wednesday", "Friday"],
    startTime: "16:30",
    endTime: "18:00",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    existingSlots: SAMPLE_TIMETABLE,
  });
  assert.equal(conflictPreview.valid, false);
  assert.equal(conflictPreview.items.every((i) => i.status === "conflict"), true);

  const badRangePreview = previewBatchTimetableSessions({
    batch: uperBatch,
    days: ["Tuesday"],
    startTime: "18:00",
    endTime: "17:00",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    existingSlots: SAMPLE_TIMETABLE,
  });
  assert.equal(badRangePreview.valid, false);

  const readyPreview = previewBatchTimetableSessions({
    batch: uperBatch,
    days: ["Monday", "Wednesday", "Friday"],
    startTime: "18:15",
    endTime: "19:30",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    existingSlots: SAMPLE_TIMETABLE,
  });
  assert.equal(readyPreview.valid, true);
  assert.equal(readyPreview.items.length, 3);
  assert.equal(readyPreview.items.every((i) => i.status === "ready"), true);

  const adminDemo = createDemoWorkspaceAdapter(() => ({ userId: "a1", role: "academy-admin", profileId: "adm", name: "Admin" }));
  const createdIds = new Set();
  for (const item of readyPreview.items) {
    const res = await adminDemo.saveDemoTimetableSlot({
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: item.endTime,
      teacherId: "tch-azhar",
      subject: "Mathematics",
      batchId: uperBatch.id,
      batch: uperBatch.name,
      scheduleType: "recurring",
      status: "active",
    });
    assert.equal(res.ok, true);
    assert.equal(res.data.batchId, uperBatch.id);
    createdIds.add(res.data.id);
  }
  assert.equal(createdIds.size, 3, "Every generated slot must receive a distinct ID");

  const storedSlots = getDemoStorage(DEMO_STORAGE_KEYS.TIMETABLE, []);
  const dupPreview = previewBatchTimetableSessions({
    batch: uperBatch,
    days: ["Monday", "Wednesday", "Friday"],
    startTime: "18:15",
    endTime: "19:30",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    existingSlots: storedSlots,
  });
  assert.equal(dupPreview.valid, false);
  assert.equal(dupPreview.items.every((i) => i.status === "duplicate"), true);

  const ayanSlots = getStudentTimetableSlots("std-199", getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, []), storedSlots, allBatches);
  assert.equal(ayanSlots.length, 3);
  assert.equal(ayanSlots.every((s) => s.batchId === uperBatch.id), true);

  const tahaSlots = getStudentTimetableSlots("std-101", getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, []), storedSlots, allBatches);
  assert.equal(tahaSlots.some((s) => s.batchId === uperBatch.id), false, "Other batch students must not receive batch uper slots");

  const teacherDemo = createDemoWorkspaceAdapter(() => ({ userId: "t1", role: "teacher", profileId: "tch-azhar", name: "Azhar Sir" }));
  const teacherAcad = await teacherDemo.readAcademic();
  assert.equal(teacherAcad.ok, true);
  assert.equal(teacherAcad.data.events.filter((e) => e.batchId === uperBatch.id).length, 3);

  const cancelledUperSlot = {
    id: "slot-uper-cancelled-1",
    dayOfWeek: "Tuesday",
    startTime: "16:00",
    endTime: "17:00",
    time: "04:00 PM - 05:00 PM",
    teacherId: "tch-azhar",
    teacherName: "Azhar Sir",
    subject: "Mathematics",
    batch: uperBatch.name,
    batchId: uperBatch.id,
    classGrade: "Class X",
    scheduleType: "recurring",
    status: "cancelled",
    cancelReason: "Holiday",
  };
  const alviConflictSlot = {
    id: "slot-alvi-conflict-1",
    dayOfWeek: "Monday",
    startTime: "18:30",
    endTime: "19:15",
    time: "06:30 PM - 07:15 PM",
    teacherId: "tch-alvi",
    teacherName: "Dr. Tariq Alvi",
    subject: "Physics",
    batch: "Batch Science (Class IX-X)",
    batchId: "btc-science",
    classGrade: "Class X",
    scheduleType: "recurring",
    status: "active",
  };
  const conflictReassign = reassignDemoBatchTeacher({
    batchId: uperBatch.id,
    targetTeacherId: "tch-alvi",
    batches: allBatches,
    faculty: SAMPLE_TEACHERS,
    timetableSlots: [...storedSlots, cancelledUperSlot, alviConflictSlot],
  });
  assert.equal(conflictReassign.ok, false, "Conflicting timetable slot on target teacher must abort reassignment");

  const validReassign = reassignDemoBatchTeacher({
    batchId: uperBatch.id,
    targetTeacherId: "tch-roy",
    batches: allBatches,
    faculty: SAMPLE_TEACHERS,
    timetableSlots: [...storedSlots, cancelledUperSlot],
  });
  assert.equal(validReassign.ok, true);
  if (validReassign.ok) {
    assert.equal(validReassign.transferredCount, 3);
    assert.equal(validReassign.batches.find((b) => b.id === uperBatch.id)?.teacherId, "tch-roy");
    const cancelledAfter = validReassign.timetableSlots.find((s) => s.id === cancelledUperSlot.id);
    assert.equal(cancelledAfter?.teacherId, "tch-azhar", "Cancelled slot ownership must remain unchanged");
    const alphaSlotsAfter = validReassign.timetableSlots.filter((s) => s.batchId === "btc-alpha");
    assert.equal(alphaSlotsAfter.every((s) => s.teacherId === "tch-azhar"), true, "Unrelated batches must remain unchanged");
    setDemoStorage(DEMO_STORAGE_KEYS.BATCHES, validReassign.batches);
    setDemoStorage(DEMO_STORAGE_KEYS.FACULTY, validReassign.faculty);
    setDemoStorage(DEMO_STORAGE_KEYS.TIMETABLE, validReassign.timetableSlots);

    const royDemo = createDemoWorkspaceAdapter(() => ({ userId: "t2", role: "teacher", profileId: "tch-roy", name: "Prof. N. Roy" }));
    const royAcad = await royDemo.readAcademic();
    assert.equal(royAcad.ok, true);
    assert.equal(royAcad.data.events.filter((e) => e.batchId === uperBatch.id && e.status !== "cancelled").length, 3);
    const azharAfterAcad = await teacherDemo.readAcademic();
    assert.equal(azharAfterAcad.ok, true);
    assert.equal(azharAfterAcad.data.events.filter((e) => e.batchId === uperBatch.id && e.status !== "cancelled").length, 0);
    assert.equal(azharAfterAcad.data.events.filter((e) => e.batchId === uperBatch.id && e.status === "cancelled").length, 1);
    assert.equal(azharAfterAcad.data.events.some((e) => e.batchId === "btc-alpha"), true);
    const ayanAfterSlots = getStudentTimetableSlots("std-199", getDemoStorage(DEMO_STORAGE_KEYS.ENROLLMENTS, []), validReassign.timetableSlots, validReassign.batches);
    assert.equal(ayanAfterSlots.length, 3);
    assert.equal(ayanAfterSlots.every((s) => s.teacherId === "tch-roy"), true);
  }

  clearAllDemoStorage();
}

console.log("PASS: Phase 2G.1 batch capacity, capacity limits, schedule preview, conflict/duplicate prevention, and cross-portal timetable integration verified");
