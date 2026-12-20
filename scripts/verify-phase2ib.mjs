import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require.cache[require.resolve("server-only")] = { exports: {} };
process.env.DATABASE_URL = "postgres://unused:unused@127.0.0.1:1/unused";

const TINY_PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");

function makeFile(name, content, type) {
  return new File([content], name, { type });
}

function checkHygiene(filePath) {
  const src = fs.readFileSync(filePath, "utf8");
  const lines = src.split(/\r?\n/);
  lines.forEach((line, idx) => {
    assert.equal(/^\s*\/\//.test(line) || /\/\*/.test(line), false, `${filePath}:${idx + 1} has code comment`);
    assert.equal(/[\u2013\u2014]/.test(line), false, `${filePath}:${idx + 1} has em/en dash`);
  });
}

for (const fp of [
  "src/lib/homeworkDemoStorage.ts",
  "src/lib/homeworkUiTypes.ts",
  "src/components/dashboard/HomeworkAssignmentsModule.tsx",
  "src/components/dashboard/homework/AssignmentFormModal.tsx",
  "src/components/dashboard/homework/AssignmentDetailPanel.tsx",
  "src/components/dashboard/homework/TeacherReviewPanel.tsx",
  "src/components/dashboard/homework/SubmissionUpload.tsx",
  "src/components/dashboard/homework/AssignmentCard.tsx",
  "src/components/dashboard/homework/SubmissionTimeline.tsx",
  "src/components/dashboard/homework/AssignmentSummaryCards.tsx",
  "src/components/dashboard/homework/AssignmentFilters.tsx",
  "src/components/dashboard/homework/AssignmentStatusBadge.tsx",
  "src/lib/academic/read.ts",
  "src/lib/academic/materials.ts",
  "src/app/api/academic/uploads/presign/route.ts",
  "src/lib/workspace/types.ts",
  "src/lib/workspace/serverAdapter.ts",
  "src/lib/workspace/demoAdapter.ts",
  "src/components/dashboard/StudyMaterialsModule.tsx",
]) {
  checkHygiene(fp);
}

const uiSrc = fs.readFileSync("src/components/dashboard/HomeworkAssignmentsModule.tsx", "utf8");
assert.equal(/useDemoStorage|DEMO_STORAGE_KEYS|SAMPLE_|@\/data\//.test(uiSrc), false, "HomeworkAssignmentsModule must stay adapter-only");

const { createDemoWorkspaceAdapter } = await import("../src/lib/workspace/demoAdapter.ts");
const {
  DEMO_WORKSPACE_CAPABILITIES,
  SERVER_WORKSPACE_CAPABILITIES,
  createServerWorkspaceAdapter,
} = await import("../src/lib/workspace/index.ts");
const { clearAllDemoStorage, DEMO_STORAGE_KEYS, getDemoStorage, setDemoStorage } = await import("../src/lib/demoStorage.ts");
const { SAMPLE_BATCHES } = await import("../src/data/dashboardModulesData.ts");

assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkWorkflow, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkWorkflow, false);
assert.equal(fs.existsSync("src/components/dashboard/StudyMaterialHomeworkPanel.tsx"), false);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkModule, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkModule, true);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkExtendedFields, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkExtendedFields, false);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkMarks, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkMarks, false);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkArchive, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkArchive, false);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsHomeworkUnderReview, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkUnderReview, false);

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
const otherTeacherDemo = createDemoWorkspaceAdapter(() => ({
  userId: "u-other-tch",
  role: "teacher",
  profileId: "tch-farhan",
  name: "Farhan Sir",
}));
const tahaDemo = createDemoWorkspaceAdapter(() => ({
  userId: "u-taha",
  role: "student",
  profileId: "std-101",
  name: "Taha Rahman",
}));
const otherStudentDemo = createDemoWorkspaceAdapter(() => ({
  userId: "u-other-std",
  role: "student",
  profileId: "std-102",
  name: "Other Student",
}));
const unlinkedStudentDemo = createDemoWorkspaceAdapter(() => ({
  userId: "u-unlinked-std",
  role: "student",
  profileId: null,
  name: "Unlinked Student",
}));
const aminaParentDemo = createDemoWorkspaceAdapter(() => ({
  userId: "u-amina",
  role: "parent",
  profileId: "std-101",
  allowedStudentIds: ["std-101"],
  name: "Mrs. Amina Rahman",
}));
const unlinkedParentDemo = createDemoWorkspaceAdapter(() => ({
  userId: "u-unlinked-parent",
  role: "parent",
  profileId: null,
  allowedStudentIds: [],
  name: "Unlinked Parent",
}));

const adminInitial = await adminDemo.readAcademic();
assert.equal(adminInitial.ok, true);
assert.ok(adminInitial.data.batches.length >= 2, "Expected seeded demo batches");
const azharBatch = adminInitial.data.batches.find((b) => b.teacherId === "tch-azhar");
assert.ok(azharBatch, "Expected Azhar batch");
assert.ok(Array.isArray(adminInitial.data.batchRosters) && adminInitial.data.batchRosters.length > 0, "Expected batchRosters for admin");

const tahaInitial = await tahaDemo.readAcademic();
assert.equal(tahaInitial.ok, true);
const tahaBatchId = tahaInitial.data.batches[0]?.id;
assert.ok(tahaBatchId, "Expected Taha enrolled batch");
const tahaOwnerTeacherId = tahaInitial.data.batches[0]?.teacherId;
const ownerTeacherDemo = tahaOwnerTeacherId === "tch-azhar" ? azharDemo : createDemoWorkspaceAdapter(() => ({
  userId: `u-${tahaOwnerTeacherId}`,
  role: "teacher",
  profileId: tahaOwnerTeacherId,
  name: "Batch Teacher",
}));

const badStudentCreate = await tahaDemo.uploadAcademicPost({
  kind: "homework",
  batchId: tahaBatchId,
  title: "Forbidden HW",
  body: "Should fail",
  resourceType: "Assignment",
});
assert.equal(badStudentCreate.ok, false);
assert.equal(badStudentCreate.reason, "forbidden");

