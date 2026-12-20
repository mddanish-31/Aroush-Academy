import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { createServerWorkspaceAdapter } from "../src/lib/workspace/index.ts";
import { clearAllDemoStorage } from "../src/lib/demoStorage.ts";

const root = process.cwd();

for (const relPath of [
  "src/components/dashboard/AttendanceModule.tsx",
  "src/components/dashboard/ServerWorkspaceContent.tsx",
]) {
  const source = fs.readFileSync(path.join(root, relPath), "utf8");
  assert.equal(source.includes("@/data/"), false, `${relPath} must not import @/data/`);
  assert.equal(source.includes("demoStorage"), false, `${relPath} must not import demoStorage`);
  assert.equal(source.includes("SAMPLE_"), false, `${relPath} must not reference SAMPLE_ fixtures`);
  assert.equal(source.includes("auditService"), false, `${relPath} must not import auditService`);
  assert.equal(source.includes("fetch("), false, `${relPath} must not call raw fetch()`);
  assert.equal(source.includes("ServerAttendance"), false, `${relPath} must not import legacy ServerAttendance`);
  assert.equal(/[\u2013\u2014]/.test(source), false, `${relPath} must not contain en or em dashes`);
  const stripped = source.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, `${relPath} must not contain code comments`);
}

{
  const src = fs.readFileSync(path.join(root, "src/components/dashboard/AttendanceModule.tsx"), "utf8");
  assert.equal(src.includes("useWorkspace"), true);
  assert.equal(src.includes("useWorkspaceCapabilities"), true);
  assert.equal(src.includes("readStudentAttendance"), true);
  assert.equal(src.includes("readAcademic"), true);
  assert.equal(src.includes("markAttendance"), true);
}

