import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { drizzle } from "drizzle-orm/neon-serverless";
import { NextRequest } from "next/server.js";

const require = createRequire(import.meta.url);
require.cache[require.resolve("server-only")] = { exports: {} };

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const tempStorage = mkdtempSync(path.join(tmpdir(), "aroush-wave1a-"));
const tempCmsMedia = mkdtempSync(path.join(tmpdir(), "aroush-wave1a-cms-"));
process.env.NEXT_PUBLIC_AUTH_MODE = "server";
process.env.DATABASE_URL = "postgres://synthetic:synthetic@localhost:5432/synthetic";
process.env.PRIVATE_STORAGE_DIR = tempStorage;
process.env.CMS_MEDIA_DIR = tempCmsMedia;

const realPassword = require("../src/lib/auth/password.ts");
let hashPasswordCalls = 0;
require.cache[require.resolve("../src/lib/auth/password.ts")] = {
  exports: {
    hashPassword: async (...args) => {
      hashPasswordCalls++;
      return await realPassword.hashPassword(...args);
    },
    verifyPassword: (...args) => realPassword.verifyPassword(...args),
  },
};

const state = {
  attempts: [],
  attemptSeq: 1,
  audits: [],
  updates: [],
  sessionDeletes: 0,
  registrationsList: [],
  registrationSeq: 1,
  existingUsers: [],
  enquiriesList: [],
  enquirySeq: 1,
  requireEnquiryEmail: false,
  loginUser: null,
  accountEmail: "admin-current@example.test",
  accountEmailVerifiedAt: new Date("2026-01-01T00:00:00Z"),
  accountUpdateError: null,
  rejectError: null,
  rejectRegistrationStatus: "pending",
  rejectRegistrationFound: true,
  validTokenHash: sha256("a".repeat(64)),
  validTokenPurpose: "activation",
  validTokenUsed: false,
  validTokenExpiresAt: new Date(Date.now() + 600000),
  validUserStatus: "inactive",
  uploadedMediaId: uuid(900),
  passwordHashes: new Map(),
};

const usersByToken = new Map([
  ["admin-tok", { id: uuid(1), role: "academy-admin", name: "Admin User", identifier: "admin@example.test" }],
  ["dev-tok", { id: uuid(2), role: "developer", name: "Dev User", identifier: "dev@example.test" }],
  ["teacher-tok", { id: uuid(3), role: "teacher", name: "Teacher User", identifier: "teacher@example.test", profileId: uuid(301) }],
  ["student-tok", { id: uuid(4), role: "student", name: "Student User", identifier: "student@example.test", profileId: uuid(401) }],
]);

let cookieHeaderValue = "";
const nextHeadersPath = require.resolve("next/headers");
require.cache[nextHeadersPath] = {
  exports: {
    cookies: async () => ({
      get: (name) => (name === "aroush_session" && cookieHeaderValue ? { value: cookieHeaderValue } : undefined),
    }),
  },
};

const advisoryLocks = new Map();
const rowLocks = new Map();
const acquireLock = async (map, key, held) => {
  if (held.has(key)) return;
  while (map.has(key)) {
    await map.get(key);
  }
  let release;
  const promise = new Promise((resolve) => {
    release = resolve;
  });
  map.set(key, promise);
  held.set(key, () => {
    map.delete(key);
    release();
  });
};
const releaseLocks = (held) => {
  for (const unlock of held.values()) unlock();
  held.clear();
};