const badParentCreate = await aminaParentDemo.uploadAcademicPost({
  kind: "homework",
  batchId: tahaBatchId,
  title: "Forbidden Parent HW",
  body: "Should fail",
  resourceType: "Assignment",
});
assert.equal(badParentCreate.ok, false);
assert.equal(badParentCreate.reason, "forbidden");

const badForeignTeacherCreate = await otherTeacherDemo.uploadAcademicPost({
  kind: "homework",
  batchId: azharBatch.id,
  title: "Cross-teacher HW",
  body: "Should fail",
  resourceType: "Assignment",
});
assert.equal(badForeignTeacherCreate.ok, false);
assert.equal(badForeignTeacherCreate.reason, "forbidden");

const draftCreate = await ownerTeacherDemo.uploadAcademicPost({
  kind: "homework",
  batchId: tahaBatchId,
  title: "Phase 2I-B Quadratic Draft",
  body: "Solve Q1-Q6 showing discriminant derivation.",
  resourceType: "Assignment",
  status: "draft",
  dueOn: "2026-12-28",
  dueTime: "19:30",
  maxMarks: 30,
  submissionType: "text_and_file",
  file: makeFile("quad-sheet.pdf", TINY_PDF, "application/pdf"),
});
assert.equal(draftCreate.ok, true);
const hwId = draftCreate.data.id;

const tahaSeesDraft = await tahaDemo.readAcademic();
assert.equal(tahaSeesDraft.ok, true);
assert.equal(tahaSeesDraft.data.posts.some((p) => p.id === hwId), false, "Student must not see draft assignment");

const badDraftDownload = await tahaDemo.downloadAcademicResource({
  id: hwId,
  scope: "material",
});
assert.equal(badDraftDownload.ok, false);
assert.equal(badDraftDownload.reason, "forbidden");

const badEditMarks = await ownerTeacherDemo.updateAcademicPost({
  id: hwId,
  maxMarks: 999,
});
assert.equal(badEditMarks.ok, false);
assert.equal(badEditMarks.reason, "invalid_request");

const publishedUpdate = await ownerTeacherDemo.updateAcademicPost({
  id: hwId,
  title: "Phase 2I-B Quadratic Set Published",
  status: "published",
  maxMarks: 40,
});
assert.equal(publishedUpdate.ok, true);

const tahaSeesPublished = await tahaDemo.readAcademic();
assert.equal(tahaSeesPublished.ok, true);
const tahaPost = tahaSeesPublished.data.posts.find((p) => p.id === hwId);
assert.ok(tahaPost, "Student must see published assignment for enrolled batch");
assert.equal(tahaPost.title, "Phase 2I-B Quadratic Set Published");
assert.equal(tahaPost.maxMarks, 40);
assert.equal(tahaPost.dueTime, "19:30");

const badParentSubmit = await aminaParentDemo.submitHomework({
  postId: hwId,
  answerText: "Parent attempt",
});
assert.equal(badParentSubmit.ok, false);
assert.equal(badParentSubmit.reason, "forbidden");

const badExeSubmit = await tahaDemo.submitHomework({
  postId: hwId,
  answerText: "Attempt with malware",
  file: makeFile("bad.exe", Buffer.from("MZ"), "application/octet-stream"),
});
assert.equal(badExeSubmit.ok, false);
assert.equal(badExeSubmit.reason, "invalid_request");

const firstSub = await tahaDemo.submitHomework({
  postId: hwId,
  answerText: "First submission attempt with full workings.",
  file: makeFile("taha-solution-v1.pdf", TINY_PDF, "application/pdf"),
});
assert.equal(firstSub.ok, true);
const subId = firstSub.data.id;

const otherStdSubDownload = await otherStudentDemo.downloadAcademicResource({
  id: subId,
  scope: "submission",
});
assert.equal(otherStdSubDownload.ok, false);
assert.equal(otherStdSubDownload.reason, "forbidden");

const parentOtherChildRead = await aminaParentDemo.readAcademic({ studentId: "std-102" });
assert.equal(parentOtherChildRead.ok, false);
assert.equal(parentOtherChildRead.reason, "forbidden");

const unlinkedStdRead = await unlinkedStudentDemo.readAcademic();
assert.equal(unlinkedStdRead.ok, false);
assert.equal(unlinkedStdRead.reason, "incomplete_setup");

const unlinkedParentRead = await unlinkedParentDemo.readAcademic();
assert.equal(unlinkedParentRead.ok, false);
assert.equal(unlinkedParentRead.reason, "incomplete_setup");

const badStudentReview = await tahaDemo.reviewHomework({
  submissionId: subId,
  feedback: "Self grade",
  marksAwarded: 40,
});
assert.equal(badStudentReview.ok, false);
assert.equal(badStudentReview.reason, "forbidden");

const badParentReview = await aminaParentDemo.reviewHomework({
  submissionId: subId,
  feedback: "Parent grade",
  marksAwarded: 40,
});
assert.equal(badParentReview.ok, false);
assert.equal(badParentReview.reason, "forbidden");

const underReview = await ownerTeacherDemo.reviewHomework({
  submissionId: subId,
  status: "under-review",
});
assert.equal(underReview.ok, true);
assert.equal(underReview.data.status, "under-review");

const overMaxMarks = await ownerTeacherDemo.reviewHomework({
  submissionId: subId,
  status: "reviewed",
  feedback: "Too high marks",
  marksAwarded: 45,
});
assert.equal(overMaxMarks.ok, false);
assert.equal(overMaxMarks.reason, "invalid_request");

const reviewed = await ownerTeacherDemo.reviewHomework({
  submissionId: subId,
  status: "reviewed",
  feedback: "Clean derivation and verified roots.",
  marksAwarded: 36,
});
assert.equal(reviewed.ok, true);
assert.equal(reviewed.data.marksAwarded, 36);

