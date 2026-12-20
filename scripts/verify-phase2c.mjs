import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import {
  createServerWorkspaceAdapter,
  formatPaise,
  paiseToRupees,
  parsePaiseInput,
  rupeesToPaise,
} from "../src/lib/workspace/index.ts";
import { clearAllDemoStorage } from "../src/lib/demoStorage.ts";

const root = process.cwd();

for (const relPath of [
  "src/components/dashboard/FeesModule.tsx",
  "src/components/dashboard/FeeReceiptModal.tsx",
  "src/components/dashboard/ServerWorkspaceContent.tsx",
]) {
  const source = fs.readFileSync(path.join(root, relPath), "utf8");
  assert.equal(source.includes("@/data/"), false, `${relPath} must not import @/data/`);
  assert.equal(source.includes("demoStorage"), false, `${relPath} must not import demoStorage`);
  assert.equal(source.includes("SAMPLE_"), false, `${relPath} must not reference SAMPLE_ fixtures`);
  assert.equal(source.includes("auditService"), false, `${relPath} must not import auditService`);
  assert.equal(source.includes("fetch("), false, `${relPath} must not call raw fetch()`);
  assert.equal(source.includes("ServerFees"), false, `${relPath} must not import legacy ServerFees`);
  assert.equal(/[\u2013\u2014]/.test(source), false, `${relPath} must not contain en or em dashes`);
  const stripped = source.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, `${relPath} must not contain code comments`);
}

{
  const extras = fs.readFileSync(path.join(root, "src/components/dashboard/DemoFeeExtras.tsx"), "utf8");
  assert.equal(extras.includes("fetch("), false, "DemoFeeExtras must not call raw fetch()");
  assert.equal(/[\u2013\u2014]/.test(extras), false, "DemoFeeExtras must not contain en or em dashes");
  const stripped = extras.replace(/https?:\/\//g, "");
  assert.equal(/(^|\s)\/\/|\/\*/m.test(stripped), false, "DemoFeeExtras must not contain code comments");

  const feesSrc = fs.readFileSync(path.join(root, "src/components/dashboard/FeesModule.tsx"), "utf8");
  assert.equal(feesSrc.includes("useWorkspace"), true);
  assert.equal(feesSrc.includes("useWorkspaceCapabilities"), true);
  assert.equal(feesSrc.includes("supportsPaymentProofUpload"), true);
  assert.equal(feesSrc.includes("supportsBankTransferInstructions"), true);
  assert.equal(feesSrc.includes("supportsPerTeacherPaymentDestination"), true);
  assert.equal(feesSrc.includes("requiresAdminPasswordForPayeeChange"), true);
}

assert.equal(parsePaiseInput("1400"), 140000);
assert.equal(parsePaiseInput("1400.5"), 140050);
assert.equal(parsePaiseInput("1400.05"), 140005);
assert.equal(parsePaiseInput("0.01"), 1);
assert.equal(parsePaiseInput("0"), null);
assert.equal(parsePaiseInput("0.00"), null);
assert.equal(parsePaiseInput("-10"), null);
assert.equal(parsePaiseInput("10.123"), null);
assert.equal(parsePaiseInput("1000000.01"), null);
assert.equal(rupeesToPaise(19.99), 1999);
assert.equal(rupeesToPaise(0.1 + 0.2), 30);
assert.equal(paiseToRupees(140050), 1400.5);
assert.equal(formatPaise(140050), "₹1400.50");
assert.equal(formatPaise(1), "₹0.01");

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

    assert.equal((await teacher.readFees()).reason, "forbidden");
    assert.equal((await teacher.createFeeObligation({ enrollmentId: "enr-101-phys", periodKey: "Test", amountPaise: 1000, dueOn: "2026-11-15" })).reason, "forbidden");
    assert.equal((await student.createFeeObligation({ enrollmentId: "enr-101-phys", periodKey: "Test", amountPaise: 1000, dueOn: "2026-11-15" })).reason, "forbidden");
    assert.equal((await student.recordCashPayment({ obligationId: "ob-101-phys-2026-10", amountPaise: 1000, collectedOn: "2026-10-16" })).reason, "forbidden");
    assert.equal((await student.recordFeeAdjustment({ obligationId: "ob-101-phys-2026-10", kind: "discount", amountPaise: 1000, reason: "Denied" })).reason, "forbidden");
    assert.equal((await parent.reviewUpiSubmission({ id: "subm-x", decision: "verify", confirmVerification: true })).reason, "forbidden");

    const stuFees = await student.readFees();
    assert.equal(stuFees.ok, true);
    assert.equal(stuFees.data.enrollments.length, 0);
    assert.equal(stuFees.data.obligations.every((o) => o.studentId === "std-101"), true);
    assert.equal(student.getUpiQrUrl({ obligationId: "ob-106-math-2026-10", amountPaise: 10000, studentId: "std-101" }).reason, "forbidden");

    const admFees = await admin.readFees();
    assert.equal(admFees.ok, true);
    assert.ok(admFees.data.enrollments.length > 0);
    const enrollmentId = admFees.data.enrollments[0].id;

    const obKey = "11111111-1111-4111-8111-111111111111";
    const obCreated = await admin.createFeeObligation({
      enrollmentId,
      periodKey: "Phase 2C Cycle",
      amountPaise: 125050,
      dueOn: "2026-12-20",
      requestKey: obKey,
    });
    assert.equal(obCreated.ok, true);
    assert.equal(
      (await admin.createFeeObligation({
        enrollmentId,
        periodKey: "Phase 2C Cycle",
        amountPaise: 125050,
        dueOn: "2026-12-20",
        requestKey: obKey,
      })).reason,
      "conflict"
    );
    const obId = String(obCreated.data.item.id);

    const adjRes = await admin.recordFeeAdjustment({
      obligationId: obId,
      kind: "discount",
      amountPaise: 25050,
      reason: "Early scholarship",
      requestKey: "22222222-2222-4222-8222-222222222222",
    });
    assert.equal(adjRes.ok, true);

    assert.equal(
      (await admin.recordCashPayment({
        obligationId: obId,
        amountPaise: 100001,
        collectedOn: "2026-12-16",
      })).reason,
      "conflict"
    );

    const cashKey = "33333333-3333-4333-8333-333333333333";
    const cashRes = await admin.recordCashPayment({
      obligationId: obId,
      amountPaise: 100000,
      collectedOn: "2026-12-16",
      requestKey: cashKey,
    });
    assert.equal(cashRes.ok, true);
    assert.equal(cashRes.data.receipt.amountPaise, 100000);
    assert.equal(
      (await admin.recordCashPayment({
        obligationId: obId,
        amountPaise: 100000,
        collectedOn: "2026-12-16",
        requestKey: cashKey,
      })).reason,
      "conflict"
    );

    const afterFees = await admin.readFees();
    const createdOb = afterFees.data.obligations.find((o) => o.id === obId);
    assert.equal(createdOb?.amountPaise, 125050);
    assert.equal(createdOb?.balancePaise, 0);

    const upiSub = await parent.submitUpiPayment({
      studentId: "std-101",
      obligationId: "ob-101-phys-2026-10",
      amountPaise: 10050,
      transferOn: "2026-12-15",
      referenceId: "UTR2C9988",
      requestKey: "44444444-4444-4444-8444-444444444444",
    });
    assert.equal(upiSub.ok, true);
    const subId = String(upiSub.data.item.id);
    assert.equal((await admin.reviewUpiSubmission({ id: subId, decision: "verify" })).reason, "invalid_request");
    assert.equal((await admin.reviewUpiSubmission({ id: subId, decision: "reject", reason: "x" })).reason, "invalid_request");
    const verified = await admin.reviewUpiSubmission({
      id: subId,
      decision: "verify",
      confirmVerification: true,
    });
    assert.equal(verified.ok, true);
    assert.equal(verified.data.receipt?.amountPaise, 10050);
    clearAllDemoStorage();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }
}

