import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import {
  DEMO_WORKSPACE_CAPABILITIES,
  SERVER_WORKSPACE_CAPABILITIES,
  createServerWorkspaceAdapter,
  formatPaise,
  isValidCalendarDate,
  isValidPaise,
  parsePaiseInput,
  rupeesToPaise,
} from "../src/lib/workspace/index.ts";
import { clearAllDemoStorage } from "../src/lib/demoStorage.ts";

const workspaceRoot = process.cwd();

for (const relPath of [
  "src/lib/workspace/serverAdapter.ts",
  "src/lib/workspace/ServerWorkspaceProvider.tsx",
  "src/lib/workspace/httpClient.ts",
  "src/lib/workspace/money.ts",
  "src/lib/workspace/capabilities.ts",
]) {
  const source = fs.readFileSync(path.join(workspaceRoot, relPath), "utf8");
  assert.equal(source.includes("@/data/"), false, `${relPath} must never import sample data`);
  assert.equal(source.includes("demoStorage"), false, `${relPath} must never import demoStorage`);
  assert.equal(source.includes("demoAccounts"), false, `${relPath} must never import demoAccounts`);
  assert.equal(source.includes("demoAuthAdapter"), false, `${relPath} must never import demoAuthAdapter`);
}

assert.equal(SERVER_WORKSPACE_CAPABILITIES.mode, "server");
assert.equal(SERVER_WORKSPACE_CAPABILITIES.persistsToDatabase, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsGuestPreview, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsDemoReset, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsOnlineClassroom, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsDigitalStudentId, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsOnlineMcqExams, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsExamCertificates, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsPaymentProofUpload, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsCustomResourceTypeCatalog, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsFreeformResourceType, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsRelationalSetupMutations, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsAccountSecurityTab, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsStudentRemarks, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.supportsHomeworkWorkflow, false);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.requiresOptimisticVersion, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.requiresIdempotencyKey, true);
assert.equal(SERVER_WORKSPACE_CAPABILITIES.moneyUnit, "paise");
assert.equal(SERVER_WORKSPACE_CAPABILITIES.backingFeeStorageUnit, "paise");

assert.equal(DEMO_WORKSPACE_CAPABILITIES.mode, "demo");
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsGuestPreview, true);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsOnlineClassroom, true);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsDigitalStudentId, true);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsCustomResourceTypeCatalog, true);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.supportsRelationalSetupMutations, false);
assert.equal(DEMO_WORKSPACE_CAPABILITIES.moneyUnit, "paise");
assert.equal(DEMO_WORKSPACE_CAPABILITIES.backingFeeStorageUnit, "rupees");

assert.equal(isValidCalendarDate("2026-10-16", "2000-01-01", "2100-12-31"), true);
assert.equal(isValidCalendarDate("2026-02-30", "2000-01-01", "2100-12-31"), false);
assert.equal(isValidCalendarDate("1999-12-31", "2000-01-01", "2100-12-31"), false);

assert.equal(parsePaiseInput("1400"), 140000);
assert.equal(parsePaiseInput("1400.5"), 140050);
assert.equal(parsePaiseInput("0.01"), 1);
assert.equal(parsePaiseInput("0"), null);
assert.equal(parsePaiseInput("-5"), null);
assert.equal(parsePaiseInput("1400.123"), null);
assert.equal(formatPaise(140050), "₹1400.50");
assert.equal(rupeesToPaise(19.99), 1999);
assert.equal(isValidPaise(100), true);
assert.equal(isValidPaise(100.5), false);
assert.equal(isValidPaise(0), false);

const originalFetch = globalThis.fetch;
let fetchCount = 0;
let lastFetchCall = null;
let mockHandler = async () => new Response(JSON.stringify({ ok: false, reason: "server_error" }), { status: 500 });

globalThis.fetch = async (url, init = {}) => {
  fetchCount++;
  lastFetchCall = { url: String(url), init };
  return mockHandler(String(url), init);
};

