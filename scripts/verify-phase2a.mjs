import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { createServerWorkspaceAdapter } from "../src/lib/workspace/index.ts";
import { clearAllDemoStorage, DEMO_STORAGE_KEYS, setDemoStorage } from "../src/lib/demoStorage.ts";

const workspaceRoot = process.cwd();

const PHASE2A_CLEAN_FILES = [
  "src/components/dashboard/OverviewModule.tsx",
  "src/components/dashboard/AccountModule.tsx",
  "src/components/dashboard/NoticesModule.tsx",
  "src/components/dashboard/AuditLogsModule.tsx",
  "src/components/dashboard/ServerWorkspaceContent.tsx",
  "src/components/dashboard/DashboardShell.tsx",
  "src/app/dashboard/page.tsx",
  "src/lib/workspace/useAcademicKindPagination.ts",
];

for (const relPath of PHASE2A_CLEAN_FILES) {
  const source = fs.readFileSync(path.join(workspaceRoot, relPath), "utf8");
  assert.equal(source.includes("@/data/"), false, `${relPath} must not import @/data/`);
  assert.equal(source.includes("demoStorage"), false, `${relPath} must not import demoStorage`);
  assert.equal(source.includes("SAMPLE_"), false, `${relPath} must not reference SAMPLE_ fixtures`);
  assert.equal(source.includes("ServerDashboardShell"), false, `${relPath} must not bypass to ServerDashboardShell`);
  assert.equal(/[\u2013\u2014]/.test(source), false, `${relPath} must not contain en or em dashes`);
  const stripped = source.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, `${relPath} must not contain code comments`);
}

  for (const relPath of [
    "src/components/dashboard/ServerWorkspaceContent.tsx",
    "src/components/dashboard/OverviewModule.tsx",
    "src/components/dashboard/AccountModule.tsx",
    "src/components/dashboard/NoticesModule.tsx",
    "src/components/dashboard/AuditLogsModule.tsx",
    "src/lib/workspace/useAcademicKindPagination.ts",
  ]) {
    const source = fs.readFileSync(path.join(workspaceRoot, relPath), "utf8");
    assert.equal(source.includes("DemoDashboardContent"), false, `${relPath} must not import DemoDashboardContent`);
  }

  assert.equal(
    fs.readFileSync(path.join(workspaceRoot, "src/lib/workspace/useAcademicKindPagination.ts"), "utf8").includes("fetch("),
    false,
    "useAcademicKindPagination must not call fetch directly"
  );

  for (const relPath of [
    "src/components/dashboard/OverviewModule.tsx",
    "src/components/dashboard/AccountModule.tsx",
    "src/components/dashboard/NoticesModule.tsx",
    "src/components/dashboard/AuditLogsModule.tsx",
  ]) {
    const source = fs.readFileSync(path.join(workspaceRoot, relPath), "utf8");
    assert.equal(source.includes("fetch("), false, `${relPath} must not call raw fetch()`);
    assert.equal(source.includes("useWorkspace"), true, `${relPath} must use useWorkspace()`);
  }

{
  clearAllDemoStorage();
  const adminDemo = createDemoWorkspaceAdapter(() => ({
    userId: "demo-admin",
    role: "academy-admin",
    profileId: "adm-central",
    name: "Academy Administrator",
  }));
  const studentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "demo-stu",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));

  const initialAcad = await adminDemo.readAcademic();
  assert.equal(initialAcad.ok, true);
  const facultyOnlyNotice = initialAcad.data.posts.find((p) => p.id === "not-4");
  assert.ok(facultyOnlyNotice, "not-4 should exist in demo notices");
  assert.equal(facultyOnlyNotice.audience, "academy-admin,teacher", "not-4 must remain scoped to admin and teacher");

  assert.equal(
    (await studentDemo.publishNotice({
      title: "Unauthorized",
      body: "Students cannot publish",
      audience: "all",
    })).reason,
    "forbidden"
  );

  const pubRes = await adminDemo.publishNotice({
    title: "Phase 2A Demo Notice",
    body: "Important update for all classes",
    audience: "students",
    category: "Examination",
    priority: "urgent",
  });
  assert.equal(pubRes.ok, true);

  const freshAcad = await adminDemo.readAcademic();
  assert.equal(freshAcad.ok, true);
  const created = freshAcad.data.posts.find((p) => p.id === pubRes.data.id);
  assert.ok(created, "Published demo notice persists on reload");
  assert.equal(created.resourceType, "Examination");
  assert.equal(created.priority, "urgent");
  assert.equal(created.audience, "student");

  const auditAfter = await adminDemo.readAuditLogs({ search: "Phase 2A Demo Notice" });
  assert.equal(auditAfter.ok, true);
  assert.equal(auditAfter.data.some((l) => l.action === "Publish Notice"), true);

  assert.equal((await studentDemo.readAuditLogs()).reason, "forbidden");
  clearAllDemoStorage();
}