const originalFetch = globalThis.fetch;
const obUuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const enrUuid = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const stuUuid = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const otherStuUuid = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const subUuid = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

let calls = [];
let mode = "ok";

globalThis.fetch = async (url, init = {}) => {
  const body = init.body ? JSON.parse(String(init.body)) : null;
  calls.push({ url: String(url), method: init.method ?? "GET", body });

  if (mode === "503once" && calls.length === 1) {
    return new Response(JSON.stringify({ ok: false, reason: "server_error" }), { status: 503 });
  }
  if (mode === "conflict") {
    return new Response(JSON.stringify({ ok: false, reason: "conflict" }), { status: 409 });
  }
  if (mode === "unauth") {
    return new Response(JSON.stringify({ ok: false, reason: "unauthorized" }), { status: 401 });
  }
  if (String(url).startsWith("/api/fees/payee")) {
    return new Response(
      JSON.stringify({
        ok: true,
        value: { name: "Central Trust", upiId: "trust@okaxis", phone: "+919876543210" },
        version: "2026-12-15T10:00:00Z",
      }),
      { status: 200 }
    );
  }
  if (String(url).startsWith("/api/fees?") && (init.method ?? "GET") === "GET") {
    return new Response(
      JSON.stringify({
        ok: true,
        obligations: [
          {
            id: obUuid,
            enrollmentId: enrUuid,
            studentId: stuUuid,
            studentName: "Aarav",
            periodKey: "December 2026",
            amountPaise: 150050,
            dueOn: "2026-12-15",
            balancePaise: 150050,
          },
        ],
        receipts: [],
        submissions: [],
        pending: [],
        adjustments: [],
        payments: [],
        enrollments: [{ id: enrUuid, studentId: stuUuid, studentName: "Aarav" }],
        payee: { name: "Aroush Academy", upiId: "aroush@okaxis", phone: null },
        payeeVersion: "v1",
        hasMore: false,
        pendingHasMore: false,
        enrollmentHasMore: false,
      }),
      { status: 200 }
    );
  }
  if (init.method === "PATCH") {
    return new Response(
      JSON.stringify({
        ok: true,
        status: "verified",
        receipt: {
          receiptNumber: "FEE-2026-000010",
          paymentId: "pay-10",
          studentName: "Aarav",
          amountPaise: 150050,
          method: "upi",
          collectedOn: "2026-12-15",
        },
      }),
      { status: 200 }
    );
  }
  return new Response(
    JSON.stringify({
      ok: true,
      item: { id: "new-item" },
      receipt: {
        receiptNumber: "FEE-2026-000009",
        paymentId: "pay-9",
        studentName: "Aarav",
        amountPaise: 150050,
        method: "cash",
        collectedOn: "2026-12-15",
      },
    }),
    { status: 201 }
  );
};

