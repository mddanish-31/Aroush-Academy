import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { createServerWorkspaceAdapter } from "../src/lib/workspace/index.ts";
import { clearAllDemoStorage } from "../src/lib/demoStorage.ts";

const root = process.cwd();

for (const rel of [
  "src/components/dashboard/ServerAcademicSetupView.tsx",
  "src/components/dashboard/AssignmentsModule.tsx",
  "src/components/dashboard/ServerWorkspaceContent.tsx",
]) {
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  assert.equal(src.includes("fetch("), false, `${rel} must not call raw fetch()`);
  assert.equal(src.includes("demoStorage"), false, `${rel} must not import demoStorage`);
  assert.equal(src.includes("@/data/"), false, `${rel} must not import @/data/`);
  assert.equal(src.includes("SAMPLE_"), false, `${rel} must not reference SAMPLE_ fixtures`);
  assert.equal(/[\u2013\u2014]/.test(src), false, `${rel} must not contain en or em dashes`);
  const stripped = src.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, `${rel} must not contain code comments`);
}

assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/ServerSetup.tsx")), true, "ServerSetup.tsx must remain on disk");
assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/ServerAssignments.tsx")), true, "ServerAssignments.tsx must remain on disk");

const swc = fs.readFileSync(path.join(root, "src/components/dashboard/ServerWorkspaceContent.tsx"), "utf8");
assert.equal(swc.includes("<AcademicSetupModule"), true, "ServerWorkspaceContent must route setup to AcademicSetupModule");
assert.equal(swc.includes("<ServerSetup"), false, "ServerWorkspaceContent must not bypass to ServerSetup");
assert.equal(swc.includes("studentName={profile?.name}"), true, "ServerWorkspaceContent must pass studentName to AssignmentsModule");

const am = fs.readFileSync(path.join(root, "src/components/dashboard/AcademicSetupModule.tsx"), "utf8");
assert.equal(am.includes("ServerAcademicSetupView"), true, "AcademicSetupModule must wrap ServerAcademicSetupView");
const dam = fs.readFileSync(path.join(root, "src/components/dashboard/DemoAcademicSetupModule.tsx"), "utf8");
assert.equal(dam.includes("Batch capacity must be a whole number between 1 and 500"), true, "DemoAcademicSetupModule must validate batch capacity");
assert.equal(dam.includes("already exists for"), true, "DemoAcademicSetupModule must reject duplicate demo batches");

{
  clearAllDemoStorage();
  const adminDemo = createDemoWorkspaceAdapter(() => ({ userId: "a1", role: "academy-admin", profileId: "adm", name: "Admin" }));
  const teacherDemo = createDemoWorkspaceAdapter(() => ({ userId: "t1", role: "teacher", profileId: "tch-azhar", name: "Azhar Sir" }));
  const unlinkedTeacherDemo = createDemoWorkspaceAdapter(() => ({ userId: "t2", role: "teacher", profileId: null, name: "Unlinked" }));
  const studentDemo = createDemoWorkspaceAdapter(() => ({ userId: "s1", role: "student", profileId: "std-101", allowedStudentIds: ["std-101"], name: "Taha" }));
  const parentDemo = createDemoWorkspaceAdapter(() => ({ userId: "p1", role: "parent", profileId: "par-1", allowedStudentIds: ["std-101"], name: "Amina" }));

  const setup = await adminDemo.readSetup();
  assert.equal(setup.ok, true);
  assert.ok(setup.data.classes.length > 0 && setup.data.boards.length > 0 && setup.data.subjects.length > 0 && setup.data.batches.length > 0);
  assert.equal((await teacherDemo.readSetup()).reason, "forbidden");
  assert.equal((await studentDemo.readSetup()).reason, "forbidden");
  assert.equal((await parentDemo.readSetup()).reason, "forbidden");
  assert.equal((await adminDemo.createSetupItem({ kind: "class", name: "X", code: "CX" })).reason, "unsupported_in_demo_mode");
  assert.equal((await adminDemo.updateSetupItem({ kind: "class", id: "c1", version: "active", status: "inactive" })).reason, "unsupported_in_demo_mode");

  assert.equal((await unlinkedTeacherDemo.readAssignments()).reason, "incomplete_setup");
  const tAssign = await teacherDemo.readAssignments();
  assert.equal(tAssign.ok, true);
  assert.ok(tAssign.data.batches.every((b) => b.teacherId === "tch-azhar"));
  assert.equal((await teacherDemo.readAssignments({ studentId: "std-101" })).reason, "forbidden");
  assert.equal((await studentDemo.readAssignments({ studentId: "std-102" })).reason, "forbidden");
  assert.equal((await parentDemo.readAssignments({ studentId: "std-102" })).reason, "forbidden");
  const sAssign = await studentDemo.readAssignments();
  assert.equal(sAssign.ok, true);
  assert.ok(sAssign.data.batches.length > 0);
  clearAllDemoStorage();
}

const originalFetch = globalThis.fetch;
let fetchCalls = 0;
let handler = async () => new Response(JSON.stringify({ ok: false, reason: "server_error" }), { status: 500 });
globalThis.fetch = async (url, init = {}) => {
  fetchCalls++;
  return handler(String(url), init);
};