const createClient = () => {
  const heldAdvisory = new Map();
  const heldRow = new Map();
  const query = async ({ text }, params = []) => {
    const lower = text.toLowerCase().trim();
    if (lower.startsWith("select pg_advisory_xact_lock")) {
      await acquireLock(advisoryLocks, String(params[0]), heldAdvisory);
      return { rows: [[""]] };
    }
    if (lower.includes('insert into "sessions"')) {
      return { rows: [] };
    }
    if (lower.includes('delete from "sessions"')) {
      state.sessionDeletes++;
      return { rows: [] };
    }
    if (lower.includes('from "sessions"')) {
      const found = [...usersByToken.entries()].find(([raw]) => sha256(raw) === params[0]);
      if (!found) return { rows: [] };
      const [, user] = found;
      return { rows: [[user.id, user.role, user.name, user.identifier, "active", new Date(Date.now() + 60000).toISOString()]] };
    }
    if (lower.includes('from "teachers"')) {
      return { rows: params[0] === uuid(3) ? [[uuid(301), "Teacher User"]] : [] };
    }
    if (lower.includes('from "students"')) {
      return { rows: params[0] === uuid(4) ? [[uuid(401), "Student User", "AA-TEST-1"]] : [] };
    }
    if (lower.includes('select count(*)::int from "login_attempts"')) {
      let count = 0;
      const now = Date.now();
      if (lower.includes('"login_attempts"."ip_address" = $1')) {
        const targetIp = params[0];
        const excludes = ["redeem:", "handoff:", "change:", "register:", "payee:", "enquiry:"];
        count = state.attempts.filter((row) =>
          row.ip_address === targetIp &&
          row.success === false &&
          !excludes.some((prefix) => row.identifier.startsWith(prefix)) &&
          row.createdAt >= now - 15 * 60 * 1000
        ).length;
      } else if (lower.includes('"login_attempts"."success" = $2')) {
        const key = params[0];
        count = state.attempts.filter((row) =>
          row.identifier === key &&
          row.success === params[1] &&
          row.createdAt >= now - 15 * 60 * 1000
        ).length;
      } else {
        const key = params[0];
        count = state.attempts.filter((row) => row.identifier === key).length;
      }
      await new Promise((resolve) => setTimeout(resolve, 2));
      return { rows: [[count]] };
    }
    if (lower.includes('insert into "login_attempts"')) {
      const id = uuid(10000 + state.attemptSeq++);
      state.attempts.push({ id, identifier: params[0], ip_address: params[1], success: params[2], createdAt: Date.now() });
      if (lower.includes("returning")) return { rows: [[id]] };
      return { rows: [] };
    }
    if (lower.includes('update "login_attempts"')) {
      const targetId = params[1];
      const row = state.attempts.find((entry) => entry.id === targetId);
      if (row) row.success = params[0];
      return { rows: [] };
    }
    if (lower.includes('delete from "login_attempts"')) {
      const identifier = params[0];
      const targetSuccess = params[1];
      const cutoff = Date.now() - 15 * 60 * 1000;
      const hasIpParam = lower.includes('"login_attempts"."ip_address" = $3');
      const targetIp = hasIpParam ? params[2] : null;
      state.attempts = state.attempts.filter((row) => {
        if (row.identifier !== identifier || row.success !== targetSuccess) return true;
        if (row.createdAt < cutoff) return false;
        if (hasIpParam && row.ip_address === targetIp) return false;
        if (!hasIpParam && row.ip_address === null) return false;
        return true;
      });
      return { rows: [] };
    }
    if (lower.includes('from "academic_classes"')) {
      return { rows: params[0] === uuid(10) ? [[uuid(10), "Class X"]] : [] };
    }
    if (lower.includes('from "academic_boards"')) {
      return { rows: params[0] === uuid(11) ? [[uuid(11)]] : [] };
    }
    if (lower.includes('select "identifier", "email", "phone", "role" from "users"')) {
      const [sId, , , gId] = params;
      const matches = state.existingUsers.filter((u) =>
        u.identifier === sId || u.email === sId || u.phone === sId ||
        u.identifier === gId || u.phone === gId
      );
      return { rows: matches.map((u) => [u.identifier, u.email, u.phone, u.role]) };
    }
    if (lower.includes('from "users"') && lower.includes('"users"."email_verified_at" is not null')) {
      const lookup = params[0];
      const u = state.loginUser;
      if (!u) return { rows: [] };
      const matched =
        u.identifier === lookup ||
        (u.email === lookup && u.emailVerifiedAt !== null) ||
        (u.phone === lookup && u.phoneVerifiedAt !== null);
      if (!matched) return { rows: [] };
      return { rows: [[u.id, u.identifier, u.email, u.phone, u.emailVerifiedAt, u.phoneVerifiedAt, u.passwordHash, u.role, u.name, null, u.status, null, new Date().toISOString(), new Date().toISOString()]] };
    }
    if (lower.includes('from "password_reset_tokens"') && lower.includes('inner join "users"')) {
      if (params[0] === state.validTokenHash) {
        return { rows: [[state.validTokenPurpose, state.validTokenUsed ? new Date().toISOString() : null, state.validTokenExpiresAt.toISOString(), state.validUserStatus]] };
      }
      return { rows: [] };
    }
    if (lower.includes('from "password_reset_tokens"')) {
      if (lower.includes("for update")) {
        await acquireLock(rowLocks, `tok:${params[0]}`, heldRow);
      }
      if (params[0] === state.validTokenHash) {
        return { rows: [[uuid(700), uuid(701), state.validTokenHash, state.validTokenExpiresAt.toISOString(), state.validTokenUsed ? new Date().toISOString() : null, state.validTokenPurpose, new Date().toISOString()]] };
      }
      return { rows: [] };
    }
    if (lower.includes('select "role", "name" from "users"')) {
      return { rows: [[state.loginUser.role, state.loginUser.name]] };
    }
    if (lower.includes('select "email" from "users"')) {
      return { rows: [[state.accountEmail]] };
    }
    if (lower.includes('select "id", "name", "role" from "users"')) {
      return { rows: [[uuid(1), "Admin User", "academy-admin"]] };
    }
    if (lower.includes('select "id", "status" from "users"')) {
      await acquireLock(rowLocks, `user:${params[0]}`, heldRow);
      return { rows: [[params[0], state.validUserStatus]] };
    }
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = $1') && lower.includes("for update")) {
      await acquireLock(rowLocks, `user:${params[0]}`, heldRow);
      const id = params[0];
      const role = id === uuid(1) ? "academy-admin" : "student";
      const status = id === uuid(1) ? "active" : state.validUserStatus;
      return { rows: [[id, "new@example.test", null, null, null, null, state.passwordHashes.get(id) ?? "hash", role, "New Student", null, status, null, new Date().toISOString(), new Date().toISOString()]] };
    }
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = $1') && !lower.includes("for update")) {
      const id = params[0];
      const role = id === uuid(1) ? "academy-admin" : "student";
      const status = id === uuid(1) ? "active" : state.validUserStatus;
      return { rows: [[id, `${role}@example.test`, null, null, null, null, state.passwordHashes.get(id) ?? "hash", role, "Test User", null, status, null, new Date().toISOString(), new Date().toISOString()]] };
    }
    if (lower.includes('update "users"')) {
      if (state.accountUpdateError) throw state.accountUpdateError;
      state.updates.push({ text, params });
      if (lower.includes('"password_hash" = $1')) {
        state.passwordHashes.set(params[params.length - 1], params[0]);
      }
      if (lower.includes("email_verified_at")) {
        state.accountEmail = params[1];
        state.accountEmailVerifiedAt = null;
      }
      if (lower.includes('returning "id"')) {
        return { rows: [[uuid(1), params[0], "admin@example.test", state.accountEmail, "academy-admin", "active", new Date().toISOString()]] };
      }
      return { rows: [] };
    }
    if (lower.includes('insert into "password_reset_tokens"')) {
      return { rows: [] };
    }
    if (lower.includes('update "password_reset_tokens"')) {
      state.validTokenUsed = true;
      return { rows: [] };
    }
    if (lower.includes('select "id" from "registrations"')) {
      const [, sId, gId] = params;
      const match = state.registrationsList.find((row) =>
        row.status === "pending" &&
        (row.identifier === sId || row.identifier === gId || row.guardian_identifier === sId || row.guardian_phone === sId)
      );
      return { rows: match ? [[match.id]] : [] };
    }
    if (lower.includes('insert into "registrations"')) {
      const id = uuid(20000 + state.registrationSeq++);
      state.registrationsList.push({
        id,
        name: params[0],
        identifier: params[1],
        password_hash: params[2],
        role: params[3],
        class_id: params[4],
        board_id: params[5],
        guardian_name: params[6],
        guardian_identifier: params[7],
        guardian_email: params[8],
        guardian_phone: params[9],
        class_grade: params[10],
        ward_name: params[11],
        status: params[12],
      });
      await new Promise((resolve) => setTimeout(resolve, 2));
      return { rows: [[id]] };
    }
    if (lower.includes('from "registrations"')) {
      if (state.rejectError) throw state.rejectError;
      if (!state.rejectRegistrationFound) return { rows: [] };
      return { rows: [[uuid(800), "Applicant", "app@example.test", null, null, null, "hash", "student", uuid(10), uuid(11), "Guardian", "+919876543210", null, "+919876543210", "Class X", "Applicant", state.rejectRegistrationStatus, null, null, null, new Date().toISOString(), new Date().toISOString()]] };
    }
    if (lower.includes('update "registrations"')) {
      if (state.rejectError) throw state.rejectError;
      return { rows: [] };
    }
    if (lower.includes('from "batches"')) {
      return { rows: [[uuid(501), uuid(301), "active"]] };
    }
    if (lower.includes('from "academic_posts"')) {
      return { rows: [[uuid(601), uuid(501), "homework", "HW 1", "Solve", "all", "published", "Assignment", null, null, null, null, null, new Date().toISOString(), new Date().toISOString(), null, uuid(3)]] };
    }
    if (lower.includes('from "enrollments"')) {
      return { rows: [[uuid(610), "active"]] };
    }
    if (lower.includes('from "homework_submissions"')) {
      return { rows: [] };
    }
    if (lower.includes('insert into "academic_posts"')) {
      return { rows: [[uuid(602), "published", "notes.pdf"]] };
    }
    if (lower.includes('insert into "homework_submissions"')) {
      return { rows: [[uuid(620), "submitted", "solution.pdf"]] };
    }
    if (lower.includes('select "id" from "enquiries"')) {
      const [studentName, contactNumber, targetClass, targetBoard, notes] = params;
      const match = state.enquiriesList.find((row) =>
        row.student_name === studentName &&
        row.contact_number === contactNumber &&
        row.target_class === targetClass &&
        row.target_board === targetBoard &&
        row.notes === notes &&
        row.created_at >= Date.now() - 60000
      );
      return { rows: match ? [[match.id]] : [] };
    }
    if (lower.includes('insert into "enquiries"')) {
      const id = uuid(30000 + state.enquirySeq++);
      const now = new Date();
      const row = {
        id,
        student_name: params[0],
        contact_number: params[1],
        email: params[2],
        target_class: params[3],
        target_board: params[4],
        notes: params[5],
        source_page: params[6],
        status: params[7],
        internal_notes: params[8],
        created_at: now.getTime(),
      };
      state.enquiriesList.push(row);
      await new Promise((resolve) => setTimeout(resolve, 2));
      return { rows: [[id, row.student_name, row.contact_number, row.email, row.target_class, row.target_board, row.notes, row.source_page, row.status, row.internal_notes, null, null, now.toISOString(), now.toISOString()]] };
    }
    if (lower.includes('insert into "cms_media_assets"')) {
      return { rows: [[state.uploadedMediaId, "dot.png", "Dot", "", "image/png", 68, 1, 1, "general", TINY_PNG.toString("base64"), uuid(1), new Date().toISOString()]] };
    }
    if (lower.includes('insert into "audit_logs"')) {
      state.audits.push({ text, params });
      return { rows: [] };
    }
    if (lower === "begin") {
      return { rows: [] };
    }
    if (lower === "commit" || lower === "rollback") {
      releaseLocks(heldRow);
      releaseLocks(heldAdvisory);
      return { rows: [] };
    }
    throw new Error(`Unexpected SQL in security test: ${text}`);
  };
  return {
    query,
    release: () => {
      releaseLocks(heldRow);
      releaseLocks(heldAdvisory);
    },
  };
};
const txStore = new AsyncLocalStorage();
const pool = {
  query: (...args) => {
    const ctx = txStore.getStore();
    return (ctx ?? createClient()).query(...args);
  },
  connect: async () => createClient(),
};
const db = drizzle({ client: pool });
const realTransaction = db.transaction.bind(db);
db.transaction = (fn, config) => {
  const txClient = createClient();
  return txStore.run(txClient, async () => {
    try {
      return await realTransaction(fn, config);
    } finally {
      txClient.release();
    }
  });
};
require.cache[require.resolve("../src/db/index.ts")] = { exports: { db } };