{
  const prevWindow = globalThis.window;
  const prevLocalStorage = globalThis.localStorage;
  const makeStorage = () => {
    const map = new Map();
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
      clear: () => map.clear(),
      key: (i) => Array.from(map.keys())[i] ?? null,
      get length() {
        return map.size;
      },
    };
  };
  const ls = makeStorage();
  const ss = makeStorage();
  globalThis.localStorage = ls;
  globalThis.window = {
    localStorage: ls,
    sessionStorage: ss,
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  try {
    clearAllDemoStorage();
    const admin = createDemoWorkspaceAdapter(() => ({
      userId: "demo-admin",
      role: "academy-admin",
      profileId: "adm-central",
      name: "Academy Administrator",
    }));
    const teacher = createDemoWorkspaceAdapter(() => ({
      userId: "demo-teacher",
      role: "teacher",
      profileId: "tch-azhar",
      name: "Azhar Sir",
    }));
    const otherTeacher = createDemoWorkspaceAdapter(() => ({
      userId: "demo-teacher-2",
      role: "teacher",
      profileId: "tch-other",
      name: "Other Faculty",
    }));
    const student = createDemoWorkspaceAdapter(() => ({
      userId: "demo-student",
      role: "student",
      profileId: "std-101",
      allowedStudentIds: ["std-101"],
      name: "Taha Rahman",
    }));
    const parent = createDemoWorkspaceAdapter(() => ({
      userId: "demo-parent",
      role: "parent",
      profileId: "par-101",
      allowedStudentIds: ["std-101"],
      name: "Amina Rahman",
    }));
    const unlinkedStudent = createDemoWorkspaceAdapter(() => ({
      userId: "demo-unlinked",
      role: "student",
      profileId: null,
      allowedStudentIds: [],
      name: "Unlinked",
    }));

    assert.equal((await unlinkedStudent.readStudentAttendance({ studentId: "" })).reason, "incomplete_setup");
    assert.equal((await student.readStudentAttendance({ studentId: "std-102" })).reason, "forbidden");
    assert.equal((await parent.readStudentAttendance({ studentId: "std-102" })).reason, "forbidden");
    assert.equal((await student.markAttendance({ batchId: "btc-alpha", studentId: "std-101", date: "2026-10-16", status: "present" })).reason, "forbidden");
    assert.equal((await parent.markAttendance({ batchId: "btc-alpha", studentId: "std-101", date: "2026-10-16", status: "present" })).reason, "forbidden");

    const stuAtt = await student.readStudentAttendance({ studentId: "std-101" });
    assert.equal(stuAtt.ok, true);
    assert.equal(stuAtt.data.records.every((r) => r.batch && r.subject), true);

    const acad = await teacher.readAcademic({ date: "2026-12-10" });
    assert.equal(acad.ok, true);
    assert.ok(acad.data.batches.length > 0);
    const ownBatch = acad.data.batches[0];
    const rosterStu = acad.data.roster[0];
    assert.ok(rosterStu, "Teacher batch should have at least one enrolled student");

    assert.equal((await otherTeacher.readAcademic({ batchId: ownBatch.id, date: "2026-12-10" })).reason, "forbidden");
    assert.equal(
      (await otherTeacher.markAttendance({
        batchId: ownBatch.id,
        studentId: rosterStu.id,
        date: "2026-12-10",
        status: "present",
      })).reason,
      "forbidden"
    );

    assert.equal(
      (await teacher.markAttendance({
        batchId: ownBatch.id,
        studentId: rosterStu.id,
        date: "2099-01-01",
        status: "present",
      })).reason,
      "invalid_request"
    );

    const created = await teacher.markAttendance({
      batchId: ownBatch.id,
      studentId: rosterStu.id,
      date: "2026-12-10",
      status: "present",
    });
    assert.equal(created.ok, true);

    const unchanged = await teacher.markAttendance({
      batchId: ownBatch.id,
      studentId: rosterStu.id,
      date: "2026-12-10",
      status: "present",
      existingStatus: "present",
    });
    assert.equal(unchanged.ok, true);
    assert.equal(unchanged.data.unchanged, true);

    assert.equal(
      (await teacher.markAttendance({
        batchId: ownBatch.id,
        studentId: rosterStu.id,
        date: "2026-12-10",
        status: "absent",
        existingStatus: "present",
        version: created.data.updatedAt,
      })).reason,
      "invalid_request"
    );

    assert.equal(
      (await teacher.markAttendance({
        batchId: ownBatch.id,
        studentId: rosterStu.id,
        date: "2026-12-10",
        status: "absent",
        existingStatus: "present",
        version: "stale-version",
        reason: "Student left early",
      })).reason,
      "conflict"
    );

    const updated = await teacher.markAttendance({
      batchId: ownBatch.id,
      studentId: rosterStu.id,
      date: "2026-12-10",
      status: "absent",
      existingStatus: "present",
      version: created.data.updatedAt,
      reason: "Corrected from register",
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.data.status, "absent");

    const logs = await admin.readAuditLogs();
    assert.equal(logs.ok, true);
    assert.equal(logs.data.some((l) => l.action === "Mark Attendance"), true);
    assert.equal(logs.data.some((l) => l.action === "Update Attendance Record"), true);

    const snap = admin.readDemoSnapshot?.();
    assert.equal(snap?.ok, true);
    assert.equal(Array.isArray(snap?.data.attendance), true);

    clearAllDemoStorage();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }
}

const originalFetch = globalThis.fetch;
const bUuid = "11111111-1111-4111-8111-111111111111";
const sUuid = "22222222-2222-4222-8222-222222222222";
const otherSUuid = "33333333-3333-4333-8333-333333333333";
let calls = [];
let mode = "ok";

globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
  if (mode === "unauth") {
    return new Response(JSON.stringify({ ok: false, reason: "unauthorized" }), { status: 401 });
  }
  if (mode === "conflict") {
    return new Response(JSON.stringify({ ok: false, reason: "conflict" }), { status: 409 });
  }
  if (String(url).startsWith("/api/attendance?")) {
    return new Response(
      JSON.stringify({
        ok: true,
        records: [
          {
            id: "att-1",
            batchId: bUuid,
            date: "2026-12-10",
            status: "present",
            subjectId: "sub-1",
            subject: "Mathematics",
            batch: "Alpha",
          },
        ],
        summary: { totalClasses: 1, attendedClasses: 1, percentage: 100 },
        summaryScope: "page",
        nextCursor: "cursor-2",
      }),
      { status: 200 }
    );
  }
  return new Response(
    JSON.stringify({
      ok: true,
      item: { id: "att-1", status: "absent", updatedAt: "v2" },
    }),
    { status: 200 }
  );
};

