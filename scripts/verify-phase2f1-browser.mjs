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

const DEMO_PORT = Number(process.env.PHASE2F1_PORT || "3096");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2f1-demo";
const SERVER_PORT = Number(process.env.PHASE2F1_SERVER_PORT || "3095");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2f1-server";
const envLocal = loadEnvLocal();
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");
const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

const PAUSED_ENROLLMENTS = [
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
];

function makeSeedStudent(status) {
  const rec = {
    id: "std-101",
    name: "Taha Rahman",
    classGrade: "Class X",
    board: "ICSE",
    guardianName: "Tariq Rahman",
    guardianPhone: "098830 11221",
    joiningDate: "2026-04-10",
  };
  if (status !== undefined) rec.studentStatus = status;
  return rec;
}

const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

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
    await ctx.addInitScript((consent) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }, CONSENT);
    const page = await ctx.newPage();

    await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", viewport.width);
    await page.getByText("Active Students", { exact: true }).waitFor({ timeout: 20000 });
    await checkAxe(page, `Demo Admin Overview @ ${viewport.width}px`);
    await ctx.close();
    console.log(`PASS: Demo academy-admin Overview @ ${viewport.width}x${viewport.height}`);
  }

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript((consent) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }, CONSENT);
    const page = await ctx.newPage();

    await loginDemo(page, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", viewport.width);
    await page.getByText("Active Student", { exact: true }).waitFor({ timeout: 20000 });
    await checkAxe(page, `Demo Student Active Overview @ ${viewport.width}px`);
    await ctx.close();
    console.log(`PASS: Demo student active Overview @ ${viewport.width}x${viewport.height}`);
  }

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript((consent) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }, CONSENT);
    const page = await ctx.newPage();

    await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", viewport.width);
    await page.getByText("Ward: Active", { exact: true }).waitFor({ timeout: 20000 });
    await checkAxe(page, `Demo Parent Active Overview @ ${viewport.width}px`);
    await ctx.close();
    console.log(`PASS: Demo parent active Overview @ ${viewport.width}x${viewport.height}`);
  }

  const demoCases = [
    {
      name: "inactive student + paused enrollments",
      status: "inactive",
      enrollments: PAUSED_ENROLLMENTS,
      studentBadge: "Inactive Student",
      wardBadge: "Ward: Inactive",
      forbidStudentActive: true,
      enrollmentBadge: "2 Paused",
    },
    {
      name: "active student + paused enrollments stays Active Student",
      status: "active",
      enrollments: PAUSED_ENROLLMENTS,
      studentBadge: "Active Student",
      wardBadge: "Ward: Active",
      forbidStudentActive: false,
      enrollmentBadge: "2 Paused",
    },
    {
      name: "on-leave student",
      status: "on-leave",
      enrollments: [],
      studentBadge: "On Leave Student",
      wardBadge: "Ward: On Leave",
      forbidStudentActive: true,
      enrollmentBadge: null,
    },
    {
      name: "missing studentStatus never defaults to Active Student",
      status: undefined,
      enrollments: [],
      studentBadge: "Status Unavailable",
      wardBadge: "Ward: Status Unavailable",
      forbidStudentActive: true,
      enrollmentBadge: null,
    },
  ];

  for (const tc of demoCases) {
    const viewports = tc.status === "inactive"
      ? [{ width: 1440, height: 900 }, { width: 390, height: 844 }]
      : [{ width: 1440, height: 900 }];
    for (const viewport of viewports) {
      const studentCtx = await browser.newContext({ viewport });
      const seededStudent = makeSeedStudent(tc.status);
      await studentCtx.addInitScript(({ consent, students, enrollments }) => {
        window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
        window.localStorage.setItem("aroush_demo_students_v1", JSON.stringify(students));
        window.localStorage.setItem("aroush_demo_enrollments_v1", JSON.stringify(enrollments));
      }, { consent: CONSENT, students: [seededStudent], enrollments: tc.enrollments });

      const studentPage = await studentCtx.newPage();
      await loginDemo(studentPage, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", viewport.width);
      await studentPage.getByText(tc.studentBadge, { exact: true }).waitFor({ timeout: 20000 });
      if (tc.enrollmentBadge) {
        await studentPage.getByText(tc.enrollmentBadge, { exact: true }).waitFor({ timeout: 15000 });
      }
      if (tc.forbidStudentActive) {
        assert.equal(await studentPage.getByText("Active Student", { exact: true }).count(), 0, `${tc.name}: Active Student must not render`);
      }
      if (tc.enrollments.length > 0) {
        const persisted = await studentPage.evaluate(() =>
          JSON.parse(window.localStorage.getItem("aroush_demo_enrollments_v1") || "[]").map((e) => e.status)
        );
        assert.deepEqual(persisted, tc.enrollments.map((e) => e.status), `${tc.name}: enrollments must not mutate`);
      }
      await checkAxe(studentPage, `Demo Student (${tc.name}) @ ${viewport.width}px`);
      await studentCtx.close();

      const parentCtx = await browser.newContext({ viewport });
      await parentCtx.addInitScript(({ consent, students, enrollments }) => {
        window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
        window.localStorage.setItem("aroush_demo_students_v1", JSON.stringify(students));
        window.localStorage.setItem("aroush_demo_enrollments_v1", JSON.stringify(enrollments));
      }, { consent: CONSENT, students: [seededStudent], enrollments: tc.enrollments });

      const parentPage = await parentCtx.newPage();
      await loginDemo(parentPage, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", viewport.width);
      await parentPage.getByText(tc.wardBadge, { exact: true }).waitFor({ timeout: 20000 });
      if (tc.enrollmentBadge) {
        await parentPage.getByText(tc.enrollmentBadge, { exact: true }).waitFor({ timeout: 15000 });
      }
      if (tc.forbidStudentActive) {
        assert.equal(await parentPage.getByText("Ward: Active", { exact: true }).count(), 0, `${tc.name}: Ward: Active must not render`);
      }
      await checkAxe(parentPage, `Demo Parent (${tc.name}) @ ${viewport.width}px`);
      await parentCtx.close();

      if (tc.status === "inactive" && viewport.width === 1440) {
        const adminCtx = await browser.newContext({ viewport });
        await adminCtx.addInitScript(({ consent, students, enrollments }) => {
          window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
          window.localStorage.setItem("aroush_demo_students_v1", JSON.stringify(students));
          window.localStorage.setItem("aroush_demo_enrollments_v1", JSON.stringify(enrollments));
        }, { consent: CONSENT, students: [seededStudent], enrollments: tc.enrollments });
        const adminPage = await adminCtx.newPage();
        await loginDemo(adminPage, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", viewport.width);
        await adminPage.getByText("Active Students", { exact: true }).waitFor({ timeout: 20000 });
        await adminPage.getByText("1 Non-Active", { exact: true }).waitFor({ timeout: 15000 });
        await checkAxe(adminPage, `Demo Admin (${tc.name}) @ ${viewport.width}px`);
        await adminCtx.close();
      }

      console.log(`PASS: Demo Overview case - ${tc.name} @ ${viewport.width}x${viewport.height}`);
    }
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
  assert.ok(ready, `Server dev server failed to start\n${getServerLogs().slice(-2000)}`);

  const unauthMe = await fetch(`${SERVER_URL}/api/auth/me`);
  assert.equal(unauthMe.status, 401, `GET /api/auth/me must return 401, got ${unauthMe.status}`);
  console.log("PASS: Unauthenticated GET /api/auth/me returns 401");

  const unauthDash = await fetch(`${SERVER_URL}/dashboard`, { redirect: "manual" });
  assert.ok(unauthDash.status === 302 || unauthDash.status === 307, `GET /dashboard without session must redirect, got ${unauthDash.status}`);
  const location = unauthDash.headers.get("location") || "";
  assert.ok(location.includes("/login"), `GET /dashboard redirect must target /login, got ${location}`);
  console.log(`PASS: Unauthenticated GET /dashboard redirects to /login (${unauthDash.status})`);

  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; authenticated Server Mode browser Overview and live PostgreSQL /api/auth/me student status checks skipped because proxy.ts and ProtectedDashboard require a verified server session and main DATABASE_URL is protected");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