const aminaView = await aminaParentDemo.readAcademic({ studentId: "std-101" });
assert.equal(aminaView.ok, true);
const parentSub = aminaView.data.submissions.find((s) => s.id === subId);
assert.ok(parentSub, "Parent must see linked ward submission");
assert.equal(parentSub.marksAwarded, 36);
assert.equal(parentSub.feedback, "Clean derivation and verified roots.");
assert.equal(parentSub.history.length, 3, "Expected submitted -> under-review -> reviewed history");

const resub = await tahaDemo.submitHomework({
  postId: hwId,
  answerText: "Updated resubmission with corrected sign on Q5.",
});
assert.equal(resub.ok, true);
const afterResub = await aminaParentDemo.readAcademic({ studentId: "std-101" });
const resubView = afterResub.data.submissions.find((s) => s.id === subId);
assert.equal(resubView.status, "submitted");
assert.equal(resubView.feedback, null, "Resubmission must clear stale feedback");
assert.equal(resubView.marksAwarded, null, "Resubmission must clear stale marks");
assert.equal(resubView.history.length, 4, "Resubmission must append to history");

const fileOnlyCreate = await ownerTeacherDemo.uploadAcademicPost({
  kind: "homework",
  batchId: tahaBatchId,
  title: "File Only Homework",
  body: "Upload scanned sheet.",
  resourceType: "Assignment",
  status: "published",
  dueOn: "2026-12-29",
  submissionType: "file_only",
});
assert.equal(fileOnlyCreate.ok, true);
const fileOnlyRejectText = await tahaDemo.submitHomework({
  postId: fileOnlyCreate.data.id,
  answerText: "Text only should fail",
});
assert.equal(fileOnlyRejectText.ok, false);
assert.equal(fileOnlyRejectText.reason, "invalid_request");

const archiveRes = await ownerTeacherDemo.updateAcademicPost({ id: hwId, archived: true });
assert.equal(archiveRes.ok, true);
const studentAfterArchive = await tahaDemo.readAcademic();
assert.equal(studentAfterArchive.data.posts.some((p) => p.id === hwId), false, "Archived homework must be hidden from students");
const adminAfterArchive = await adminDemo.readAcademic();
assert.equal(adminAfterArchive.data.posts.find((p) => p.id === hwId)?.archived, true, "Admin must still see archived homework");

const unpubRes = await ownerTeacherDemo.updateAcademicPost({ id: fileOnlyCreate.data.id, status: "draft" });
assert.equal(unpubRes.ok, true);
const studentAfterUnpub = await tahaDemo.readAcademic();
assert.equal(studentAfterUnpub.data.posts.some((p) => p.id === fileOnlyCreate.data.id), false);

const badStudentDelete = await tahaDemo.deleteAcademicPost(hwId);
assert.equal(badStudentDelete.ok, false);
assert.equal(badStudentDelete.reason, "forbidden");

const badParentDelete = await aminaParentDemo.deleteAcademicPost(hwId);
assert.equal(badParentDelete.ok, false);
assert.equal(badParentDelete.reason, "forbidden");

const badForeignTeacherDelete = await otherTeacherDemo.deleteAcademicPost(hwId);
assert.equal(badForeignTeacherDelete.ok, false);
assert.equal(badForeignTeacherDelete.reason, "forbidden");

const delRes = await ownerTeacherDemo.deleteAcademicPost(fileOnlyCreate.data.id);
assert.equal(delRes.ok, true);
const afterDeleteDemoRead = await adminDemo.readAcademic();
assert.equal(afterDeleteDemoRead.data.posts.some((p) => p.id === fileOnlyCreate.data.id), false);

const archivedStdSubDl = await tahaDemo.downloadAcademicResource({
  id: subId,
  scope: "submission",
  downloadUrl: `demo-file://hw-sub:${subId}`,
  studentId: "std-101",
});
assert.equal(archivedStdSubDl.ok, false);
assert.equal(archivedStdSubDl.reason, "forbidden");

const restoreForDl = await ownerTeacherDemo.updateAcademicPost({ id: hwId, archived: false });
assert.equal(restoreForDl.ok, true);

const studentOwnDl = await tahaDemo.downloadAcademicResource({
  id: subId,
  scope: "submission",
  downloadUrl: `demo-file://hw-sub:${subId}`,
  studentId: "std-101",
});
assert.equal(studentOwnDl.ok, true);

const parentWardDl = await aminaParentDemo.downloadAcademicResource({
  id: subId,
  scope: "submission",
  downloadUrl: `demo-file://hw-sub:${subId}`,
  studentId: "std-101",
});
assert.equal(parentWardDl.ok, true);

const parentOtherWardSubDl = await aminaParentDemo.downloadAcademicResource({
  id: subId,
  scope: "submission",
  downloadUrl: `demo-file://hw-sub:${subId}`,
  studentId: "std-102",
});
assert.equal(parentOtherWardSubDl.ok, false);
assert.equal(parentOtherWardSubDl.reason, "forbidden");

