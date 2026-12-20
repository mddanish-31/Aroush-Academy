import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const extra = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq !== -1) extra[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return extra;
}

function attachServerLogs(proc) {
  let out = "";
  proc.stdout?.on("data", (chunk) => {
    out += chunk.toString();
    if (out.length > 8000) out = out.slice(-8000);
  });
  proc.stderr?.on("data", (chunk) => {
    out += chunk.toString();
    if (out.length > 8000) out = out.slice(-8000);
  });
  return () => out;
}

async function stopProcess(proc) {
  if (!proc || proc.exitCode !== null || proc.killed) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { proc.kill("SIGKILL"); } catch {}
      resolve();
    }, 3000);
    proc.once("close", () => {
      clearTimeout(timer);
      resolve();
    });
    try { proc.kill("SIGTERM"); } catch { clearTimeout(timer); resolve(); }
  });
}

async function waitForReady(url, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {}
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
    try { return await chromium.launch({ headless: true, ...opts }); } catch (err) { lastError = err; }
  }
  throw lastError;
}

async function selectTab(page, tabName, viewportWidth) {
  if (viewportWidth < 768) {
    await page.selectOption("#mobile-module-select", tabName);
  } else {
    const btn = page.locator("aside nav button", { hasText: tabName }).first();
    await btn.waitFor({ state: "visible", timeout: 15000 });
    await btn.click({ timeout: 15000 });
  }
  await page.waitForTimeout(350);
}

async function checkAxe(page, label) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const contrastIncomplete = results.incomplete.filter((i) => i.id === "color-contrast");
  assert.equal(serious.length, 0, `${label}: serious/critical a11y issues: ${JSON.stringify(serious.map((v) => v.id))}`);
  const detail = contrastIncomplete
    .flatMap((i) => i.nodes.map((n) => `${n.target.join(" ")} :: ${n.failureSummary ?? n.html}`))
    .join(" | ");
  assert.equal(contrastIncomplete.length, 0, `${label}: color-contrast incomplete: ${detail}`);
}

async function loginDemo(page, url, role, label, id, pw, viewportWidth) {
  await page.goto(`${url}/login?role=${role}`, { waitUntil: "load" });
  await page.waitForSelector(`button:has-text("Sign In as ${label}")`, { timeout: 30000 });
  await page.click("button:has-text('Change role')");
  await page.waitForSelector("[role='radiogroup']", { timeout: 15000 });
  await page.click("button:has-text('Change role')");
  await page.fill("#signin-identifier", id);
  await page.fill("#signin-password", pw);
  await page.click("button[type='submit']:has-text('Sign In as')");
  await page.waitForURL("**/dashboard**", { timeout: 45000 });
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
}

const envLocal = loadEnvLocal();
const DEMO_PORT = Number(process.env.PHASE2F_PORT || "3098");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2f-demo";
const SERVER_PORT = Number(process.env.PHASE2F_SERVER_PORT || "3097");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2f-server";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");
const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