try {
  const adminSrv = createServerWorkspaceAdapter(() => ({ userId: "a1", role: "academy-admin", profileId: null, name: "Admin" }));
  const teacherSrv = createServerWorkspaceAdapter(() => ({ userId: "t1", role: "teacher", profileId: "tp1", name: "Teacher" }));
  const studentSrv = createServerWorkspaceAdapter(() => ({ userId: "s1", role: "student", profileId: sUuid, allowedStudentIds: [sUuid], name: "Student" }));
  const parentSrv = createServerWorkspaceAdapter(() => ({ userId: "p1", role: "parent", profileId: "pp1", allowedStudentIds: [sUuid], name: "Parent" }));

  assert.equal((await adminSrv.markAttendance({ batchId: bUuid, studentId: sUuid, date: "2026-12-10", status: "present" })).reason, "forbidden");
  assert.equal((await studentSrv.markAttendance({ batchId: bUuid, studentId: sUuid, date: "2026-12-10", status: "present" })).reason, "forbidden");
  assert.equal((await parentSrv.readStudentAttendance({ studentId: otherSUuid })).reason, "forbidden");
  assert.equal((await teacherSrv.markAttendance({ batchId: "bad", studentId: sUuid, date: "2026-12-10", status: "present" })).reason, "invalid_request");
  assert.equal((await teacherSrv.markAttendance({ batchId: bUuid, studentId: sUuid, date: "2099-01-01", status: "present" })).reason, "invalid_request");
  assert.equal((await teacherSrv.markAttendance({ batchId: bUuid, studentId: sUuid, date: "2026-12-10", status: "present", remarks: "x".repeat(1001) })).reason, "invalid_request");
  assert.equal((await teacherSrv.markAttendance({ batchId: bUuid, studentId: sUuid, date: "2026-12-10", status: "absent", existingStatus: "present", version: "v1" })).reason, "invalid_request");
  assert.equal((await teacherSrv.markAttendance({ batchId: bUuid, studentId: sUuid, date: "2026-12-10", status: "absent", existingStatus: "present", reason: "Change" })).reason, "invalid_request");
  assert.equal(calls.length, 0);

  const page = await studentSrv.readStudentAttendance({ studentId: sUuid, from: "2026-12-01", to: "2026-12-15", cursor: "c1" });
  assert.equal(page.ok, true);
  assert.equal(page.data.summaryScope, "page");
  assert.equal(page.data.nextCursor, "cursor-2");
  assert.ok(calls[0].url.includes("cursor=c1"));

  const sameStatus = await teacherSrv.markAttendance({
    batchId: bUuid,
    studentId: sUuid,
    date: "2026-12-10",
    status: "present",
    existingStatus: "present",
  });
  assert.equal(sameStatus.ok, true);

  const corrected = await teacherSrv.markAttendance({
    batchId: bUuid,
    studentId: sUuid,
    date: "2026-12-10",
    status: "absent",
    existingStatus: "present",
    version: "v1",
    reason: "Late register update",
  });
  assert.equal(corrected.ok, true);
  assert.equal(corrected.data.updatedAt, "v2");

  mode = "conflict";
  assert.equal(
    (await teacherSrv.markAttendance({
      batchId: bUuid,
      studentId: sUuid,
      date: "2026-12-10",
      status: "absent",
      existingStatus: "present",
      version: "v1",
      reason: "Stale edit",
    })).reason,
    "conflict"
  );

  mode = "unauth";
  assert.equal((await studentSrv.readStudentAttendance({ studentId: sUuid })).reason, "unauthorized");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("PASS: Phase 2D attendance hygiene, RBAC, ownership, idempotency, correction reason, demo and server contract checks verified");