const { doesMaterialMatchHomework } = await import("../src/lib/homeworkUiTypes.ts");
const targetHw12 = {
  batchId: "btc-12-phy",
  batchName: "Batch Phy 12",
  className: "Class XII",
  subjectName: "Physics",
};
assert.equal(
  doesMaterialMatchHomework(
    {
      id: "m-wrong-class",
      batchId: "btc-09-phy",
      kind: "material",
      title: "Class IX Motion Notes",
      body: "Notes",
      audience: "all",
      status: "published",
      resourceType: "PDF Notes",
      fileName: null,
      mimeType: null,
      fileSizeBytes: null,
      hasFile: false,
      canManage: false,
      downloadUrl: null,
      dueOn: null,
      publishedAt: "2026-10-01",
      batchName: "Batch Phy 9",
      subjectName: "Physics",
      className: "Class IX",
      authorName: "Faculty",
    },
    targetHw12
  ),
  false,
  "Same-subject material from different class/batch must not match homework"
);
assert.equal(
  doesMaterialMatchHomework(
    {
      id: "m-same-class-other-batch",
      batchId: "btc-12-phy-evening",
      kind: "material",
      title: "Class XII Evening Batch Notes",
      body: "Notes",
      audience: "all",
      status: "published",
      resourceType: "PDF Notes",
      fileName: null,
      mimeType: null,
      fileSizeBytes: null,
      hasFile: false,
      canManage: false,
      downloadUrl: null,
      dueOn: null,
      publishedAt: "2026-10-01",
      batchName: "Batch Phy 12 Evening",
      subjectName: "Physics",
      className: "Class XII",
      authorName: "Faculty",
    },
    targetHw12
  ),
  false,
  "Same-subject same-class material from another batch must not match homework"
);
assert.equal(
  doesMaterialMatchHomework(
    {
      id: "m-multi-batch",
      batchId: "btc-12-phy-a",
      batchIds: ["btc-12-phy-a", "btc-12-phy"],
      kind: "material",
      title: "Optics Multi-Batch Sheet",
      body: "Notes",
      audience: "all",
      status: "published",
      resourceType: "Worksheet",
      fileName: null,
      mimeType: null,
      fileSizeBytes: null,
      hasFile: false,
      canManage: false,
      downloadUrl: null,
      dueOn: null,
      publishedAt: "2026-10-01",
      batchName: "Batch Phy 12A",
      subjectName: "Physics",
      className: "Class XII",
      authorName: "Faculty",
    },
    targetHw12
  ),
  true,
  "Multi-batch material targeting homework batchIds must match"
);
assert.equal(
  doesMaterialMatchHomework(
    {
      id: "m-all-classes-phy",
      batchId: null,
      allClassesBatches: true,
      kind: "material",
      title: "All Classes Physics Formula Compendium",
      body: "Notes",
      audience: "all",
      status: "published",
      resourceType: "Formula Sheet",
      fileName: null,
      mimeType: null,
      fileSizeBytes: null,
      hasFile: false,
      canManage: false,
      downloadUrl: null,
      dueOn: null,
      publishedAt: "2026-10-01",
      batchName: "All Classes - All Batches",
      subjectName: "Physics",
      className: "All Classes",
      authorName: "Admin",
    },
    targetHw12
  ),
  true,
  "All Classes - All Batches material for matching subject must match"
);
assert.equal(
  doesMaterialMatchHomework(
    {
      id: "m-inst-wide-server",
      batchId: null,
      institutionWide: true,
      kind: "material",
      title: "Academic Guidelines",
      body: "Guidelines",
      audience: "all",
      status: "published",
      resourceType: "Handout",
      fileName: null,
      mimeType: null,
      fileSizeBytes: null,
      hasFile: false,
      canManage: false,
      downloadUrl: null,
      dueOn: null,
      publishedAt: "2026-10-01",
      batchName: null,
      subjectName: null,
      className: null,
      authorName: "Admin",
    },
    targetHw12
  ),
  true,
  "Institution-wide material must remain visible across batches"
);
assert.equal(
  doesMaterialMatchHomework(
    {
      id: "m-unbatched-class9",
      batchId: null,
      institutionWide: false,
      allClassesBatches: false,
      kind: "material",
      title: "Class IX All Batches Physics",
      body: "Notes",
      audience: "all",
      status: "published",
      resourceType: "PDF Notes",
      fileName: null,
      mimeType: null,
      fileSizeBytes: null,
      hasFile: false,
      canManage: false,
      downloadUrl: null,
      dueOn: null,
      publishedAt: "2026-10-01",
      batchName: "All Batches in Class IX",
      subjectName: "Physics",
      className: "Class IX",
      authorName: "Admin",
    },
    targetHw12
  ),
  false,
  "Class IX All Batches Physics must not leak into Class XII Physics homework"
);

const auditLogs = getDemoStorage(DEMO_STORAGE_KEYS.AUDIT_LOGS, []);
assert.ok(auditLogs.some((l) => l.entityType === "homework_assignment"), "Expected homework_assignment audit log");
assert.ok(auditLogs.some((l) => l.entityType === "homework_submission"), "Expected homework_submission audit log");

const demoBatchesBefore = getDemoStorage(DEMO_STORAGE_KEYS.BATCHES, SAMPLE_BATCHES);
const demoTargetBatch = demoBatchesBefore.find((b) => b.id === tahaBatchId);
assert.ok(demoTargetBatch, "Expected target batch in demo storage");
const originalDemoTeacherId = demoTargetBatch.teacherId;
const reassignedTeacherId = originalDemoTeacherId === "tch-azhar" ? "tch-farhan" : "tch-azhar";
const newOwnerDemo =
  reassignedTeacherId === "tch-azhar"
    ? azharDemo
    : otherTeacherDemo;
const oldOwnerDemo =
  originalDemoTeacherId === "tch-azhar"
    ? azharDemo
    : ownerTeacherDemo;

const adminCreatedOnBatch = await adminDemo.uploadAcademicPost({
  kind: "homework",
  batchId: tahaBatchId,
  title: "Admin Created Teacher Owned HW",
  body: "Managed by current batch teacher.",
  resourceType: "Assignment",
  status: "published",
  dueOn: "2026-12-30",
});
assert.equal(adminCreatedOnBatch.ok, true);
const adminCreatedHwId = adminCreatedOnBatch.data.id;

const oldOwnerBeforeReassign = await oldOwnerDemo.readAcademic();
const adminHwBeforeReassign = oldOwnerBeforeReassign.data.posts.find((p) => p.id === adminCreatedHwId);
assert.equal(adminHwBeforeReassign?.canManage, true, "Current batch teacher must manage admin-created homework");
assert.ok(adminHwBeforeReassign?.version, "Demo homework post must expose optimistic version");

