import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { createServerWorkspaceAdapter } from "../src/lib/workspace/index.ts";
import { clearAllDemoStorage } from "../src/lib/demoStorage.ts";

const workspaceRoot = process.cwd();

const CLEAN_FILES = [
  "src/components/dashboard/RegistrationApprovalsModule.tsx",
  "src/components/dashboard/ServerWorkspaceContent.tsx",
];

for (const relPath of CLEAN_FILES) {
  const source = fs.readFileSync(path.join(workspaceRoot, relPath), "utf8");
  assert.equal(source.includes("@/data/"), false, `${relPath} must not import @/data/`);
  assert.equal(source.includes("demoStorage"), false, `${relPath} must not import demoStorage`);
  assert.equal(source.includes("SAMPLE_"), false, `${relPath} must not reference SAMPLE_ fixtures`);
  assert.equal(source.includes("RegistrationsModule"), false, `${relPath} must not reference old RegistrationsModule`);
  assert.equal(/[\u2013\u2014]/.test(source), false, `${relPath} must not contain en or em dashes`);
  const stripped = source.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, `${relPath} must not contain code comments`);
}

{
  const regSource = fs.readFileSync(
    path.join(workspaceRoot, "src/components/dashboard/RegistrationApprovalsModule.tsx"),
    "utf8"
  );
  assert.equal(regSource.includes("fetch("), false, "RegistrationApprovalsModule must not call raw fetch()");
  assert.equal(regSource.includes("auditService"), false, "RegistrationApprovalsModule must not import auditService directly");
  assert.equal(regSource.includes("useWorkspace"), true, "RegistrationApprovalsModule must use useWorkspace()");
  assert.equal(regSource.includes("useWorkspaceCapabilities"), true, "RegistrationApprovalsModule must use useWorkspaceCapabilities()");
}

{
  const prevWindow = globalThis.window;
  const prevLocalStorage = globalThis.localStorage;
  const makeStorage = () => {
    const store = new Map();
    return {
      getItem(k) {
        return store.has(k) ? store.get(k) : null;
      },
      setItem(k, v) {
        store.set(k, String(v));
      },
      removeItem(k) {
        store.delete(k);
      },
      clear() {
        store.clear();
      },
      key(index) {
        return Array.from(store.keys())[index] ?? null;
      },
      get length() {
        return store.size;
      },
    };
  };
  const mockLocalStorage = makeStorage();
  const mockSessionStorage = makeStorage();
  globalThis.localStorage = mockLocalStorage;
  globalThis.window = {
    localStorage: mockLocalStorage,
    sessionStorage: mockSessionStorage,
    dispatchEvent() {
      return true;
    },
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    clearAllDemoStorage();
    const adminDemo = createDemoWorkspaceAdapter(() => ({
      userId: "demo-admin",
      role: "academy-admin",
      profileId: "adm-central",
      name: "Academy Administrator",
    }));
    const teacherDemo = createDemoWorkspaceAdapter(() => ({
      userId: "demo-teacher",
      role: "teacher",
      profileId: "tch-azhar",
      name: "Azhar Sir",
    }));

    assert.equal((await teacherDemo.listRegistrations()).reason, "forbidden");
    assert.equal((await teacherDemo.approveRegistration({ id: "reg-demo-101", linkedStudentId: "std-104" })).reason, "forbidden");
    assert.equal((await teacherDemo.rejectRegistration({ id: "reg-demo-101", reason: "Not eligible" })).reason, "forbidden");

    const listRes = await adminDemo.listRegistrations();
    assert.equal(listRes.ok, true);
    assert.ok(listRes.data.registrations.some((r) => r.id === "reg-demo-101" && r.status === "pending"));
    assert.ok(listRes.data.registrations.some((r) => r.id === "reg-demo-102" && r.status === "approved"));
    assert.ok(listRes.data.registrations.some((r) => r.id === "reg-demo-103" && r.status === "rejected"));

    assert.equal((await adminDemo.rejectRegistration({ id: "reg-demo-101", reason: "   " })).reason, "invalid_request");

    const approveRes = await adminDemo.approveRegistration({
      id: "reg-demo-101",
      linkedStudentId: "std-104",
      linkedStudentIds: ["std-104"],
    });
    assert.equal(approveRes.ok, true);
    assert.equal(approveRes.data.studentId, "std-104");

    const editLinkRes = await adminDemo.approveRegistration({
      id: "reg-demo-102",
      linkedStudentId: "std-105",
      linkedStudentIds: ["std-105"],
    });
    assert.equal(editLinkRes.ok, true);
    assert.equal(editLinkRes.data.studentId, "std-105");

    const listAfter = await adminDemo.listRegistrations();
    assert.equal(listAfter.ok, true);
    const zoyaAfter = listAfter.data.registrations.find((r) => r.id === "reg-demo-101");
    const bilalAfter = listAfter.data.registrations.find((r) => r.id === "reg-demo-102");
    assert.equal(zoyaAfter?.status, "approved");
    assert.equal(zoyaAfter?.linkedStudentId, "std-104");
    assert.equal(bilalAfter?.linkedStudentId, "std-105");

    assert.equal((await adminDemo.rejectRegistration({ id: "reg-demo-101", reason: "Cannot reject approved" })).reason, "conflict");

    clearAllDemoStorage();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }
}

