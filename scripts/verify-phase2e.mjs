import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function checkHygiene(rel, forbiddenPatterns) {
  const src = read(rel);
  for (const pat of forbiddenPatterns) {
    assert.equal(pat.test(src), false, `${rel} matched forbidden pattern: ${pat}`);
  }
  assert.equal(/[\u2013\u2014]/.test(src), false, `${rel} contains en/em dash`);
  assert.equal(/^\s*\/\//m.test(src), false, `${rel} contains // comment line`);
  assert.equal(/\/\*/.test(src), false, `${rel} contains /* comment`);
}

checkHygiene("src/components/dashboard/TimetableModule.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /auditService/,
  /\bfetch\s*\(/,
  /ServerAcademic/,
  /tch-azhar/,
  /std-101/,
]);

checkHygiene("src/components/dashboard/ServerWorkspaceContent.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /view="timetable"/,
]);

assert.equal(
  fs.existsSync(path.join(root, "src/components/dashboard/ServerAcademic.tsx")),
  true,
  "ServerAcademic.tsx must remain intact on disk"
);

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
    key(i) {
      return Array.from(map.keys())[i] ?? null;
    },
    get length() {
      return map.size;
    },
  };
}

const origWindow = globalThis.window;
const origLocalStorage = globalThis.localStorage;
const origSessionStorage = globalThis.sessionStorage;
const origFetch = globalThis.fetch;

const memLocal = createMemoryStorage();
const memSession = createMemoryStorage();
globalThis.localStorage = memLocal;
globalThis.sessionStorage = memSession;
globalThis.window = {
  localStorage: memLocal,
  sessionStorage: memSession,
  dispatchEvent() {
    return true;
  },
  addEventListener() {},
  removeEventListener() {},
  location: { origin: "http://localhost:3000" },
};