await setDemoStorage(
  DEMO_STORAGE_KEYS.BATCHES,
  demoBatchesBefore.map((b) => (b.id === tahaBatchId ? { ...b, teacherId: reassignedTeacherId, teacherName: "Reassigned Teacher" } : b))
);
const oldOwnerAfterReassign = await oldOwnerDemo.readAcademic();
assert.equal(
  oldOwnerAfterReassign.data.posts.some((p) => p.id === adminCreatedHwId),
  false,
  "Previous teacher must lose access after batch reassignment"
);
const oldOwnerDeniedEdit = await oldOwnerDemo.updateAcademicPost({
  id: adminCreatedHwId,
  title: "Unauthorized Edit After Reassignment",
});
assert.equal(oldOwnerDeniedEdit.ok, false);
assert.equal(oldOwnerDeniedEdit.reason, "forbidden");

const newOwnerAfterReassign = await newOwnerDemo.readAcademic();
const newOwnerHw = newOwnerAfterReassign.data.posts.find((p) => p.id === adminCreatedHwId);
assert.equal(newOwnerHw?.canManage, true, "Reassigned teacher must gain manage access");
assert.ok(newOwnerHw?.version);
await new Promise((r) => setTimeout(r, 5));
const newOwnerEdit = await newOwnerDemo.updateAcademicPost({
  id: adminCreatedHwId,
  version: newOwnerHw.version,
  title: "Reassigned Teacher Edited Title",
});
assert.equal(newOwnerEdit.ok, true);

const staleDemoEdit = await newOwnerDemo.updateAcademicPost({
  id: adminCreatedHwId,
  version: newOwnerHw.version,
  title: "Stale Overwrite Attempt",
});
assert.equal(staleDemoEdit.ok, false);
assert.equal(staleDemoEdit.reason, "conflict");

await setDemoStorage(
  DEMO_STORAGE_KEYS.BATCHES,
  demoBatchesBefore.map((b) => (b.id === tahaBatchId ? { ...b, status: "upcoming", teacherId: originalDemoTeacherId } : b))
);
const upcomingRead = await adminDemo.readAcademic();
assert.equal(upcomingRead.data.batches.find((b) => b.id === tahaBatchId)?.status, "upcoming");
assert.equal(upcomingRead.data.posts.find((p) => p.id === adminCreatedHwId)?.canManage, false, "Upcoming batch homework must not be manageable");
assert.equal(upcomingRead.data.posts.find((p) => p.id === hwId)?.downloadUrl, null, "Upcoming batch download URL must be suppressed");
const upcomingCreateDenied = await adminDemo.uploadAcademicPost({
  kind: "homework",
  batchId: tahaBatchId,
  title: "Blocked Upcoming HW",
  body: "Should fail clearly",
  resourceType: "Assignment",
});
assert.equal(upcomingCreateDenied.ok, false);
assert.equal(upcomingCreateDenied.reason, "invalid_request");
assert.match(upcomingCreateDenied.error, /Upcoming/i);
const upcomingEditDenied = await adminDemo.updateAcademicPost({
  id: adminCreatedHwId,
  title: "Upcoming Edit",
});
assert.equal(upcomingEditDenied.ok, false);
assert.equal(upcomingEditDenied.reason, "invalid_request");
const upcomingSubmitDenied = await tahaDemo.submitHomework({
  postId: adminCreatedHwId,
  answerText: "Attempt on upcoming batch",
});
assert.equal(upcomingSubmitDenied.ok, false);
assert.equal(upcomingSubmitDenied.reason, "invalid_request");
const upcomingDlDenied = await tahaDemo.downloadAcademicResource({
  id: subId,
  scope: "submission",
  downloadUrl: `demo-file://hw-sub:${subId}`,
  studentId: "std-101",
});
assert.equal(upcomingDlDenied.ok, false);
assert.equal(upcomingDlDenied.reason, "invalid_request");

await setDemoStorage(DEMO_STORAGE_KEYS.BATCHES, demoBatchesBefore);
const demoDelCleanup = await adminDemo.deleteAcademicPost(adminCreatedHwId);
assert.equal(demoDelCleanup.ok, true);
console.log("PASS: Demo homework adapter CRUD, archive, submission history, marks reset, file validation, RBAC, isolation, reassignment, optimistic locking, upcoming consistency, and audit logs verified");

const originalFetch = globalThis.fetch;
let lastFetch;
let mockResponseFn = async () => new Response(JSON.stringify({ ok: true, item: { id: "00000000-0000-4000-8000-000000000901", status: "submitted" } }), { status: 201 });
globalThis.fetch = async (url, init) => {
  lastFetch = { url: String(url), init };
  return mockResponseFn(String(url), init);
};

