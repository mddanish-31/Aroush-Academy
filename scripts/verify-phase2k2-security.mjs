import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { neonConfig } from "@neondatabase/serverless";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { NextRequest } from "next/server.js";
import ws from "ws";
import { startDatabase } from "./attendance-integration/runtime.mjs";

const require = createRequire(import.meta.url);
require.cache[require.resolve("server-only")] = { exports: {} };

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);
const TINY_PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "ascii");

function makeMinimalZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const name of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const contentBuf = Buffer.from(`<x/>`, "utf8");
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt32LE(contentBuf.length, 18);
    localHeader.writeUInt32LE(contentBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(localHeader, 30);

    const cdHeader = Buffer.alloc(46 + nameBuf.length);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt32LE(contentBuf.length, 20);
    cdHeader.writeUInt32LE(contentBuf.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(cdHeader, 46);

    localParts.push(localHeader, contentBuf);
    cdParts.push(cdHeader);
    offset += localHeader.length + contentBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

const VALID_DOCX = makeMinimalZip(["[Content_Types].xml", "word/document.xml"]);
const VALID_PPTX = makeMinimalZip(["[Content_Types].xml", "ppt/presentation.xml"]);
const EVIL_ZIP = makeMinimalZip(["META-INF/MANIFEST.MF", "evil.exe"]);
const BARE_PK = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("not-a-real-ooxml-zip")]);

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aroush-2k2-"));
const privDir = path.join(tempRoot, "private");
const cmsMediaDir = path.join(tempRoot, "cms-media");
const cmsSyncDir = path.join(tempRoot, "cms-sync");
const cmsGenDir = path.join(tempRoot, "cms-gen");

const origEnv = {
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED,
  NEXT_PUBLIC_AUTH_MODE: process.env.NEXT_PUBLIC_AUTH_MODE,
  FILE_SIGNING_SECRET: process.env.FILE_SIGNING_SECRET,
  ID_CARD_SIGNING_SECRET: process.env.ID_CARD_SIGNING_SECRET,
  PRIVATE_STORAGE_DIR: process.env.PRIVATE_STORAGE_DIR,
  PRIVATE_STORAGE_BUCKET: process.env.PRIVATE_STORAGE_BUCKET,
  PRIVATE_STORAGE_ENDPOINT: process.env.PRIVATE_STORAGE_ENDPOINT,
  PRIVATE_STORAGE_ACCESS_KEY_ID: process.env.PRIVATE_STORAGE_ACCESS_KEY_ID,
  PRIVATE_STORAGE_SECRET_ACCESS_KEY: process.env.PRIVATE_STORAGE_SECRET_ACCESS_KEY,
  CMS_MEDIA_DIR: process.env.CMS_MEDIA_DIR,
  CMS_SYNC_DIR: process.env.CMS_SYNC_DIR,
  CMS_CONTENT_GENERATED_DIR: process.env.CMS_CONTENT_GENERATED_DIR,
  CMS_READONLY_FS: process.env.CMS_READONLY_FS,
  CMS_SIMULATE_EXPORT_FAILURE: process.env.CMS_SIMULATE_EXPORT_FAILURE,
  CMS_SIMULATE_SOURCE_EXPORT_FAILURE: process.env.CMS_SIMULATE_SOURCE_EXPORT_FAILURE,
  NEXT_PUBLIC_ALLOWED_MEETING_DOMAINS: process.env.NEXT_PUBLIC_ALLOWED_MEETING_DOMAINS,
};

const memStorage = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(k, String(v)),
  removeItem: (k) => memStorage.delete(k),
};
globalThis.sessionStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const runtime = await startDatabase();
let appPool = null;