try {
  const { createDemoWorkspaceAdapter } = await import("../src/lib/workspace/demoAdapter.ts");
  const { createServerWorkspaceAdapter } = await import("../src/lib/workspace/serverAdapter.ts");
  const { getStudentTimetableSlots } = await import("../src/lib/timetableUtils.ts");

  const adminDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-admin",
    role: "academy-admin",
    profileId: null,
    name: "Academy Admin",
  }));
  const azharDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-azhar",
    role: "teacher",
    profileId: "tch-azhar",
    name: "Azhar Sir",
  }));
  const royDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-roy",
    role: "teacher",
    profileId: "tch-roy",
    name: "Prof. N. Roy",
  }));
  const studentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-101",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));
  const student102Demo = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-102",
    role: "student",
    profileId: "std-102",
    allowedStudentIds: ["std-102"],
    name: "Ananya Verma",
  }));
  const student104Demo = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-104",
    role: "student",
    profileId: "std-104",
    allowedStudentIds: ["std-104"],
    name: "Fatima Sheikh",
  }));
  const parentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-par-101",
    role: "parent",
    profileId: null,
    allowedStudentIds: ["std-101"],
    name: "Parent of Taha",
  }));
  const unrelatedParentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-par-104",
    role: "parent",
    profileId: null,
    allowedStudentIds: ["std-104"],
    name: "Parent of Fatima",
  }));
  const unlinkedStudentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-none",
    role: "student",
    profileId: null,
    allowedStudentIds: [],
    name: "Unlinked Student",
  }));

  const snap = adminDemo.readDemoSnapshot?.();
  assert.equal(snap?.ok, true);
  assert.ok((snap?.data.timetable.length ?? 0) > 0);
  assert.ok((snap?.data.subjects?.length ?? 0) > 0);

  const teacherAcad = await azharDemo.readAcademic();
  assert.equal(teacherAcad.ok, true);
  assert.ok(teacherAcad.data.events.length > 0);
  assert.equal(
    teacherAcad.data.batches.every((b) => b.teacherId === "tch-azhar"),
    true
  );
  const teacherBatchIds = new Set(teacherAcad.data.batches.map((b) => b.id));
  assert.equal(
    teacherAcad.data.events.every((e) => teacherBatchIds.has(e.batchId)),
    true
  );

  assert.equal((await azharDemo.readAcademic({ batchId: "btc-comm" })).reason, "forbidden");
  assert.equal((await studentDemo.readAcademic({ studentId: "std-102" })).reason, "forbidden");
  assert.equal((await parentDemo.readAcademic({ studentId: "std-102" })).reason, "forbidden");
  assert.equal((await unlinkedStudentDemo.readAcademic()).reason, "incomplete_setup");

  const studentAcad = await studentDemo.readAcademic();
  assert.equal(studentAcad.ok, true);
  assert.equal(studentAcad.data.events.length, 7);
  assert.equal(
    studentAcad.data.batches.every((b) => b.id === "btc-alpha" || b.id === "btc-sci"),
    true,
    "Student readAcademic batches must be scoped to enrolled batches only"
  );
  assert.equal((await studentDemo.readAcademic({ batchId: "btc-comm" })).reason, "forbidden");
  const parentAcad = await parentDemo.readAcademic({ studentId: "std-101" });
  assert.equal(parentAcad.ok, true);
  assert.deepEqual(
    parentAcad.data.events.map((e) => e.id).sort(),
    studentAcad.data.events.map((e) => e.id).sort()
  );
  assert.equal((await unrelatedParentDemo.readAcademic({ studentId: "std-101" })).reason, "forbidden");

  const upperCaseStudentSlots = getStudentTimetableSlots(
    "STD-101",
    snap.data.enrollments,
    snap.data.timetable,
    snap.data.batches
  );
  assert.equal(upperCaseStudentSlots.length, 7, "Student ID matching must tolerate casing");

  const renamedBatchSlots = getStudentTimetableSlots(
    "std-101",
    snap.data.enrollments.map((e) =>
      e.id === "enr-101-math" ? { ...e, batchId: "btc-alpha", batchName: "Renamed Alpha" } : e
    ),
    snap.data.timetable,
    snap.data.batches
  );
  assert.equal(renamedBatchSlots.length, 7, "Enrollment matching must resolve batchId even if batchName changed");

  const otherBatchLeakCheck = getStudentTimetableSlots(
    "std-101",
    snap.data.enrollments,
    [
      {
        id: "tt-other-batch-same-grade",
        dayOfWeek: "Thursday",
        startTime: "10:00",
        endTime: "11:00",
        time: "10:00 AM - 11:00 AM",
        subject: "Mathematics",
        batchId: "btc-omega",
        batch: "Batch Omega (Class X)",
        classGrade: "Class X",
        teacherId: "tch-other",
        teacherName: "Other Teacher",
        status: "active",
      },
    ],
    snap.data.batches
  );
  assert.equal(otherBatchLeakCheck.length, 0, "Class from another batch of the same grade must not leak");

  assert.equal(
    (
      await studentDemo.createTimetableEvent({
        batchId: "btc-alpha",
        title: "Unauthorized",
        startsAt: "2026-12-20T14:00:00+05:30",
        endsAt: "2026-12-20T15:00:00+05:30",
      })
    ).reason,
    "forbidden"
  );
  assert.equal(
    (
      await azharDemo.createTimetableEvent({
        batchId: "btc-comm",
        title: "Cross Teacher Batch",
        startsAt: "2026-12-18T11:00:00+05:30",
        endsAt: "2026-12-18T12:00:00+05:30",
      })
    ).reason,
    "forbidden"
  );
  assert.equal(
    (
      await azharDemo.createTimetableEvent({
        batchId: "btc-alpha",
        title: "Friday Overlap",
        startsAt: "2026-12-18T17:00:00+05:30",
        endsAt: "2026-12-18T18:30:00+05:30",
      })
    ).reason,
    "conflict"
  );
  assert.equal(
    (
      await azharDemo.createTimetableEvent({
        batchId: "btc-alpha",
        title: "Too Long Session",
        startsAt: "2026-12-20T09:00:00+05:30",
        endsAt: "2026-12-20T16:00:00+05:30",
      })
    ).reason,
    "invalid_request"
  );

  const createdDemo = await azharDemo.createTimetableEvent({
    batchId: "btc-alpha",
    title: "Special Morning Doubt Clinic",
    startsAt: "2026-12-18T10:00:00+05:30",
    endsAt: "2026-12-18T11:30:00+05:30",
  });
  assert.equal(createdDemo.ok, true);

  assert.equal(
    (await adminDemo.readAcademic()).data.events.some((e) => e.id === createdDemo.data.id),
    true,
    "Admin must see date-specific class created by teacher"
  );
  assert.equal(
    (await studentDemo.readAcademic()).data.events.some((e) => e.id === createdDemo.data.id),
    true,
    "Enrolled student std-101 must see date-specific class"
  );
  assert.equal(
    (await student102Demo.readAcademic()).data.events.some((e) => e.id === createdDemo.data.id),
    true,
    "Second enrolled student std-102 must see date-specific class"
  );
  assert.equal(
    (await parentDemo.readAcademic({ studentId: "std-101" })).data.events.some((e) => e.id === createdDemo.data.id),
    true,
    "Linked parent of std-101 must see date-specific class"
  );
  assert.equal(
    (await student104Demo.readAcademic()).data.events.some((e) => e.id === createdDemo.data.id),
    false,
    "Student std-104 from another batch must not see date-specific class"
  );
  assert.equal(
    (await unrelatedParentDemo.readAcademic({ studentId: "std-104" })).data.events.some((e) => e.id === createdDemo.data.id),
    false,
    "Unrelated parent of std-104 must not see date-specific class"
  );

  assert.equal(
    (await royDemo.cancelTimetableEvent({ id: createdDemo.data.id, version: "demo", reason: "Not my class" })).reason,
    "forbidden"
  );
  assert.equal(
    (await azharDemo.cancelTimetableEvent({ id: createdDemo.data.id, version: "demo", reason: "no" })).reason,
    "invalid_request"
  );
  assert.equal(
    (await azharDemo.cancelTimetableEvent({ id: createdDemo.data.id, version: "stale-v", reason: "Room shift" })).reason,
    "conflict"
  );
  const cancelledDemo = await azharDemo.cancelTimetableEvent({
    id: createdDemo.data.id,
    version: "demo",
    reason: "School exam clash",
  });
  assert.equal(cancelledDemo.ok, true);
  assert.equal(
    (await studentDemo.readAcademic()).data.events.some((e) => e.id === createdDemo.data.id),
    false,
    "Cancelled date-specific class must not appear as active for student"
  );
  assert.equal(
    (await parentDemo.readAcademic({ studentId: "std-101" })).data.events.some((e) => e.id === createdDemo.data.id),
    false,
    "Cancelled date-specific class must not appear as active for parent"
  );
  assert.equal(
    (await adminDemo.readAcademic()).data.events.find((e) => e.id === createdDemo.data.id)?.status,
    "cancelled",
    "Cancelled date-specific class must remain marked cancelled for admin"
  );
  assert.equal(
    (await azharDemo.cancelTimetableEvent({ id: createdDemo.data.id, version: "demo", reason: "Repeat cancel" })).reason,
    "conflict"
  );

  assert.equal(
    (
      await azharDemo.saveDemoTimetableSlot?.({
        dayOfWeek: "Monday",
        startTime: "10:00",
        endTime: "11:00",
        teacherId: "tch-roy",
        subject: "Accountancy",
        batch: "Batch Commerce (Class XI-XII)",
        scheduleType: "recurring",
        status: "active",
      })
    )?.reason,
    "forbidden"
  );
  const savedDemo = await azharDemo.saveDemoTimetableSlot?.({
    dayOfWeek: "Wednesday",
    startTime: "09:00",
    endTime: "10:30",
    teacherId: "tch-azhar",
    subject: "Mathematics",
    batch: "Batch Alpha (Class IX-X)",
    scheduleType: "recurring",
    status: "active",
  });
  assert.equal(savedDemo?.ok, true);

  assert.equal(
    (await adminDemo.readAcademic()).data.events.some((e) => e.id === savedDemo.data.id),
    true,
    "Admin must see recurring class created by teacher"
  );
  assert.equal(
    (await studentDemo.readAcademic()).data.events.some((e) => e.id === savedDemo.data.id),
    true,
    "Enrolled student std-101 must see recurring class"
  );
  assert.equal(
    (await student102Demo.readAcademic()).data.events.some((e) => e.id === savedDemo.data.id),
    true,
    "Enrolled student std-102 must see recurring class"
  );
  assert.equal(
    (await parentDemo.readAcademic({ studentId: "std-101" })).data.events.some((e) => e.id === savedDemo.data.id),
    true,
    "Linked parent of std-101 must see recurring class"
  );
  assert.equal(
    (await student104Demo.readAcademic()).data.events.some((e) => e.id === savedDemo.data.id),
    false,
    "Unenrolled student std-104 must not see recurring class"
  );
  assert.equal(
    (await unrelatedParentDemo.readAcademic({ studentId: "std-104" })).data.events.some((e) => e.id === savedDemo.data.id),
    false,
    "Unrelated parent of std-104 must not see recurring class"
  );

  assert.equal(
    (
      await azharDemo.saveDemoTimetableSlot?.({
        dayOfWeek: "Wednesday",
        startTime: "09:30",
        endTime: "11:00",
        teacherId: "tch-azhar",
        subject: "Mathematics",
        batch: "Batch Alpha (Class IX-X)",
        scheduleType: "recurring",
        status: "active",
      })
    )?.reason,
    "conflict"
  );

  const toggled = await azharDemo.toggleDemoTimetableSlotStatus?.({ id: savedDemo.data.id });
  assert.equal(toggled?.ok, true);
  assert.equal(toggled?.data.status, "cancelled");
  assert.equal(
    (await studentDemo.readAcademic()).data.events.some((e) => e.id === savedDemo.data.id),
    false,
    "Cancelled recurring class must be hidden from active student schedule"
  );
  assert.equal(
    (await parentDemo.readAcademic({ studentId: "std-101" })).data.events.some((e) => e.id === savedDemo.data.id),
    false,
    "Cancelled recurring class must be hidden from active parent schedule"
  );
  assert.equal(
    (await adminDemo.readAcademic()).data.events.find((e) => e.id === savedDemo.data.id)?.status,
    "cancelled",
    "Cancelled recurring class must stay marked cancelled for admin"
  );

  const updated = await azharDemo.saveDemoTimetableSlot?.({
    id: savedDemo.data.id,
    dayOfWeek: "Wednesday",
    startTime: "09:00",
    endTime: "10:00",
    teacherId: "tch-azhar",
    subject: "Mathematics",
    batch: "Batch Alpha (Class IX-X)",
    scheduleType: "recurring",
    status: "active",
  });
  assert.equal(updated?.ok, true);
  assert.equal(updated?.data.status, "active");

  assert.equal((await azharDemo.deleteDemoTimetableSlot?.({ id: savedDemo.data.id }))?.reason, "forbidden");
  const deleted = await adminDemo.deleteDemoTimetableSlot?.({ id: savedDemo.data.id });
  assert.equal(deleted?.ok, true);

  const logsAfter = await adminDemo.readAuditLogs({ entityType: "timetable" });
  assert.equal(logsAfter.ok, true);
  assert.ok(logsAfter.data.some((l) => l.action === "Create Timetable Routine"));
  assert.ok(logsAfter.data.some((l) => l.action === "Update Timetable Routine"));
  assert.ok(logsAfter.data.some((l) => l.action === "Cancel Timetable Session"));
  assert.ok(logsAfter.data.some((l) => l.action === "Delete Recurring Routine"));

  const b1 = "11111111-1111-4111-8111-111111111111";
  const e1 = "22222222-2222-4222-8222-222222222222";
  const s1 = "33333333-3333-4333-8333-333333333333";
  const s2 = "44444444-4444-4444-8444-444444444444";

  let fetchCalls = [];
  globalThis.fetch = async (url, init = {}) => {
    fetchCalls.push({ url: String(url), method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
    if (String(url).startsWith("/api/academic") && (!init.method || init.method === "GET")) {
      return new Response(
        JSON.stringify({
          ok: true,
          batches: [
            {
              id: b1,
              name: "Batch Alpha",
              className: "Class X",
              subjectName: "Mathematics",
              teacherId: "tch-1",
              teacherName: "Azhar Sir",
            },
          ],
          posts: [],
          submissions: [],
          events: [
            {
              id: e1,
              batchId: b1,
              title: "Algebra Workshop",
              startsAt: "2026-12-20T11:00:00+05:30",
              endsAt: "2026-12-20T12:30:00+05:30",
              status: "scheduled",
              version: "v1-server-ts",
            },
          ],
          assessments: [],
          marks: [],
          remarks: [],
          roster: [],
          dayMarks: [],
          selectedBatch: b1,
          date: "2026-12-15",
        }),
        { status: 200 }
      );
    }
    if (init.method === "POST") {
      return new Response(JSON.stringify({ ok: true, item: { id: e1 } }), { status: 201 });
    }
    if (init.method === "PATCH") {
      return new Response(JSON.stringify({ ok: true, item: { id: e1 } }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: false, reason: "not_found" }), { status: 404 });
  };

  const serverTeacher = createServerWorkspaceAdapter(() => ({
    userId: "u-t",
    role: "teacher",
    profileId: "tch-1",
    name: "Azhar Sir",
  }));
  const serverStudent = createServerWorkspaceAdapter(() => ({
    userId: "u-s",
    role: "student",
    profileId: s1,
    allowedStudentIds: [s1],
    name: "Student One",
  }));
  const serverParent = createServerWorkspaceAdapter(() => ({
    userId: "u-p",
    role: "parent",
    profileId: null,
    allowedStudentIds: [s1],
    name: "Parent One",
  }));

  assert.equal(serverTeacher.saveDemoTimetableSlot, undefined);
  assert.equal(serverTeacher.toggleDemoTimetableSlotStatus, undefined);
  assert.equal(serverTeacher.deleteDemoTimetableSlot, undefined);

  assert.equal((await serverParent.readAcademic({ studentId: s2 })).reason, "forbidden");
  assert.equal(
    (
      await serverStudent.createTimetableEvent({
        batchId: b1,
        title: "Nope",
        startsAt: "2026-12-20T11:00:00+05:30",
        endsAt: "2026-12-20T12:00:00+05:30",
      })
    ).reason,
    "forbidden"
  );
  assert.equal(
    (
      await serverTeacher.createTimetableEvent({
        batchId: "not-a-uuid",
        title: "Bad Batch",
        startsAt: "2026-12-20T11:00:00+05:30",
        endsAt: "2026-12-20T12:00:00+05:30",
      })
    ).reason,
    "invalid_request"
  );
  assert.equal(
    (
      await serverTeacher.createTimetableEvent({
        batchId: b1,
        title: "No Offset",
        startsAt: "2026-12-20T11:00:00",
        endsAt: "2026-12-20T12:00:00",
      })
    ).reason,
    "invalid_request"
  );
  assert.equal(
    (
      await serverTeacher.createTimetableEvent({
        batchId: b1,
        title: "Over Six Hours",
        startsAt: "2026-12-20T09:00:00+05:30",
        endsAt: "2026-12-20T16:00:00+05:30",
      })
    ).reason,
    "invalid_request"
  );
  assert.equal(
    (
      await serverTeacher.createTimetableEvent({
        batchId: b1,
        title: "Stale Past Event",
        startsAt: "2025-01-01T10:00:00+05:30",
        endsAt: "2025-01-01T11:00:00+05:30",
      })
    ).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverTeacher.cancelTimetableEvent({ id: "bad-id", version: "v1", reason: "Valid reason" })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverTeacher.cancelTimetableEvent({ id: e1, version: "", reason: "Valid reason" })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverTeacher.cancelTimetableEvent({ id: e1, version: "v1", reason: "no" })).reason,
    "invalid_request"
  );
  assert.equal(fetchCalls.length, 0);

  const serverRead = await serverTeacher.readAcademic();
  assert.equal(serverRead.ok, true);
  assert.equal(serverRead.data.events[0].version, "v1-server-ts");

  const futureStart = new Date(Date.now() + 2 * 86400000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const futureEnd = new Date(Date.now() + 2 * 86400000 + 3600000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const serverCreate = await serverTeacher.createTimetableEvent({
    batchId: b1,
    title: "Mocked Server Class",
    startsAt: futureStart,
    endsAt: futureEnd,
  });
  assert.equal(serverCreate.ok, true);
  assert.equal(serverCreate.data.id, e1);
  assert.equal(fetchCalls[1].method, "POST");
  assert.equal(fetchCalls[1].body.action, "timetable");
  assert.equal(fetchCalls[1].body.batchId, b1);

  const serverCancel = await serverTeacher.cancelTimetableEvent({
    id: e1,
    version: "v1-server-ts",
    reason: "Faculty unavailable",
  });
  assert.equal(serverCancel.ok, true);
  assert.equal(serverCancel.data.id, e1);
  assert.equal(fetchCalls[2].method, "PATCH");
  assert.equal(fetchCalls[2].body.action, "cancelTimetable");
  assert.equal(fetchCalls[2].body.version, "v1-server-ts");
  assert.equal(fetchCalls[2].body.reason, "Faculty unavailable");

  console.log("PASS: Phase 2E timetable hygiene, RBAC, scoping, conflict checks, recurring capability gating, demo and mocked server contracts verified");
} finally {
  globalThis.fetch = origFetch;
  if (origWindow === undefined) delete globalThis.window;
  else globalThis.window = origWindow;
  if (origLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = origLocalStorage;
  if (origSessionStorage === undefined) delete globalThis.sessionStorage;
  else globalThis.sessionStorage = origSessionStorage;
}