try {
  const b1 = "00000000-0000-4000-8000-000000000101";
  const s1 = "00000000-0000-4000-8000-000000000201";
  const s2 = "00000000-0000-4000-8000-000000000202";
  const p1 = "00000000-0000-4000-8000-000000000301";
  const subUuid = "00000000-0000-4000-8000-000000000401";

  const srvTeacher = createServerWorkspaceAdapter(() => ({
    userId: "u-tch",
    role: "teacher",
    profileId: "tch-uuid",
    name: "Server Teacher",
  }));
  const srvStudent = createServerWorkspaceAdapter(() => ({
    userId: "u-std",
    role: "student",
    profileId: s1,
    name: "Server Student",
  }));
  const srvParent = createServerWorkspaceAdapter(() => ({
    userId: "u-par",
    role: "parent",
    profileId: s1,
    allowedStudentIds: [s1],
    name: "Server Parent",
  }));

  const denyArchived = await srvTeacher.updateAcademicPost({ id: p1, archived: true });
  assert.equal(denyArchived.ok, false);
  assert.equal(denyArchived.reason, "unsupported_in_server_mode");

  const denyExtendedCreate = await srvTeacher.uploadAcademicPost({
    kind: "homework",
    batchId: b1,
    title: "With max marks",
    body: "Body",
    resourceType: "Assignment",
    maxMarks: 25,
  });
  assert.equal(denyExtendedCreate.ok, false);
  assert.equal(denyExtendedCreate.reason, "unsupported_in_server_mode");

  const denyUnderReview = await srvTeacher.reviewHomework({ submissionId: subUuid, status: "under-review" });
  assert.equal(denyUnderReview.ok, false);
  assert.equal(denyUnderReview.reason, "unsupported_in_server_mode");

  const denyMarks = await srvTeacher.reviewHomework({ submissionId: subUuid, feedback: "Good", marksAwarded: 20 });
  assert.equal(denyMarks.ok, false);
  assert.equal(denyMarks.reason, "unsupported_in_server_mode");

  const badUuidSub = await srvStudent.submitHomework({ postId: "not-a-uuid", answerText: "Answer" });
  assert.equal(badUuidSub.ok, false);
  assert.equal(badUuidSub.reason, "invalid_request");

  const emptySub = await srvStudent.submitHomework({ postId: p1, answerText: "   " });
  assert.equal(emptySub.ok, false);
  assert.equal(emptySub.reason, "invalid_request");

  const okSub = await srvStudent.submitHomework({
    postId: p1,
    answerText: "Solved problems cleanly.",
    file: makeFile("solution.pdf", TINY_PDF, "application/pdf"),
  });
  assert.equal(okSub.ok, true);
  assert.equal(lastFetch.url, "/api/academic/homework");
  assert.ok(lastFetch.init.body instanceof FormData);

  const badParentDl = await srvParent.downloadAcademicResource({
    id: subUuid,
    scope: "submission",
    downloadUrl: `/api/academic/materials/${subUuid}/download?scope=submission&token=abc&studentId=${s2}`,
    studentId: s2,
  });
  assert.equal(badParentDl.ok, false);
  assert.equal(badParentDl.reason, "forbidden");

  mockResponseFn = async () => new Response(JSON.stringify({ ok: true, item: { id: subUuid, status: "reviewed", version: "sub-v2" } }), { status: 200 });
  const okReview = await srvTeacher.reviewHomework({ submissionId: subUuid, feedback: "Great work.", version: "sub-v1" });
  assert.equal(okReview.ok, true);
  assert.equal(okReview.data.status, "reviewed");
  assert.equal(okReview.data.version, "sub-v2");
  assert.equal(JSON.parse(lastFetch.init.body).version, "sub-v1");

  mockResponseFn = async () =>
    new Response(JSON.stringify({ ok: false, reason: "conflict", error: "Submission was modified or reviewed in another session." }), { status: 409 });
  const conflictReview = await srvTeacher.reviewHomework({ submissionId: subUuid, feedback: "Stale review.", version: "sub-v1" });
  assert.equal(conflictReview.ok, false);
  assert.equal(conflictReview.reason, "conflict");

  mockResponseFn = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        batches: [],
        posts: [],
        postsPage: {
          limit: 100,
          kind: "homework",
          hasMore: true,
          nextCursor: "2026-12-01T10:00:00.000Z|00000000-0000-4000-8000-000000000777",
        },
        submissions: [],
        submissionsPage: {
          limit: 300,
          hasMore: true,
          nextCursor: "2026-12-01T09:00:00.000Z|00000000-0000-4000-8000-000000000778",
        },
        events: [],
        assessments: [],
        marks: [],
        remarks: [],
        roster: [],
        dayMarks: [],
        selectedBatch: null,
        date: "2026-12-16",
      }),
      { status: 200 }
    );
  const pagedRead = await srvTeacher.readAcademic({
    postKind: "homework",
    postsCursor: "2026-12-02T10:00:00.000Z|00000000-0000-4000-8000-000000000776",
    postsLimit: 50,
    submissionsCursor: "2026-12-02T09:00:00.000Z|00000000-0000-4000-8000-000000000775",
    submissionsLimit: 150,
  });
  assert.equal(pagedRead.ok, true);
  assert.equal(pagedRead.data.postsPage?.hasMore, true);
  assert.equal(pagedRead.data.submissionsPage?.hasMore, true);
  const sentParams = new URLSearchParams(lastFetch.url.split("?")[1] || "");
  assert.equal(sentParams.get("postKind"), "homework");
  assert.equal(sentParams.get("postsLimit"), "50");
  assert.equal(sentParams.get("submissionsLimit"), "150");
  assert.ok(sentParams.get("postsCursor"));
  assert.ok(sentParams.get("submissionsCursor"));

  mockResponseFn = async () =>
    new Response(JSON.stringify({ ok: false, reason: "conflict", error: "Resource was modified by another session." }), { status: 409 });
  const conflictPostUpdate = await srvTeacher.updateAcademicPost({ id: p1, title: "Stale title", version: "2026-12-16 10:00:00+00" });
  assert.equal(conflictPostUpdate.ok, false);
  assert.equal(conflictPostUpdate.reason, "conflict");
  assert.equal(conflictPostUpdate.error, "Resource was modified by another session.");

  mockResponseFn = async () =>
    new Response(
      JSON.stringify({ ok: true, item: { id: p1, deleted: true, storageCleanupComplete: false, storageCleanupFailedCount: 1 } }),
      { status: 200 }
    );
  const partialDel = await srvTeacher.deleteAcademicPost(p1);
  assert.equal(partialDel.ok, true);
  assert.equal(partialDel.data.id, p1);
  assert.equal(partialDel.data.storageCleanupComplete, false);
  assert.equal(partialDel.data.storageCleanupFailedCount, 1);

  const srvStudentDelDeny = await srvStudent.deleteAcademicPost(p1);
  assert.equal(srvStudentDelDeny.ok, false);
  assert.equal(srvStudentDelDeny.reason, "forbidden");

  const srvParentDelDeny = await srvParent.deleteAcademicPost(p1);
  assert.equal(srvParentDelDeny.ok, false);
  assert.equal(srvParentDelDeny.reason, "forbidden");

  mockResponseFn = async () => new Response(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]), {
    status: 200,
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="my-sol.pdf"' },
  });
  const srvStdSubDl = await srvStudent.downloadAcademicResource({
    id: subUuid,
    scope: "submission",
    downloadUrl: `/api/academic/materials/${subUuid}/download?scope=submission&token=abc&studentId=${s1}`,
    studentId: s1,
  });
  assert.equal(srvStdSubDl.ok, true);

  const srvParentOwnDl = await srvParent.downloadAcademicResource({
    id: subUuid,
    scope: "submission",
    downloadUrl: `/api/academic/materials/${subUuid}/download?scope=submission&token=abc&studentId=${s1}`,
    studentId: s1,
  });
  assert.equal(srvParentOwnDl.ok, true);

  console.log("PASS: Mocked Server adapter homework guards, delete cleanup metadata, FormData submission, review response, and parent download scoping verified");
} finally {
  globalThis.fetch = originalFetch;
}