class MockCmsError extends Error {
  constructor(reason, status = 400, detail) {
    super(detail ?? reason);
    this.reason = reason;
    this.status = status;
    this.detail = detail;
  }
}
require.cache[require.resolve("../src/lib/cms/store.ts")] = {
  exports: {
    CmsError: MockCmsError,
    readPublishedCms: async () => ({
      landing: {
        enquiryForm: { enabled: true, requireEmail: state.requireEnquiryEmail, disabledMessage: "Disabled" },
      },
    }),
  },
};

const { getClientIp, readFormDataBounded, readJsonBounded, PayloadTooLargeError } = await import("../src/lib/auth/requestSafety.ts");
const { changePassword, issueRecovery, limitCredentialAttempts, redeemCredential } = await import("../src/lib/auth/credentials.ts");
const { loginWithPassword } = await import("../src/lib/auth/login.ts");
const { registerStudent } = await import("../src/lib/admissions/register.ts");
const loginRoute = await import("../src/app/api/auth/login/route.ts");
const registerRoute = await import("../src/app/api/auth/register/route.ts");
const changePasswordRoute = await import("../src/app/api/auth/change-password/route.ts");
const recoveryRoute = await import("../src/app/api/admin/recovery/route.ts");
const enquiriesRoute = await import("../src/app/api/enquiries/route.ts");
const credentialRoute = await import("../src/app/api/auth/credential/route.ts");
const materialsRoute = await import("../src/app/api/academic/materials/route.ts");
const homeworkRoute = await import("../src/app/api/academic/homework/route.ts");
const cmsMediaRoute = await import("../src/app/api/cms/media/route.ts");
const rejectRoute = await import("../src/app/api/admin/registrations/[id]/reject/route.ts");
const approveRoute = await import("../src/app/api/admin/registrations/[id]/approve/route.ts");
const registrationsRoute = await import("../src/app/api/admin/registrations/route.ts");
const accountsRoute = await import("../src/app/api/admin/accounts/route.ts");
const teachersRoute = await import("../src/app/api/admin/teachers/route.ts");
const developersRoute = await import("../src/app/api/admin/developers/route.ts");
const setupRoute = await import("../src/app/api/admin/setup/route.ts");
const adminEnquiriesRoute = await import("../src/app/api/admin/enquiries/route.ts");
const cmsPagesRoute = await import("../src/app/api/cms/pages/route.ts");
const cmsRoute = await import("../src/app/api/cms/route.ts");
const logoutRoute = await import("../src/app/api/auth/logout/route.ts");
const feesRoute = await import("../src/app/api/fees/route.ts");
const payeeRoute = await import("../src/app/api/fees/payee/route.ts");
const accountRoute = await import("../src/app/api/admin/account/route.ts");
const assignmentsRoute = await import("../src/app/api/assignments/route.ts");
const academicRoute = await import("../src/app/api/academic/route.ts");

const makeReq = (url, { method = "POST", headers = {}, body, token } = {}) => {
  cookieHeaderValue = token ?? "";
  return new NextRequest(url, {
    method,
    headers: {
      origin: "http://localhost:3000",
      ...(token ? { cookie: `aroush_session=${token}` } : {}),
      ...headers,
    },
    body,
  });
};

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);
const TINY_PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "ascii");

