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

checkHygiene("src/components/dashboard/ServerDirectoryView.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /\bfetch\s*\(/,
  /std-101/,
  /tch-azhar/,
]);

checkHygiene("src/components/dashboard/AssignmentsModule.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /\bfetch\s*\(/,
  /std-101/,
  /tch-azhar/,
]);

checkHygiene("src/components/dashboard/ServerWorkspaceContent.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /ServerAssignments/,
  /view="directory"/,
]);

assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/ServerSetup.tsx")), true);
assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/ServerAssignments.tsx")), true);

const demoDashSrc = read("src/components/dashboard/DemoDashboardContent.tsx");
assert.equal(
  demoDashSrc.includes('currentStudent.studentStatus === "active"'),
  true,
  "Student status badge must derive from currentStudent.studentStatus"
);
assert.equal(
  demoDashSrc.includes('parentStudent.studentStatus === "active"'),
  true,
  "Parent header must display ward studentStatus"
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
  const unlinkedTeacherDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-t-none",
    role: "teacher",
    profileId: null,
    name: "Unlinked Teacher",
  }));
  const studentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-s1",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));
  const parentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-p1",
    role: "parent",
    profileId: null,
    allowedStudentIds: ["std-101"],
    name: "Parent One",
  }));
  const unrelatedParentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-p4",
    role: "parent",
    profileId: null,
    allowedStudentIds: ["std-104"],
    name: "Parent Four",
  }));

  assert.equal((await unlinkedTeacherDemo.readAssignments()).reason, "incomplete_setup");
  assert.equal((await azharDemo.readAssignments({ batchId: "btc-comm" })).reason, "forbidden");
  assert.equal((await azharDemo.readAssignments({ studentId: "std-101" })).reason, "forbidden");

  const azharAssign = await azharDemo.readAssignments();
  assert.equal(azharAssign.ok, true);
  assert.equal(azharAssign.data.batches.every((b) => b.teacherId === "tch-azhar"), true);

  assert.equal((await studentDemo.readAssignments({ batchId: "btc-alpha" })).reason, "forbidden");
  assert.equal((await studentDemo.readAssignments({ studentId: "std-102" })).reason, "forbidden");
  assert.equal((await parentDemo.readAssignments({ studentId: "std-104" })).reason, "forbidden");
  assert.equal((await unrelatedParentDemo.readAssignments({ studentId: "std-101" })).reason, "forbidden");

  const tahaAssign = await studentDemo.readAssignments();
  assert.equal(tahaAssign.ok, true);
  assert.equal(tahaAssign.data.batches.length, 2);
  assert.equal(tahaAssign.data.batches.every((b) => b.enrollmentStatus === "active"), true);

  const parentAssign = await parentDemo.readAssignments({ studentId: "std-101" });
  assert.equal(parentAssign.ok, true);
  assert.equal(parentAssign.data.batches.length, 2);

  assert.equal((await azharDemo.readSetup()).reason, "forbidden");
  assert.equal((await studentDemo.readSetup()).reason, "forbidden");
  assert.equal((await azharDemo.listAccounts()).reason, "forbidden");

  const adminSetup = await adminDemo.readSetup();
  assert.equal(adminSetup.ok, true);
  assert.ok(adminSetup.data.students.length > 0);
  assert.ok(adminSetup.data.teachers.length > 0);

  const u1 = "11111111-1111-4111-8111-111111111111";
  const u2 = "22222222-2222-4222-8222-222222222222";
  const u3 = "33333333-3333-4333-8333-333333333333";
  const u4 = "44444444-4444-4444-8444-444444444444";

  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? "GET",
      body: init.body ? JSON.parse(String(init.body)) : null,
    });
    if (String(url) === "/api/admin/setup" && (!init.method || init.method === "GET")) {
      return new Response(
        JSON.stringify({
          ok: true,
          classes: [{ id: u2, name: "Class X", is_active: true }],
          boards: [{ id: u3, name: "ICSE", is_active: true }],
          subjects: [{ id: u4, name: "Mathematics", is_active: true }],
          teachers: [{ id: u1, name: "Azhar Sir", status: "active" }],
          students: [{ id: u1, name: "Test Pupil", admission_number: "AA-2026-999", class_id: u2, board_id: u3, status: "active", updated_at: "v1" }],
          teacherSubjects: [{ teacher_id: u1, subject_id: u4 }],
          batches: [{ id: u4, name: "Batch Alpha", class_id: u2, board_id: u3, subject_id: u4, teacher_id: u1, capacity: 25, status: "active", updated_at: "bv1" }],
          enrollments: [{ id: u3, student_id: u1, batch_id: u4, status: "active", monthly_fee_paise: 150000, updated_at: "ev1" }],
        }),
        { status: 200 }
      );
    }
    if (String(url) === "/api/admin/accounts") {
      return new Response(
        JSON.stringify({
          ok: true,
          accounts: [
            { id: u1, name: "Parent Account", identifier: "p@test.in", role: "parent", status: "activated" },
          ],
        }),
        { status: 200 }
      );
    }
    if (String(url).startsWith("/api/assignments")) {
      return new Response(
        JSON.stringify({
          ok: true,
          batches: [{ id: u4, name: "Batch Alpha", status: "active", className: "Class X", boardName: "ICSE", subjectName: "Mathematics" }],
          students: [{ id: u1, name: "Test Pupil", admissionNumber: "AA-2026-999", batchId: u4 }],
        }),
        { status: 200 }
      );
    }
    if (init.method === "POST" || init.method === "PATCH") {
      return new Response(JSON.stringify({ ok: true, item: { id: u1 } }), { status: init.method === "POST" ? 201 : 200 });
    }
    return new Response(JSON.stringify({ ok: false, reason: "not_found" }), { status: 404 });
  };

  const serverAdmin = createServerWorkspaceAdapter(() => ({
    userId: "u-a",
    role: "academy-admin",
    profileId: null,
    name: "Admin",
  }));
  const serverTeacher = createServerWorkspaceAdapter(() => ({
    userId: "u-t",
    role: "teacher",
    profileId: u1,
    name: "Azhar Sir",
  }));
  const serverParent = createServerWorkspaceAdapter(() => ({
    userId: "u-p",
    role: "parent",
    profileId: null,
    allowedStudentIds: [u1],
    name: "Parent",
  }));

  assert.equal((await serverTeacher.readSetup()).reason, "forbidden");
  assert.equal((await serverParent.readAssignments({ studentId: u2 })).reason, "forbidden");
  assert.equal(
    (await serverAdmin.createSetupItem({ kind: "enrollment", studentId: "bad", batchId: u4, monthlyFeePaise: 150000 })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverAdmin.createSetupItem({ kind: "enrollment", studentId: u1, batchId: u4, monthlyFeePaise: 150.5 })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverAdmin.updateSetupItem({ kind: "student", id: u1, version: "", classId: u2, boardId: u3 })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverAdmin.updateSetupItem({ kind: "student", id: u1, version: "v1", classId: u2, boardId: u3, status: "active" })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverAdmin.updateSetupItem({ kind: "teacher", id: u1, version: "stale", status: "inactive" })).reason,
    "invalid_request"
  );
  assert.equal(
    (await serverAdmin.updateSetupItem({ kind: "enrollment", id: u3, version: "ev1", status: "active" })).reason,
    "invalid_request"
  );
  assert.equal(calls.length, 0);

  const setupRead = await serverAdmin.readSetup();
  assert.equal(setupRead.ok, true);
  assert.equal(setupRead.data.enrollments[0].monthly_fee_paise, 150000);

  const accountsRead = await serverAdmin.listAccounts();
  assert.equal(accountsRead.ok, true);
  assert.equal(accountsRead.data[0].role, "parent");

  const enrollCreate = await serverAdmin.createSetupItem({
    kind: "enrollment",
    studentId: u1,
    batchId: u4,
    monthlyFeePaise: 150000,
  });
  assert.equal(enrollCreate.ok, true);
  assert.equal(calls.at(-1).body.monthlyFeePaise, 150000);

  const enrollPause = await serverAdmin.updateSetupItem({
    kind: "enrollment",
    id: u3,
    version: "ev1",
    status: "paused",
  });
  assert.equal(enrollPause.ok, true);
  assert.equal(calls.at(-1).method, "PATCH");
  assert.equal(calls.at(-1).body.version, "ev1");

  const teacherAssign = await serverTeacher.readAssignments();
  assert.equal(teacherAssign.ok, true);
  assert.equal(teacherAssign.data.students[0].admissionNumber, "AA-2026-999");

  console.log("PASS: Phase 2F directory/assignments hygiene, status consistency, RBAC, isolation, paise, optimistic version, demo and mocked server contracts verified");
} finally {
  globalThis.fetch = origFetch;
  if (origWindow === undefined) delete globalThis.window;
  else globalThis.window = origWindow;
  if (origLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = origLocalStorage;
  if (origSessionStorage === undefined) delete globalThis.sessionStorage;
  else globalThis.sessionStorage = origSessionStorage;
}