try {
  const s1 = "11111111-1111-4111-8111-111111111111";
  const s2 = "22222222-2222-4222-8222-222222222222";
  const b1 = "33333333-3333-4333-8333-333333333333";
  const o1 = "44444444-4444-4444-8444-444444444444";
  const sub1 = "55555555-5555-4555-8555-555555555555";
  const u1 = "66666666-6666-4666-8666-666666666666";

  const studentAdapter = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "student",
    profileId: s1,
    allowedStudentIds: [s1],
    name: "Student One",
  }));

  const unlinkedStudent = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "student",
    profileId: null,
    allowedStudentIds: [],
    name: "Unlinked Student",
  }));
  assert.equal((await unlinkedStudent.readAssignments()).reason, "incomplete_setup");
  assert.equal((await unlinkedStudent.readStudentAttendance({ studentId: "" })).reason, "incomplete_setup");
  assert.equal((await unlinkedStudent.readFees()).reason, "incomplete_setup");

  const unlinkedParent = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "parent",
    profileId: "parent-prof",
    allowedStudentIds: [],
    name: "Unlinked Parent",
  }));
  assert.equal((await unlinkedParent.readAssignments()).reason, "incomplete_setup");
  assert.equal((await unlinkedParent.readFees()).reason, "incomplete_setup");
  assert.equal((await studentAdapter.readAssignments({ batchId: b1 })).reason, "forbidden");
  assert.equal((await studentAdapter.readStudentAttendance({ studentId: s2 })).reason, "forbidden");
  assert.equal((await studentAdapter.readFees({ studentId: s2 })).reason, "forbidden");
  assert.equal(studentAdapter.getUpiQrUrl({ obligationId: o1, amountPaise: 5000, studentId: s2 }).reason, "forbidden");
  assert.equal(fetchCount, 0);

  const parentAdapter = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "parent",
    profileId: "parent-prof",
    allowedStudentIds: [s1],
    name: "Parent One",
  }));

  assert.equal((await parentAdapter.readAssignments({ batchId: b1 })).reason, "forbidden");
  assert.equal((await parentAdapter.readAssignments({ studentId: s2 })).reason, "forbidden");
  assert.equal((await parentAdapter.readAcademic({ studentId: s2 })).reason, "forbidden");
  assert.equal(
    (await parentAdapter.submitUpiPayment({
      studentId: s2,
      obligationId: o1,
      amountPaise: 140000,
      transferOn: "2026-10-16",
      referenceId: "UTR123456",
    })).reason,
    "forbidden"
  );
  assert.equal((await parentAdapter.readStudentAttendance({ studentId: "" })).reason, "forbidden");
  assert.equal(fetchCount, 0);

  const teacherAdapter = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "teacher",
    profileId: "tch-1",
    name: "Azhar Sir",
  }));

  assert.equal((await teacherAdapter.readSetup()).reason, "forbidden");
  assert.equal((await teacherAdapter.readFees()).reason, "forbidden");
  assert.equal((await teacherAdapter.readAuditLogs()).reason, "forbidden");
  assert.equal((await teacherAdapter.readAssignments({ studentId: s1 })).reason, "forbidden");
  assert.equal(
    (await teacherAdapter.markAttendance({
      batchId: b1,
      studentId: s1,
      date: "2026-10-10",
      status: "present",
      version: "2026-10-10T00:00:00Z",
      reason: "   ",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await teacherAdapter.markAttendance({
      batchId: b1,
      studentId: s1,
      date: "2026-10-10",
      status: "present",
      existingStatus: "absent",
      version: "2026-10-10T00:00:00Z",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await teacherAdapter.cancelTimetableEvent({ id: b1, version: "v1", reason: "no" })).reason,
    "invalid_request"
  );
  assert.equal(fetchCount, 0);

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: true, item: { id: "att-1", status: "present", unchanged: true } }), { status: 201 });
  const idempotentAtt = await teacherAdapter.markAttendance({
    batchId: b1,
    studentId: s1,
    date: "2026-10-10",
    status: "present",
    existingStatus: "present",
    version: "2026-10-10T00:00:00Z",
  });
  assert.equal(idempotentAtt.ok, true);
  assert.equal(idempotentAtt.data.unchanged, true);
  fetchCount = 0;

  const adminAdapter = createServerWorkspaceAdapter(() => ({
    userId: u1,
    role: "academy-admin",
    profileId: null,
    name: "Academy Admin",
  }));

  assert.equal(
    (await adminAdapter.createFeeObligation({
      enrollmentId: b1,
      periodKey: "Oct 2026",
      amountPaise: 1400.5,
      dueOn: "2026-10-15",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.createFeeObligation({
      enrollmentId: b1,
      periodKey: "Oct 2026",
      amountPaise: 140000,
      dueOn: "2026-02-30",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.recordCashPayment({
      obligationId: o1,
      amountPaise: 140000,
      collectedOn: "1999-12-31",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.reviewUpiSubmission({
      id: sub1,
      decision: "verify",
      confirmVerification: false,
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.createFeeObligation({
      enrollmentId: b1,
      periodKey: "Oct 2026",
      amountPaise: 140000,
      dueOn: "2026-02-30",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.recordCashPayment({
      obligationId: o1,
      amountPaise: 140000,
      collectedOn: "1999-12-31",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.reviewUpiSubmission({
      id: sub1,
      decision: "reject",
      reason: "x",
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.updatePayee({
      name: "Aroush Academy",
      upiId: "aroush@upi",
      adminPassword: "",
      version: null,
    })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.updateSetupItem({ kind: "batch", id: b1, status: "archived" })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminAdapter.approveRegistration({ id: sub1, linkedStudentId: s1 })).reason,
    "unsupported_in_server_mode"
  );
  assert.equal((await adminAdapter.listClassroomSessions()).reason, "unsupported_in_server_mode");
  assert.equal((await adminAdapter.listIdCards()).reason, "unsupported_in_server_mode");
  assert.equal((await adminAdapter.saveIdCards((prev) => prev)).reason, "unsupported_in_server_mode");
  assert.equal(fetchCount, 0);

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: false, reason: "conflict" }), { status: 409 });
  const conflictRes = await adminAdapter.updateSetupItem({
    kind: "batch",
    id: b1,
    version: "2026-10-10T00:00:00Z",
    status: "archived",
  });
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.reason, "conflict");

  mockHandler = async () => new Response(JSON.stringify({ ok: false }), { status: 401 });
  assert.equal((await studentAdapter.readFees({ studentId: s1 })).reason, "unauthorized");

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: true, item: { id: "ob-1" } }), { status: 201 });
  const suppliedKey = "77777777-7777-4777-8777-777777777777";
  const obRes = await adminAdapter.createFeeObligation({
    enrollmentId: b1,
    periodKey: "October 2026",
    amountPaise: 160000,
    dueOn: "2026-10-15",
    requestKey: suppliedKey,
  });
  assert.equal(obRes.ok, true);
  const postedBody = JSON.parse(String(lastFetchCall.init.body));
  assert.equal(postedBody.amountPaise, 160000);
  assert.equal(postedBody.requestKey, suppliedKey);

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: true, id: "post-1" }), { status: 201 });
  const hwRes = await teacherAdapter.uploadAcademicPost({
    kind: "homework",
    batchId: b1,
    title: "Quadratic Sheet",
    body: "Solve problems 1-10",
    resourceType: "Worksheet",
    status: "published",
    dueOn: "2026-10-30",
  });
  assert.equal(hwRes.ok, true);
  assert.equal(lastFetchCall.url, "/api/academic/materials");
  assert.ok(lastFetchCall.init.body instanceof FormData);
  assert.equal(lastFetchCall.init.body.get("dueOn"), "2026-10-30");

  const qrRes = parentAdapter.getUpiQrUrl({ obligationId: o1, amountPaise: 140000, page: 0, studentId: s1 });
  assert.equal(qrRes.ok, true);
  assert.equal(
    qrRes.data,
    `/api/fees/qr?obligationId=${o1}&amountPaise=140000&page=0&studentId=${s1}`
  );

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: true, item: { id: "hw-sub-1", status: "submitted" } }), { status: 201 });
  const hwSubRes = await studentAdapter.submitHomework({
    postId: b1,
    answerText: "Completed all exercises.",
  });
  assert.equal(hwSubRes.ok, true);
  assert.equal(hwSubRes.data.id, "hw-sub-1");

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: true, item: { id: "post-2", status: "published" } }), { status: 200 });
  const patchPostRes = await teacherAdapter.updateAcademicPost({
    id: "post-2",
    status: "published",
    dueOn: "2026-12-20",
    resourceType: "Worksheet",
  });
  assert.equal(patchPostRes.ok, true);
  assert.equal(patchPostRes.data.id, "post-2");
  assert.ok(lastFetchCall.init.body instanceof FormData);
  assert.equal(lastFetchCall.init.body.get("dueOn"), "2026-12-20");
  assert.equal(lastFetchCall.init.body.get("resourceType"), "Worksheet");

  mockHandler = async () =>
    new Response(JSON.stringify({ ok: true, userId: "usr-tch-99", activationToken: "tok-tch" }), { status: 201 });
  const teachProv = await adminAdapter.provisionTeacher({
    name: "New Faculty",
    email: "faculty@aroush.in",
  });
  assert.equal(teachProv.ok, true);
  assert.equal(teachProv.data.userId, "usr-tch-99");
  assert.equal(teachProv.data.activationToken, "tok-tch");

  mockHandler = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        value: { name: "Aroush Updated", upiId: "aroush2@upi", phone: "+919876543210" },
        version: "2026-10-16T12:00:00Z",
      }),
      { status: 200 }
    );
  const payeeRes = await adminAdapter.updatePayee({
    name: "Aroush Updated",
    upiId: "aroush2@upi",
    phone: "+919876543210",
    adminPassword: "admin-secret-password",
    version: null,
  });
  assert.equal(payeeRes.ok, true);
  assert.equal(payeeRes.data.version, "2026-10-16T12:00:00Z");
  assert.equal(payeeRes.data.value?.upiId, "aroush2@upi");

  mockHandler = async (url) => {
    if (url.includes("/api/admin/registrations")) {
      return new Response(
        JSON.stringify({
          ok: true,
          registrations: [
            {
              id: sub1,
              name: "Sara",
              identifier: "sara@aroush.in",
              role: "student",
              class_id: null,
              board_id: null,
              guardian_name: "Parent",
              guardian_identifier: "+919876543210",
              guardian_email: "parent@aroush.in",
              guardian_phone: "+919876543210",
              class_grade: "Class X",
              ward_name: null,
              status: "pending",
              rejection_reason: null,
              reviewed_at: null,
              submitted_at: "2026-10-16",
            },
          ],
          parentAccounts: [],
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ classes: [], boards: [] }), { status: 200 });
  };
  const regList = await adminAdapter.listRegistrations();
  assert.equal(regList.ok, true);
  assert.equal(regList.data.registrations[0].guardianEmail, "parent@aroush.in");

  mockHandler = async () =>
    new Response(
      JSON.stringify({ ok: true, studentId: s1, admissionNumber: "AA-2026-0009", activationToken: "act-1" }),
      { status: 200 }
    );
  const regApp = await adminAdapter.approveRegistration({ id: sub1 });
  assert.equal(regApp.ok, true);
  assert.equal(regApp.data.studentId, s1);

  mockHandler = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        batches: [{ id: b1, name: "Batch Alpha", className: "Class X", subjectName: "Math" }],
        posts: [],
        submissions: [],
        events: [],
        assessments: [],
        marks: [],
        remarks: [],
        roster: [],
        dayMarks: [],
        selectedBatch: b1,
        date: "2026-10-16",
      }),
      { status: 200 }
    );
  const acadSnap = await teacherAdapter.readAcademic();
  assert.equal(acadSnap.ok, true);
  assert.equal(acadSnap.data.batches[0].boardName, undefined);

  const cashKeys = [];
  mockHandler = async (_url, init) => {
    const body = JSON.parse(String(init.body));
    cashKeys.push(body.requestKey);
    if (cashKeys.length === 1) {
      return new Response(JSON.stringify({ ok: false, reason: "server_error" }), { status: 503 });
    }
    return new Response(
      JSON.stringify({
        ok: true,
        receipt: {
          receiptNumber: "FEE-2026-000001",
          paymentId: "pay-1",
          studentName: "Taha",
          amountPaise: 140000,
          method: "cash",
          collectedOn: "2026-10-16",
        },
      }),
      { status: 201 }
    );
  };
  const cashRetry1 = await adminAdapter.recordCashPayment({
    obligationId: o1,
    amountPaise: 140000,
    collectedOn: "2026-10-16",
  });
  assert.equal(cashRetry1.ok, false);
  const cashRetry2 = await adminAdapter.recordCashPayment({
    obligationId: o1,
    amountPaise: 140000,
    collectedOn: "2026-10-16",
  });
  assert.equal(cashRetry2.ok, true);
  assert.equal(cashKeys[0], cashKeys[1]);
  const cashThird = await adminAdapter.recordCashPayment({
    obligationId: o1,
    amountPaise: 140000,
    collectedOn: "2026-10-16",
  });
  assert.equal(cashThird.ok, true);
  assert.notEqual(cashKeys[2], cashKeys[1]);
} finally {
  globalThis.fetch = originalFetch;
}