const originalFetch = globalThis.fetch;
let fetchCount = 0;
let lastUrl = "";
let lastBody = null;
let mode = "ok";

globalThis.fetch = async (url, init = {}) => {
  fetchCount++;
  lastUrl = String(url);
  lastBody = init.body ? JSON.parse(String(init.body)) : null;

  if (mode === "unauth") {
    return new Response(JSON.stringify({ ok: false, reason: "unauthorized" }), { status: 401 });
  }
  if (mode === "error503") {
    return new Response(JSON.stringify({ ok: false, reason: "server_error", error: "Database unavailable" }), { status: 503 });
  }
  if (mode === "approveError") {
    return new Response(JSON.stringify({ ok: false, error: "Select the reviewed parent account" }), { status: 400 });
  }
  if (mode === "rejectConflict") {
    return new Response(JSON.stringify({ ok: false, reason: "conflict", error: "Registration is not pending." }), { status: 409 });
  }

  if (lastUrl.includes("/api/public/academics")) {
    return new Response(
      JSON.stringify({
        classes: [{ id: "cls-1", name: "Class X" }],
        boards: [{ id: "brd-1", name: "ICSE" }],
      }),
      { status: 200 }
    );
  }
  if (lastUrl.includes("/api/admin/registrations/11111111-1111-4111-8111-111111111111/approve")) {
    return new Response(
      JSON.stringify({
        ok: true,
        studentId: "stu-uuid-101",
        admissionNumber: "AA-2026-0101",
        activationToken: "ACT-SRV-9988",
      }),
      { status: 200 }
    );
  }
  if (lastUrl.includes("/api/admin/registrations/11111111-1111-4111-8111-111111111111/reject")) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  if (lastUrl.includes("/api/admin/registrations")) {
    return new Response(
      JSON.stringify({
        ok: true,
        registrations: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            name: "Aarav Bose",
            identifier: "aarav@student.in",
            role: "student",
            class_id: "cls-1",
            board_id: "brd-1",
            guardian_name: "Meera Bose",
            guardian_identifier: "9830099988",
            guardian_email: "meera.bose@parent.in",
            guardian_phone: "9830099988",
            class_grade: "Class X",
            ward_name: null,
            status: "pending",
            rejection_reason: null,
            reviewed_at: null,
            submitted_at: "2026-10-16T09:00:00Z",
          },
        ],
        parentAccounts: [{ id: "22222222-2222-4222-8222-222222222222", name: "Meera Bose", phone: "9830099988" }],
      }),
      { status: 200 }
    );
  }
  return new Response(JSON.stringify({ ok: false, reason: "not_found" }), { status: 404 });
};

