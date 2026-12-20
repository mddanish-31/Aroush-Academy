import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { NextRequest } from "next/server.js";

const require = createRequire(import.meta.url);
require.cache[require.resolve("server-only")] = { exports: {} };
require.cache[require.resolve("next/headers")] = {
  exports: {
    cookies: async () => ({
      get: () => undefined,
    }),
  },
};

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function checkHygiene(rel, forbiddenPatterns = []) {
  const src = read(rel);
  for (const pat of forbiddenPatterns) {
    assert.equal(pat.test(src), false, `${rel} matched forbidden pattern: ${pat}`);
  }
  assert.equal(/[\u2013\u2014]/.test(src), false, `${rel} contains en/em dash`);
  assert.equal(/^\s*\/\//m.test(src), false, `${rel} contains // comment line`);
  assert.equal(/\/\*/.test(src), false, `${rel} contains /* comment`);
}

checkHygiene("src/lib/facultyUtils.ts");
checkHygiene("src/components/dashboard/DemoFacultyModals.tsx");
checkHygiene("src/components/dashboard/ServerFacultyModals.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /\bfetch\s*\(/,
  /std-101/,
  /tch-azhar/,
]);
checkHygiene("src/components/dashboard/ServerDirectoryView.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /\bfetch\s*\(/,
  /std-101/,
  /tch-azhar/,
]);
checkHygiene("src/components/dashboard/DirectoryModule.tsx");
checkHygiene("src/components/dashboard/DemoDirectoryModule.tsx");
checkHygiene("src/app/api/admin/teachers/route.ts");
checkHygiene("src/lib/auth/provisionTeacher.ts");
checkHygiene("src/lib/academy/setup.ts");
checkHygiene("src/lib/auth/demoAuthAdapter.ts");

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
const origAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE;
const origDbUrl = process.env.DATABASE_URL;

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
};