const demoAdapter = createDemoWorkspaceAdapter(() => ({
  userId: "demo-usr-admin",
  role: "academy-admin",
  profileId: "adm-central",
  name: "Academy Administrator",
}));

try {
  const demoSetup = await demoAdapter.readSetup();
  assert.equal(demoSetup.ok, true);
  assert.equal(
    demoSetup.data.students.some(
      (s) => s.id === "std-101" && s.class_id === "cls-10" && s.board_id === "brd-icse"
    ),
    true
  );
  assert.equal(demoSetup.data.batches.some((b) => b.id === "btc-alpha" && b.class_id === "cls-10"), true);
  assert.equal(demoSetup.data.students.some((s) => s.id === "std-106" && s.name === "Zayan Sheikh"), true);
  assert.equal(demoSetup.data.students.some((s) => s.id === "std-104" && s.name === "Fatima Sheikh"), true);

  assert.equal((await demoAdapter.createSetupItem({ kind: "class", name: "Test", code: "TST" })).reason, "unsupported_in_demo_mode");
  assert.equal((await demoAdapter.updateSetupItem({ kind: "class", id: "cls-9", version: "active", status: "inactive" })).reason, "unsupported_in_demo_mode");

  const unlinkedDemoStudent = createDemoWorkspaceAdapter(() => ({
    userId: "demo-unlinked-stu",
    role: "student",
    profileId: null,
    allowedStudentIds: [],
    name: "Unlinked Demo Student",
  }));
  assert.equal((await unlinkedDemoStudent.readAssignments()).reason, "incomplete_setup");
  assert.equal((await unlinkedDemoStudent.readFees()).reason, "incomplete_setup");
  assert.equal((await unlinkedDemoStudent.readStudentAttendance({ studentId: "std-101" })).reason, "incomplete_setup");

  const unlinkedDemoParent = createDemoWorkspaceAdapter(() => ({
    userId: "demo-unlinked-par",
    role: "parent",
    profileId: null,
    allowedStudentIds: [],
    name: "Unlinked Demo Parent",
  }));
  assert.equal((await unlinkedDemoParent.readAssignments()).reason, "incomplete_setup");
  assert.equal((await unlinkedDemoParent.readFees()).reason, "incomplete_setup");
  assert.equal((await unlinkedDemoParent.readAuditLogs()).reason, "forbidden");
  assert.equal((await unlinkedDemoParent.listAccounts()).reason, "forbidden");

  const guestDemo = createDemoWorkspaceAdapter(() => null);
  const guestAssign = await guestDemo.readAssignments();
  assert.equal(guestAssign.ok, true);
  assert.equal(guestAssign.data.studentId, "std-101");

  const demoStudent101 = createDemoWorkspaceAdapter(() => ({
    userId: "demo-usr-student",
    role: "student",
    profileId: "std-101",
    allowedStudentIds: ["std-101"],
    name: "Taha Rahman",
  }));
  assert.equal(
    (await demoStudent101.submitUpiPayment({
      obligationId: "ob-106-math-2026-10",
      amountPaise: 160000,
      transferOn: "2026-10-16",
      referenceId: "UTR998877",
    })).reason,
    "forbidden"
  );
  const demoStudentPay = await demoStudent101.submitUpiPayment({
    obligationId: "ob-101-phys-2026-10",
    amountPaise: 50000,
    transferOn: "2026-10-16",
    referenceId: "UTR112233",
  });
  assert.equal(demoStudentPay.ok, true);

  const demoPayeeRes = await demoAdapter.updatePayee({
    name: "Aroush Academy Central",
    upiId: "central@okaxis",
    phone: "+919876543210",
    adminPassword: "",
    version: "demo",
  });
  assert.equal(demoPayeeRes.ok, true);
  const demoFeesAfterPayee = await demoAdapter.readFees({ studentId: "std-106" });
  assert.equal(demoFeesAfterPayee.ok, true);
  assert.equal(demoFeesAfterPayee.data.obligations.length, 1);
  assert.equal(demoFeesAfterPayee.data.obligations[0].amountPaise, 160000);
  assert.equal(demoFeesAfterPayee.data.payee?.name, "Aroush Academy Central");
  assert.equal(demoFeesAfterPayee.data.payee?.upiId, "central@okaxis");
  assert.equal(demoFeesAfterPayee.data.payee?.phone, "+919876543210");

  const financialLogs = await demoAdapter.readAuditLogs({ category: "financial" });
  assert.equal(financialLogs.ok, true);
  assert.ok(financialLogs.data.length > 0);
  assert.equal(financialLogs.data.every((l) => l.category === "financial"), true);
  const financeAliasLogs = await demoAdapter.readAuditLogs({ category: "finance" });
  assert.equal(financeAliasLogs.ok, true);
  assert.equal(financeAliasLogs.data.length, financialLogs.data.length);

  const demoTtRes = await demoAdapter.createTimetableEvent({
    batchId: "btc-alpha",
    title: "Special Calculus Revision",
    startsAt: "2026-12-18T11:00:00+05:30",
    endsAt: "2026-12-18T12:30:00+05:30",
  });
  assert.equal(demoTtRes.ok, true);

  const mockFile = new File([new Uint8Array([37, 80, 68, 70, 45])], "notes.pdf", {
    type: "application/pdf",
  });
  const demoUploadRes = await demoAdapter.uploadAcademicPost({
    kind: "material",
    batchId: "btc-alpha",
    title: "Calculus Revision Pack",
    body: "Practice problems",
    resourceType: "PDF Notes",
    status: "published",
    file: mockFile,
  });
  assert.equal(demoUploadRes.ok, true);

  const demoAcadAfter = await demoAdapter.readAcademic({ batchId: "btc-alpha" });
  assert.equal(demoAcadAfter.ok, true);
  assert.equal(
    demoAcadAfter.data.events.some(
      (e) =>
        e.id === demoTtRes.data.id &&
        e.title === "Special Calculus Revision" &&
        e.startsAt.startsWith("2026-12-18T11:00") &&
        e.endsAt.startsWith("2026-12-18T12:30")
    ),
    true
  );
  assert.equal(
    demoAcadAfter.data.posts.some(
      (p) =>
        p.id === demoUploadRes.data.id &&
        p.fileName === "notes.pdf" &&
        p.fileSizeBytes === 5 &&
        p.hasFile === true
    ),
    true
  );

  const demoClassrooms = await demoAdapter.listClassroomSessions({ studentId: "std-101" });
  assert.equal(demoClassrooms.ok, true);
  assert.ok(demoClassrooms.data.length > 0);

  const demoIds = await demoAdapter.listIdCards({ studentId: "std-101" });
  assert.equal(demoIds.ok, true);
  assert.equal(demoIds.data.length, 1);

  const demoRegs = await demoAdapter.listRegistrations();
  assert.equal(demoRegs.ok, true);
  assert.equal(demoRegs.data.registrations.some((r) => r.status === "pending"), true);

  const demoAccounts = await demoAdapter.listAccounts();
  assert.equal(demoAccounts.ok, true);
  assert.equal(demoAccounts.data.every((a) => typeof a.status === "string" && a.status.length > 0), true);
  assert.equal(
    demoAccounts.data.some((a) => a.identifier === "zayan.sheikh@student.aroush.in"),
    true
  );

  assert.equal(
    (await demoAdapter.changePassword({ currentPassword: "x", newPassword: "yyyyyyyyyyyy" })).reason,
    "unsupported_in_demo_mode"
  );
} finally {
  clearAllDemoStorage();
}

console.log("PASS: workspace adapter contracts, capabilities, paise precision, concurrency, and demo/server isolation verified");