const { signDownloadToken, verifyDownloadToken } = await import("../src/lib/academic/downloadToken.ts");
const { sanitizeDisplayFileName, validateUploadFile } = await import("../src/lib/academic/fileStorage.ts");

const tok = signDownloadToken("user-a", "res-1", "submission", 60);
assert.equal(verifyDownloadToken(tok, "user-a", "res-1", "submission").ok, true);
assert.equal(verifyDownloadToken(tok, "user-b", "res-1", "submission").ok, false, "Wrong user rejected");
assert.equal(verifyDownloadToken(tok, "user-a", "res-2", "submission").ok, false, "Wrong resource rejected");
assert.equal(verifyDownloadToken(tok, "user-a", "res-1", "material").ok, false, "Wrong scope rejected");
const expiredTok = signDownloadToken("user-a", "res-1", "submission", 1);
await new Promise((r) => setTimeout(r, 1200));
assert.equal(verifyDownloadToken(expiredTok, "user-a", "res-1", "submission").ok, false, "Expired token rejected");

assert.equal(sanitizeDisplayFileName("../../etc/passwd.pdf"), "passwd.pdf");
const validPdfCheck = await validateUploadFile(makeFile("proof.pdf", TINY_PDF, "application/pdf"));
assert.ok(validPdfCheck, "Valid PDF should pass magic bytes check");
const spoofedPdf = await validateUploadFile(makeFile("fake.pdf", Buffer.from("not-a-pdf"), "application/pdf"));
assert.equal(spoofedPdf, null, "Spoofed PDF magic bytes must be rejected");
console.log("PASS: Server download HMAC token scoping, path sanitization, and magic-byte file security verified");

