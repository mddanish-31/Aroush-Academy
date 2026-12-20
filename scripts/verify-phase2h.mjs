import assert from "node:assert/strict";
import crypto from "node:crypto";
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

const UI_FORBIDDEN = [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /demoStorage/,
  /auditService/,
  /\bfetch\s*\(/,
  /ServerAcademic/,
  /tch-azhar/,
  /std-101/,
];

checkHygiene("src/lib/studyMaterialUtils.ts", UI_FORBIDDEN);
checkHygiene("src/lib/workspace/useAcademicKindPagination.ts", UI_FORBIDDEN);
checkHygiene("src/lib/workspace/index.ts", [/@\/data\//, /SAMPLE_/, /\bfetch\s*\(/]);
checkHygiene("src/components/dashboard/StudyMaterialModals.tsx", UI_FORBIDDEN);
checkHygiene("src/components/dashboard/StudyMaterialsModule.tsx", UI_FORBIDDEN);
checkHygiene("src/components/dashboard/ServerWorkspaceContent.tsx", [
  /@\/data\//,
  /useDemoStorage/,
  /DEMO_STORAGE_KEYS/,
  /SAMPLE_/,
  /DemoDashboardContent/,
]);
checkHygiene("src/lib/workspace/serverAdapter.ts", [
  /@\/data\//,
  /demoStorage/,
  /demoAccounts/,
  /demoAuthAdapter/,
]);
checkHygiene("src/lib/workspace/capabilities.ts");
checkHygiene("src/lib/workspace/types.ts");
checkHygiene("src/lib/workspace/httpClient.ts");
checkHygiene("src/lib/academic/materials.ts");
checkHygiene("src/lib/academic/read.ts");
checkHygiene("src/app/api/academic/materials/[id]/download/route.ts");

assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/ServerAcademic.tsx")), true);
assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/ServerMaterialsView.tsx")), true);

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
const origSessionSecret = process.env.SESSION_SECRET;
const origFileSecret = process.env.FILE_SIGNING_SECRET;
const origUploadDir = process.env.PRIVATE_STORAGE_DIR;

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

const TINY_PDF = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 37, 69, 79, 70, 10]);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

try {
  const { createDemoWorkspaceAdapter } = await import("../src/lib/workspace/demoAdapter.ts");
  const {
    DEMO_WORKSPACE_CAPABILITIES,
    SERVER_WORKSPACE_CAPABILITIES,
    createServerWorkspaceAdapter,
  } = await import("../src/lib/workspace/index.ts");
  const { clearAllDemoStorage } = await import("../src/lib/demoStorage.ts");

  assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsMultiBatchMaterials, true);
  assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsInstitutionWideMaterials, true);
  assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsMultiBatchMaterials, true);
  assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsInstitutionWideMaterials, true);
  assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkWorkflow, false);
  assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkWorkflow, false);
  assert.equal(fs.existsSync(path.join(root, "src/components/dashboard/StudyMaterialHomeworkPanel.tsx")), false);

  clearAllDemoStorage();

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
  const tahaDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-101",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));
  const commerceDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-std-103",
    role: "student",
    profileId: "std-103",
    allowedStudentIds: ["std-103"],
    name: "Zayd Siddiqui",
  }));
  const aminaParentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-par-101",
    role: "parent",
    profileId: null,
    allowedStudentIds: ["std-101"],
    name: "Mrs. Amina Rahman",
  }));
  const unlinkedParentDemo = createDemoWorkspaceAdapter(() => ({
    userId: "u-par-empty",
    role: "parent",
    profileId: null,
    allowedStudentIds: [],
    name: "Unlinked Parent",
  }));

  const badBatchUpload = await adminDemo.uploadAcademicPost({
    kind: "material",
    batchIds: ["btc-alpha", "btc-does-not-exist"],
    title: "Invalid Target",
    body: "Should reject invalid batchIds",
    resourceType: "PDF Notes",
    status: "published",
  });
  assert.equal(badBatchUpload.ok, false);
  assert.equal(badBatchUpload.reason, "invalid_request");

  const pdfFile = new File([TINY_PDF], "quadratics.pdf", { type: "application/pdf" });
  const multiUpload = await adminDemo.uploadAcademicPost({
    kind: "material",
    batchIds: ["btc-alpha", "btc-sci"],
    title: "Phase 2H Multi-Batch Guide",
    body: "Covers Alpha and Science batches.",
    resourceType: "PDF Notes",
    status: "published",
    audience: "all",
    file: pdfFile,
  });
  assert.equal(multiUpload.ok, true, "Admin multi-batch upload should succeed");
  assert.equal(multiUpload.data.createdIds?.length, 2, "Multi-batch upload must create 2 distinct batch posts");

  const wideParentUpload = await adminDemo.uploadAcademicPost({
    kind: "material",
    institutionWide: true,
    title: "Parent Orientation Notice PDF",
    body: "Institution-wide circular for parents.",
    resourceType: "Reference",
    status: "published",
    audience: "parents",
    file: new File([TINY_PDF], "parent-notice.pdf", { type: "application/pdf" }),
  });
  assert.equal(wideParentUpload.ok, true, "Admin institution-wide upload should succeed");

  const teacherWideDeny = await azharDemo.uploadAcademicPost({
    kind: "material",
    institutionWide: true,
    title: "Unauthorized Teacher Wide",
    body: "Should be blocked",
    resourceType: "PDF Notes",
    status: "published",
  });
  assert.equal(teacherWideDeny.ok, false);
  assert.equal(teacherWideDeny.reason, "forbidden");

  const teacherWrongBatchDeny = await azharDemo.uploadAcademicPost({
    kind: "material",
    batchId: "btc-comm",
    title: "Unauthorized Commerce Batch",
    body: "Should be blocked",
    resourceType: "PDF Notes",
    status: "published",
  });
  assert.equal(teacherWrongBatchDeny.ok, false);
  assert.equal(teacherWrongBatchDeny.reason, "forbidden");

  const teacherOwnDraft = await azharDemo.uploadAcademicPost({
    kind: "material",
    batchId: "btc-alpha",
    title: "Azhar Draft Worksheet",
    body: "Hidden draft problems",
    resourceType: "Worksheet",
    status: "draft",
    audience: "students",
    file: new File([TINY_PDF], "draft-ws.pdf", { type: "application/pdf" }),
  });
  assert.equal(teacherOwnDraft.ok, true, "Teacher upload to own batch succeeds");

  const royEditAzharDeny = await royDemo.updateAcademicPost({
    id: teacherOwnDraft.data.id,
    title: "Hijacked Title",
  });
  assert.equal(royEditAzharDeny.ok, false);
  assert.equal(royEditAzharDeny.reason, "forbidden");

  const royDeleteAzharDeny = await royDemo.deleteAcademicPost(teacherOwnDraft.data.id);
  assert.equal(royDeleteAzharDeny.ok, false);
  assert.equal(royDeleteAzharDeny.reason, "forbidden");

  const tahaRead1 = await tahaDemo.readAcademic({ studentId: "std-101" });
  assert.equal(tahaRead1.ok, true);
  assert.ok(tahaRead1.data.catalog?.student?.id === "std-101");
  assert.equal(
    tahaRead1.data.posts.some((p) => p.title === "Phase 2H Multi-Batch Guide" && p.batchName === "Batch Alpha (Class IX-X)"),
    true,
    "Enrolled student sees Batch Alpha copy"
  );
  assert.equal(
    tahaRead1.data.posts.some((p) => p.id === teacherOwnDraft.data.id),
    false,
    "Draft material must be hidden from student"
  );
  assert.equal(
    tahaRead1.data.posts.some((p) => p.id === wideParentUpload.data.id),
    false,
    "Parents-only institution-wide material must be hidden from student"
  );

  const aminaRead = await aminaParentDemo.readAcademic({ studentId: "std-101" });
  assert.equal(aminaRead.ok, true);
  assert.equal(
    aminaRead.data.posts.some((p) => p.id === wideParentUpload.data.id),
    true,
    "Parent sees parents-only institution-wide material"
  );
  assert.equal(
    aminaRead.data.posts.some((p) => p.id === teacherOwnDraft.data.id),
    false,
    "Parent must not see draft material"
  );

  const commerceRead = await commerceDemo.readAcademic({ studentId: "std-103" });
  assert.equal(commerceRead.ok, true);
  assert.equal(
    commerceRead.data.posts.some((p) => p.title === "Phase 2H Multi-Batch Guide"),
    false,
    "Non-enrolled Class XII Commerce student must not see Class IX-X guide"
  );

  const publishTeacherDraft = await azharDemo.updateAcademicPost({
    id: teacherOwnDraft.data.id,
    status: "published",
  });
  assert.equal(publishTeacherDraft.ok, true);

  const tahaRead2 = await tahaDemo.readAcademic({ studentId: "std-101" });
  assert.equal(tahaRead2.ok, true);
  assert.equal(
    tahaRead2.data.posts.some((p) => p.id === teacherOwnDraft.data.id),
    true,
    "Published worksheet appears for enrolled student"
  );

  const tahaDownloadOk = await tahaDemo.downloadAcademicResource({
    id: teacherOwnDraft.data.id,
    studentId: "std-101",
    inline: true,
  });
  assert.equal(tahaDownloadOk.ok, true, "Enrolled student can preview/download binary");
  assert.equal(tahaDownloadOk.data.fileName, "draft-ws.pdf");

  const commerceDownloadDeny = await commerceDemo.downloadAcademicResource({
    id: teacherOwnDraft.data.id,
    studentId: "std-103",
    inline: false,
  });
  assert.equal(commerceDownloadDeny.ok, false);
  assert.equal(commerceDownloadDeny.reason, "forbidden");

  const aminaWrongStudentDeny = await aminaParentDemo.downloadAcademicResource({
    id: teacherOwnDraft.data.id,
    studentId: "std-103",
    inline: false,
  });
  assert.equal(aminaWrongStudentDeny.ok, false);
  assert.equal(aminaWrongStudentDeny.reason, "forbidden");

  const unlinkedRead = await unlinkedParentDemo.readAcademic({});
  assert.equal(unlinkedRead.ok, false);
  assert.equal(unlinkedRead.reason, "incomplete_setup");

  const typeSaveRes = await adminDemo.saveResourceTypes(["PDF Notes", "Worksheet", "Lab Manual"]);
  assert.equal(typeSaveRes.ok, true);
  assert.deepEqual(typeSaveRes.data, ["PDF Notes", "Worksheet", "Lab Manual"]);
  const teacherTypeDeny = await azharDemo.saveResourceTypes(["Hacked Type"]);
  assert.equal(teacherTypeDeny.ok, false);
  assert.equal(teacherTypeDeny.reason, "forbidden");

  const badExtDeny = await azharDemo.uploadAcademicPost({
    kind: "material",
    batchId: "btc-alpha",
    title: "Bad Exe",
    body: "Bad",
    resourceType: "PDF Notes",
    status: "published",
    file: new File([new Uint8Array([77, 90])], "evil.exe", { type: "application/x-msdownload" }),
  });
  assert.equal(badExtDeny.ok, false);
  assert.equal(badExtDeny.reason, "invalid_request");

  const oversizedDeny = await azharDemo.uploadAcademicPost({
    kind: "material",
    batchId: "btc-alpha",
    title: "Too Big",
    body: "Big",
    resourceType: "PDF Notes",
    status: "published",
    file: new File([new Uint8Array(16 * 1024 * 1024)], "huge.pdf", { type: "application/pdf" }),
  });
  assert.equal(oversizedDeny.ok, false);
  assert.equal(oversizedDeny.reason, "invalid_request");

  const deleteAlphaCopy = await azharDemo.deleteAcademicPost(teacherOwnDraft.data.id);
  assert.equal(deleteAlphaCopy.ok, true);
  const tahaRead3 = await tahaDemo.readAcademic({ studentId: "std-101" });
  assert.equal(tahaRead3.data.posts.some((p) => p.id === teacherOwnDraft.data.id), false);

  const pythonUpload = await adminDemo.uploadAcademicPost({
    kind: "material",
    allClassesBatches: true,
    subjectName: "Computer Science",
    title: "python",
    body: "test",
    resourceType: "PDF Notes",
    status: "published",
    audience: "all",
    teacherId: "tch-azhar",
    file: new File([TINY_PDF], "Python Programming.pdf", { type: "application/pdf" }),
  });
  assert.equal(pythonUpload.ok, true, "Admin All Classes - All Batches upload of python must succeed");

  const tahaAfterPython = await tahaDemo.readAcademic({ studentId: "std-101" });
  assert.equal(tahaAfterPython.ok, true);
  const pythonPostForTaha = tahaAfterPython.data.posts.find((p) => p.id === pythonUpload.data.id);
  assert.ok(pythonPostForTaha, "Published All Classes - All Batches python material must be visible to Taha");
  assert.equal(pythonPostForTaha.institutionWide, false, "All Classes - All Batches must not force institutionWide: true");
  assert.equal(pythonPostForTaha.allClassesBatches, true);

  const tahaMatTitles = new Set(tahaAfterPython.data.posts.filter((p) => p.kind === "material").map((p) => p.title));
  assert.equal(tahaMatTitles.has("Class X Mathematics - Coordinate Geometry Master Formula Guide"), true);
  assert.equal(tahaMatTitles.has("Class XII Higher Mathematics - Integration Techniques & Standard Forms"), false);
  assert.equal(tahaMatTitles.has("Class XI-XII Accountancy - Partnership Fundamentals & Reconstitution"), false);

  const pythonDownloadForTaha = await tahaDemo.downloadAcademicResource({
    id: pythonUpload.data.id,
    studentId: "std-101",
    inline: false,
  });
  assert.equal(pythonDownloadForTaha.ok, true);
  assert.equal(pythonDownloadForTaha.data.fileName, "Python Programming.pdf");

  const royAfterPython = await royDemo.readAcademic({});
  assert.equal(royAfterPython.ok, true);
  assert.equal(royAfterPython.data.posts.some((p) => p.id === pythonUpload.data.id), true, "All Classes - All Batches audience:all is visible to teachers");

  const studentsOnlyAllClasses = await adminDemo.uploadAcademicPost({
    kind: "material",
    allClassesBatches: true,
    subjectName: "Computer Science",
    title: "python-students-only",
    body: "Students only test",
    resourceType: "PDF Notes",
    status: "published",
    audience: "students",
  });
  assert.equal(studentsOnlyAllClasses.ok, true);
  assert.equal((await tahaDemo.readAcademic({ studentId: "std-101" })).data.posts.some((p) => p.id === studentsOnlyAllClasses.data.id), true);
  assert.equal((await aminaParentDemo.readAcademic({ studentId: "std-101" })).data.posts.some((p) => p.id === studentsOnlyAllClasses.data.id), false);

  const draftAllClasses = await adminDemo.uploadAcademicPost({
    kind: "material",
    allClassesBatches: true,
    subjectName: "Computer Science",
    title: "python-draft",
    body: "Draft test",
    resourceType: "PDF Notes",
    status: "draft",
    audience: "all",
  });
  assert.equal(draftAllClasses.ok, true);
  assert.equal((await tahaDemo.readAcademic({ studentId: "std-101" })).data.posts.some((p) => p.id === draftAllClasses.data.id), false);
  assert.equal((await aminaParentDemo.readAcademic({ studentId: "std-101" })).data.posts.some((p) => p.id === draftAllClasses.data.id), false);

  const { isMaterialVisibleToRole } = await import("../src/lib/studyMaterialStorage.ts");
  const { DEMO_STORAGE_KEYS, getDemoStorage, setDemoStorage } = await import("../src/lib/demoStorage.ts");
  const legacyPython = {
    id: "mat-python-legacy",
    title: "python",
    subject: "Computer Science",
    classGrade: "All Classes",
    batchId: "",
    batchIds: [],
    batchName: "All Classes – All Batches",
    type: "PDF Notes",
    size: "1 KB",
    uploadedBy: "Azhar Sir",
    teacherId: "tch-azhar",
    date: "2026-12-15",
    description: "test",
    status: "published",
    audience: "all",
    institutionWide: false,
    fileName: "Python Programming.pdf",
    hasPhysicalFile: true,
  };
  const specificBatchFalseAllClasses = {
    ...legacyPython,
    id: "mat-comm-specific",
    batchId: "btc-comm",
    batchName: "Batch Commerce (Class XI-XII)",
  };
  const existingStored = getDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, []);
  setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, [legacyPython, specificBatchFalseAllClasses, ...existingStored]);
  const tahaLegacyReload = await tahaDemo.readAcademic({ studentId: "std-101" });
  assert.equal(tahaLegacyReload.data.posts.some((p) => p.id === "mat-python-legacy"), true, "Legacy persisted python record appears on reload");
  assert.equal(tahaLegacyReload.data.posts.some((p) => p.id === "mat-comm-specific"), false, "Specific batch btc-comm must stay hidden even if classGrade is All Classes");
  assert.equal(
    isMaterialVisibleToRole(legacyPython, "student", { student: null, enrolledSubjects: [], enrolledBatches: [] }),
    false,
    "Unlinked student still blocked from All Classes - All Batches"
  );

  clearAllDemoStorage();
  console.log("PASS: Demo workspace Study Materials RBAC, multi-batch, institution-wide, All Classes - All Batches python regression, audience, download, and file validation verified");

  let lastServerFetch = null;
  let serverMock = null;
  globalThis.fetch = async (input, init) => {
    lastServerFetch = { url: String(input), init };
    return serverMock(String(input), init);
  };

  const serverAdmin = createServerWorkspaceAdapter(() => ({
    userId: uuid(1),
    role: "academy-admin",
    profileId: null,
    name: "Server Admin",
  }));
  const serverTeacher = createServerWorkspaceAdapter(() => ({
    userId: uuid(2),
    role: "teacher",
    profileId: uuid(20),
    name: "Server Teacher",
  }));
  const serverParent = createServerWorkspaceAdapter(() => ({
    userId: uuid(3),
    role: "parent",
    profileId: null,
    allowedStudentIds: [uuid(101)],
    name: "Server Parent",
  }));

  serverMock = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        id: uuid(500),
        createdIds: [uuid(500), uuid(501)],
      }),
      { status: 201 }
    );

  const srvMulti = await serverAdmin.uploadAcademicPost({
    kind: "material",
    batchIds: [uuid(301), uuid(302)],
    title: "Server Multi Batch PDF",
    body: "Algebra sheet",
    resourceType: "Worksheet",
    status: "published",
    audience: "students",
    file: pdfFile,
  });
  assert.equal(srvMulti.ok, true);
  assert.deepEqual(srvMulti.data.createdIds, [uuid(500), uuid(501)]);
  assert.equal(lastServerFetch.init.body.get("audience"), "students");
  assert.equal(lastServerFetch.init.body.get("batchIds"), JSON.stringify([uuid(301), uuid(302)]));

  const srvWideAdmin = await serverAdmin.uploadAcademicPost({
    kind: "material",
    institutionWide: true,
    title: "Server Wide Handbook",
    body: "Rules",
    resourceType: "Reference",
    status: "published",
    audience: "all",
  });
  assert.equal(srvWideAdmin.ok, true);
  assert.equal(lastServerFetch.init.body.get("institutionWide"), "true");

  const srvAllClassesAdmin = await serverAdmin.uploadAcademicPost({
    kind: "material",
    allClassesBatches: true,
    title: "python",
    body: "test",
    resourceType: "PDF Notes",
    status: "published",
    audience: "all",
  });
  assert.equal(srvAllClassesAdmin.ok, true);
  assert.equal(lastServerFetch.init.body.get("allClassesBatches"), "true");

  const srvTeacherWideDeny = await serverTeacher.uploadAcademicPost({
    kind: "material",
    institutionWide: true,
    title: "Teacher Wide Block",
    body: "Blocked",
    resourceType: "Reference",
    status: "published",
  });
  assert.equal(srvTeacherWideDeny.ok, false);
  assert.equal(srvTeacherWideDeny.reason, "forbidden");

  const srvTeacherAllClassesDeny = await serverTeacher.uploadAcademicPost({
    kind: "material",
    allClassesBatches: true,
    title: "Teacher All Classes Block",
    body: "Blocked",
    resourceType: "PDF Notes",
    status: "published",
  });
  assert.equal(srvTeacherAllClassesDeny.ok, false);
  assert.equal(srvTeacherAllClassesDeny.reason, "forbidden");

  const srvUpdateAudience = await serverAdmin.updateAcademicPost({
    id: uuid(500),
    status: "draft",
    audience: "parents",
    institutionWide: true,
  });
  assert.equal(srvUpdateAudience.ok, true);
  assert.ok(lastServerFetch.init.body instanceof FormData, "Audience/scope change must use full multipart path, not status-only JSON");
  assert.equal(lastServerFetch.init.body.get("audience"), "parents");
  assert.equal(lastServerFetch.init.body.get("institutionWide"), "true");

  serverMock = async () =>
    new Response(TINY_PDF, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="guide.pdf"',
      },
    });
  const srvParentDl = await serverParent.downloadAcademicResource({
    id: uuid(500),
    downloadUrl: `/api/academic/materials/${uuid(500)}/download?token=abc&studentId=${uuid(101)}`,
    fileName: "guide.pdf",
    inline: true,
  });
  assert.equal(srvParentDl.ok, true);
  assert.equal(lastServerFetch.url, `/api/academic/materials/${uuid(500)}/download?token=abc&studentId=${uuid(101)}&disposition=inline`);
  assert.equal(lastServerFetch.init.credentials, "same-origin");

  const srvParentSpoof = await serverParent.downloadAcademicResource({
    id: uuid(500),
    downloadUrl: `/api/academic/materials/${uuid(500)}/download?token=abc&studentId=${uuid(999)}`,
    fileName: "guide.pdf",
    inline: false,
  });
  assert.equal(srvParentSpoof.ok, false);
  assert.equal(srvParentSpoof.reason, "forbidden");

  serverMock = async () =>
    new Response(JSON.stringify({ ok: false, reason: "token_expired", error: "Expired" }), { status: 403 });
  const srvExpired = await serverTeacher.downloadAcademicResource({
    id: uuid(500),
    downloadUrl: `/api/academic/materials/${uuid(500)}/download?token=old`,
    inline: true,
  });
  assert.equal(srvExpired.ok, false);
  assert.equal(srvExpired.reason, "token_expired");

  process.env.NEXT_PUBLIC_AUTH_MODE = "server";
  process.env.DATABASE_URL = "postgres://unused:unused@127.0.0.1:1/unused";
  process.env.SESSION_SECRET = "0123456789abcdef0123456789abcdef";
  process.env.FILE_SIGNING_SECRET = "0123456789abcdef0123456789abcdef";
  const tmpUpload = path.resolve(root, ".tmp-phase2h-uploads");
  process.env.PRIVATE_STORAGE_DIR = tmpUpload;
  try {
    const { signDownloadToken, verifyDownloadToken } = await import("../src/lib/academic/downloadToken.ts");
    const { savePrivateUpload, validateUploadFile } = await import("../src/lib/academic/fileStorage.ts");
    const downloadRoute = await import("../src/app/api/academic/materials/[id]/download/route.ts");

    const tok = signDownloadToken(uuid(10), uuid(777), "material");
    assert.deepEqual(verifyDownloadToken(tok, uuid(10), uuid(777), "material"), { ok: true });
    assert.deepEqual(verifyDownloadToken(tok, uuid(99), uuid(777), "material"), { ok: false, reason: "invalid" });
    assert.deepEqual(verifyDownloadToken(tok, uuid(10), uuid(778), "material"), { ok: false, reason: "invalid" });

    const expiredPayload = Buffer.from(
      JSON.stringify({
        u: uuid(10),
        r: uuid(777),
        s: "material",
        exp: Math.floor(Date.now() / 1000) - 60,
      })
    ).toString("base64url");
    const expiredSig = crypto
      .createHmac("sha256", process.env.FILE_SIGNING_SECRET)
      .update(expiredPayload)
      .digest("base64url");
    assert.deepEqual(verifyDownloadToken(`${expiredPayload}.${expiredSig}`, uuid(10), uuid(777), "material"), { ok: false, reason: "expired" });

    const spoofedMagic = await validateUploadFile(
      new File([Buffer.from("MZ-NOT-A-PDF")], "spoofed.pdf", { type: "application/pdf" })
    );
    assert.equal(spoofedMagic, null, "Spoofed extension without valid PDF magic bytes must be rejected");

    const validatedReal = await validateUploadFile(
      new File([TINY_PDF], "test.pdf", { type: "application/pdf" })
    );
    assert.ok(validatedReal && validatedReal.ext === ".pdf");
    const savedKey = await savePrivateUpload("materials", validatedReal);
    assert.ok(savedKey && savedKey.startsWith("materials/") && !savedKey.startsWith("public"));

    const unauthDl = await downloadRoute.GET(
      new NextRequest(`http://localhost:3000/api/academic/materials/${uuid(777)}/download?token=${tok}`),
      { params: Promise.resolve({ id: uuid(777) }) }
    );
    assert.equal(unauthDl.status, 401);
  } finally {
    fs.rmSync(tmpUpload, { recursive: true, force: true });
  }

  {
    const { setDemoStorage } = await import("../src/lib/demoStorage.ts");
    const { mergeUniquePosts } = await import("../src/lib/workspace/useAcademicKindPagination.ts");
    clearAllDemoStorage();
    const massMaterials = [
      {
        id: "mat-pag-wide",
        title: "All Classes Wide Paginated Python",
        description: "Older institution-wide guide sitting on page 2.",
        subject: "Computer Science",
        classGrade: "All Classes",
        type: "PDF Notes",
        batchId: "All Batches",
        batchName: "All Classes - All Batches",
        teacherId: "tch-azhar",
        uploadedBy: "Azhar Sir",
        date: "2026-08-01",
        status: "published",
        audience: "all",
        institutionWide: true,
        attachmentName: "python-wide.pdf",
        attachmentType: "application/pdf",
        attachmentSize: 2048,
      },
      ...Array.from({ length: 114 }, (_, idx) => {
        const num = String(idx + 1).padStart(3, "0");
        const day = 1 + Math.floor(idx / 5);
        const isCommerceOnly = idx < 2;
        const isDraft = idx >= 2 && idx < 6;
        return {
          id: `mat-pag-${num}`,
          title: `Mass Study Material ${num}`,
          description: `Material body ${num}`,
          subject: isCommerceOnly ? "Accountancy" : "Mathematics",
          classGrade: isCommerceOnly ? "XII (Commerce)" : "IX-X",
          type: "PDF Notes",
          batchId: isCommerceOnly ? "btc-com" : "btc-alpha",
          batchName: isCommerceOnly ? "Batch Commerce (Class XII)" : "Batch Alpha (Class IX-X)",
          teacherId: "tch-azhar",
          uploadedBy: "Azhar Sir",
          date: `2026-09-${String(day).padStart(2, "0")}`,
          status: isDraft ? "draft" : "published",
          audience: "all",
          institutionWide: false,
          attachmentName: `mat-${num}.pdf`,
          attachmentType: "application/pdf",
          attachmentSize: 1024,
        };
      }),
    ];
    setDemoStorage(DEMO_STORAGE_KEYS.STUDY_MATERIALS, massMaterials);

    const mp1 = await adminDemo.readAcademic({ postKind: "material", postsLimit: 100 });
    assert.equal(mp1.ok, true);
    assert.equal(mp1.data.posts.length, 100);
    assert.equal(mp1.data.postsPage?.byKind?.material.hasMore, true);
    const mp2 = await adminDemo.readAcademic({
      postKind: "material",
      postsLimit: 100,
      postsCursor: mp1.data.postsPage.byKind.material.nextCursor,
    });
    assert.equal(mp2.ok, true);
    assert.equal(mp2.data.posts.length, 15);
    assert.equal(mp2.data.postsPage?.byKind?.material.hasMore, false);
    const adminMerged = mergeUniquePosts(mp1.data.posts, mp2.data.posts);
    assert.equal(adminMerged.length, 115);

    const stp1 = await tahaDemo.readAcademic({ studentId: "std-101", postKind: "material", postsLimit: 100 });
    assert.equal(stp1.ok, true);
    assert.equal(stp1.data.posts.length, 100);
    assert.equal(stp1.data.postsPage?.byKind?.material.hasMore, true);
    const stp2 = await tahaDemo.readAcademic({
      studentId: "std-101",
      postKind: "material",
      postsLimit: 100,
      postsCursor: stp1.data.postsPage.byKind.material.nextCursor,
    });
    assert.equal(stp2.ok, true);
    assert.equal(stp2.data.posts.length, 9);
    assert.equal(stp2.data.postsPage?.byKind?.material.hasMore, false);
    const studentMerged = mergeUniquePosts(stp1.data.posts, stp2.data.posts);
    assert.equal(studentMerged.length, 109, "Student receives 108 alpha published + 1 institution-wide guide, excluding 2 Commerce and 4 Drafts");
    assert.ok(stp2.data.posts.some((p) => p.id === "mat-pag-wide"), "Page 2 must preserve All Classes - All Batches material for eligible student");
    clearAllDemoStorage();
  }

  console.log("PASS: Server adapter, multipart audience/institution-wide paths, HMAC token verification, and download security headers verified");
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
  if (origSessionSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = origSessionSecret;
  if (origFileSecret === undefined) delete process.env.FILE_SIGNING_SECRET;
  else process.env.FILE_SIGNING_SECRET = origFileSecret;
  if (origUploadDir === undefined) delete process.env.PRIVATE_STORAGE_DIR;
  else process.env.PRIVATE_STORAGE_DIR = origUploadDir;
}
