import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

neonConfig.webSocketConstructor = ws;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const extra = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq !== -1) {
      extra[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return extra;
}

const envLocal = loadEnvLocal();
const testUrl = process.env.TEST_DATABASE_URL || envLocal.TEST_DATABASE_URL || "";
const mainUrl = process.env.DATABASE_URL || envLocal.DATABASE_URL || "";
const unpooledUrl = process.env.DATABASE_URL_UNPOOLED || envLocal.DATABASE_URL_UNPOOLED || "";
const adminEmail = process.env.SEED_ADMIN_EMAIL || envLocal.SEED_ADMIN_EMAIL || "";
const adminPassword = process.env.SEED_ADMIN_PASSWORD || envLocal.SEED_ADMIN_PASSWORD || "";

const hasIsolatedTestDb = Boolean(
  testUrl.trim() && testUrl !== mainUrl && testUrl !== unpooledUrl && adminEmail && adminPassword
);
if (testUrl.trim() && (testUrl === mainUrl || testUrl === unpooledUrl)) {
  console.error("TEST_DATABASE_URL must never equal DATABASE_URL or DATABASE_URL_UNPOOLED.");
  process.exit(1);
}

const PORT = Number(process.env.PHASE2A_SERVER_PORT || "3006");
const BASE_URL = `http://localhost:${PORT}`;
const DIST_DIR = ".next-qa-phase2a-server";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");

async function waitForReady(url, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return false;
}

async function launchBrowser() {
  const candidates = process.env.QA_BROWSER_CHANNEL
    ? [{ channel: process.env.QA_BROWSER_CHANNEL }]
    : [{ channel: "chrome" }, { channel: "msedge" }, {}];
  let lastError;
  for (const opts of candidates) {
    try {
      return await chromium.launch({ headless: true, ...opts });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

async function selectTab(page, tabName, viewportWidth = 1440) {
  if (viewportWidth < 768) {
    await page.selectOption("#mobile-module-select", tabName);
  } else {
    const btn = page.locator("aside nav button", { hasText: tabName }).first();
    await btn.waitFor({ state: "visible", timeout: 15000 });
    await btn.click({ timeout: 15000 });
  }
  await page.waitForTimeout(250);
}

async function checkAxe(page, label) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );
  const contrastIncomplete = results.incomplete.filter((i) => i.id === "color-contrast");
  assert.equal(
    serious.length,
    0,
    `${label}: expected 0 serious/critical a11y issues, got ${JSON.stringify(serious.map((v) => v.id))}`
  );
  assert.equal(
    contrastIncomplete.length,
    0,
    `${label}: expected 0 contrast incomplete items, got ${contrastIncomplete.length}`
  );
}

function assertNoDemoMarkers(text, label) {
  for (const forbidden of [
    "Taha Rahman",
    "AA-ACTIVATE-7842",
    "Client-Side Demo Storage Notice",
    "Guest Preview Mode",
    "Simulated Faculty",
  ]) {
    assert.equal(text.includes(forbidden), false, `${label}: leaked demo marker "${forbidden}"`);
  }
}

const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const isolatedDb = hasIsolatedTestDb ? testUrl : "postgres://unused:unused@127.0.0.1:1/unused";
const server = spawn(process.execPath, [nextEntry, "dev", "--port", String(PORT)], {
  env: {
    ...envLocal,
    ...process.env,
    DATABASE_URL: isolatedDb,
    DATABASE_URL_UNPOOLED: isolatedDb,
    NEXT_PUBLIC_AUTH_MODE: "server",
    NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS: "false",
    NEXT_DIST_DIR: DIST_DIR,
    PORT: String(PORT),
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverOutput = "";
server.stdout.on("data", (d) => {
  serverOutput += d.toString();
});
server.stderr.on("data", (d) => {
  serverOutput += d.toString();
});

const syntheticNoticeTitle = `Phase2A Synthetic Notice ${Date.now()}`;
let browser;

try {
  const ready = await waitForReady(`${BASE_URL}/login`, 90000);
  assert.ok(ready, `Server mode dev server failed to start:\n${serverOutput}`);

  const unauthRes = await fetch(`${BASE_URL}/dashboard`, { redirect: "manual" });
  const unauthLoc = unauthRes.headers.get("location") || "";
  assert.ok(
    [302, 303, 307, 308].includes(unauthRes.status) && unauthLoc.includes("/login"),
    `Unauthenticated /dashboard must redirect to /login, got ${unauthRes.status} (${unauthLoc})`
  );

  for (const apiPath of ["/api/auth/me", "/api/admin/audit-logs", "/api/admin/accounts", "/api/academic", "/api/fees"]) {
    const apiRes = await fetch(`${BASE_URL}${apiPath}`);
    assert.equal(apiRes.status, 401, `Unauthenticated GET ${apiPath} must return 401, got ${apiRes.status}`);
  }
  console.log("PASS: Server Mode unauthenticated /dashboard redirects to /login and APIs deny access with 401");

  browser = await launchBrowser();

  if (!hasIsolatedTestDb) {
    const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pubPage = await pubCtx.newPage();
    await pubPage.goto(`${BASE_URL}/login`, { waitUntil: "load" });
    await pubPage.waitForSelector("button[type='submit']", { timeout: 30000 });
    const loginText = await pubPage.locator("main").innerText();
    assert.equal(loginText.includes("Demo Accounts & Quick Sign In"), false, "Server /login must hide demo quick sign-in");
    await pubCtx.close();
    console.log("PASS: Server Mode /login renders cleanly without demo accounts");
    console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL authenticated round-trip skipped to protect main DATABASE_URL");
  } else {
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await adminCtx.addInitScript(() => {
    window.localStorage.setItem(
      "aroushh_cookie_preferences_v1",
      JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
    );
  });
  const adminPage = await adminCtx.newPage();

  await adminPage.goto(`${BASE_URL}/login`, { waitUntil: "load" });
  await adminPage.waitForSelector("button[type='submit']", { timeout: 30000 });
  await adminPage.waitForTimeout(400);
  await adminPage.fill("#signin-identifier", adminEmail);
  await adminPage.fill("#signin-password", adminPassword);
  await adminPage.click("button[type='submit']");
  await adminPage.waitForURL("**/dashboard**", { timeout: 60000 });
  await adminPage.waitForSelector('aside nav button:has-text("Audit Logs")', { timeout: 30000 });
  await adminPage.waitForTimeout(500);

  const adminOverviewText = await adminPage.locator("main").innerText();
  assertNoDemoMarkers(adminOverviewText, "Server Admin Overview");
  assert.ok(adminOverviewText.includes("Active Students"), "Server Admin Overview shows KPIs");
  await checkAxe(adminPage, "Server Admin Overview");

  await selectTab(adminPage, "Notices & Circulars", 1440);
  await adminPage.waitForSelector("h2:has-text('Notices & Circulars')");
  await adminPage.click("button:has-text('Publish Notice')");
  await adminPage.fill("#notice-title", syntheticNoticeTitle);
  await adminPage.fill("#notice-content", "Synthetic Phase 2A PostgreSQL notice check.");
  await adminPage.click("button:has-text('Broadcast Notice')");
  await adminPage.waitForSelector(`text=${syntheticNoticeTitle}`, { timeout: 20000 });

  await adminPage.reload({ waitUntil: "domcontentloaded" });
  await adminPage.waitForSelector('aside nav button:has-text("Notices & Circulars")', { timeout: 30000 });
  await selectTab(adminPage, "Notices & Circulars", 1440);
  await adminPage.waitForSelector(`text=${syntheticNoticeTitle}`, { timeout: 20000 });
  await checkAxe(adminPage, "Server Admin Notices");

  await selectTab(adminPage, "Audit Logs", 1440);
  await adminPage.waitForSelector("text=Server Audit Ledger", { timeout: 15000 });
  const auditTextBeforeSearch = await adminPage.locator("main").innerText();
  assert.equal(auditTextBeforeSearch.includes("Reset Logs"), false, "Server Audit Logs must not render Reset Logs");
  assertNoDemoMarkers(auditTextBeforeSearch, "Server Admin Audit Logs");
  await adminPage.fill("input[aria-label='Search audit log records']", syntheticNoticeTitle);
  await adminPage.waitForTimeout(500);
  await adminPage.waitForSelector(`text=${syntheticNoticeTitle}`, { timeout: 15000 });
  await checkAxe(adminPage, "Server Admin Audit Logs");

  await selectTab(adminPage, "Account", 1440);
  await adminPage.waitForSelector("h3:has-text('Change password')", { timeout: 15000 });
  const adminAccountText = await adminPage.locator("main").innerText();
  assert.ok(adminAccountText.includes("Provision a teacher account"), "Server Admin sees Teacher Provisioning");
  assert.ok(adminAccountText.includes("Credential handoff"), "Server Admin sees Credential Handoff");
  assertNoDemoMarkers(adminAccountText, "Server Admin Account");
  await checkAxe(adminPage, "Server Admin Account");

  const storageState = await adminCtx.storageState();
  await adminCtx.close();
  console.log("PASS: Real Server Admin PostgreSQL session verified (Overview, Notices publish+reload, Audit Logs, Account)");

  const roleScenarios = [
    {
      name: "teacher",
      me: {
        id: "77777777-7777-4777-8777-777777777771",
        name: "Prof. Server Faculty",
        identifier: "faculty@server.test",
        role: "teacher",
        profile: { id: "88888888-8888-4888-8888-888888888881", name: "Prof. Server Faculty" },
        children: [],
        profileStatus: "ready",
      },
      batchId: "99999999-9999-4999-8999-999999999991",
    },
    {
      name: "student",
      me: {
        id: "77777777-7777-4777-8777-777777777772",
        name: "Server Student One",
        identifier: "student1@server.test",
        role: "student",
        profile: {
          id: "88888888-8888-4888-8888-888888888882",
          name: "Server Student One",
          admissionNumber: "SRV-2026-001",
        },
        children: [],
        profileStatus: "ready",
      },
      batchId: "99999999-9999-4999-8999-999999999992",
    },
    {
      name: "parent",
      me: {
        id: "77777777-7777-4777-8777-777777777773",
        name: "Server Parent Guardian",
        identifier: "parent1@server.test",
        role: "parent",
        profile: {
          id: "88888888-8888-4888-8888-888888888883",
          name: "Ward Alpha",
          admissionNumber: "SRV-2026-W1",
        },
        children: [
          { id: "88888888-8888-4888-8888-888888888883", name: "Ward Alpha", admissionNumber: "SRV-2026-W1" },
          { id: "88888888-8888-4888-8888-888888888884", name: "Ward Beta", admissionNumber: "SRV-2026-W2" },
        ],
        profileStatus: "ready",
      },
      batchId: "99999999-9999-4999-8999-999999999993",
    },
  ];

  for (const scenario of roleScenarios) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();

    let academicFailOnce = scenario.name === "teacher";
    let postedNotice = null;

    await page.route("**/api/**", async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.includes("/api/auth/me")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, user: scenario.me }) });
      }
      if (url.includes("/api/assignments")) {
        const u = new URL(url);
        const sid = u.searchParams.get("studentId") || scenario.me.profile?.id;
        const subject = sid === "88888888-8888-4888-8888-888888888884" ? "Physics" : "Mathematics";
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            batches: [
              {
                id: scenario.batchId,
                name: "Server Batch A",
                status: "active",
                className: "Class X",
                boardName: "ICSE",
                subjectName: subject,
                teacherName: "Prof. Server Faculty",
              },
            ],
            students: scenario.name === "teacher" ? [{ id: "88888888-8888-4888-8888-888888888882", name: "Server Student One", admissionNumber: "SRV-2026-001", batchId: scenario.batchId }] : [],
          }),
        });
      }
      if (url.includes("/api/fees")) {
        const u = new URL(url);
        const sid = u.searchParams.get("studentId") || scenario.me.profile?.id;
        const amt = sid === "88888888-8888-4888-8888-888888888884" ? 250000 : 150000;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            obligations: [{ id: "ob-srv-1", enrollmentId: "enr-1", studentId: sid, studentName: "Server Student", periodKey: "2026-10", amountPaise: amt, dueOn: "2026-10-10", balancePaise: 0 }],
            receipts: [{ receiptNumber: "FEE-SRV-01", paymentId: "pay-1", studentName: "Server Student", amountPaise: amt, method: "cash", collectedOn: "2026-10-10" }],
            submissions: [],
            pending: [],
            adjustments: [],
            payments: [],
            enrollments: [],
            payee: null,
            hasMore: false,
            pendingHasMore: false,
            enrollmentHasMore: false,
          }),
        });
      }
      if (url.includes("/api/attendance")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            records: [],
            summary: { totalClasses: 10, attendedClasses: 9, percentage: 90 },
            summaryScope: "page",
            nextCursor: null,
          }),
        });
      }
      if (url.includes("/api/academic")) {
        if (method === "POST") {
          const body = JSON.parse(route.request().postData() || "{}");
          postedNotice = {
            id: "post-srv-new",
            batchId: body.batchId ?? null,
            kind: "notice",
            title: body.title,
            body: body.body,
            audience: body.audience,
            status: "published",
            resourceType: "PDF Notes",
            fileName: null,
            mimeType: null,
            fileSizeBytes: null,
            hasFile: false,
            canManage: true,
            downloadUrl: null,
            dueOn: null,
            publishedAt: new Date().toISOString(),
            batchName: body.batchId ? "Server Batch A" : null,
            subjectName: null,
            className: null,
            authorName: scenario.me.name,
          };
          return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, item: { id: "post-srv-new" } }) });
        }
        if (academicFailOnce) {
          academicFailOnce = false;
          return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, reason: "server_error" }) });
        }
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            batches: [{ id: scenario.batchId, name: "Server Batch A", className: "Class X", subjectName: "Mathematics" }],
            posts: postedNotice ? [postedNotice] : [],
            submissions: [],
            events: [],
            assessments: [],
            marks: [],
            remarks: [],
            roster: [],
            dayMarks: [],
            selectedBatch: scenario.batchId,
            date: "2026-10-16",
          }),
        });
      }
      return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ ok: false, reason: "forbidden" }) });
    });

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "load" });
    await page.waitForSelector('aside nav button:has-text("Account")', { timeout: 30000 });
    await page.waitForTimeout(400);

    const navText = await page.locator("aside nav").innerText();
    assert.equal(navText.includes("Audit Logs"), false, `Server ${scenario.name} must not have Audit Logs tab`);

    const overviewText = await page.locator("main").innerText();
    assertNoDemoMarkers(overviewText, `Server ${scenario.name} Overview`);
    if (scenario.name === "teacher") {
      assert.equal(overviewText.toLowerCase().includes("fee ledger"), false, "Server Teacher has no fee text");
      assert.equal(overviewText.includes("Online Classroom"), false, "Server Teacher Overview hides unsupported Online Classroom button");
    }
    if (scenario.name === "parent") {
      assert.ok(overviewText.includes("Ward Alpha") && overviewText.includes("1500.00"), "Server Parent displays first ward Alpha metrics");
      await page.selectOption("select[aria-label='Select ward']", "88888888-8888-4888-8888-888888888884");
      await page.waitForSelector("text=2500.00", { timeout: 15000 });
      const switchedText = await page.locator("main").innerText();
      assert.ok(switchedText.includes("Ward Beta") && switchedText.includes("Physics"), "Server Parent ward switch updates Overview");
    }

    const noticesTab = scenario.name === "teacher" ? "Notices" : "Notices & Circulars";
    await selectTab(page, noticesTab, 1440);
    if (scenario.name === "teacher") {
      await page.waitForSelector("button:has-text('Retry')", { timeout: 15000 });
      await page.click("button:has-text('Retry')");
      await page.waitForSelector("text=No notices published yet", { timeout: 15000 });
      await page.click("button:has-text('Publish Notice')");
      await page.fill("#notice-title", "Server Batch Notice");
      await page.fill("#notice-content", "Scoped to teacher batch.");
      await page.click("button:has-text('Broadcast Notice')");
      await page.waitForSelector("text=Server Batch Notice", { timeout: 15000 });
    } else {
      await page.waitForSelector("text=No notices published yet", { timeout: 15000 });
      const btnCount = await page.locator("button:has-text('Publish Notice')").count();
      assert.equal(btnCount, 0, `Server ${scenario.name} cannot see Publish Notice button`);
    }

    await selectTab(page, "Account", 1440);
    await page.waitForSelector("h3:has-text('Change password')", { timeout: 15000 });
    const accText = await page.locator("main").innerText();
    assert.equal(accText.includes("Provision a teacher account"), false, `Server ${scenario.name} must not see Teacher Provisioning`);
    assert.equal(accText.includes("Credential handoff"), false, `Server ${scenario.name} must not see Credential Handoff`);

    await ctx.close();
    console.log(`PASS: Server ${scenario.name} verified (Overview, Notices, Account, empty/error states, zero demo data)`);
  }

  for (const unlinkedRole of ["student", "parent"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    await page.route("**/api/**", async (route) => {
      const url = route.request().url();
      if (url.includes("/api/auth/me")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            user: {
              id: "77777777-7777-4777-8777-777777777799",
              name: "Unlinked User",
              identifier: "unlinked@server.test",
              role: unlinkedRole,
              profile: null,
              children: [],
              profileStatus: "missing",
            },
          }),
        });
      }
      return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ ok: false, reason: "incomplete_setup" }) });
    });

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "load" });
    await page.waitForSelector(
      unlinkedRole === "student"
        ? "text=Unlinked Student Portal Account"
        : "text=Unresolved Guardian-to-Ward Association",
      { timeout: 25000 }
    );
    const bodyText = await page.locator("main").innerText();
    assertNoDemoMarkers(bodyText, `Unlinked ${unlinkedRole}`);
    await ctx.close();
    console.log(`PASS: Server unlinked ${unlinkedRole} shows isolated unlinked state with zero demo fallback`);
  }
  }
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  fs.rmSync(path.resolve(process.cwd(), DIST_DIR), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");

  if (hasIsolatedTestDb) {
    const pool = new Pool({ connectionString: testUrl });
    const client = await pool.connect();
    try {
      await client.query("DELETE FROM audit_logs WHERE target LIKE $1 OR details LIKE $1", [`%${syntheticNoticeTitle}%`]);
      await client.query("DELETE FROM academic_posts WHERE title = $1", [syntheticNoticeTitle]);
      await client.query("DELETE FROM login_attempts WHERE identifier = $1", [adminEmail.toLowerCase().trim()]);
      const adminUser = await client.query("SELECT id FROM users WHERE identifier = $1", [adminEmail.toLowerCase().trim()]);
      if (adminUser.rows.length > 0) {
        await client.query("DELETE FROM sessions WHERE user_id = $1", [adminUser.rows[0].id]);
      }
    } finally {
      client.release();
      await pool.end();
    }
  }
}