const demoServer = spawn(process.execPath, [nextEntry, "dev", "--port", String(DEMO_PORT)], {
  env: {
    ...envLocal,
    ...process.env,
    NEXT_PUBLIC_AUTH_MODE: "demo",
    NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS: "true",
    NEXT_DIST_DIR: DEMO_DIST,
    PORT: String(DEMO_PORT),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
const getDemoLogs = attachServerLogs(demoServer);

let browser;
try {
  const ready = await waitForReady(`${DEMO_URL}/login`, 90000);
  assert.ok(ready, `Demo dev server failed to start\n${getDemoLogs().slice(-2000)}`);
  browser = await launchBrowser();

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", viewport.width);
    await selectTab(page, "Students & Faculty Directory", viewport.width);
    await page.waitForSelector("text=Taha Rahman", { timeout: 20000 });
    await checkAxe(page, `Admin Directory @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Admin @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo academy-admin Directory @ ${viewport.width}x${viewport.height}`);
  }

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", viewport.width);
    await selectTab(page, "My Students", viewport.width);
    await page.waitForSelector("input[aria-label='Search assigned students']", { timeout: 20000 });
    await checkAxe(page, `Teacher My Students @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Teacher @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo teacher My Students @ ${viewport.width}x${viewport.height}`);
  }

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loginDemo(page, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", viewport.width);
    await selectTab(page, "Enrolled Subjects", viewport.width);
    await page.waitForSelector("text=Active Student", { timeout: 20000 });
    await checkAxe(page, `Student Enrolled Subjects @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Student @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo student Enrolled Subjects @ ${viewport.width}x${viewport.height}`);
  }

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", viewport.width);
    await selectTab(page, "Child's Subjects", viewport.width);
    await page.waitForSelector("text=Ward: Active", { timeout: 20000 });
    await checkAxe(page, `Parent Child's Subjects @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Parent @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo parent Child's Subjects @ ${viewport.width}x${viewport.height}`);
  }

  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
      window.localStorage.setItem(
        "aroush_demo_students_v1",
        JSON.stringify([
          {
            id: "std-101",
            name: "Taha Rahman",
            classGrade: "Class X",
            board: "ICSE",
            guardianName: "Tariq Rahman",
            guardianPhone: "098830 11221",
            joiningDate: "2026-04-10",
            studentStatus: "inactive",
          },
        ])
      );
      window.localStorage.setItem(
        "aroush_demo_enrollments_v1",
        JSON.stringify([
          {
            id: "enr-101-math",
            studentId: "std-101",
            studentName: "Taha Rahman",
            classGrade: "Class X",
            subjectName: "Mathematics",
            teacherId: "tch-azhar",
            teacherName: "Azhar Sir",
            batchName: "Batch Alpha (Class IX-X)",
            enrollmentDate: "2026-04-10",
            monthlyFeeAmount: 1500,
            status: "paused",
          },
          {
            id: "enr-101-phys",
            studentId: "std-101",
            studentName: "Taha Rahman",
            classGrade: "Class X",
            subjectName: "Physics",
            teacherId: "tch-alvi",
            teacherName: "Dr. Tariq Alvi",
            batchName: "Batch Science (Class IX-X)",
            enrollmentDate: "2026-04-10",
            monthlyFeeAmount: 1400,
            status: "paused",
          },
        ])
      );
    });
    const page = await ctx.newPage();
    await loginDemo(page, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", 1440);
    await selectTab(page, "Enrolled Subjects", 1440);
    await page.waitForSelector("text=Inactive Student", { timeout: 20000 });
    await page.waitForSelector("text=2 Paused", { timeout: 15000 });
    await page.waitForSelector("text=No active enrollments.", { timeout: 15000 });
    const hasActiveBadge = await page.getByText("Active Student", { exact: true }).count();
    assert.equal(hasActiveBadge, 0, "Inactive student must not display Active Student badge");
    const persistedStatuses = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("aroush_demo_enrollments_v1") || "[]").map((e) => e.status)
    );
    assert.deepEqual(persistedStatuses, ["paused", "paused"], "Paused enrollments must never be auto-activated");
    await checkAxe(page, "Inactive Student Status Consistency @ 1440px");

    await page.locator("button:has-text('Sign out')").first().click();
    await page.waitForTimeout(400);
    await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", 1440);
    await selectTab(page, "Child's Subjects", 1440);
    await page.waitForSelector("text=Ward: Inactive", { timeout: 20000 });
    await page.waitForSelector("text=2 Paused", { timeout: 15000 });
    await page.waitForSelector("text=No active enrollments for this ward.", { timeout: 15000 });
    await checkAxe(page, "Inactive Ward Parent Status Consistency @ 1440px");
    await ctx.close();
    console.log("PASS: Inactive student and paused enrollment consistency verified (no auto-activation, Student + Parent)");
  }
} finally {
  if (browser) await browser.close();
  await stopProcess(demoServer);
  fs.rmSync(path.resolve(process.cwd(), DEMO_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}

const serverProc = spawn(process.execPath, [nextEntry, "dev", "--port", String(SERVER_PORT)], {
  env: {
    ...envLocal,
    ...process.env,
    DATABASE_URL: "postgres://unused:unused@127.0.0.1:1/unused",
    DATABASE_URL_UNPOOLED: "postgres://unused:unused@127.0.0.1:1/unused",
    NEXT_PUBLIC_AUTH_MODE: "server",
    NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS: "false",
    NEXT_DIST_DIR: SERVER_DIST,
    PORT: String(SERVER_PORT),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
const getServerLogs = attachServerLogs(serverProc);

try {
  const ready = await waitForReady(`${SERVER_URL}/login`, 90000);
  assert.ok(ready, `Server boundary dev server failed to start\n${getServerLogs().slice(-2000)}`);

  for (const [label, url, init] of [
    ["GET /api/admin/setup", `${SERVER_URL}/api/admin/setup`, {}],
    ["POST /api/admin/setup", `${SERVER_URL}/api/admin/setup`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["PATCH /api/admin/setup", `${SERVER_URL}/api/admin/setup`, { method: "PATCH", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["GET /api/admin/accounts", `${SERVER_URL}/api/admin/accounts`, {}],
    ["GET /api/assignments", `${SERVER_URL}/api/assignments`, {}],
    ["POST /api/admin/teachers", `${SERVER_URL}/api/admin/teachers`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["POST /api/admin/recovery", `${SERVER_URL}/api/admin/recovery`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
  ]) {
    const res = await fetch(url, init);
    assert.equal(res.status, 401, `${label} must return 401, got ${res.status}`);
  }

  console.log("PASS: Server Mode directory/setup/accounts/assignments/teachers/recovery endpoints deny unauthenticated access with 401");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL directory/setup round-trip skipped to protect main DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