try {
  const adminSrv = createServerWorkspaceAdapter(() => ({
    userId: "u-admin",
    role: "academy-admin",
    profileId: null,
    name: "Admin",
  }));
  const studentSrv = createServerWorkspaceAdapter(() => ({
    userId: "u-stu",
    role: "student",
    profileId: stuUuid,
    allowedStudentIds: [stuUuid],
    name: "Aarav",
  }));
  const parentSrv = createServerWorkspaceAdapter(() => ({
    userId: "u-par",
    role: "parent",
    profileId: "p-1",
    allowedStudentIds: [stuUuid],
    name: "Parent",
  }));

  assert.equal(adminSrv.getUpiQrUrl({ obligationId: "not-a-uuid", amountPaise: 1000 }).reason, "invalid_request");
  assert.equal(studentSrv.getUpiQrUrl({ obligationId: obUuid, amountPaise: 1000, studentId: otherStuUuid }).reason, "forbidden");
  assert.equal(parentSrv.getUpiQrUrl({ obligationId: obUuid, amountPaise: 1000, studentId: otherStuUuid }).reason, "forbidden");
  assert.equal(
    (await adminSrv.recordFeeAdjustment({ obligationId: obUuid, kind: "discount", amountPaise: 1000, reason: "x".repeat(501) })).reason,
    "invalid_request"
  );
  assert.equal(
    (await adminSrv.reviewUpiSubmission({ id: "bad-id", decision: "verify", confirmVerification: true })).reason,
    "invalid_request"
  );
  assert.equal(calls.length, 0);

  const fees = await adminSrv.readFees({ page: 0 });
  assert.equal(fees.ok, true);
  assert.equal(fees.data.obligations[0].amountPaise, 150050);
  assert.equal(fees.data.payeeVersion, "v1");

  calls = [];
  mode = "503once";
  const r1 = await adminSrv.recordCashPayment({ obligationId: obUuid, amountPaise: 150050, collectedOn: "2026-12-15" });
  assert.equal(r1.ok, false);
  const r2 = await adminSrv.recordCashPayment({ obligationId: obUuid, amountPaise: 150050, collectedOn: "2026-12-15" });
  assert.equal(r2.ok, true);
  assert.equal(calls[0].body.requestKey, calls[1].body.requestKey);

  mode = "conflict";
  const stalePayee = await adminSrv.updatePayee({
    name: "Updated Trust",
    upiId: "trust@okaxis",
    phone: "+919876543210",
    adminPassword: "secret",
    version: "old-version",
  });
  assert.equal(stalePayee.ok, false);
  assert.equal(stalePayee.reason, "conflict");

  mode = "ok";
  const savedPayee = await adminSrv.updatePayee({
    name: "Central Trust",
    upiId: "trust@okaxis",
    phone: "+919876543210",
    adminPassword: "secret",
    version: "v1",
  });
  assert.equal(savedPayee.ok, true);
  assert.equal(savedPayee.data.version, "2026-12-15T10:00:00Z");

  const reviewed = await adminSrv.reviewUpiSubmission({
    id: subUuid,
    decision: "verify",
    confirmVerification: true,
  });
  assert.equal(reviewed.ok, true);
  assert.equal(reviewed.data.receipt?.amountPaise, 150050);

  mode = "unauth";
  assert.equal((await studentSrv.readFees()).reason, "unauthorized");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("PASS: Phase 2C fees hygiene, paise precision, idempotency, RBAC, demo and server contract checks verified");