try {
  const regId = "11111111-1111-4111-8111-111111111111";
  const parentUserId = "22222222-2222-4222-8222-222222222222";
  const adminSrv = createServerWorkspaceAdapter(() => ({
    userId: "33333333-3333-4333-8333-333333333331",
    role: "academy-admin",
    profileId: null,
    name: "Admin",
  }));
  const teacherSrv = createServerWorkspaceAdapter(() => ({
    userId: "33333333-3333-4333-8333-333333333332",
    role: "teacher",
    profileId: "tch-1",
    name: "Teacher",
  }));
  const studentSrv = createServerWorkspaceAdapter(() => ({
    userId: "33333333-3333-4333-8333-333333333333",
    role: "student",
    profileId: "stu-1",
    allowedStudentIds: ["stu-1"],
    name: "Student",
  }));
  const parentSrv = createServerWorkspaceAdapter(() => ({
    userId: "33333333-3333-4333-8333-333333333334",
    role: "parent",
    profileId: "par-1",
    allowedStudentIds: ["stu-1"],
    name: "Parent",
  }));

  for (const nonAdmin of [teacherSrv, studentSrv, parentSrv]) {
    assert.equal((await nonAdmin.listRegistrations()).reason, "forbidden");
    assert.equal((await nonAdmin.approveRegistration({ id: regId })).reason, "forbidden");
    assert.equal((await nonAdmin.rejectRegistration({ id: regId, reason: "Denied access" })).reason, "forbidden");
  }
  assert.equal(fetchCount, 0, "Non-admin registration calls must be blocked before fetch");

  const list = await adminSrv.listRegistrations();
  assert.equal(list.ok, true);
  assert.equal(list.data.registrations[0].guardianEmail, "meera.bose@parent.in");
  assert.equal(list.data.registrations[0].guardianPhone, "9830099988");
  assert.equal(list.data.registrations[0].classId, "cls-1");
  assert.equal(list.data.registrations[0].boardId, "brd-1");
  assert.equal(list.data.parentAccounts.length, 1);

  assert.equal(
    (await adminSrv.approveRegistration({ id: regId, linkedStudentId: "std-101" })).reason,
    "unsupported_in_server_mode"
  );

  const approved = await adminSrv.approveRegistration({ id: regId, parentUserId });
  assert.equal(approved.ok, true);
  assert.equal(lastBody?.parentUserId, parentUserId);
  assert.equal(approved.data.studentId, "stu-uuid-101");
  assert.equal(approved.data.admissionNumber, "AA-2026-0101");
  assert.equal(approved.data.activationToken, "ACT-SRV-9988");

  assert.equal((await adminSrv.rejectRegistration({ id: regId, reason: "bad" })).reason, "invalid_request");
  const rejected = await adminSrv.rejectRegistration({ id: regId, reason: "Incomplete guardian documents" });
  assert.equal(rejected.ok, true);
  assert.equal(rejected.data.rejected, true);

  mode = "approveError";
  const appErr = await adminSrv.approveRegistration({ id: regId });
  assert.equal(appErr.ok, false);
  assert.equal(appErr.error, "Select the reviewed parent account");

  mode = "rejectConflict";
  const rejErr = await adminSrv.rejectRegistration({ id: regId, reason: "Already processed" });
  assert.equal(rejErr.ok, false);
  assert.equal(rejErr.reason, "conflict");

  mode = "unauth";
  assert.equal((await adminSrv.listRegistrations()).reason, "unauthorized");

  mode = "error503";
  assert.equal((await adminSrv.listRegistrations()).reason, "server_error");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("PASS: Phase 2B registration module hygiene, RBAC, demo and server contract checks verified");