const originalFetch = globalThis.fetch;
let fetchCount = 0;
let handler = async () => new Response(JSON.stringify({ ok: false, reason: "server_error" }), { status: 500 });
globalThis.fetch = async (url, init = {}) => {
  fetchCount++;
  return handler(String(url), init);
};

try {
  const s1 = "11111111-1111-4111-8111-111111111111";
  const s2 = "22222222-2222-4222-8222-222222222222";
  const s3 = "22222222-2222-4222-8222-222222222223";
  const b1 = "33333333-3333-4333-8333-333333333333";
  const u1 = "66666666-6666-4666-8666-666666666666";

  const teacherSrv = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "teacher",
    profileId: "tch-1",
    name: "Azhar Sir",
  }));
  const adminSrv = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "academy-admin",
    profileId: "adm-1",
    name: "Admin",
  }));
  const studentSrv = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "student",
    profileId: s1,
    allowedStudentIds: [s1],
    name: "Student",
  }));
  const parentMultiSrv = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "parent",
    profileId: "par-1",
    allowedStudentIds: [s1, s2],
    name: "Parent",
  }));

  for (const nonAdmin of [teacherSrv, studentSrv, parentMultiSrv]) {
    assert.equal((await nonAdmin.readAuditLogs()).reason, "forbidden");
    assert.equal((await nonAdmin.listAccounts()).reason, "forbidden");
    assert.equal((await nonAdmin.provisionTeacher({ name: "X", email: "x@aroush.in" })).reason, "forbidden");
    assert.equal(
      (await nonAdmin.issueCredentialHandoff({ userId: u1, purpose: "recovery", adminPassword: "secret" })).reason,
      "forbidden"
    );
  }
  assert.equal((await parentMultiSrv.readAcademic({ studentId: s3 })).reason, "forbidden");
  assert.equal(fetchCount, 0, "Non-admin guard blocked privileged account/audit calls before fetch");

  let serverErrorMode = false;
  let unauthMode = false;
  handler = async (url, init) => {
    if (unauthMode) {
      return new Response(JSON.stringify({ ok: false, reason: "unauthorized" }), { status: 401 });
    }
    if (serverErrorMode) {
      return new Response(JSON.stringify({ ok: false, reason: "server_error" }), { status: 500 });
    }
    if (url.includes("/api/admin/teachers")) {
      return new Response(
        JSON.stringify({ ok: true, userId: "usr-99", activationToken: "tok-99" }),
        { status: 201 }
      );
    }
    if (url.includes("/api/admin/recovery")) {
      return new Response(JSON.stringify({ ok: true, token: "rec-99" }), { status: 200 });
    }
    if (url.includes("/api/auth/change-password")) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (url.includes("/api/admin/audit-logs")) {
      const u = new URL(url, "http://localhost");
      if (u.searchParams.get("search") === "missing") {
        return new Response(JSON.stringify({ ok: true, logs: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          logs: [
            {
              id: "log-1",
              performedByName: "Admin",
              actorRole: "academy-admin",
              action: "Publish Notice",
              actionType: "CREATE",
              category: "academic",
              target: "Notice #1",
              details: "Created batch notice",
              sourcePortal: "academy-admin",
              timestamp: "2026-10-16T10:00:00Z",
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes("/api/academic")) {
      if ((init?.method || "GET") === "POST") {
        return new Response(JSON.stringify({ ok: true, item: { id: "post-1" } }), { status: 201 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          batches: [],
          posts: [],
          submissions: [],
          events: [],
          assessments: [],
          marks: [],
          remarks: [],
          roster: [],
          dayMarks: [],
          selectedBatch: null,
          date: "2026-10-16",
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ ok: false, reason: "forbidden" }), { status: 403 });
  };

  assert.equal((await adminSrv.provisionTeacher({ name: "Prof. Test", email: "prof@aroush.in" })).data?.userId, "usr-99");
  assert.equal((await adminSrv.issueCredentialHandoff({ userId: u1, purpose: "recovery", adminPassword: "AdminPassword123!" })).data?.token, "rec-99");
  assert.equal((await studentSrv.changePassword({ currentPassword: "old", newPassword: "short" })).reason, "invalid_request");
  assert.equal((await studentSrv.changePassword({ currentPassword: "old", newPassword: "LongValidPassword123!" })).ok, true);
  assert.equal((await teacherSrv.publishNotice({ title: "Notice", body: "Text", audience: "all", batchId: b1 })).ok, true);

  const emptyTeacherAcad = await teacherSrv.readAcademic();
  assert.equal(emptyTeacherAcad.ok, true);
  assert.equal(emptyTeacherAcad.data.batches.length, 0);
  assert.equal(emptyTeacherAcad.data.posts.length, 0);

  const allowedWard2 = await parentMultiSrv.readAcademic({ studentId: s2 });
  assert.equal(allowedWard2.ok, true);

  const emptyAudit = await adminSrv.readAuditLogs({ search: "missing" });
  assert.equal(emptyAudit.ok, true);
  assert.equal(emptyAudit.data.length, 0);

  const catAudit = await adminSrv.readAuditLogs({ category: "academic" });
  assert.equal(catAudit.ok, true);
  assert.equal(catAudit.data.length, 1);

  serverErrorMode = true;
  assert.equal((await adminSrv.readAuditLogs()).reason, "server_error");
  serverErrorMode = false;

  unauthMode = true;
  assert.equal((await teacherSrv.readAcademic()).reason, "unauthorized");
  unauthMode = false;

  serverErrorMode = false;
  let capturedQuery = "";
  globalThis.fetch = async (url) => {
    capturedQuery = String(url);
    return new Response(
      JSON.stringify({
        ok: true,
        batches: [],
        posts: [],
        submissions: [],
        postsPage: {
          limit: 100,
          hasMore: false,
          nextCursor: null,
          byKind: {
            notice: { limit: 100, hasMore: false, nextCursor: null },
            material: { limit: 100, hasMore: false, nextCursor: null },
            homework: { limit: 100, hasMore: false, nextCursor: null },
          },
        },
      }),
      { status: 200 }
    );
  };
  await teacherSrv.readAcademic({
    postKind: "notice",
    postsLimit: 100,
    postsCursor: "2026-10-08T00:00:00.000Z|ntc-050",
  });
  assert.ok(capturedQuery.includes("postKind=notice"));
  assert.ok(capturedQuery.includes("postsLimit=100"));
  assert.ok(capturedQuery.includes("postsCursor=2026-10-08T00%3A00%3A00.000Z%7Cntc-050"));
} finally {
  globalThis.fetch = originalFetch;
}

{
  clearAllDemoStorage();
  const { mergeUniquePosts } = await import("../src/lib/workspace/useAcademicKindPagination.ts");
  const baseSeedNotices = Array.from({ length: 115 }, (_, idx) => {
    const num = String(idx + 1).padStart(3, "0");
    const day = 1 + Math.floor(idx / 5);
    const date = `2026-09-${String(day).padStart(2, "0")}`;
    const staffOnly = idx < 10;
    return {
      id: `not-pag-${num}`,
      title: `Paginated Notice ${num}`,
      content: `Circular body ${num}`,
      date,
      author: "Academy Admin",
      targetRoles: staffOnly
        ? ["academy-admin", "teacher"]
        : ["academy-admin", "teacher", "student", "parent"],
      priority: staffOnly ? "urgent" : "normal",
      category: "Academic",
    };
  });
  setDemoStorage(DEMO_STORAGE_KEYS.NOTICES, baseSeedNotices);

  const demoAdmin = createDemoWorkspaceAdapter(() => ({
    userId: "u-admin",
    role: "academy-admin",
    profileId: null,
    name: "Academy Admin",
  }));
  const demoStudent = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-101",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));
  const demoParent = createDemoWorkspaceAdapter(() => ({
    userId: "u-par-101",
    role: "parent",
    profileId: null,
    allowedStudentIds: ["std-101"],
    name: "Mrs. Amina Rahman",
  }));

  const p1 = await demoAdmin.readAcademic({ postKind: "notice", postsLimit: 100 });
  assert.equal(p1.ok, true);
  assert.equal(p1.data.posts.length, 100);
  assert.equal(p1.data.postsPage?.byKind?.notice.hasMore, true);
  assert.ok(p1.data.postsPage?.byKind?.notice.nextCursor);

  const p2 = await demoAdmin.readAcademic({
    postKind: "notice",
    postsLimit: 100,
    postsCursor: p1.data.postsPage.byKind.notice.nextCursor,
  });
  assert.equal(p2.ok, true);
  assert.equal(p2.data.posts.length, 15);
  assert.equal(p2.data.postsPage?.byKind?.notice.hasMore, false);
  assert.equal(p2.data.postsPage?.byKind?.notice.nextCursor, null);

  const mergedAdmin = mergeUniquePosts(p1.data.posts, p2.data.posts);
  assert.equal(mergedAdmin.length, 115, "Two Demo notice pages must reconstruct all 115 unique notices");
  assert.equal(new Set(mergedAdmin.map((n) => n.id)).size, 115);

  const sp1 = await demoStudent.readAcademic({ postKind: "notice", postsLimit: 100 });
  assert.equal(sp1.ok, true);
  assert.equal(sp1.data.posts.length, 100);
  assert.equal(sp1.data.postsPage?.byKind?.notice.hasMore, true);
  const sp2 = await demoStudent.readAcademic({
    postKind: "notice",
    postsLimit: 100,
    postsCursor: sp1.data.postsPage.byKind.notice.nextCursor,
  });
  assert.equal(sp2.ok, true);
  assert.equal(sp2.data.posts.length, 5);
  assert.equal(sp2.data.postsPage?.byKind?.notice.hasMore, false);
  const mergedStudent = mergeUniquePosts(sp1.data.posts, sp2.data.posts);
  assert.equal(mergedStudent.length, 105);
  assert.equal(mergedStudent.some((n) => n.title === "Paginated Notice 001"), false, "Admin/Teacher-only notice must stay hidden from student");

  const pp1 = await demoParent.readAcademic({ studentId: "std-101", postKind: "notice", postsLimit: 100 });
  assert.equal(pp1.ok, true);
  assert.equal(pp1.data.posts.length, 100);
  const pp2 = await demoParent.readAcademic({
    studentId: "std-101",
    postKind: "notice",
    postsLimit: 100,
    postsCursor: pp1.data.postsPage.byKind.notice.nextCursor,
  });
  assert.equal(pp2.ok, true);
  assert.equal(pp2.data.posts.length, 5);

  const duplicateMerge = mergeUniquePosts(p1.data.posts, [...p1.data.posts.slice(0, 5), ...p2.data.posts]);
  assert.equal(duplicateMerge.length, 115, "mergeUniquePosts must preserve order without duplicating overlapping IDs");

  clearAllDemoStorage();
}

console.log("PASS: Phase 2A canonical integration, hygiene, isolation, and RBAC checks verified");