try {
  const {
    computeTeacherDependencies,
    findRemovedSubjectsWithActiveBatches,
    isSafeAvatarUrl,
    isValidFacultyEmail,
    isValidFacultyPhone,
    validateTeacherInput,
  } = await import("../src/lib/facultyUtils.ts");
  const { createDemoWorkspaceAdapter } = await import("../src/lib/workspace/demoAdapter.ts");
  const {
    createServerWorkspaceAdapter,
    DEMO_WORKSPACE_CAPABILITIES,
    SERVER_WORKSPACE_CAPABILITIES,
  } = await import("../src/lib/workspace/index.ts");
  const { demoAuthAdapter } = await import("../src/lib/auth/demoAuthAdapter.ts");
  const { DEMO_STORAGE_KEYS } = await import("../src/lib/demoStorage.ts");
  const {
    SAMPLE_ATTENDANCE,
    SAMPLE_ASSESSMENTS,
    SAMPLE_AUDIT_LOGS,
    SAMPLE_BATCHES,
    SAMPLE_MATERIALS,
    SAMPLE_TIMETABLE,
  } = await import("../src/data/dashboardModulesData.ts");
  const {
    SAMPLE_FEE_ADJUSTMENTS,
    SAMPLE_OBLIGATIONS,
    SAMPLE_PAYMENT_DESTINATIONS,
    SAMPLE_PAYMENT_SUBMISSIONS,
    SAMPLE_PAYMENTS,
    SAMPLE_TEACHERS,
    SAMPLE_ENROLLMENTS,
  } = await import("../src/data/enrollmentFeeData.ts");
  const { SAMPLE_MOCK_EXAMS } = await import("../src/data/mockExamData.ts");
  const { SAMPLE_CLASSROOM_SESSIONS } = await import("../src/data/classroomData.ts");

  assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsTeacherDirectoryCrud, true);
  assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsTeacherExtendedFields, true);
  assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsTeacherDirectoryCrud, true);
  assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsTeacherExtendedFields, false);

  assert.equal(isValidFacultyEmail("dr.sen@aroush.academy"), true);
  assert.equal(isValidFacultyEmail("bad-email"), false);
  assert.equal(isValidFacultyPhone("+91 9830011223"), true);
  assert.equal(isValidFacultyPhone("123"), false);
  assert.equal(isSafeAvatarUrl("https://cdn.example.com/photo.png"), true);
  assert.equal(isSafeAvatarUrl("/images/teacher.png"), true);
  assert.equal(isSafeAvatarUrl("javascript:alert(1)"), false);

  assert.ok(
    validateTeacherInput({
      name: "Dr. Ritu Sen",
      email: "azhar.maths@aroush.academy",
      phone: "9830011223",
      specialization: "Physics",
      assignedSubjects: ["Physics"],
      requireExtendedFields: true,
      existingTeachers: SAMPLE_TEACHERS,
    })?.includes("already exists"),
  );
  assert.equal(
    validateTeacherInput({
      name: "Azhar Sir",
      email: "azhar.maths@aroush.academy",
      existingTeachers: SAMPLE_TEACHERS,
      excludeTeacherId: "tch-azhar",
    }),
    null,
  );

  const azharRemovalImpact = findRemovedSubjectsWithActiveBatches({
    previousSubjects: ["Mathematics"],
    nextSubjects: ["Computer Science"],
    teacherId: "tch-azhar",
    batches: SAMPLE_BATCHES,
    enrollments: SAMPLE_ENROLLMENTS,
  });
  assert.ok(azharRemovalImpact.length >= 1);

  const azharDeps = computeTeacherDependencies({
    teacher: SAMPLE_TEACHERS[0],
    batches: SAMPLE_BATCHES,
    enrollments: SAMPLE_ENROLLMENTS,
    attendance: SAMPLE_ATTENDANCE,
    timetable: SAMPLE_TIMETABLE,
    assessments: SAMPLE_ASSESSMENTS,
    mockExams: SAMPLE_MOCK_EXAMS,
    materials: SAMPLE_MATERIALS,
    classroomSessions: SAMPLE_CLASSROOM_SESSIONS,
    obligations: SAMPLE_OBLIGATIONS,
    payments: SAMPLE_PAYMENTS,
    adjustments: SAMPLE_FEE_ADJUSTMENTS,
    destinations: SAMPLE_PAYMENT_DESTINATIONS,
    submissions: SAMPLE_PAYMENT_SUBMISSIONS,
    auditLogs: SAMPLE_AUDIT_LOGS,
  });
  assert.equal(azharDeps.canHardDelete, false);
  assert.ok(azharDeps.batches >= 1);
  assert.ok(azharDeps.enrollments >= 1);

  const demoAdmin = createDemoWorkspaceAdapter(() => ({
    userId: "usr-admin-1",
    role: "academy-admin",
    profileId: null,
    name: "Academy Administrator",
  }));
  const demoTeacherActor = createDemoWorkspaceAdapter(() => ({
    userId: "usr-tch-1",
    role: "teacher",
    profileId: "tch-azhar",
    name: "Azhar Sir",
  }));
  const demoAnon = createDemoWorkspaceAdapter(() => null);

  assert.equal((await demoAnon.provisionTeacher({ name: "X", email: "x@a.in" })).reason, "unauthorized");
  assert.equal((await demoTeacherActor.provisionTeacher({ name: "X", email: "x@a.in" })).reason, "forbidden");
  assert.equal((await demoTeacherActor.deleteTeacherSafely({ teacherId: "tch-azhar" })).reason, "forbidden");

  assert.equal(
    (
      await demoAdmin.provisionTeacher({
        name: "Bad Teacher",
        email: "bad.teacher@aroush.academy",
        phone: "",
        specialization: "",
        assignedSubjects: [],
      })
    ).reason,
    "invalid_request",
  );
  assert.equal(
    (
      await demoAdmin.provisionTeacher({
        name: "Dup Azhar",
        email: "azhar.maths@aroush.academy",
        phone: "9830011223",
        specialization: "Math",
        assignedSubjects: ["Mathematics"],
      })
    ).reason,
    "conflict",
  );
  assert.equal(
    (
      await demoAdmin.provisionTeacher({
        name: "Dup Student Account",
        email: "taha.rahman@student.aroush.in",
        phone: "9830011223",
        specialization: "Physics",
        assignedSubjects: ["Physics"],
      })
    ).reason,
    "conflict",
  );

  const createdRes = await demoAdmin.provisionTeacher({
    name: "Dr. Ritu Sen",
    email: "ritu.sen@aroush.academy",
    phone: "9830044556",
    specialization: "Quantum & Board Physics",
    qualification: "Ph.D. Physics (JU)",
    experience: "10 Years",
    address: "Salt Lake, Kolkata",
    joiningDate: "2026-11-01",
    assignedSubjects: ["Physics"],
  });
  assert.equal(createdRes.ok, true);
  assert.ok(createdRes.data.teacherId);
  assert.ok(createdRes.data.activationToken?.startsWith("AA-ACTIVATE-"));
  assert.equal("password" in createdRes.data, false);

  const facultyRawAfterCreate = memLocal.getItem(DEMO_STORAGE_KEYS.FACULTY) || "";
  assert.equal(facultyRawAfterCreate.includes("teacher2026"), false);

  const unactivatedLogin = await demoAuthAdapter.login({
    identifier: "ritu.sen@aroush.academy",
    password: "any-password",
  });
  assert.equal(unactivatedLogin.success, false);

  const activationRes = await demoAuthAdapter.activateAccountInvitation(
    createdRes.data.activationToken,
    "RituCustom#2026",
    { requirePending: true, signIn: false },
  );
  assert.equal(activationRes.success, true);
  assert.equal(activationRes.user?.role, "teacher");
  assert.equal(activationRes.user?.linkedTeacherId, createdRes.data.teacherId);

  const credsStoredRaw = memLocal.getItem("aroush_demo_teacher_credentials_v1") || "";
  assert.equal(credsStoredRaw.includes("RituCustom#2026"), false);

  const reuseTokenRes = await demoAuthAdapter.activateAccountInvitation(
    createdRes.data.activationToken,
    "AnotherPass#2026",
    { requirePending: true, signIn: false },
  );
  assert.equal(reuseTokenRes.success, false);

  const rituLogin = await demoAuthAdapter.login({
    identifier: "ritu.sen@aroush.academy",
    password: "RituCustom#2026",
  });
  assert.equal(rituLogin.success, true);
  assert.equal(rituLogin.user?.role, "teacher");
  assert.ok(await demoAuthAdapter.getCurrentUser());

  const existingInvs = demoAuthAdapter.getAccountInvitations();
  demoAuthAdapter.saveAccountInvitations([
    ...existingInvs,
    {
      id: "inv-tch-pre",
      studentId: "",
      teacherId: "tch-pre",
      studentName: "Pre Invited Prof",
      targetRole: "teacher",
      recipientIdentifier: "pre.prof@aroush.academy",
      invitationCode: "AA-ACTIVATE-PRE1",
      createdAt: "2026-10-12 09:00",
      activationStatus: "pending",
    },
  ]);
  const linkedRes = await demoAdmin.provisionTeacher({
    name: "Pre Invited Prof",
    email: "pre.prof@aroush.academy",
    phone: "9830099887",
    specialization: "Chemistry",
    assignedSubjects: ["Chemistry"],
  });
  assert.equal(linkedRes.ok, true);
  assert.equal(linkedRes.data.alreadyExisted, true);
  assert.equal(linkedRes.data.teacherId, "tch-pre");
  assert.equal(linkedRes.data.activationToken, "AA-ACTIVATE-PRE1");

  const dupEditRes = await demoAdmin.updateTeacherProfile({
    teacherId: createdRes.data.teacherId,
    name: "Dr. Ritu Sen",
    email: "azhar.maths@aroush.academy",
    phone: "9830044556",
    specialization: "Quantum & Board Physics",
    assignedSubjects: ["Physics"],
  });
  assert.equal(dupEditRes.reason, "conflict");

  const blockSubjectRemoval = await demoAdmin.updateTeacherProfile({
    teacherId: "tch-azhar",
    name: "Azhar Sir",
    email: "azhar.maths@aroush.academy",
    assignedSubjects: ["Computer Science"],
  });
  assert.equal(blockSubjectRemoval.reason, "conflict");

  const editSuccessRes = await demoAdmin.updateTeacherProfile({
    teacherId: createdRes.data.teacherId,
    name: "Dr. Ritu Sen Updated",
    email: "ritu.updated@aroush.academy",
    phone: "9830044559",
    specialization: "Astrophysics & Boards",
    assignedSubjects: ["Physics", "Mathematics"],
  });
  assert.equal(editSuccessRes.ok, true);

  const rituUpdatedLogin = await demoAuthAdapter.login({
    identifier: "ritu.updated@aroush.academy",
    password: "RituCustom#2026",
  });
  assert.equal(rituUpdatedLogin.success, true);

  const deactRes = await demoAdmin.toggleTeacherStatus({
    teacherId: createdRes.data.teacherId,
    nextStatus: "inactive",
  });
  assert.equal(deactRes.ok, true);
  assert.equal(deactRes.data.status, "inactive");

  assert.equal(await demoAuthAdapter.getCurrentUser(), null);
  const deactivatedLogin = await demoAuthAdapter.login({
    identifier: "ritu.updated@aroush.academy",
    password: "RituCustom#2026",
  });
  assert.equal(deactivatedLogin.success, false);
  assert.ok(deactivatedLogin.error?.toLowerCase().includes("deactivated"));

  const reactRes = await demoAdmin.toggleTeacherStatus({
    teacherId: createdRes.data.teacherId,
    nextStatus: "active",
  });
  assert.equal(reactRes.ok, true);
  assert.equal(reactRes.data.status, "active");

  const reactivatedLogin = await demoAuthAdapter.login({
    identifier: "ritu.updated@aroush.academy",
    password: "RituCustom#2026",
  });
  assert.equal(reactivatedLogin.success, true);

  const blockedDeleteAzhar = await demoAdmin.deleteTeacherSafely({
    teacherId: "tch-azhar",
  });
  assert.equal(blockedDeleteAzhar.ok, false);
  assert.equal(blockedDeleteAzhar.reason, "conflict");
  assert.ok(blockedDeleteAzhar.error?.includes("assigned batch"));
  const storedTeachersAfterBlocked = JSON.parse(memLocal.getItem(DEMO_STORAGE_KEYS.FACULTY) || "[]");
  assert.equal(storedTeachersAfterBlocked.some((t) => t.id === "tch-azhar"), true);

  const unusedDeleteRes = await demoAdmin.deleteTeacherSafely({
    teacherId: createdRes.data.teacherId,
  });
  assert.equal(unusedDeleteRes.ok, true);
  assert.equal(unusedDeleteRes.data.deleted, true);

  const postDeleteLogin = await demoAuthAdapter.login({
    identifier: "ritu.updated@aroush.academy",
    password: "RituCustom#2026",
  });
  assert.equal(postDeleteLogin.success, false);

  const u1 = "00000000-0000-4000-8000-000000000001";
  const u2 = "00000000-0000-4000-8000-000000000002";
  const serverFetchCalls = [];
  globalThis.fetch = async (url, init = {}) => {
    serverFetchCalls.push({ url: String(url), method: init.method || "GET", body: init.body });
    if (String(url) === "/api/admin/teachers" && init.method === "POST") {
      return new Response(
        JSON.stringify({ ok: true, userId: u1, teacherId: u2, activationToken: "srv-tok-123", alreadyExisted: false }),
        { status: 201 },
      );
    }
    if (String(url) === "/api/admin/teachers" && init.method === "PATCH") {
      const parsed = JSON.parse(String(init.body || "{}"));
      return new Response(
        JSON.stringify({ ok: true, item: { id: parsed.teacherId, status: parsed.status ?? "active", updatedAt: "v2" } }),
        { status: 200 },
      );
    }
    if (String(url) === "/api/admin/teachers" && init.method === "DELETE") {
      const parsed = JSON.parse(String(init.body || "{}"));
      if (parsed.teacherId === u1) {
        return new Response(
          JSON.stringify({
            ok: false,
            reason: "conflict",
            blockingReasons: ["1 batch"],
            error: "Cannot permanently delete faculty record while dependent records exist: 1 batch.",
          }),
          { status: 409 },
        );
      }
      return new Response(JSON.stringify({ ok: true, deleted: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  };

  const serverAdmin = createServerWorkspaceAdapter(() => ({
    userId: "u-admin",
    role: "academy-admin",
    profileId: null,
    name: "Admin",
  }));
  const serverTeacher = createServerWorkspaceAdapter(() => ({
    userId: "u-teacher",
    role: "teacher",
    profileId: u1,
    name: "Azhar Sir",
  }));

  assert.equal((await serverTeacher.updateTeacherProfile({ teacherId: u1, name: "X", email: "x@a.in" })).reason, "forbidden");
  assert.equal((await serverTeacher.toggleTeacherStatus({ teacherId: u1, nextStatus: "inactive" })).reason, "forbidden");
  assert.equal((await serverTeacher.deleteTeacherSafely({ teacherId: u1 })).reason, "forbidden");
  assert.equal(serverFetchCalls.length, 0);

  const srvProvision = await serverAdmin.provisionTeacher({
    name: "Dr. Server",
    email: "dr.server@aroush.academy",
    phone: "+919830011223",
    bio: "Physics",
    subjectIds: [u2],
  });
  assert.equal(srvProvision.ok, true);
  assert.equal(srvProvision.data.teacherId, u2);
  assert.equal(srvProvision.data.activationToken, "srv-tok-123");

  const srvUpdate = await serverAdmin.updateTeacherProfile({
    teacherId: u2,
    name: "Dr. Server Updated",
    email: "dr.server@aroush.academy",
    subjectIds: [u2],
    confirmSubjectRemoval: false,
    version: "v1",
  });
  assert.equal(srvUpdate.ok, true);

  const srvDeactivate = await serverAdmin.toggleTeacherStatus({
    teacherId: u2,
    nextStatus: "inactive",
    version: "v2",
  });
  assert.equal(srvDeactivate.ok, true);
  assert.equal(srvDeactivate.data.status, "inactive");

  const srvReactivate = await serverAdmin.toggleTeacherStatus({
    teacherId: u2,
    nextStatus: "active",
    version: "v3",
  });
  assert.equal(srvReactivate.ok, true);
  assert.equal(srvReactivate.data.status, "active");

  const srvBlockedDelete = await serverAdmin.deleteTeacherSafely({ teacherId: u1 });
  assert.equal(srvBlockedDelete.ok, false);
  assert.equal(srvBlockedDelete.reason, "conflict");
  assert.ok(srvBlockedDelete.error?.includes("1 batch"));

  const srvCleanDelete = await serverAdmin.deleteTeacherSafely({ teacherId: u2 });
  assert.equal(srvCleanDelete.ok, true);
  assert.equal(srvCleanDelete.data.deleted, true);

  process.env.DATABASE_URL = "postgres://synthetic:synthetic@localhost:5432/synthetic";
  process.env.NEXT_PUBLIC_AUTH_MODE = "demo";
  const teachersRoute = await import("../src/app/api/admin/teachers/route.ts");

  const demoPatchRes = await teachersRoute.PATCH(
    new NextRequest("http://localhost:3000/api/admin/teachers", {
      method: "PATCH",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({ teacherId: u1, status: "inactive" }),
    }),
  );
  assert.equal(demoPatchRes.status, 404);
  assert.equal(demoPatchRes.headers.get("cache-control"), "private, no-store");

  process.env.NEXT_PUBLIC_AUTH_MODE = "server";
  const badOriginDelete = await teachersRoute.DELETE(
    new NextRequest("http://localhost:3000/api/admin/teachers", {
      method: "DELETE",
      headers: { origin: "https://evil.example", "content-type": "application/json" },
      body: JSON.stringify({ teacherId: u1 }),
    }),
  );
  assert.equal(badOriginDelete.status, 403);

  const unauthPatch = await teachersRoute.PATCH(
    new NextRequest("http://localhost:3000/api/admin/teachers", {
      method: "PATCH",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({ teacherId: u1, status: "inactive" }),
    }),
  );
  assert.equal(unauthPatch.status, 401);
  assert.equal(unauthPatch.headers.get("cache-control"), "private, no-store");

  const unauthDelete = await teachersRoute.DELETE(
    new NextRequest("http://localhost:3000/api/admin/teachers", {
      method: "DELETE",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({ teacherId: u1 }),
    }),
  );
  assert.equal(unauthDelete.status, 401);
  assert.equal(unauthDelete.headers.get("cache-control"), "private, no-store");

  console.log("PHASE 2F.2 UNIT AND ADAPTER VERIFICATION PASSED");
} finally {
  if (origWindow === undefined) delete globalThis.window;
  else globalThis.window = origWindow;
  if (origLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = origLocalStorage;
  if (origSessionStorage === undefined) delete globalThis.sessionStorage;
  else globalThis.sessionStorage = origSessionStorage;
  globalThis.fetch = origFetch;
  if (origAuthMode === undefined) delete process.env.NEXT_PUBLIC_AUTH_MODE;
  else process.env.NEXT_PUBLIC_AUTH_MODE = origAuthMode;
  if (origDbUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = origDbUrl;
}