try {
  const cId = "11111111-1111-4111-8111-111111111111";
  const bId = "22222222-2222-4222-8222-222222222222";
  const sId = "33333333-3333-4333-8333-333333333333";
  const tId = "44444444-4444-4444-8444-444444444444";
  const t2Id = "55555555-5555-4555-8555-555555555555";
  const grpId = "66666666-6666-4666-8666-666666666666";

  const adminSrv = createServerWorkspaceAdapter(() => ({ userId: tId, role: "academy-admin", profileId: "adm", name: "Admin" }));
  const teacherSrv = createServerWorkspaceAdapter(() => ({ userId: tId, role: "teacher", profileId: tId, name: "Teacher" }));
  const studentSrv = createServerWorkspaceAdapter(() => ({ userId: sId, role: "student", profileId: sId, allowedStudentIds: [sId], name: "Student" }));
  const parentSrv = createServerWorkspaceAdapter(() => ({ userId: sId, role: "parent", profileId: "par", allowedStudentIds: [sId], name: "Parent" }));

  const before = fetchCalls;
  assert.equal((await teacherSrv.readSetup()).reason, "forbidden");
  assert.equal((await studentSrv.createSetupItem({ kind: "class", name: "Class XI", code: "CLS11" })).reason, "forbidden");
  assert.equal((await adminSrv.createSetupItem({ kind: "class", name: "A", code: "CLS11" })).reason, "invalid_request");
  assert.equal((await adminSrv.createSetupItem({ kind: "board", name: "Valid Board", code: "bad code!" })).reason, "invalid_request");
  assert.equal((await adminSrv.createSetupItem({ kind: "teacherSubject", teacherId: "bad", subjectId: sId })).reason, "invalid_request");
  assert.equal((await adminSrv.createSetupItem({ kind: "batch", name: "Alpha", classId: cId, boardId: bId, subjectId: sId, teacherId: tId, capacity: 0 })).reason, "invalid_request");
  assert.equal((await adminSrv.createSetupItem({ kind: "batch", name: "Alpha", classId: cId, boardId: bId, subjectId: sId, teacherId: tId, capacity: 501 })).reason, "invalid_request");
  assert.equal((await adminSrv.createSetupItem({ kind: "batch", name: "Alpha", classId: cId, boardId: bId, subjectId: sId, teacherId: tId, capacity: 10.5 })).reason, "invalid_request");
  assert.equal((await adminSrv.updateSetupItem({ kind: "class", id: cId, version: "", status: "inactive" })).reason, "invalid_request");
  assert.equal((await adminSrv.updateSetupItem({ kind: "class", id: cId, version: "active", status: "active" })).reason, "invalid_request");
  assert.equal((await adminSrv.updateSetupItem({ kind: "teacherSubject", teacherId: tId, subjectId: sId, version: "active", status: "removed" })).reason, "invalid_request");
  assert.equal((await adminSrv.updateSetupItem({ kind: "batch", id: grpId, version: "2026-01-01", teacherId: "bad" })).reason, "invalid_request");
  assert.equal((await adminSrv.updateSetupItem({ kind: "batch", id: grpId, version: "2026-01-01" })).reason, "invalid_request");
  assert.equal(fetchCalls, before, "Invalid and unauthorized setup requests must be blocked before fetch");

  handler = async (url, init) => {
    if (url === "/api/admin/setup" && init.method === "POST") {
      const body = JSON.parse(String(init.body));
      if (body.kind === "class" && body.code === "DUP") {
        return new Response(JSON.stringify({ ok: false, reason: "conflict" }), { status: 409 });
      }
      return new Response(JSON.stringify({ ok: true, item: { id: grpId, name: body.name ?? "Created" } }), { status: 201 });
    }
    if (url === "/api/admin/setup" && init.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      if (body.version === "stale") {
        return new Response(JSON.stringify({ ok: false, reason: "conflict" }), { status: 409 });
      }
      return new Response(JSON.stringify({ ok: true, item: { id: body.id ?? tId, updated_at: "2026-01-02" } }), { status: 200 });
    }
    if (url.startsWith("/api/assignments")) {
      return new Response(
        JSON.stringify({
          ok: true,
          batches: [{ id: grpId, name: "Batch A", status: "active", enrollmentStatus: "paused", className: "Class X", boardName: "ICSE", subjectName: "Math", teacherName: "Azhar Sir" }],
          students: [],
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ ok: false, reason: "unexpected" }), { status: 500 });
  };

  assert.equal((await adminSrv.createSetupItem({ kind: "class", name: "Class XI", code: "CLS-11" })).ok, true);
  assert.equal((await adminSrv.createSetupItem({ kind: "class", name: "Dup Class", code: "DUP" })).reason, "conflict");
  assert.equal((await adminSrv.createSetupItem({ kind: "teacherSubject", teacherId: tId, subjectId: sId })).ok, true);
  assert.equal((await adminSrv.createSetupItem({ kind: "batch", name: "Alpha", classId: cId, boardId: bId, subjectId: sId, teacherId: tId, capacity: 25 })).ok, true);
  assert.equal((await adminSrv.updateSetupItem({ kind: "subject", id: sId, version: "active", status: "inactive" })).ok, true);
  assert.equal((await adminSrv.updateSetupItem({ kind: "teacherSubject", teacherId: tId, subjectId: sId, version: "present", status: "removed" })).ok, true);
  assert.equal((await adminSrv.updateSetupItem({ kind: "batch", id: grpId, version: "2026-01-01", teacherId: t2Id })).ok, true);
  assert.equal((await adminSrv.updateSetupItem({ kind: "batch", id: grpId, version: "stale", status: "archived" })).reason, "conflict");

  assert.equal((await parentSrv.readAssignments({ studentId: t2Id })).reason, "forbidden");
  const parentAssign = await parentSrv.readAssignments({ studentId: sId });
  assert.equal(parentAssign.ok, true);
  assert.equal(parentAssign.data.batches[0].enrollmentStatus, "paused");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("PASS: Phase 2G academic setup hygiene, validation, RBAC, isolation, duplicate/concurrency, demo and mocked server contracts verified");