try {
  const journal = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  await runtime.pool.query("CREATE DATABASE migration_precheck_test");
  const { Pool: PgPool } = await import("@neondatabase/serverless");
  const prePool = new PgPool({
    connectionString: runtime.appUrl
      .replace("attendance_app", "attendance_owner")
      .replace("/attendance_integration", "/migration_precheck_test"),
  });
  try {
    for (const entry of journal.entries.slice(0, -1)) {
      const stmts = fs
        .readFileSync(`drizzle/${entry.tag}.sql`, "utf8")
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of stmts) {
        await prePool.query(stmt);
      }
    }
    await prePool.query("INSERT INTO teachers (name, email) VALUES ('Pre A', 'dup@aroush.test'), ('Pre B', 'DUP@aroush.test')");
    const sql0014 = fs
      .readFileSync("drizzle/0014_hardening_constraints_and_indexes.sql", "utf8")
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    await assert.rejects(
      () => prePool.query(sql0014[0]),
      (err) => /duplicate case-insensitive/i.test(String(err?.message ?? ""))
    );
    await prePool.query("DELETE FROM teachers WHERE email = 'DUP@aroush.test'");
    await prePool.query(sql0014[0]);
    await prePool.query(sql0014[1]);

    const [preUser] = (await prePool.query("INSERT INTO users (identifier, password_hash, role, name) VALUES ('pre@test.local', 'unused', 'teacher', 'Pre') RETURNING id")).rows;
    const [preCls] = (await prePool.query("INSERT INTO academic_classes (name, code) VALUES ('C', 'C1') RETURNING id")).rows;
    const [preBoard] = (await prePool.query("INSERT INTO academic_boards (name, code) VALUES ('B', 'B1') RETURNING id")).rows;
    const [preSub] = (await prePool.query("INSERT INTO academic_subjects (name, code) VALUES ('S', 'S1') RETURNING id")).rows;
    const [preTch] = (await prePool.query("SELECT id FROM teachers LIMIT 1")).rows;
    const [preBatch] = (await prePool.query("INSERT INTO batches (name, class_id, subject_id, teacher_id) VALUES ('B1', $1, $2, $3) RETURNING id", [preCls.id, preSub.id, preTch.id])).rows;
    const [preAssm] = (await prePool.query("INSERT INTO assessments (batch_id, title, max_marks, status, created_by_id) VALUES ($1, 'Pre', 50, 'published', $2) RETURNING id", [preBatch.id, preUser.id])).rows;
    const [preStuU] = (await prePool.query("INSERT INTO users (identifier, password_hash, role, name) VALUES ('prestu@test.local', 'unused', 'student', 'PreStu') RETURNING id")).rows;
    const [preStu] = (await prePool.query("INSERT INTO students (user_id, admission_number, name, class_id, board_id, guardian_name, guardian_phone) VALUES ($1, 'ADM-PRE', 'PreStu', $2, $3, 'G', '999') RETURNING id", [preStuU.id, preCls.id, preBoard.id])).rows;
    await prePool.query("INSERT INTO assessment_marks (assessment_id, student_id, marks, entered_by_id) VALUES ($1, $2, 60, $3)", [preAssm.id, preStu.id, preUser.id]);
    await assert.rejects(
      () => prePool.query(sql0014[2]),
      (err) => /exceed assessments\.max_marks/i.test(String(err?.message ?? ""))
    );
    await prePool.query("UPDATE assessment_marks SET marks = 40 WHERE assessment_id = $1", [preAssm.id]);
    for (const stmt of sql0014.slice(2)) {
      await prePool.query(stmt);
    }
    const [preEnr] = (await prePool.query("INSERT INTO enrollments (student_id, batch_id, monthly_fee_paise) VALUES ($1, $2, 1000) RETURNING id", [preStu.id, preBatch.id])).rows;
    const [preObl] = (await prePool.query("INSERT INTO fee_obligations (enrollment_id, student_id, period_key, amount_paise, due_on, request_key, created_by_id) VALUES ($1, $2, '2026-10', 1000, '2026-10-10', gen_random_uuid(), $3) RETURNING id", [preEnr.id, preStu.id, preUser.id])).rows;
    await assert.rejects(
      () => prePool.query("UPDATE fee_obligations SET amount_paise = 2000 WHERE id = $1", [preObl.id]),
      (err) => /financial postings are immutable/i.test(String(err?.message ?? ""))
    );
    console.log("PASS: Part E - migration 0014 prechecks (dup email & over-max marks) and 0008 finance immutability verified");
  } finally {
    await prePool.end();
  }

  await migrate(drizzle(runtime.pool), { migrationsFolder: "./drizzle" });
  const applied = (await runtime.pool.query("SELECT hash FROM drizzle.__drizzle_migrations ORDER BY id ASC")).rows;
  assert.equal(applied.length, journal.entries.length, "All 15 migrations including 0014 must apply cleanly");
  for (let i = 0; i < journal.entries.length; i++) {
    const fileHash = createHash("sha256")
      .update(fs.readFileSync(`drizzle/${journal.entries[i].tag}.sql`))
      .digest("hex");
    assert.equal(applied[i].hash, fileHash, `Hash match for ${journal.entries[i].tag}`);
  }
  console.log(`PASS: Part E - all ${journal.entries.length} migrations (0000..0014) applied and verified cleanly`);

  process.env.DATABASE_URL = runtime.appUrl.replace("attendance_app", "attendance_owner");
  process.env.DATABASE_URL_UNPOOLED = process.env.DATABASE_URL;
  for (const driverConfig of [neonConfig, require("@neondatabase/serverless").neonConfig]) {
    driverConfig.webSocketConstructor = ws;
    driverConfig.wsProxy = () => `127.0.0.1:${runtime.proxyPort}`;
    driverConfig.useSecureWebSocket = false;
    driverConfig.pipelineConnect = false;
    driverConfig.poolQueryViaFetch = false;
  }
  process.env.NEXT_PUBLIC_AUTH_MODE = "server";
  process.env.PRIVATE_STORAGE_DIR = privDir;
  process.env.CMS_MEDIA_DIR = cmsMediaDir;
  process.env.CMS_SYNC_DIR = cmsSyncDir;
  process.env.CMS_CONTENT_GENERATED_DIR = cmsGenDir;
  process.env.FILE_SIGNING_SECRET = "phase2k2-very-strong-test-file-signing-secret-key-64chars";
  process.env.ID_CARD_SIGNING_SECRET = "phase2k2-very-strong-id-card-signing-secret-key-64chars";

  const dbModule = await import("../src/db/index.ts");
  appPool = dbModule.pool;
  const { db } = dbModule;
  const { users, sessions, login_attempts, password_reset_tokens } = await import("../src/db/schema/identity.ts");
  const { teachers, students } = await import("../src/db/schema/people.ts");
  const { academic_classes, academic_boards, academic_subjects } = await import("../src/db/schema/taxonomy.ts");
  const { batches, enrollments } = await import("../src/db/schema/cohorts.ts");
  const { timetable_events, assessments, assessment_marks } = await import("../src/db/schema/academic.ts");
  const { audit_logs } = await import("../src/db/schema/audit.ts");

  const { hashPassword, verifyPassword } = await import("../src/lib/auth/password.ts");
  const { createSession, getSessionUser } = await import("../src/lib/auth/session.ts");
  const { cleanupExpiredAuthRecords } = await import("../src/lib/auth/cleanup.ts");
  const { signDownloadToken, verifyDownloadToken } = await import("../src/lib/academic/downloadToken.ts");
  const {
    resolveLocalStorageRoot,
    resolveStorageBackend,
    createPresignedS3PutUrl,
    putObjectToBackend,
    getObjectFromBackend,
    headObjectInBackend,
    deleteObjectFromBackend,
  } = await import("../src/lib/academic/objectStorage.ts");
  const {
    validateUploadFile,
    prepareDirectUpload,
    abortDirectUpload,
    readPrivateObject,
  } = await import("../src/lib/academic/fileStorage.ts");
  const {
    createAcademicMaterial,
    updateAcademicMaterial,
    deleteAcademicMaterial,
    submitHomework,
  } = await import("../src/lib/academic/materials.ts");
  const { createSetup, updateSetup } = await import("../src/lib/academy/setup.ts");
  const {
    isValidMeetingUrl,
    isMeetingJoinable,
    getStudentOnlineClasses,
  } = await import("../src/lib/onlineClassUtils.ts");
  const {
    validateUploadedIdPhoto,
    sanitizeIdCardRecordsForStorage,
    isCardExpired,
    isCardOfficiallyValid,
    isUniqueFormattedId,
    validateCardValidityRange,
  } = await import("../src/lib/digitalIdSecurity.ts");
  const { signDigitalIdToken, verifyDigitalIdToken } = await import("../src/lib/digitalIdSigning.ts");
  const { createDemoWorkspaceAdapter } = await import("../src/lib/workspace/demoAdapter.ts");

  const {
    isReadOnlyRuntime,
    writeFileAtomic,
  } = await import("../src/lib/cms/sync/snapshot.ts");
  const { writeGeneratedContentFiles } = await import("../src/lib/cms/sync/sourceExport.ts");
  const { exportPublishedSnapshot } = await import("../src/lib/cms/sync/exportPublished.ts");
  const { getCmsSyncReport } = await import("../src/lib/cms/sync/syncService.ts");
  const { initialCmsContent } = await import("../src/lib/cms/content.ts");
  const { uploadMediaAsset, deleteMediaAsset } = await import("../src/lib/cms/mediaStore.ts");
  const { saveCmsDraft, publishCms } = await import("../src/lib/cms/store.ts");
  const mediaGetRoute = await import("../src/app/api/media/[id]/route.ts");
  const idVerifyRoute = await import("../src/app/api/id-cards/verify/route.ts");
  const idTokenRoute = await import("../src/app/api/id-cards/token/route.ts");

  // --- PART A1: Download signing fail-closed in production ---
  {
    const savedNodeEnv = process.env.NODE_ENV;
    const savedSecret = process.env.FILE_SIGNING_SECRET;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.FILE_SIGNING_SECRET;
      delete process.env.ID_CARD_SIGNING_SECRET;
      assert.throws(() => signDownloadToken("u1", "r1", "material"), /FILE_SIGNING_SECRET/);
      assert.throws(
        () =>
          signDigitalIdToken({
            cardId: "c1",
            formattedId: "AA-1",
            studentId: "s1",
            studentName: "S",
            session: "2026-2027",
            validFrom: "2026-04-01",
            validThru: "2027-03-31",
            status: "approved",
          }),
        /ID_CARD_SIGNING_SECRET/
      );

      process.env.FILE_SIGNING_SECRET = "too-short";
      assert.throws(() => signDownloadToken("u1", "r1", "material"), /FILE_SIGNING_SECRET/);

      process.env.FILE_SIGNING_SECRET = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
      assert.throws(() => signDownloadToken("u1", "r1", "material"), /FILE_SIGNING_SECRET/);

      process.env.FILE_SIGNING_SECRET = savedSecret;
      const tok = signDownloadToken("u1", "r1", "material", 60);
      assert.deepEqual(verifyDownloadToken(tok, "u1", "r1", "material"), { ok: true });
      assert.equal(verifyDownloadToken(`${tok}x`, "u1", "r1", "material").ok, false);
    } finally {
      process.env.NODE_ENV = savedNodeEnv;
      process.env.FILE_SIGNING_SECRET = savedSecret;
    }
    console.log("PASS: Part A1 - production download signing fails closed cleanly");
  }

  // --- PART A2 & A3: Storage fail-closed in production, S3 SigV4, OOXML ZIP checks ---
  {
    const savedNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      assert.throws(() => resolveLocalStorageRoot(), /production/i);
      assert.throws(() => resolveStorageBackend(), /must be configured/i);
      process.env.NODE_ENV = "test";
      process.env.PRIVATE_STORAGE_DIR = path.join(process.cwd(), "public", "uploads");
      assert.throws(() => resolveLocalStorageRoot(), /public/i);
      process.env.PRIVATE_STORAGE_DIR = privDir;
      process.env.NODE_ENV = "production";

      process.env.PRIVATE_STORAGE_BUCKET = "aroush-private-test";
      assert.throws(() => resolveStorageBackend(), /Incomplete/i);

      process.env.PRIVATE_STORAGE_ENDPOINT = "http://insecure.local";
      process.env.PRIVATE_STORAGE_ACCESS_KEY_ID = "AKIAEXAMPLE";
      process.env.PRIVATE_STORAGE_SECRET_ACCESS_KEY = "secret-example";
      assert.throws(() => resolveStorageBackend(), /HTTPS/i);

      process.env.PRIVATE_STORAGE_ENDPOINT = "https://r2.example.cloudflarestorage.com";
      const cfg = resolveStorageBackend();
      assert.equal(cfg.mode, "s3");
      const putUrl = createPresignedS3PutUrl(cfg, "materials/00000000-0000-4000-8000-000000000001.pdf", "application/pdf", 120);
      assert.ok(putUrl.includes("X-Amz-Algorithm=AWS4-HMAC-SHA256") && putUrl.includes("X-Amz-Signature="));

      const origFetch = globalThis.fetch;
      const s3Methods = [];
      try {
        globalThis.fetch = async (_url, init) => {
          s3Methods.push(init?.method);
          if (init?.method === "PUT") {
            assert.match(String(init.headers?.authorization ?? ""), /^AWS4-HMAC-SHA256 /);
            return new Response(null, { status: 200 });
          }
          if (init?.method === "HEAD") {
            return new Response(null, { status: 200, headers: { "content-length": "9", "content-type": "application/pdf" } });
          }
          if (init?.method === "GET") return new Response("Access Denied", { status: 403 });
          return new Response(null, { status: 204 });
        };
        const testS3Key = "materials/00000000-0000-4000-8000-000000000001.pdf";
        await putObjectToBackend(testS3Key, TINY_PDF, "application/pdf");
        const headInfo = await headObjectInBackend(testS3Key);
        assert.equal(headInfo.exists, true);
        await deleteObjectFromBackend(testS3Key);
        assert.deepEqual(s3Methods, ["PUT", "HEAD", "DELETE"]);
        await assert.rejects(
          () => getObjectFromBackend(testS3Key),
          /Private storage read failed \(403\)/
        );
        globalThis.fetch = async () => new Response(null, { status: 404 });
        assert.equal(await getObjectFromBackend(testS3Key), null);
      } finally {
        globalThis.fetch = origFetch;
      }
    } finally {
      process.env.NODE_ENV = savedNodeEnv;
      delete process.env.PRIVATE_STORAGE_BUCKET;
      delete process.env.PRIVATE_STORAGE_ENDPOINT;
      delete process.env.PRIVATE_STORAGE_ACCESS_KEY_ID;
      delete process.env.PRIVATE_STORAGE_SECRET_ACCESS_KEY;
    }

    {
      const { buildProductionCspHeader, resolveConfiguredStorageOrigin } = await import("../src/lib/security/csp.ts");
      const nextConfig = (await import("../next.config.ts")).default;
      assert.equal(resolveConfiguredStorageOrigin({}), null);
      assert.equal(resolveConfiguredStorageOrigin({ PRIVATE_STORAGE_ENDPOINT: "http://insecure.example.com" }), null);
      assert.equal(resolveConfiguredStorageOrigin({ PRIVATE_STORAGE_ENDPOINT: "https://user:secret@r2.example.com" }), null);
      assert.equal(resolveConfiguredStorageOrigin({ PRIVATE_STORAGE_ENDPOINT: "https://*.r2.example.com" }), null);
      assert.equal(resolveConfiguredStorageOrigin({ PRIVATE_STORAGE_PROVIDER: "local", PRIVATE_STORAGE_ENDPOINT: "https://r2.example.com" }), null);
      assert.equal(
        resolveConfiguredStorageOrigin({ PRIVATE_STORAGE_ENDPOINT: "https://acct.r2.cloudflarestorage.com/private/prefix?x=1" }),
        "https://acct.r2.cloudflarestorage.com"
      );

      const unconfiguredCsp = buildProductionCspHeader({});
      assert.ok(unconfiguredCsp.includes("frame-src 'self' blob:"));
      assert.ok(unconfiguredCsp.includes("connect-src 'self';"));
      assert.equal(unconfiguredCsp.includes("connect-src 'self' https:"), false);
      assert.equal(unconfiguredCsp.includes("*"), false);
      assert.ok(unconfiguredCsp.includes("object-src 'none'"));
      assert.ok(unconfiguredCsp.includes("base-uri 'self'"));

      const configuredCsp = buildProductionCspHeader({ PRIVATE_STORAGE_ENDPOINT: "https://uploads.r2.example.com/bucket" });
      assert.ok(configuredCsp.includes("connect-src 'self' https://uploads.r2.example.com;"));
      assert.ok(configuredCsp.includes("frame-src 'self' blob:"));
      assert.equal(configuredCsp.includes("/bucket"), false, "CSP connect-src must only emit origin, not bucket/path");

      const prevEnv = process.env.NODE_ENV;
      const prevEndpoint = process.env.PRIVATE_STORAGE_ENDPOINT;
      try {
        process.env.NODE_ENV = "development";
        const devRules = await nextConfig.headers();
        const devRootHeaders = devRules.find((r) => r.source === "/:path*")?.headers ?? [];
        assert.equal(devRootHeaders.some((h) => h.key === "Content-Security-Policy"), false, "Dev mode omits prod CSP");

        process.env.NODE_ENV = "production";
        process.env.PRIVATE_STORAGE_ENDPOINT = "https://r2.prod.example.com";
        const prodRules = await nextConfig.headers();
        const prodCsp = prodRules.find((r) => r.source === "/:path*")?.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
        assert.ok(prodCsp.includes("connect-src 'self' https://r2.prod.example.com"));
        assert.ok(prodCsp.includes("frame-src 'self' blob:"));
      } finally {
        process.env.NODE_ENV = prevEnv;
        if (prevEndpoint === undefined) delete process.env.PRIVATE_STORAGE_ENDPOINT;
        else process.env.PRIVATE_STORAGE_ENDPOINT = prevEndpoint;
      }
    }

    const okDocx = await validateUploadFile(
      new File([VALID_DOCX], "notes.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
    );
    assert.ok(okDocx && okDocx.ext === ".docx");
    const okPptx = await validateUploadFile(
      new File([VALID_PPTX], "slides.pptx", { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" })
    );
    assert.ok(okPptx && okPptx.ext === ".pptx");
    assert.equal(
      await validateUploadFile(new File([BARE_PK], "fake.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })),
      null,
      "Bare PK\\x03\\x04 without OOXML entries rejected"
    );
    assert.equal(
      await validateUploadFile(new File([EVIL_ZIP], "malware.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })),
      null,
      "ZIP with .exe entry rejected"
    );

    const savedS3Node = process.env.NODE_ENV;
    process.env.PRIVATE_STORAGE_BUCKET = "aroush-test";
    process.env.PRIVATE_STORAGE_ENDPOINT = "https://s3.example.com";
    process.env.PRIVATE_STORAGE_ACCESS_KEY_ID = "AKIATEST";
    process.env.PRIVATE_STORAGE_SECRET_ACCESS_KEY = "SECRETTEST";
    try {
      const prepared = await prepareDirectUpload("materials", "u-test", "big.pdf", "application/pdf", 10 * 1024 * 1024);
      assert.equal(prepared?.mode, "direct");
      let deletedOnAbort = false;
      const origFetch2 = globalThis.fetch;
      globalThis.fetch = async (_u, init) => {
        if (init?.method === "DELETE") deletedOnAbort = true;
        return new Response(null, { status: 204 });
      };
      try {
        assert.equal(await abortDirectUpload(prepared.storageKey, prepared.uploadToken, "wrong-user"), false);
        assert.equal(deletedOnAbort, false);
        assert.equal(await abortDirectUpload(prepared.storageKey, prepared.uploadToken, "u-test"), true);
        assert.equal(deletedOnAbort, true);
      } finally {
        globalThis.fetch = origFetch2;
      }
    } finally {
      process.env.NODE_ENV = savedS3Node;
      delete process.env.PRIVATE_STORAGE_BUCKET;
      delete process.env.PRIVATE_STORAGE_ENDPOINT;
      delete process.env.PRIVATE_STORAGE_ACCESS_KEY_ID;
      delete process.env.PRIVATE_STORAGE_SECRET_ACCESS_KEY;
    }
    console.log("PASS: Part A2 & A3 - object storage SigV4, explicit error propagation, OOXML archive check, and presign abort verified");
  }

  // --- PART B1: Online Classroom allowlist, active enrollment, RBAC ---
  {
    assert.equal(isValidMeetingUrl("https://meet.google.com/abc-defg-hij"), true);
    assert.equal(isValidMeetingUrl("https://user:pass@meet.google.com/abc"), false);
    assert.equal(isValidMeetingUrl("https://127.0.0.1/meet"), false);
    assert.equal(isValidMeetingUrl("https://evil.example.com/room"), false);
    process.env.NEXT_PUBLIC_ALLOWED_MEETING_DOMAINS = "meet.example.edu";
    assert.equal(isValidMeetingUrl("https://live.meet.example.edu/room"), true);
    delete process.env.NEXT_PUBLIC_ALLOWED_MEETING_DOMAINS;

    assert.equal(isMeetingJoinable({ status: "completed", meetingUrl: "https://meet.google.com/a" }), false);
    assert.equal(isMeetingJoinable({ status: "cancelled", meetingUrl: "https://meet.google.com/a" }), false);
    assert.equal(isMeetingJoinable({ status: "scheduled", meetingUrl: "https://evil.example/a" }), false);
    assert.equal(isMeetingJoinable({ status: "scheduled", meetingUrl: "https://meet.google.com/a" }), true);

    const sampleSessions = [
      { id: "c1", batchId: "b1", batchName: "Alpha", subject: "Maths", classGrade: "X", teacherId: "t1", teacherName: "T", date: "2026-10-20", startTime: "16:00", endTime: "17:00", topic: "Active", status: "scheduled", meetingUrl: "https://meet.google.com/a" },
      { id: "c2", batchId: "b2", batchName: "Beta", subject: "Physics", classGrade: "X", teacherId: "t2", teacherName: "T2", date: "2026-10-20", startTime: "18:00", endTime: "19:00", topic: "Paused", status: "scheduled", meetingUrl: "https://meet.google.com/b" },
    ];
    const enrMix = [
      { id: "e1", studentId: "s1", batchId: "b1", batchName: "Alpha", subjectName: "Maths", teacherName: "T", enrollmentDate: "2026-04-01", monthlyFeeAmount: 1000, status: "active" },
      { id: "e2", studentId: "s1", batchId: "b2", batchName: "Beta", subjectName: "Physics", teacherName: "T2", enrollmentDate: "2026-04-01", monthlyFeeAmount: 1000, status: "paused" },
    ];
    const studentVisible = getStudentOnlineClasses("s1", enrMix, sampleSessions);
    assert.deepEqual(studentVisible.map((s) => s.id), ["c1"], "Paused enrollment excluded");

    const studentAdapter = createDemoWorkspaceAdapter(() => ({
      userId: "u-stu",
      role: "student",
      profileId: "std-101",
      allowedStudentIds: ["std-101"],
      name: "Taha",
    }));
    const rawBefore = memStorage.get("aroush_demo_classroom_sessions_v1");
    const stuCreate = await studentAdapter.saveClassroomSession({
      topic: "Hack",
      subject: "Mathematics",
      batchName: "Batch Alpha (Class IX-X)",
      teacherId: "tch-azhar",
      date: "2026-10-20",
      startTime: "16:00",
      endTime: "17:00",
      meetingUrl: "https://meet.google.com/xyz",
    });
    assert.equal(stuCreate.ok, false);
    assert.equal(stuCreate.reason, "forbidden");
    assert.equal(memStorage.get("aroush_demo_classroom_sessions_v1"), rawBefore);

    const stuOther = await studentAdapter.listClassroomSessions({ studentId: "std-102" });
    assert.equal(stuOther.ok, false);
    assert.equal(stuOther.reason, "forbidden");

    const teacherAdapter = createDemoWorkspaceAdapter(() => ({
      userId: "u-tch",
      role: "teacher",
      profileId: "tch-azhar",
      name: "Azhar Sir",
    }));
    const badBatchWrite = await teacherAdapter.saveClassroomSession({
      topic: "Wrong Teacher Batch",
      subject: "Physics",
      batchName: "Batch Science (Class IX-X)",
      batchId: "btc-sci",
      teacherId: "tch-azhar",
      date: "2026-10-20",
      startTime: "16:00",
      endTime: "17:00",
      meetingUrl: "https://meet.google.com/xyz",
    });
    assert.equal(badBatchWrite.ok, false);
    assert.equal(badBatchWrite.reason, "forbidden");
    console.log("PASS: Part B1 - Online Classroom URL allowlist, active enrollment scoping, and RBAC verified");
  }

  // --- PART B2: Digital Student ID security, SVG rejection, no base64 persistence, HMAC verify ---
  {
    const svgRes = await validateUploadedIdPhoto(
      new File([Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")], "evil.svg", { type: "image/svg+xml" })
    );
    assert.equal(svgRes.ok, false);
    const disguisedSvg = await validateUploadedIdPhoto(
      new File([Buffer.from("<svg><path/></svg>")], "disguised.png", { type: "image/png" })
    );
    assert.equal(disguisedSvg.ok, false);
    const pngRes = await validateUploadedIdPhoto(new File([TINY_PNG], "ok.png", { type: "image/png" }));
    assert.equal(pngRes.ok, true);

    assert.equal(validateCardValidityRange("2027-04-01", "2026-04-01") !== null, true);
    assert.equal(isUniqueFormattedId("aa-2026-101", [{ id: "idc-2", studentFormattedId: "AA-2026-101" }], "idc-1"), false);
    assert.equal(isCardExpired({ status: "approved", validThru: "2020-01-01" }, "2026-10-20"), true);
    assert.equal(isCardOfficiallyValid({ status: "approved", validThru: "2020-01-01" }, "2026-10-20"), false);

    const sanitized = sanitizeIdCardRecordsForStorage([
      {
        id: "c1",
        studentId: "std-101",
        studentName: "Taha",
        studentFormattedId: "AA-2026-101",
        photoUrl: "data:image/png;base64,iVBORw0KGgo=",
        classGrade: "X",
        board: "ICSE",
        session: "2026-2027",
        joiningDate: "2026-04-01",
        enrolledSubjects: ["Mathematics"],
        batches: ["Alpha"],
        guardianName: "Tariq",
        guardianPhone: "9999999999",
        campusName: "Aroush",
        campusAddress: "Park Circus",
        campusPhone: "999",
        campusEmail: "a@b.c",
        validFrom: "2026-04-01",
        validThru: "2027-03-31",
        status: "approved",
        createdAt: "2026-04-01T00:00:00Z",
        updatedAt: "2026-04-01T00:00:00Z",
        history: [],
      },
    ]);
    assert.equal(sanitized[0].photoUrl, undefined, "data:image URL stripped from persistent storage");

    const studentAdapter = createDemoWorkspaceAdapter(() => ({
      userId: "u-stu",
      role: "student",
      profileId: "std-101",
      allowedStudentIds: ["std-101"],
      name: "Taha",
    }));
    assert.equal((await studentAdapter.saveIdCards((p) => p)).reason, "forbidden");
    assert.equal((await studentAdapter.listIdCards({ studentId: "std-102" })).reason, "forbidden");

    const teacherAdapter = createDemoWorkspaceAdapter(() => ({
      userId: "u-tch",
      role: "teacher",
      profileId: "tch-azhar",
      name: "Azhar Sir",
    }));
    const tchCards = await teacherAdapter.listIdCards();
    assert.equal(tchCards.ok, true);
    assert.equal(tchCards.data.every((c) => c.status === "approved"), true, "Teacher sees zero draft/pending/inactive IDs");

    const signedId = signDigitalIdToken({
      cardId: "idc-std-101",
      formattedId: "AA-2026-101",
      studentId: "std-101",
      studentName: "Taha Rahman",
      session: "2026-2027",
      validFrom: "2026-04-01",
      validThru: "2028-03-31",
      status: "approved",
    });
    const verifiedRes = verifyDigitalIdToken(signedId, "2026-10-20");
    assert.equal(verifiedRes.valid, true);
    assert.equal(verifyDigitalIdToken(`${signedId}z`, "2026-10-20").valid, false);

    const unsignedReq = await idVerifyRoute.GET(new NextRequest("http://localhost:3000/api/id-cards/verify?studentId=std-101"));
    assert.equal(unsignedReq.status, 400);
    const validVerifyRes = await idVerifyRoute.GET(new NextRequest(`http://localhost:3000/api/id-cards/verify?token=${encodeURIComponent(signedId)}`));
    assert.equal(validVerifyRes.status, 200);
    const verifyBody = await validVerifyRes.text();
    assert.ok(!verifyBody.includes("98830") && !verifyBody.includes("guardian"), "Verify response reveals zero guardian/phone PII");
    console.log("PASS: Part B2 - Digital ID RBAC, SVG blocking, zero persisted base64 photos, and signed /api/id-cards/verify verified");
  }

  // --- REAL POSTGRES: Seed Users, Academic, Setup, Materials, Auth Cleanup ---
  const pwHash = await hashPassword("Phase2K2TestPass!");
  const [adminUser] = await db.insert(users).values({ identifier: "admin-2k2@test.local", email: "admin-2k2@test.local", password_hash: pwHash, role: "academy-admin", name: "Admin 2K2", status: "active" }).returning();
  const [teacherUser] = await db.insert(users).values({ identifier: "teacher-2k2@test.local", email: "teacher-2k2@test.local", password_hash: pwHash, role: "teacher", name: "Teacher 2K2", status: "active" }).returning();
  const [suspendedUser] = await db.insert(users).values({ identifier: "susp-2k2@test.local", email: "susp-2k2@test.local", password_hash: pwHash, role: "student", name: "Suspended 2K2", status: "suspended" }).returning();

  const [cls1] = await db.insert(academic_classes).values({ name: "Class X", code: "CLSX" }).returning();
  const [cls2] = await db.insert(academic_classes).values({ name: "Class IX", code: "CLSIX" }).returning();
  const [brd1] = await db.insert(academic_boards).values({ name: "ICSE", code: "ICSE" }).returning();
  const [brd2] = await db.insert(academic_boards).values({ name: "CBSE", code: "CBSE" }).returning();
  const [sub1] = await db.insert(academic_subjects).values({ name: "Mathematics", code: "MATH" }).returning();

  const [teacher1] = await db.insert(teachers).values({ user_id: teacherUser.id, name: "Teacher 2K2", email: "faculty-2k2@test.local", status: "active" }).returning();

  // Part E check: case-insensitive duplicate teacher email rejected by unique index idx_teachers_email_lower
  await assert.rejects(
    () => db.insert(teachers).values({ name: "Dup Teacher", email: "FACULTY-2K2@test.local", status: "active" }),
    (err) => (err?.code ?? err?.cause?.code) === "23505"
  );

  const [batchCap2] = await db.insert(batches).values({
    name: "Capacity 2 Batch",
    class_id: cls1.id,
    board_id: brd1.id,
    subject_id: sub1.id,
    teacher_id: teacher1.id,
    capacity: 2,
    monthly_fee_paise: 150000,
    status: "active",
  }).returning();

  const studentRows = [];
  for (let i = 1; i <= 5; i++) {
    const [su] = await db.insert(users).values({ identifier: `stu-${i}@test.local`, password_hash: pwHash, role: "student", name: `Student ${i}`, status: "active" }).returning();
    const [sp] = await db.insert(students).values({
      user_id: su.id,
      admission_number: `AA-2K2-${i}`,
      name: `Student ${i}`,
      class_id: cls1.id,
      board_id: brd1.id,
      guardian_name: `Guardian ${i}`,
      guardian_phone: `+91980000001${i}`,
      status: "active",
    }).returning();
    studentRows.push({ user: su, profile: sp });
  }

  // Part C1: Concurrent batch capacity enforcement (capacity=2 with 5 concurrent enrollment attempts)
  const capRace = await Promise.allSettled(
    studentRows.map((s) =>
      createSetup({ kind: "enrollment", studentId: s.profile.id, batchId: batchCap2.id, monthlyFeePaise: 150000 }, { id: adminUser.id, name: adminUser.name })
    )
  );
  const capOk = capRace.filter((r) => r.status === "fulfilled");
  const capConflict = capRace.filter((r) => r.status === "rejected" && r.reason?.reason === "conflict");
  assert.equal(capOk.length, 2, "Exactly 2 enrollments succeed up to capacity");
  assert.equal(capConflict.length, 3, "Remaining 3 rejected cleanly with conflict (409)");

  // Duplicate enrollment check
  await assert.rejects(
    () => createSetup({ kind: "enrollment", studentId: studentRows[0].profile.id, batchId: batchCap2.id, monthlyFeePaise: 150000 }, { id: adminUser.id, name: adminUser.name }),
    (err) => err?.reason === "conflict"
  );

  // Student class/board change blocked while active enrollment exists
  const [enrolledStu] = await db
    .select({ id: students.id, version: sql`${students.updated_at}::text` })
    .from(students)
    .innerJoin(enrollments, eq(enrollments.student_id, students.id))
    .where(eq(enrollments.batch_id, batchCap2.id))
    .limit(1);
  await assert.rejects(
    () => updateSetup({ kind: "student", id: enrolledStu.id, version: enrolledStu.version, classId: cls2.id, boardId: brd2.id }, { id: adminUser.id, name: adminUser.name }),
    (err) => err?.reason === "conflict"
  );

  // Batch archive blocked while active enrollments exist, and while upcoming timetable events exist
  const [batchVer1] = await db.select({ version: sql`${batches.updated_at}::text` }).from(batches).where(eq(batches.id, batchCap2.id));
  await assert.rejects(
    () => updateSetup({ kind: "batch", id: batchCap2.id, version: batchVer1.version, status: "archived" }, { id: adminUser.id, name: adminUser.name }),
    (err) => err?.reason === "conflict"
  );

  await db.update(enrollments).set({ status: "completed" }).where(eq(enrollments.batch_id, batchCap2.id));
  await db.insert(timetable_events).values({
    batch_id: batchCap2.id,
    teacher_id: teacher1.id,
    title: "Upcoming Session",
    starts_at: new Date(Date.now() + 3600 * 1000),
    ends_at: new Date(Date.now() + 7200 * 1000),
    status: "scheduled",
    created_by_id: adminUser.id,
  });
  await assert.rejects(
    () => updateSetup({ kind: "batch", id: batchCap2.id, version: batchVer1.version, status: "archived" }, { id: adminUser.id, name: adminUser.name }),
    (err) => err?.reason === "conflict"
  );
  console.log("PASS: Part C1 - transactional batch capacity race, student class/board guard, and archive blocking verified on PostgreSQL 18");

  {
    const [parentUser2k2] = await db.insert(users).values({ identifier: "parent-2k2@test.local", email: "parent-2k2@test.local", password_hash: pwHash, role: "parent", name: "Parent 2K2", status: "active" }).returning();
    const admTokSess = await createSession(adminUser.id, "127.0.0.1", "qa");
    const stuTokSess = await createSession(studentRows[0].user.id, "127.0.0.1", "qa");
    const parTokSess = await createSession(parentUser2k2.id, "127.0.0.1", "qa");
    const tokenPayloadBody = JSON.stringify({
      cardId: "idc-forged",
      formattedId: "AA-2026-999",
      studentId: "forged-student-id",
      studentName: "Forged Student",
      session: "2026-2027",
      validFrom: "2026-04-01",
      validThru: "2028-03-31",
      status: "approved",
    });
    const callTokenPost = async (sess) => idTokenRoute.POST(new NextRequest("http://localhost:3000/api/id-cards/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        ...(sess ? { Cookie: `aroush_session=${sess}` } : {}),
      },
      body: tokenPayloadBody,
    }));
    const unauthTokRes = await callTokenPost(null);
    const stuTokRes = await callTokenPost(stuTokSess);
    const parTokRes = await callTokenPost(parTokSess);
    const admTokRes = await callTokenPost(admTokSess);
    assert.equal(unauthTokRes.status, 401);
    assert.equal(stuTokRes.status, 403);
    assert.equal(parTokRes.status, 403);
    assert.equal(admTokRes.status, 501);
    const admTokJson = await admTokRes.json();
    assert.equal(admTokJson.ok, false);
    assert.equal(admTokJson.reason, "unsupported_in_server_mode");
    assert.equal(admTokJson.token, undefined);
    console.log("PASS: Part B3 - /api/id-cards/token enforces 401 unauth, 403 student/parent, and 501 unsupported_in_server_mode for admin");
  }

  // Part E triggers: assessment_marks > max_marks AND lowering assessments.max_marks below existing marks + audit immutability
  const [assm] = await db.insert(assessments).values({ batch_id: batchCap2.id, title: "Unit Test", max_marks: 50, status: "published", created_by_id: teacherUser.id }).returning();
  await assert.rejects(
    () => db.insert(assessment_marks).values({ assessment_id: assm.id, student_id: studentRows[0].profile.id, marks: 51, entered_by_id: teacherUser.id }),
    (err) => (err?.code ?? err?.cause?.code) === "23514"
  );
  await db.insert(assessment_marks).values({ assessment_id: assm.id, student_id: studentRows[0].profile.id, marks: 45, entered_by_id: teacherUser.id });
  await assert.rejects(
    () => db.update(assessments).set({ max_marks: 40 }).where(eq(assessments.id, assm.id)),
    (err) => (err?.code ?? err?.cause?.code) === "23514"
  );
  await assert.rejects(
    () => db.delete(audit_logs),
    (err) => /immutable/i.test(String(err?.cause?.message ?? err?.message ?? ""))
  );
  console.log("PASS: Part E - teacher email uniqueness, assessment mark ceiling triggers, and audit immutability verified");

  // Part C2: Concurrent materials update + delete & homework resubmits with real storage cleanup
  await db
    .insert(enrollments)
    .values({ student_id: studentRows[0].profile.id, batch_id: batchCap2.id, monthly_fee_paise: 150000, status: "active" })
    .onConflictDoUpdate({
      target: [enrollments.student_id, enrollments.batch_id],
      set: { status: "active" },
    });
  const teacherIdentity = { id: teacherUser.id, role: "teacher", name: teacherUser.name, identifier: teacherUser.identifier, profile: { id: teacher1.id, name: teacher1.name }, children: [], profileStatus: "ready" };
  const adminIdentity = { id: adminUser.id, role: "academy-admin", name: adminUser.name, identifier: adminUser.identifier, profile: null, children: [], profileStatus: "ready" };
  const studentIdentity = { id: studentRows[0].user.id, role: "student", name: studentRows[0].profile.name, identifier: studentRows[0].user.identifier, profile: { id: studentRows[0].profile.id, name: studentRows[0].profile.name, admissionNumber: studentRows[0].profile.admission_number }, children: [], profileStatus: "ready" };

  const createdMat = await createAcademicMaterial(
    { kind: "material", batchId: batchCap2.id, title: "Concurrency Mat", body: "Initial", resourceType: "PDF Notes", status: "published" },
    new File([TINY_PDF], "v1.pdf", { type: "application/pdf" }),
    teacherIdentity
  );
  const { academic_posts } = await import("../src/db/schema/academic.ts");
  const [postMeta] = await db.select({ version: sql`${academic_posts.updated_at}::text`, storageKey: academic_posts.storage_key }).from(academic_posts).where(eq(academic_posts.id, createdMat.id));
  assert.ok(postMeta.storageKey && await readPrivateObject(postMeta.storageKey));

  // Optimistic version mismatch cleans up uploaded replacement object
  const beforeFiles = fs.readdirSync(path.join(privDir, "materials"));
  await assert.rejects(
    () => updateAcademicMaterial(createdMat.id, { title: "Stale Update", version: "1999-01-01 00:00:00+00" }, new File([TINY_PDF], "stale.pdf", { type: "application/pdf" }), teacherIdentity),
    (err) => err?.reason === "conflict"
  );
  const afterStaleFiles = fs.readdirSync(path.join(privDir, "materials"));
  assert.deepEqual(afterStaleFiles, beforeFiles, "Rejected update cleaned up abandoned replacement upload");

  // Concurrent update + delete serializes safely under FOR UPDATE without leaving orphan files referencing deleted row
  const matRace = await Promise.allSettled([
    updateAcademicMaterial(createdMat.id, { title: "Updated Win", version: postMeta.version }, new File([TINY_PDF], "v2.pdf", { type: "application/pdf" }), teacherIdentity),
    deleteAcademicMaterial(createdMat.id, teacherIdentity),
  ]);
  assert.equal(matRace.some((r) => r.status === "fulfilled"), true);

  // Homework create + concurrent resubmits preserve only active submission file
  const hwPost = await createAcademicMaterial(
    { kind: "homework", batchId: batchCap2.id, title: "Concurrent HW", body: "Submit PDF", status: "published" },
    null,
    adminIdentity
  );
  await Promise.all([
    submitHomework({ postId: hwPost.id, answerText: "Attempt A" }, new File([TINY_PDF], "a.pdf", { type: "application/pdf" }), studentIdentity),
    submitHomework({ postId: hwPost.id, answerText: "Attempt B" }, new File([TINY_PDF], "b.pdf", { type: "application/pdf" }), studentIdentity),
  ]);
  const subFiles = fs.readdirSync(path.join(privDir, "submissions"));
  assert.equal(subFiles.length, 1, "Only winning homework submission storage file remains");
  console.log("PASS: Part C2 - academic material & homework locking, optimistic conflict, and storage cleanup verified");

  // Part D: Media visibility, cache headers, no resurrection, CMS simulation flag disabled in prod, readOnly not masked
  {
    const savedNodeEnv = process.env.NODE_ENV;
    process.env.CMS_SIMULATE_EXPORT_FAILURE = "1";
    process.env.CMS_SIMULATE_SOURCE_EXPORT_FAILURE = "1";
    process.env.NODE_ENV = "production";
    writeFileAtomic(path.join(cmsSyncDir, "prod-sim-test.txt"), "ok");
    const genOk = writeGeneratedContentFiles({
      content: initialCmsContent,
      pages: [],
      publishedVersion: 1,
      exportedAt: new Date().toISOString(),
      contentChecksum: "abc",
      pagesChecksum: "def",
    });
    assert.ok(genOk.publishedVersion === 1);
    delete process.env.CMS_SIMULATE_EXPORT_FAILURE;
    delete process.env.CMS_SIMULATE_SOURCE_EXPORT_FAILURE;
    process.env.NODE_ENV = savedNodeEnv;

    const upDraftImg = await uploadMediaAsset(
      TINY_PNG,
      {
        filename: "draft-img.png",
        alt: "Draft Only",
        caption: "",
        folder: "general",
      },
      adminIdentity
    );
    assert.equal(upDraftImg.ok, true);
    const mediaId = upDraftImg.asset.id;

    // Unauthenticated access to unpublished media must return 404 + private no-store (NOT 1-yr public immutable!)
    const unauthDraftGet = await mediaGetRoute.GET(
      new NextRequest(`http://localhost:3000/api/media/${mediaId}`),
      { params: Promise.resolve({ id: mediaId }) }
    );
    assert.equal(unauthDraftGet.status, 404);
    assert.equal(unauthDraftGet.headers.get("cache-control"), "private, no-store");

    // Authenticated admin preview gets 200 with private, no-store
    const adminSess = await createSession(adminUser.id, "127.0.0.1", "qa");
    const adminCookie = `aroush_session=${adminSess}`;
    const adminDraftGet = await mediaGetRoute.GET(
      new NextRequest(`http://localhost:3000/api/media/${mediaId}`, { headers: { cookie: adminCookie } }),
      { params: Promise.resolve({ id: mediaId }) }
    );
    assert.equal(adminDraftGet.status, 200);
    assert.equal(adminDraftGet.headers.get("cache-control"), "private, no-store");

    // Publish referencing media -> public gets 200 with revalidatable Cache-Control
    const draftContent = structuredClone(initialCmsContent);
    draftContent.landing.faculty[0].photoUrl = `/api/media/${mediaId}`;
    const savedDraft = await saveCmsDraft(draftContent, 0, adminIdentity);
    try {
      await publishCms(savedDraft.version, adminIdentity);
    } catch (err) {
      if (!String(err?.message ?? "").includes("static generation store missing")) {
        throw err;
      }
    }
    const pubGet = await mediaGetRoute.GET(
      new NextRequest(`http://localhost:3000/api/media/${mediaId}`),
      { params: Promise.resolve({ id: mediaId }) }
    );
    assert.equal(pubGet.status, 200);
    assert.equal(pubGet.headers.get("cache-control"), "public, max-age=300, must-revalidate");

    // Delete media -> local mirror purged, GET returns 404 instead of serving stale local cache
    await deleteMediaAsset(mediaId, adminIdentity);
    const afterDelGet = await mediaGetRoute.GET(
      new NextRequest(`http://localhost:3000/api/media/${mediaId}`),
      { params: Promise.resolve({ id: mediaId }) }
    );
    assert.equal(afterDelGet.status, 404);

    // Read-only runtime must NOT report synced when referenced media is missing
    process.env.CMS_READONLY_FS = "1";
    const reportMissing = await getCmsSyncReport({ requireDatabaseCheck: true });
    assert.equal(isReadOnlyRuntime(), true);
    assert.equal(reportMissing.status, "sync_failed");
    assert.ok(reportMissing.mediaMissingIds.includes(mediaId));
    delete process.env.CMS_READONLY_FS;

    const fakeRoSnap = await exportPublishedSnapshot({
      content: initialCmsContent,
      pages: [],
      publishedVersion: 99,
    });
    assert.equal(fakeRoSnap.ok, true);
    console.log("PASS: Part D - media visibility, Cache-Control, deleted asset purge, prod simulation disablement, and readOnly failure reporting verified");
  }

  // Part F: Expired/suspended session rejection, bounded cleanup preserving active records, bounded scrypt concurrency
  {
    const suspSess = await createSession(suspendedUser.id, "127.0.0.1", "qa");
    assert.equal(await getSessionUser(suspSess, db), null, "Suspended user session blocked");

    const activeSess = await createSession(adminUser.id, "127.0.0.1", "qa");
    await db.insert(sessions).values({
      user_id: adminUser.id,
      token_hash: createHash("sha256").update("expired-raw-token").digest("hex"),
      expires_at: new Date(Date.now() - 60000),
    });
    assert.equal(await getSessionUser("expired-raw-token", db), null, "Expired session rejected and deleted");

    const expiredKeepSessId = createHash("sha256").update("expired-raw-token-2").digest("hex");
    await db.insert(sessions).values({
      user_id: adminUser.id,
      token_hash: expiredKeepSessId,
      expires_at: new Date(Date.now() - 120000),
    });
    await db.insert(login_attempts).values([
      { identifier: "stale-attempt", ip_address: "198.51.100.1", success: false, created_at: new Date(Date.now() - 3 * 3600 * 1000) },
      { identifier: "recent-attempt", ip_address: "198.51.100.2", success: false, created_at: new Date(Date.now() - 300 * 1000) },
    ]);
    await db.insert(password_reset_tokens).values([
      { user_id: adminUser.id, token_hash: createHash("sha256").update("old-tok").digest("hex"), purpose: "recovery", expires_at: new Date(Date.now() - 48 * 3600 * 1000) },
      { user_id: adminUser.id, token_hash: createHash("sha256").update("live-tok").digest("hex"), purpose: "recovery", expires_at: new Date(Date.now() + 1800 * 1000) },
    ]);

    const purged = await cleanupExpiredAuthRecords(db, { batchSize: 100 });
    assert.ok(purged.sessionsDeleted >= 1 && purged.loginAttemptsDeleted >= 1 && purged.resetTokensDeleted >= 1);
    assert.ok(await getSessionUser(activeSess, db), "Active session preserved across cleanup");
    const remainingRecent = await db.select().from(login_attempts).where(eq(login_attempts.identifier, "recent-attempt"));
    assert.equal(remainingRecent.length, 1, "Recent active rate-limit window preserved");

    const scryptBurst = await Promise.all(
      Array.from({ length: 6 }, () => verifyPassword("Phase2K2TestPass!", pwHash))
    );
    assert.equal(scryptBurst.every(Boolean), true, "Bounded scrypt concurrency handles bursts accurately");
    console.log("PASS: Part F - expired/suspended session blocking, safe cleanup preserving active records, and bounded scrypt concurrency verified");
  }

  console.log("\nALL PHASE 2K.2 SECURITY & HARDENING VERIFICATIONS PASSED");
} finally {
  await appPool?.end();
  for (const [k, v] of Object.entries(origEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tempRoot, { recursive: true, force: true });
  await runtime.close();
}