try {
  delete process.env.TRUSTED_PROXY_HOPS;
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "9.9.9.9, 203.0.113.7" } })), "203.0.113.7");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login")), "unknown");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "not-an-ip" } })), "unknown");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "1".repeat(80) } })), "unknown");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "1.2.3.4; DROP TABLE users" } })), "unknown");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "2001:DB8::1" } })), "2001:db8::1");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "::ffff:203.0.113.9" } })), "203.0.113.9");
  assert.ok(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "2001:0db8:85a3:0000:0000:8a2e:0370:7334" } })).length <= 45);
  process.env.TRUSTED_PROXY_HOPS = "2";
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "9.9.9.9, 198.51.100.4, 10.0.0.1" } })), "198.51.100.4");
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "198.51.100.4" } })), "unknown");
  process.env.TRUSTED_PROXY_HOPS = "0";
  assert.equal(getClientIp(makeReq("http://localhost:3000/api/auth/login", { headers: { "x-forwarded-for": "203.0.113.7" } })), "unknown");
  delete process.env.TRUSTED_PROXY_HOPS;
  console.log("PASS: getClientIp handles spoofing, proxy hops, IPv4, IPv6, malformed, missing, and >45-char headers");

  const validToken = "a".repeat(64);
  for (let i = 0; i < 12; i++) {
    const fakeToken = randomBytes(32).toString("hex");
    const res = await credentialRoute.POST(makeReq("http://localhost:3000/api/auth/credential", {
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({ purpose: "activation", token: fakeToken, password: "StrongPassword123!" }),
    }));
    assert.equal(res.status, 400);
    assert.ok(state.attempts.every((row) => row.identifier !== "redeem:global"));
    assert.ok(state.attempts.every((row) => !row.identifier.includes(fakeToken)));
    assert.ok(state.attempts.every((row) => row.ip_address === null || row.ip_address.length <= 45));
  }
  assert.equal(state.attempts.filter((row) => row.identifier === "redeem:ip:203.0.113.10").length, 10);

  const oversizedHeaderRes = await credentialRoute.POST(makeReq("http://localhost:3000/api/auth/credential", {
    headers: { "content-type": "application/json", "x-forwarded-for": "9".repeat(120) },
    body: JSON.stringify({ purpose: "activation", token: "b".repeat(64), password: "StrongPassword123!" }),
  }));
  assert.equal(oversizedHeaderRes.status, 400);
  assert.ok(state.attempts.every((row) => row.ip_address === null || row.ip_address.length <= 45));

  const legitRes = await credentialRoute.POST(makeReq("http://localhost:3000/api/auth/credential", {
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.20" },
    body: JSON.stringify({ purpose: "activation", token: validToken, password: "StrongPassword123!" }),
  }));
  assert.equal(legitRes.status, 200);
  assert.ok(state.attempts.every((row) => !row.identifier.includes(validToken)));
  console.log("PASS: /api/auth/credential prevents academy-wide DoS, avoids raw tokens in rate-limit keys, and bounds IP length");

  const repeatedToken = "c".repeat(64);
  hashPasswordCalls = 0;
  for (let i = 0; i < 6; i++) {
    const res = await credentialRoute.POST(makeReq("http://localhost:3000/api/auth/credential", {
      headers: { "content-type": "application/json", "x-forwarded-for": `198.51.100.${i + 1}` },
      body: JSON.stringify({ purpose: "activation", token: repeatedToken, password: "StrongPassword123!" }),
    }));
    assert.equal(res.status, 400);
  }
  assert.equal(state.attempts.filter((row) => row.identifier === `redeem:token:${sha256(repeatedToken)}`).length, 5);
  assert.equal(hashPasswordCalls, 0);
  console.log("PASS: per-token-hash limit blocks repeated token probes across rotated IPs without revealing existence");

  const concurrentLimitKey = "change:concurrent-user";
  const concurrentLimitResults = await Promise.all(
    Array.from({ length: 20 }, () => limitCredentialAttempts(db, concurrentLimitKey, "203.0.113.55", 5))
  );
  assert.equal(concurrentLimitResults.filter(Boolean).length, 5);
  assert.equal(state.attempts.filter((row) => row.identifier === concurrentLimitKey).length, 5);

  const longKey = "k".repeat(300);
  const longKeyResults = await Promise.all(
    Array.from({ length: 6 }, () => limitCredentialAttempts(db, longKey, "203.0.113.56", 2))
  );
  assert.equal(longKeyResults.filter(Boolean).length, 2);
  assert.equal(state.attempts.filter((row) => row.identifier === longKey.slice(0, 255)).length, 2);

  const concurrentIpResults = await Promise.all(
    Array.from({ length: 15 }, () => credentialRoute.POST(makeReq("http://localhost:3000/api/auth/credential", {
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.77" },
      body: JSON.stringify({ purpose: "activation", token: randomBytes(32).toString("hex"), password: "StrongPassword123!" }),
    })))
  );
  assert.ok(concurrentIpResults.every((res) => res.status === 400));
  assert.equal(state.attempts.filter((row) => row.identifier === "redeem:ip:203.0.113.77").length, 10);

  hashPasswordCalls = 0;
  state.validTokenPurpose = "recovery";
  state.validTokenUsed = false;
  state.validTokenExpiresAt = new Date(Date.now() + 600000);
  state.validUserStatus = "active";
  assert.equal(await redeemCredential(db, validToken, "StrongPassword123!", "activation", "203.0.113.80"), false);
  state.validTokenPurpose = "activation";
  state.validTokenUsed = true;
  state.validUserStatus = "inactive";
  assert.equal(await redeemCredential(db, validToken, "StrongPassword123!", "activation", "203.0.113.81"), false);
  state.validTokenUsed = false;
  state.validTokenExpiresAt = new Date(Date.now() - 60000);
  assert.equal(await redeemCredential(db, validToken, "StrongPassword123!", "activation", "203.0.113.82"), false);
  state.validTokenExpiresAt = new Date(Date.now() + 600000);
  state.validUserStatus = "active";
  assert.equal(await redeemCredential(db, validToken, "StrongPassword123!", "activation", "203.0.113.83"), false);
  assert.equal(hashPasswordCalls, 0);

  state.attempts = state.attempts.filter((row) => !row.identifier.startsWith("redeem:token:"));
  state.validTokenPurpose = "recovery";
  state.validTokenUsed = false;
  state.validUserStatus = "active";
  state.sessionDeletes = 0;
  const recoveryConcurrent = await Promise.all([
    redeemCredential(db, validToken, "StrongPassword123!", "recovery", "203.0.113.90"),
    redeemCredential(db, validToken, "StrongPassword123!", "recovery", "203.0.113.91"),
  ]);
  assert.equal(recoveryConcurrent.filter(Boolean).length, 1);
  assert.equal(recoveryConcurrent.filter((ok) => !ok).length, 1);
  assert.equal(state.sessionDeletes, 1);

  const adminCurrentHash = await realPassword.hashPassword("AdminOldPass123!");
  state.passwordHashes.set(uuid(1), adminCurrentHash);
  state.validUserStatus = "active";
  state.sessionDeletes = 0;
  const issuedToken = await issueRecovery(db, uuid(1), "AdminOldPass123!", uuid(701), "203.0.113.92", "recovery");
  assert.match(issuedToken ?? "", /^[0-9a-f]{64}$/);
  assert.equal(await changePassword(db, uuid(1), "AdminOldPass123!", "AdminNewPass123!", "203.0.113.93"), true);
  assert.equal(state.sessionDeletes, 1);
  console.log("PASS: concurrent rate limits serialize atomically, invalid tokens skip scrypt, and single-use recovery/changePassword work");

  let cancelled = false;
  const chunkedOversize = (chunkBytes, totalChunks) => new ReadableStream({
    pull(controller) {
      if (totalChunks-- <= 0) controller.close();
      else controller.enqueue(new Uint8Array(chunkBytes).fill(65));
    },
    cancel() {
      cancelled = true;
    },
  });

  await assert.rejects(
    () => readFormDataBounded(new NextRequest("http://localhost:3000/api/cms/media", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=----b" },
      body: chunkedOversize(512 * 1024, 20),
      duplex: "half",
    }), 2 * 1024 * 1024),
    PayloadTooLargeError
  );
  assert.equal(cancelled, true);

  for (const [label, route, token, limitBytes] of [
    ["materials", materialsRoute.POST, "teacher-tok", 16 * 1024 * 1024],
    ["homework", homeworkRoute.POST, "student-tok", 16 * 1024 * 1024],
    ["cms-media", cmsMediaRoute.POST, "admin-tok", 3 * 1024 * 1024],
  ]) {
    const unauth = await route(makeReq(`http://localhost:3000/api/${label}`, {
      headers: { "content-type": "multipart/form-data; boundary=----b", "content-length": "100" },
      body: "invalid",
    }));
    assert.equal(unauth.status, 401);

    const clOver = await route(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "multipart/form-data; boundary=----b", "content-length": String(limitBytes + 1024) },
      body: "x",
    }));
    assert.equal(clOver.status, 413);

    const streamOver = await route(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "multipart/form-data; boundary=----b" },
      body: chunkedOversize(1024 * 1024, 18),
      duplex: "half",
    }));
    assert.equal(streamOver.status, 413);

    const malformed = await route(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "multipart/form-data; boundary=----b" },
      body: "not-valid-multipart",
    }));
    assert.equal(malformed.status, 400);
  }
  console.log("PASS: multipart endpoints enforce auth, Content-Length, and chunked stream 413 limits");

  const emptyMatForm = new FormData();
  emptyMatForm.set("batchId", uuid(501));
  emptyMatForm.set("title", "Empty");
  emptyMatForm.set("body", "Text");
  emptyMatForm.set("file", new File([], "empty.pdf", { type: "application/pdf" }));
  const emptyMatRes = await materialsRoute.POST(makeReq("http://localhost:3000/api/academic/materials", { token: "teacher-tok", body: emptyMatForm }));
  assert.equal(emptyMatRes.status, 400);

  const validMatForm = new FormData();
  validMatForm.set("batchId", uuid(501));
  validMatForm.set("title", "Chapter 1");
  validMatForm.set("body", "Notes body");
  validMatForm.set("file", new File([TINY_PDF], "notes.pdf", { type: "application/pdf" }));
  const validMatRes = await materialsRoute.POST(makeReq("http://localhost:3000/api/academic/materials", { token: "teacher-tok", body: validMatForm }));
  assert.equal(validMatRes.status, 201);

  const validHwForm = new FormData();
  validHwForm.set("postId", uuid(601));
  validHwForm.set("answerText", "Completed");
  validHwForm.set("file", new File([TINY_PDF], "solution.pdf", { type: "application/pdf" }));
  const validHwRes = await homeworkRoute.POST(makeReq("http://localhost:3000/api/academic/homework", { token: "student-tok", body: validHwForm }));
  assert.equal(validHwRes.status, 201);

  const validCmsForm = new FormData();
  validCmsForm.set("file", new File([TINY_PNG], "dot.png", { type: "image/png" }));
  validCmsForm.set("alt", "Dot");
  const validCmsRes = await cmsMediaRoute.POST(makeReq("http://localhost:3000/api/cms/media", { token: "admin-tok", body: validCmsForm }));
  assert.equal(validCmsRes.status, 201);
  console.log("PASS: valid multipart uploads succeed across materials, homework, and CMS media");

  const origConsoleError = console.error;
  console.error = () => {};
  try {
    state.rejectError = new Error("SECRET_INTERNAL_DB_DETAIL");
    const errRes = await rejectRoute.POST(
      makeReq(`http://localhost:3000/api/admin/registrations/${uuid(800)}/reject`, {
        token: "admin-tok",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "Incomplete documents provided" }),
      }),
      { params: Promise.resolve({ id: uuid(800) }) }
    );
    const errBody = await errRes.text();
    assert.equal(errRes.status, 503);
    assert.equal(errRes.headers.get("cache-control"), "private, no-store");
    assert.ok(!errBody.includes("SECRET_INTERNAL_DB_DETAIL"));
    state.rejectError = null;

    state.rejectRegistrationFound = false;
    const notFoundRes = await rejectRoute.POST(
      makeReq(`http://localhost:3000/api/admin/registrations/${uuid(800)}/reject`, {
        token: "admin-tok",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "Incomplete documents provided" }),
      }),
      { params: Promise.resolve({ id: uuid(800) }) }
    );
    assert.equal(notFoundRes.status, 404);
    state.rejectRegistrationFound = true;

    state.rejectRegistrationStatus = "approved";
    const conflictRes = await rejectRoute.POST(
      makeReq(`http://localhost:3000/api/admin/registrations/${uuid(800)}/reject`, {
        token: "admin-tok",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "Incomplete documents provided" }),
      }),
      { params: Promise.resolve({ id: uuid(800) }) }
    );
    assert.equal(conflictRes.status, 409);

    const longEmailRes = await accountRoute.PATCH(makeReq("http://localhost:3000/api/admin/account", {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Admin User", email: `${"a".repeat(250)}@example.test` }),
    }));
    assert.equal(longEmailRes.status, 400);

    state.accountUpdateError = Object.assign(new Error("duplicate key"), { code: "23505" });
    const dupEmailRes = await accountRoute.PATCH(makeReq("http://localhost:3000/api/admin/account", {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Admin User", email: "taken@example.test" }),
    }));
    assert.equal(dupEmailRes.status, 409);
    state.accountUpdateError = null;

    state.updates.length = 0;
    const sameEmailRes = await accountRoute.PATCH(makeReq("http://localhost:3000/api/admin/account", {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Admin Renamed", email: "admin-current@example.test" }),
    }));
    assert.equal(sameEmailRes.status, 200);
    assert.ok(!state.updates[0].text.toLowerCase().includes("email_verified_at"));

    state.updates.length = 0;
    state.audits.length = 0;
    const newEmailRes = await accountRoute.PATCH(makeReq("http://localhost:3000/api/admin/account", {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Admin Renamed", email: "admin-new@example.test" }),
    }));
    assert.equal(newEmailRes.status, 200);
    assert.ok(state.updates[0].text.toLowerCase().includes("email_verified_at"));
    assert.ok(!JSON.stringify(state.audits[0].params).includes("admin-new@example.test"));
  } finally {
    console.error = origConsoleError;
  }

  const devAssignments = await assignmentsRoute.GET(makeReq("http://localhost:3000/api/assignments", { method: "GET", token: "dev-tok" }));
  assert.equal(devAssignments.status, 403);
  const devAcademic = await academicRoute.GET(makeReq("http://localhost:3000/api/academic", { method: "GET", token: "dev-tok" }));
  assert.equal(devAcademic.status, 403);
  console.log("PASS: error leakage removed, account email verification/23505 fixed, and developer role returns 403");

  const validJson = await readJsonBounded(makeReq("http://localhost:3000/api/auth/login", { body: '{"ok":true}' }), 32);
  assert.deepEqual(validJson, { ok: true });
  await assert.rejects(() => readJsonBounded(makeReq("http://localhost:3000/api/auth/login", { headers: { "content-length": "100" }, body: '{"a":1}' }), 32), PayloadTooLargeError);
  await assert.rejects(() => readJsonBounded(new NextRequest("http://localhost:3000/api/auth/login", { method: "POST", body: chunkedOversize(64, 4), duplex: "half" }), 128), PayloadTooLargeError);
  await assert.rejects(() => readJsonBounded(makeReq("http://localhost:3000/api/auth/login", { body: "{" }), 32), SyntaxError);
  await assert.rejects(() => readJsonBounded(makeReq("http://localhost:3000/api/auth/login", { body: new Uint8Array([0xff, 0xfe]) }), 32), TypeError);

  const bigJson = JSON.stringify({ pad: "x".repeat(20000) });
  for (const [label, fn, token] of [
    ["login", loginRoute.POST, undefined],
    ["register", registerRoute.POST, undefined],
    ["credential", credentialRoute.POST, undefined],
    ["change-password", changePasswordRoute.POST, "admin-tok"],
    ["recovery", recoveryRoute.POST, "admin-tok"],
    ["enquiries", enquiriesRoute.POST, undefined],
    ["admin-account", accountRoute.PATCH, "admin-tok"],
  ]) {
    const res = await fn(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.150" },
      body: bigJson,
    }));
    assert.equal(res.status, 413, `${label} must return 413 on oversized JSON`);
    assert.equal(res.headers.get("cache-control"), "private, no-store", `${label} must set no-store`);
  }
  const bigReject = await rejectRoute.POST(
    makeReq(`http://localhost:3000/api/admin/registrations/${uuid(800)}/reject`, {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: bigJson,
    }),
    { params: Promise.resolve({ id: uuid(800) }) }
  );
  assert.equal(bigReject.status, 413);
  const bigCmsMedia = await cmsMediaRoute.PATCH(makeReq("http://localhost:3000/api/cms/media", {
    token: "admin-tok",
    headers: { "content-type": "application/json" },
    body: bigJson,
  }));
  assert.equal(bigCmsMedia.status, 413);
  assert.equal(bigCmsMedia.headers.get("cache-control"), "private, no-store");

  const hugeCmsJson = JSON.stringify({ pad: "x".repeat(520000) });
  for (const [label, fn, token, payload] of [
    ["admin-enquiries-patch", adminEnquiriesRoute.PATCH, "admin-tok", bigJson],
    ["cms-pages-post", cmsPagesRoute.POST, "admin-tok", JSON.stringify({ pad: "x".repeat(260000) })],
    ["cms-patch", cmsRoute.PATCH, "admin-tok", hugeCmsJson],
    ["admin-developers", developersRoute.POST, "admin-tok", bigJson],
    ["admin-setup-post", setupRoute.POST, "admin-tok", bigJson],
    ["admin-setup-patch", setupRoute.PATCH, "admin-tok", bigJson],
    ["admin-teachers", teachersRoute.POST, "admin-tok", bigJson],
    ["fees-post", feesRoute.POST, "admin-tok", bigJson],
    ["fees-patch", feesRoute.PATCH, "admin-tok", bigJson],
    ["fees-payee", payeeRoute.PUT, "admin-tok", bigJson],
    ["academic-post", academicRoute.POST, "admin-tok", bigJson],
    ["academic-patch", academicRoute.PATCH, "admin-tok", bigJson],
    ["materials-json", materialsRoute.POST, "teacher-tok", JSON.stringify({ pad: "x".repeat(25000) })],
    ["homework-json-post", homeworkRoute.POST, "student-tok", bigJson],
    ["homework-json-patch", homeworkRoute.PATCH, "teacher-tok", bigJson],
  ]) {
    const res = await fn(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "application/json" },
      body: payload,
    }));
    assert.equal(res.status, 413, `${label} must return 413 on oversized JSON`);
    assert.equal(res.headers.get("cache-control"), "private, no-store", `${label} must set no-store`);
  }
  const bigApprove = await approveRoute.POST(
    makeReq(`http://localhost:3000/api/admin/registrations/${uuid(800)}/approve`, {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: bigJson,
    }),
    { params: Promise.resolve({ id: uuid(800) }) }
  );
  assert.equal(bigApprove.status, 413);
  assert.equal(bigApprove.headers.get("cache-control"), "private, no-store");
  assert.equal(bigApprove.headers.get("referrer-policy"), "no-referrer");

  const badUtf8 = new Uint8Array([0xff, 0xfe]);
  for (const [label, fn, token, expectedStatus] of [
    ["login", loginRoute.POST, undefined, 401],
    ["register", registerRoute.POST, undefined, 400],
    ["credential", credentialRoute.POST, undefined, 400],
    ["change-password", changePasswordRoute.POST, "admin-tok", 400],
    ["recovery", recoveryRoute.POST, "admin-tok", 400],
    ["enquiries", enquiriesRoute.POST, undefined, 400],
    ["admin-account", accountRoute.PATCH, "admin-tok", 400],
    ["admin-enquiries", adminEnquiriesRoute.PATCH, "admin-tok", 400],
    ["cms-pages", cmsPagesRoute.POST, "admin-tok", 400],
    ["cms", cmsRoute.PATCH, "admin-tok", 400],
    ["cms-media", cmsMediaRoute.PATCH, "admin-tok", 400],
    ["admin-developers", developersRoute.POST, "admin-tok", 400],
    ["admin-setup", setupRoute.POST, "admin-tok", 400],
    ["admin-teachers", teachersRoute.POST, "admin-tok", 400],
    ["fees", feesRoute.POST, "admin-tok", 400],
    ["fees-payee", payeeRoute.PUT, "admin-tok", 400],
    ["academic", academicRoute.POST, "admin-tok", 400],
  ]) {
    const badJsonRes = await fn(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "application/json" },
      body: "{bad",
    }));
    assert.equal(badJsonRes.status, expectedStatus, `${label} malformed JSON status`);
    assert.equal(badJsonRes.headers.get("cache-control"), "private, no-store", `${label} malformed JSON no-store`);
    const badUtf8Res = await fn(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "application/json" },
      body: badUtf8,
    }));
    assert.equal(badUtf8Res.status, expectedStatus, `${label} invalid UTF-8 status`);
    assert.equal(badUtf8Res.headers.get("cache-control"), "private, no-store", `${label} invalid UTF-8 no-store`);
    const arrayRes = await fn(makeReq(`http://localhost:3000/api/${label}`, {
      token,
      headers: { "content-type": "application/json" },
      body: "[]",
    }));
    assert.equal(arrayRes.status, expectedStatus, `${label} array JSON status`);
    assert.equal(arrayRes.headers.get("cache-control"), "private, no-store", `${label} array JSON no-store`);
  }
  const arrayApprove = await approveRoute.POST(
    makeReq(`http://localhost:3000/api/admin/registrations/${uuid(800)}/approve`, {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: "[]",
    }),
    { params: Promise.resolve({ id: uuid(800) }) }
  );
  assert.equal(arrayApprove.status, 400);
  assert.equal(arrayApprove.headers.get("cache-control"), "private, no-store");
  assert.equal(arrayApprove.headers.get("referrer-policy"), "no-referrer");
  console.log("PASS: readJsonBounded preserves PayloadTooLargeError (413) separate from SyntaxError/TypeError (400/401)");

  for (const badUserId of [
    "------------------------------------",
    "a".repeat(36),
    "00000000-0000-4000-8000-00000000000g",
    "00000000000040008000000000000001----",
  ]) {
    const res = await recoveryRoute.POST(makeReq("http://localhost:3000/api/admin/recovery", {
      token: "admin-tok",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.160" },
      body: JSON.stringify({ purpose: "recovery", userId: badUserId, adminPassword: "AdminNewPass123!" }),
    }));
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  }
  state.passwordHashes.set(uuid(1), await realPassword.hashPassword("AdminRecoveryPass123!"));
  state.validUserStatus = "active";
  const goodRecovery = await recoveryRoute.POST(makeReq("http://localhost:3000/api/admin/recovery", {
    token: "admin-tok",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.161" },
    body: JSON.stringify({ purpose: "recovery", userId: uuid(701), adminPassword: "AdminRecoveryPass123!" }),
  }));
  assert.equal(goodRecovery.status, 200);
  assert.equal(goodRecovery.headers.get("cache-control"), "private, no-store");
  assert.equal(goodRecovery.headers.get("referrer-policy"), "no-referrer");
  console.log("PASS: /api/admin/recovery enforces strict RFC UUID format and security headers");

  const raceUserHash = await realPassword.hashPassword("RaceInitialPass123!");
  state.passwordHashes.set(uuid(1), raceUserHash);
  state.validUserStatus = "active";
  state.attempts = [];
  state.sessionDeletes = 0;
  state.audits = [];
  state.updates = [];
  const pwRace = await Promise.all([
    changePassword(db, uuid(1), "RaceInitialPass123!", "RaceUpdatedPassA123!", "203.0.113.170"),
    changePassword(db, uuid(1), "RaceInitialPass123!", "RaceUpdatedPassB123!", "203.0.113.171"),
  ]);
  assert.equal(pwRace.filter(Boolean).length, 1);
  assert.equal(pwRace.filter((ok) => !ok).length, 1);
  assert.equal(state.sessionDeletes, 1);
  assert.equal(state.updates.length, 1);
  assert.equal(state.audits.length, 1);
  console.log("PASS: concurrent changePassword serializes via FOR UPDATE with single update and session revocation");

  state.attempts = [];
  const loginPasswordHash = await realPassword.hashPassword("StudentLoginPass123!");
  state.loginUser = {
    id: uuid(750),
    identifier: "loginuser@example.test",
    email: "loginuser@example.test",
    phone: null,
    emailVerifiedAt: new Date().toISOString(),
    phoneVerifiedAt: null,
    passwordHash: loginPasswordHash,
    role: "student",
    name: "Login User",
    status: "active",
  };
  const concurrentIdLogins = await Promise.all(
    Array.from({ length: 12 }, (_, i) => loginWithPassword("loginuser@example.test", "WrongPassword123!", `203.0.113.${20 + i}`, db))
  );
  assert.equal(concurrentIdLogins.filter((r) => r.reason === "invalid").length, 5);
  assert.equal(concurrentIdLogins.filter((r) => r.reason === "locked").length, 7);

  state.attempts = [];
  const concurrentIpLogins = await Promise.all(
    Array.from({ length: 26 }, (_, i) => loginWithPassword(`spray${i}@example.test`, "WrongPassword123!", "198.51.100.200", db))
  );
  assert.equal(concurrentIpLogins.filter((r) => r.reason === "invalid").length, 20);
  assert.equal(concurrentIpLogins.filter((r) => r.reason === "locked").length, 6);

  state.attempts = [];
  for (let i = 0; i < 4; i++) {
    const failed = await loginWithPassword("loginuser@example.test", "WrongPassword123!", "198.51.100.201", db);
    assert.equal(failed.reason, "invalid");
  }
  const otherIpFailed = await loginWithPassword("loginuser@example.test", "WrongPassword123!", "198.51.100.202", db);
  assert.equal(otherIpFailed.reason, "invalid");
  const badLoginRes = await loginRoute.POST(makeReq("http://localhost:3000/api/auth/login", {
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.203" },
    body: JSON.stringify({ identifier: "loginuser@example.test", password: "WrongPassword123!" }),
  }));
  assert.equal(badLoginRes.status, 429);
  assert.equal(badLoginRes.headers.get("cache-control"), "private, no-store");

  const firstFailIndex = state.attempts.findIndex((r) => r.ip_address === "198.51.100.201");
  state.attempts.splice(firstFailIndex, 1);
  const okLoginRes = await loginRoute.POST(makeReq("http://localhost:3000/api/auth/login", {
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.201" },
    body: JSON.stringify({ identifier: "loginuser@example.test", password: "StudentLoginPass123!" }),
  }));
  assert.equal(okLoginRes.status, 200);
  assert.equal(okLoginRes.headers.get("cache-control"), "private, no-store");
  assert.equal(state.attempts.filter((r) => r.identifier === "loginuser@example.test" && r.ip_address === "198.51.100.201" && r.success === false).length, 0);
  assert.equal(state.attempts.filter((r) => r.identifier === "loginuser@example.test" && r.ip_address === "198.51.100.202" && r.success === false).length, 1);
  state.attempts = [];
  for (let i = 0; i < 20; i++) {
    state.attempts.push({
      id: uuid(40000 + i),
      identifier: `payee:${uuid(1)}`,
      ip_address: "198.51.100.205",
      success: false,
      createdAt: Date.now(),
    });
  }
  const payeeNonPolluting = await loginWithPassword("loginuser@example.test", "WrongPassword123!", "198.51.100.205", db);
  assert.equal(payeeNonPolluting.reason, "invalid");
  console.log("PASS: login rate limits serialize atomically (5/id, 20/ip), clear stale same-IP failures, ignore payee attempts, and set no-store");

  const makeRegInput = (id, gPhone) => ({
    name: "Test Student",
    identifier: id,
    password: "ValidRegPassword123!",
    class_id: uuid(10),
    board_id: uuid(11),
    guardian_name: "Test Guardian",
    guardian_phone: gPhone,
  });

  state.attempts = [];
  state.registrationsList = [];
  state.existingUsers = [];
  const sameStudent = await Promise.all(
    Array.from({ length: 6 }, (_, i) => registerStudent(makeRegInput("dupstudent@example.test", `+91980000010${i}`), `203.0.113.${50 + i}`, db))
  );
  assert.equal(sameStudent.filter((r) => r.ok).length, 1);
  assert.equal(state.registrationsList.length, 1);

  state.attempts = [];
  state.registrationsList = [];
  const crossConflict = await Promise.all([
    registerStudent(makeRegInput("9800000201", "9800000202"), "203.0.113.60", db),
    registerStudent(makeRegInput("9800000202", "9800000203"), "203.0.113.61", db),
  ]);
  assert.equal(crossConflict.filter((r) => r.ok).length, 1);
  assert.equal(state.registrationsList.length, 1);

  state.attempts = [];
  state.registrationsList = [];
  const siblings = await Promise.all([
    registerStudent(makeRegInput("sib1@example.test", "9800000301"), "203.0.113.62", db),
    registerStudent(makeRegInput("sib2@example.test", "9800000301"), "203.0.113.63", db),
  ]);
  assert.equal(siblings.filter((r) => r.ok).length, 2);
  assert.equal(state.registrationsList.length, 2);

  state.attempts = [];
  state.registrationsList = [];
  const sameIpRegs = await Promise.all(
    Array.from({ length: 8 }, (_, i) => registerRoute.POST(makeReq("http://localhost:3000/api/auth/register", {
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.220" },
      body: JSON.stringify(makeRegInput(`ipstud${i}@example.test`, `+91980000040${i}`)),
    })))
  );
  assert.equal(sameIpRegs.filter((r) => r.status === 201).length, 5);
  assert.equal(sameIpRegs.filter((r) => r.status === 429).length, 3);
  assert.ok(sameIpRegs.every((r) => r.headers.get("cache-control") === "private, no-store"));

  state.existingUsers = [{ identifier: "taken@example.test", email: "taken@example.test", phone: null, role: "student" }];
  assert.equal((await registerStudent(makeRegInput("taken@example.test", "9800000501"), "198.51.100.221", db)).ok, false);
  state.existingUsers = [];

  state.attempts = [];
  state.registrationsList = [];
  const unkA = await registerStudent(makeRegInput("unk1@example.test", "9800000601"), "unknown", db);
  const unkB = await registerStudent(makeRegInput("unk2@example.test", "9800000602"), "unknown", db);
  assert.equal(unkA.ok, true);
  assert.equal(unkB.ok, true);
  const unkFlood = await Promise.all(
    Array.from({ length: 7 }, (_, i) => registerStudent(makeRegInput(`unkg${i}@example.test`, "9800000701"), "unknown", db))
  );
  assert.equal(unkFlood.filter((r) => r.ok).length, 5);
  console.log("PASS: registration rate limits, unknown-IP policy, duplicate/cross-role races, and no-store verified");

  state.attempts = [];
  state.enquiriesList = [];
  const makeEnq = (n, contact = `98765000${String(n).padStart(2, "0")}`) => ({
    studentName: `Enquiry Student ${n}`,
    contactNumber: contact,
    targetClass: "Class X",
    targetBoard: "ICSE",
    notes: `Note ${n}`,
  });
  const badEnq = await enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.240" },
    body: JSON.stringify({ studentName: "A", contactNumber: "123" }),
  }));
  assert.equal(badEnq.status, 400);
  assert.equal(state.attempts.length, 0);
  assert.equal(state.enquiriesList.length, 0);

  const enqIpFlood = await Promise.all(
    Array.from({ length: 12 }, (_, i) => enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.240" },
      body: JSON.stringify(makeEnq(i)),
    })))
  );
  assert.equal(enqIpFlood.filter((r) => r.status === 201).length, 8);
  assert.equal(enqIpFlood.filter((r) => r.status === 429).length, 4);
  assert.equal(state.enquiriesList.length, 8);

  state.attempts = [];
  state.enquiriesList = [];
  const dupEnq = await Promise.all(
    Array.from({ length: 3 }, () => enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.241" },
      body: JSON.stringify(makeEnq(99, "9876599999")),
    })))
  );
  assert.ok(dupEnq.every((r) => r.status === 201));
  const dupIds = await Promise.all(dupEnq.map(async (r) => (await r.json()).id));
  assert.equal(new Set(dupIds).size, 1);
  assert.equal(state.enquiriesList.length, 1);

  state.attempts = [];
  state.enquiriesList = [];
  const unkEnqA = await enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
    headers: { "content-type": "application/json" },
    body: JSON.stringify(makeEnq(1, "9876511111")),
  }));
  const unkEnqB = await enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
    headers: { "content-type": "application/json" },
    body: JSON.stringify(makeEnq(2, "9876522222")),
  }));
  assert.equal(unkEnqA.status, 201);
  assert.equal(unkEnqB.status, 201);
  const unkEnqFlood = await Promise.all(
    Array.from({ length: 10 }, (_, i) => enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(makeEnq(20 + i, "9876533333")),
    })))
  );
  assert.equal(unkEnqFlood.filter((r) => r.status === 201).length, 8);
  assert.equal(unkEnqFlood.filter((r) => r.status === 429).length, 2);
  assert.ok(state.attempts.every((r) => !r.identifier.includes("9876533333")));
  state.attempts = [];
  state.enquiriesList = [];
  state.requireEnquiryEmail = true;
  for (const badEmail of [{}, 123, ["a@b.com"], "   ", ""]) {
    const res = await enquiriesRoute.POST(makeReq("http://localhost:3000/api/enquiries", {
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.242" },
      body: JSON.stringify({ ...makeEnq(50, "9876544444"), email: badEmail }),
    }));
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
  }
  assert.equal(state.attempts.length, 0);
  assert.equal(state.enquiriesList.length, 0);
  state.requireEnquiryEmail = false;
  console.log("PASS: enquiries serialize 8/15m atomically, deduplicate concurrent retries, and isolate unknown IPs safely");

  for (const badId of ["------------------------------------", "a".repeat(36)]) {
    const badEnqPatch = await adminEnquiriesRoute.PATCH(makeReq("http://localhost:3000/api/admin/enquiries", {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: badId, status: "contacted" }),
    }));
    assert.equal(badEnqPatch.status, 400);
    assert.equal(badEnqPatch.headers.get("cache-control"), "private, no-store");
    const badMediaPatch = await cmsMediaRoute.PATCH(makeReq("http://localhost:3000/api/cms/media", {
      token: "admin-tok",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: badId, alt: "x" }),
    }));
    assert.equal(badMediaPatch.status, 400);
    assert.equal(badMediaPatch.headers.get("cache-control"), "private, no-store");
  }

  for (const [label, fn, method, token, expectedStatus] of [
    ["logout-ok", logoutRoute.POST, "POST", "admin-tok", 200],
    ["accounts-unauth", accountsRoute.GET, "GET", undefined, 401],
    ["accounts-dev", accountsRoute.GET, "GET", "dev-tok", 403],
    ["registrations-unauth", registrationsRoute.GET, "GET", undefined, 401],
    ["registrations-dev", registrationsRoute.GET, "GET", "dev-tok", 403],
    ["teachers-dev", teachersRoute.POST, "POST", "dev-tok", 403],
    ["developers-dev", developersRoute.POST, "POST", "dev-tok", 403],
    ["admin-enquiries-dev", adminEnquiriesRoute.GET, "GET", "dev-tok", 403],
    ["cms-student", cmsRoute.GET, "GET", "student-tok", 403],
    ["fees-dev", feesRoute.GET, "GET", "dev-tok", 403],
    ["fees-teacher", feesRoute.GET, "GET", "teacher-tok", 403],
  ]) {
    const res = await fn(makeReq(`http://localhost:3000/api/${label}`, { method, token }));
    assert.equal(res.status, expectedStatus, `${label} status`);
    assert.equal(res.headers.get("cache-control"), "private, no-store", `${label} no-store`);
  }
  const crossOriginLogout = await logoutRoute.POST(makeReq("http://localhost:3000/api/auth/logout", {
    headers: { origin: "https://evil.example" },
    token: "admin-tok",
  }));
  assert.equal(crossOriginLogout.status, 403);
  assert.equal(crossOriginLogout.headers.get("cache-control"), "private, no-store");
  console.log("PASS: strict UUIDs, role guards, same-origin checks, and no-store headers enforced across routes");

  console.log("ALL WAVE 1A SECURITY REGRESSION CHECKS PASSED");
} finally {
  rmSync(tempStorage, { recursive: true, force: true });
  rmSync(tempCmsMedia, { recursive: true, force: true });
}