{
  const os = await import("node:os");
  const pathMod = await import("node:path");
  const { academic_posts, homework_submissions } = await import("../src/db/schema/academic.ts");
  const { batches } = await import("../src/db/schema/cohorts.ts");
  const tmpPrivateDir = fs.mkdtempSync(pathMod.join(os.tmpdir(), "aroush-phase2i2a-clean-"));
  const savedPrivDir = process.env.PRIVATE_STORAGE_DIR;
  process.env.PRIVATE_STORAGE_DIR = tmpPrivateDir;
  const materialsPath = require.resolve("../src/lib/academic/materials.ts");
  const dbPath = require.resolve("../src/db/index.ts");
  const fsPath = require.resolve("../src/lib/academic/fileStorage.ts");
  const prevMaterialsCache = require.cache[materialsPath];
  const prevDbCache = require.cache[dbPath];
  const prevFsCache = require.cache[fsPath];
  try {
    const hwIdTarget = "00000000-0000-4000-8000-000000001001";
    const hwIdOther = "00000000-0000-4000-8000-000000001002";
    const matIdOther = "00000000-0000-4000-8000-000000001003";
    const keyPost = "materials/11111111-1111-4111-8111-111111111001.pdf";
    const keySub1 = "submissions/22222222-2222-4222-8222-222222222001.pdf";
    const keySub2 = "submissions/22222222-2222-4222-8222-222222222002.pdf";
    const keyOtherSub = "submissions/33333333-3333-4333-8333-333333333001.pdf";
    const keyOtherMat = "materials/44444444-4444-4444-8444-444444444001.pdf";

    fs.mkdirSync(pathMod.join(tmpPrivateDir, "materials"), { recursive: true });
    fs.mkdirSync(pathMod.join(tmpPrivateDir, "submissions"), { recursive: true });
    for (const k of [keyPost, keySub1, keySub2, keyOtherSub, keyOtherMat]) {
      fs.writeFileSync(pathMod.join(tmpPrivateDir, k), TINY_PDF);
    }

    const dbState = {
      committed: false,
      posts: new Map([
        [hwIdTarget, { id: hwIdTarget, kind: "homework", title: "Target HW", author_id: "00000000-0000-4000-8000-000000000001", batch_id: "00000000-0000-4000-8000-000000000501", storage_key: keyPost, deleted_at: null }],
        [hwIdOther, { id: hwIdOther, kind: "homework", title: "Other HW", author_id: "00000000-0000-4000-8000-000000000001", batch_id: "00000000-0000-4000-8000-000000000501", storage_key: null, deleted_at: null }],
        [matIdOther, { id: matIdOther, kind: "material", title: "Other Mat", author_id: "00000000-0000-4000-8000-000000000001", batch_id: "00000000-0000-4000-8000-000000000501", storage_key: keyOtherMat, deleted_at: null }],
      ]),
      subs: [
        { id: "sub-a", post_id: hwIdTarget, storage_key: keySub1, file_name: "a.pdf", feedback: "Keep history" },
        { id: "sub-b", post_id: hwIdTarget, storage_key: keySub2, file_name: "b.pdf", feedback: null },
        { id: "sub-other", post_id: hwIdOther, storage_key: keyOtherSub, file_name: "other.pdf", feedback: null },
      ],
      failKey: keySub2,
      abortNextTx: false,
      events: [],
      currentTarget: "",
    };

    const realFsMod = require(fsPath);
    const mockFileStorage = {
      ...realFsMod,
      tryRemovePrivateObject: async (storageKey, context) => {
        dbState.events.push(`remove:${storageKey}:${context}:committed=${dbState.committed}`);
        if (!dbState.committed) throw new Error("Storage deletion must only run after DB commit");
        if (storageKey === dbState.failKey) return false;
        const abs = pathMod.join(tmpPrivateDir, storageKey);
        if (fs.existsSync(abs)) fs.rmSync(abs);
        return true;
      },
    };
    const mockDb = {
      transaction: async (fn) => {
        dbState.committed = false;
        const tx = {
          select: () => ({
            from: (tbl) => ({
              where: () => {
                if (tbl === academic_posts) {
                  return {
                    for: async () => {
                      const found = dbState.currentTarget ? dbState.posts.get(dbState.currentTarget) : null;
                      return found && found.deleted_at === null ? [{ ...found }] : [];
                    },
                  };
                }
                if (tbl === homework_submissions) {
                  return {
                    for: async () =>
                      dbState.subs
                        .filter((s) => s.post_id === dbState.currentTarget && s.storage_key)
                        .map((s) => ({ storageKey: s.storage_key })),
                  };
                }
                if (tbl === batches) {
                  return {
                    for: async () => [
                      {
                        id: "00000000-0000-4000-8000-000000000501",
                        teacherId: "00000000-0000-4000-8000-000000000300",
                        status: "active",
                      },
                    ],
                  };
                }
                return { limit: async () => [] };
              },
            }),
          }),
          update: (tbl) => ({
            set: (vals) => ({
              where: () => {
                const runSubUpdate = async () => {
                  const matched = [];
                  if (tbl === homework_submissions) {
                    for (const s of dbState.subs) {
                      if (s.post_id === dbState.currentTarget && s.storage_key) {
                        s.storage_key = vals.storage_key;
                        matched.push({ storageKey: s.storage_key });
                      }
                    }
                  }
                  return matched;
                };
                const thenable = runSubUpdate();
                thenable.returning = async () => {
                  if (tbl === academic_posts) {
                    const row = dbState.posts.get(dbState.currentTarget);
                    if (!row || row.deleted_at !== null) return [];
                    row.deleted_at = "2026-12-16T00:00:00Z";
                    row.storage_key = vals.storage_key;
                    return [{ id: row.id }];
                  }
                  return thenable;
                };
                return thenable;
              },
            }),
          }),
          insert: () => ({
            values: async () => {
              if (dbState.abortNextTx) throw new Error("Simulated transaction abort");
              return [];
            },
          }),
        };
        const out = await fn(tx);
        dbState.committed = true;
        dbState.events.push("commit");
        return out;
      },
    };

    delete require.cache[materialsPath];
    require.cache[dbPath] = { exports: { db: mockDb, pool: {} } };
    require.cache[fsPath] = { exports: mockFileStorage };

    const { deleteAcademicMaterial } = require("../src/lib/academic/materials.ts");
    const adminIdentity = {
      id: "00000000-0000-4000-8000-000000000001",
      role: "academy-admin",
      name: "Admin",
      identifier: "admin@test",
      profile: null,
      children: [],
      profileStatus: "ready",
    };

    dbState.currentTarget = hwIdTarget;
    const partialRes = await deleteAcademicMaterial(hwIdTarget, adminIdentity);
    assert.equal(partialRes.deleted, true);
    assert.equal(partialRes.storageCleanupComplete, false, "Failed submission key cleanup must report incomplete");
    assert.equal(partialRes.storageCleanupFailedCount, 1);
    assert.equal(fs.existsSync(pathMod.join(tmpPrivateDir, keyPost)), false, "Post attachment deleted after commit");
    assert.equal(fs.existsSync(pathMod.join(tmpPrivateDir, keySub1)), false, "Submission 1 file deleted after commit");
    assert.equal(fs.existsSync(pathMod.join(tmpPrivateDir, keySub2)), true, "Mock-failing submission 2 remains on disk");
    assert.equal(fs.existsSync(pathMod.join(tmpPrivateDir, keyOtherSub)), true, "Other homework submission untouched");
    assert.equal(fs.existsSync(pathMod.join(tmpPrivateDir, keyOtherMat)), true, "Other material attachment untouched");
    assert.equal(dbState.subs[0].file_name, "a.pdf", "Soft-deleted submission history metadata preserved");
    assert.equal(dbState.subs[0].feedback, "Keep history");
    assert.equal(dbState.subs[0].storage_key, null, "Submission storage_key cleared after soft delete");
    assert.equal(dbState.events.every((e) => !e.includes("committed=false")), true, "Storage delete must never run before DB commit");

    dbState.currentTarget = matIdOther;
    dbState.abortNextTx = true;
    await assert.rejects(() => deleteAcademicMaterial(matIdOther, adminIdentity), /Simulated transaction abort/);
    assert.equal(fs.existsSync(pathMod.join(tmpPrivateDir, keyOtherMat)), true, "Aborted DB tx must never delete storage object");

    console.log("PASS: deleteAcademicMaterial submission cleanup, partial-failure handling, post-commit ordering, and unrelated file isolation verified");
  } finally {
    if (prevMaterialsCache) require.cache[materialsPath] = prevMaterialsCache;
    else delete require.cache[materialsPath];
    if (prevDbCache) require.cache[dbPath] = prevDbCache;
    else delete require.cache[dbPath];
    if (prevFsCache) require.cache[fsPath] = prevFsCache;
    else delete require.cache[fsPath];
    if (savedPrivDir === undefined) delete process.env.PRIVATE_STORAGE_DIR;
    else process.env.PRIVATE_STORAGE_DIR = savedPrivDir;
    fs.rmSync(tmpPrivateDir, { recursive: true, force: true });
  }
}

console.log("SKIPPED-DB: TEST_DATABASE_URL is not configured; live PostgreSQL homework CRUD tests not executed");
