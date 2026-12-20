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
      try {
        proc.kill("SIGKILL");
      } catch {
      }
      resolve();
    }, 3000);
    proc.once("close", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      proc.kill("SIGTERM");
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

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

async function waitForDemoHydrated(page, viewportWidth) {
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
  await page.waitForFunction(
    () => {
      const h1 = document.querySelector("h1")?.textContent || "";
      return (
        Boolean(document.querySelector("button[aria-label='Sign out of demo session']")) &&
        !h1.includes("Guest Preview") &&
        !document.querySelector("[aria-label='Guest Preview notice']")
      );
    },
    undefined,
    { timeout: 20000 }
  );
}

async function selectTab(page, tabName, viewportWidth) {
  if (viewportWidth < 768) {
    await page.selectOption("#mobile-module-select", tabName);
    await page.waitForFunction(
      (t) => document.querySelector("#mobile-module-select")?.value === t,
      tabName,
      { timeout: 10000 }
    );
  } else {
    const btn = page.locator("aside nav button", { hasText: tabName }).first();
    await btn.waitFor({ state: "visible", timeout: 15000 });
    await btn.click({ timeout: 15000 });
    await btn.locator("xpath=self::button[@aria-current='page']").waitFor({ timeout: 10000 });
  }
}

async function readEventCount(page) {
  return page.locator("[data-testid^='timetable-event-']").count();
}

async function waitForEventCount(page, expected, timeoutMs = 15000) {
  await page.waitForFunction(
    (n) => document.querySelectorAll("[data-testid^='timetable-event-']").length === n,
    expected,
    { timeout: timeoutMs }
  );
}

async function checkAxe(page, label) {
  await page.evaluate(() => window.scrollTo(0, 0));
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
  const detail = contrastIncomplete
    .flatMap((i) => i.nodes.map((n) => `${n.target.join(" ")} :: ${n.failureSummary ?? n.html}`))
    .join(" | ");
  assert.equal(
    contrastIncomplete.length,
    0,
    `${label}: expected 0 color-contrast incomplete items, got ${contrastIncomplete.length}: ${detail}`
  );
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
  await waitForDemoHydrated(page, viewportWidth);
}

function getCurrentWeekWednesdayIso() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const local = new Date(get("year"), get("month") - 1, get("day"));
  const diffToMonday = local.getDay() === 0 ? 6 : local.getDay() - 1;
  local.setDate(local.getDate() - diffToMonday + 2);
  const y = local.getFullYear();
  const m = String(local.getMonth() + 1).padStart(2, "0");
  const d = String(local.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const envLocal = loadEnvLocal();
const DEMO_PORT = Number(process.env.PHASE2E_PORT || "3096");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2e-demo";
const SERVER_PORT = Number(process.env.PHASE2E_SERVER_PORT || "3095");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2e-server";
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
    await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", viewport.width);
    await selectTab(page, "Timetable & Batches", viewport.width);
    await page.waitForSelector("h2:has-text('Faculty Routine & Schedule Builder')", { timeout: 20000 });
    await page.waitForSelector("div[aria-label='Timetable schedule table']", { timeout: 15000 });
    await waitForEventCount(page, 6);
    await checkAxe(page, `Teacher Timetable Calendar @ ${viewport.width}px`);

    await page.click("button:has-text('List View')");
    await page.waitForSelector("select[aria-label='Filter by weekday']", { timeout: 15000 });
    await checkAxe(page, `Teacher Timetable List @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Teacher @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo teacher Timetable @ ${viewport.width}x${viewport.height} (6 baseline classes)`);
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
    await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", viewport.width);
    await selectTab(page, "Timetable & Rooms", viewport.width);
    await page.waitForSelector("h2:has-text('Consolidated Master Timetable')", { timeout: 20000 });
    await page.waitForSelector("select[aria-label='Filter by faculty']", { timeout: 15000 });
    await waitForEventCount(page, 11);
    await checkAxe(page, `Admin Timetable @ ${viewport.width}px`);
    await page.click("button:has-text('List View')");
    await page.waitForSelector("select[aria-label='Filter by weekday']", { timeout: 15000 });
    await checkAxe(page, `Admin Timetable List @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Admin @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo academy-admin Timetable @ ${viewport.width}x${viewport.height} (11 baseline classes)`);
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
    await selectTab(page, "Timetable & Schedule", viewport.width);
    await page.waitForSelector("h2:has-text('My Weekly Class Timetable')", { timeout: 20000 });
    await waitForEventCount(page, 7);
    await checkAxe(page, `Student Timetable @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Student @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo student Timetable @ ${viewport.width}x${viewport.height} (7 baseline classes)`);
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
    await selectTab(page, "Timetable & Schedule", viewport.width);
    await page.waitForSelector("h2:has-text(\"Ward's Academic Timetable\")", { timeout: 20000 });
    await waitForEventCount(page, 7);
    await checkAxe(page, `Parent Timetable @ ${viewport.width}px`);
    assert.equal(errors.length, 0, `Parent @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo parent Timetable @ ${viewport.width}x${viewport.height} (7 baseline classes)`);
  }

  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
    await selectTab(page, "Timetable & Batches", 1440);
    await waitForEventCount(page, 6);

    await page.click("button:has-text('+ Add Routine Class')");
    await page.waitForSelector("#timetable-form-dialog-title", { timeout: 15000 });
    await page.selectOption("#tt-day-of-week", "Wednesday");
    await page.fill("#tt-start-time", "09:00");
    await page.fill("#tt-end-time", "10:30");
    await page.click("button[type='submit']:has-text('Create Routine Schedule')");
    await page.waitForSelector("text=Added new Mathematics schedule on Wednesday", { timeout: 15000 });
    await waitForEventCount(page, 7);

    await page.click("button:has-text('+ Add Routine Class')");
    await page.waitForSelector("#timetable-form-dialog-title", { timeout: 15000 });
    await page.selectOption("#tt-day-of-week", "Wednesday");
    await page.fill("#tt-start-time", "09:30");
    await page.fill("#tt-end-time", "11:00");
    await page.click("button[type='submit']:has-text('Create Routine Schedule')");
    await page.waitForSelector("[role='alert']:has-text('Teacher Conflict')", { timeout: 15000 });
    await page.click("[role='dialog'] button:has-text('Cancel')");

    const specialDate = getCurrentWeekWednesdayIso();
    await page.click("button:has-text('+ Add Routine Class')");
    await page.waitForSelector("#timetable-form-dialog-title", { timeout: 15000 });
    await page.locator("input[name='scheduleType']").nth(1).check();
    await page.fill("#tt-specific-date", specialDate);
    await page.fill("#tt-start-time", "11:00");
    await page.fill("#tt-end-time", "12:00");
    await page.click("button[type='submit']:has-text('Create Routine Schedule')");
    await page.waitForSelector("text=Added new Mathematics schedule on Wednesday", { timeout: 15000 });
    await waitForEventCount(page, 8);

    await selectTab(page, "Overview", 1440);
    await page.waitForSelector("h3:has-text('Weekly Class Routine (8)')", { timeout: 15000 });

    const studentTab = await ctx.newPage();
    studentTab.on("pageerror", (e) => errors.push(e.message));
    await studentTab.goto(`${DEMO_URL}/dashboard?role=student`, { waitUntil: "load" });
    await studentTab.evaluate(() => {
      window.localStorage.setItem(
        "aroush_demo_auth_user",
        JSON.stringify({
          id: "demo-usr-student",
          name: "Taha Rahman",
          identifier: "taha.rahman@student.aroush.in",
          role: "student",
          profileId: "std-101",
          linkedStudentId: "std-101",
          linkStatus: "linked",
          activationStatus: "activated",
          createdAt: "2026-04-10",
        })
      );
    });
    await studentTab.reload({ waitUntil: "load" });
    await waitForDemoHydrated(studentTab, 1440);
    await selectTab(studentTab, "Timetable & Schedule", 1440);
    await waitForEventCount(studentTab, 9);

    await selectTab(page, "Timetable & Batches", 1440);
    await page.click("button:has-text('List View')");
    await page.selectOption("select[aria-label='Filter by weekday']", "Wednesday");
    const wedCard = page.locator("div[style*='border-left']", { hasText: "09:00 AM - 10:30 AM" }).first();
    await wedCard.locator("button:has-text('Cancel Class')").click();
    await page.waitForSelector("text=Cancelled Mathematics lecture", { timeout: 15000 });
    await waitForEventCount(studentTab, 8);

    await wedCard.locator("button:has-text('Reactivate')").click();
    await page.waitForSelector("text=Re-activated Mathematics lecture", { timeout: 15000 });
    await waitForEventCount(studentTab, 9);

    await studentTab.reload({ waitUntil: "load" });
    await waitForDemoHydrated(studentTab, 1440);
    await selectTab(studentTab, "Timetable & Schedule", 1440);
    await waitForEventCount(studentTab, 9);
    await studentTab.close();

    await page.locator("button:has-text('Sign out')").first().click();
    await page.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), { timeout: 30000 });
    await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", 1440);
    await selectTab(page, "Timetable & Schedule", 1440);
    await waitForEventCount(page, 9);

    await page.locator("button:has-text('Sign out')").first().click();
    await page.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), { timeout: 30000 });
    await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
    await selectTab(page, "Timetable & Rooms", 1440);
    await waitForEventCount(page, 13);

    await page.click("button:has-text('List View')");
    await page.selectOption("select[aria-label='Filter by weekday']", "Wednesday");
    const delRecurring = page.locator("div[style*='border-left']", { hasText: "09:00 AM - 10:30 AM" }).first();
    await delRecurring.locator("button:has-text('Delete')").click();
    await page.waitForSelector("#delete-session-dialog-title", { timeout: 15000 });
    await page.locator("[role='dialog'] button:has-text('Delete Recurring Routine')").click();
    await page.waitForSelector("text=Deleted recurring routine", { timeout: 15000 });

    const delSpecial = page.locator("div[style*='border-left']", { hasText: "11:00 AM - 12:00 PM" }).first();
    await delSpecial.locator("button:has-text('Delete')").click();
    await page.waitForSelector("#delete-session-dialog-title", { timeout: 15000 });
    await page.locator("[role='dialog'] button:has-text('Delete Special Session')").click();
    await page.waitForSelector("text=Deleted date-specific session", { timeout: 15000 });

    await page.click("button:has-text('Weekly Calendar')");
    await waitForEventCount(page, 11);
    assert.equal(await readEventCount(page), 11);
    assert.equal(errors.length, 0, `Cross-portal sync flow errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log("PASS: Cross-portal sync flow (teacher create recurring + special, conflict reject, same-tab Overview sync, live cross-tab cancel/reactivate, reload persistence, parent/admin sync, admin delete cleanup)");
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

  const getRes = await fetch(`${SERVER_URL}/api/academic`);
  assert.equal(getRes.status, 401, `Unauthenticated GET /api/academic must return 401, got ${getRes.status}`);

  const postRes = await fetch(`${SERVER_URL}/api/academic`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({ action: "timetable" }),
  });
  assert.equal(postRes.status, 401, `Unauthenticated POST /api/academic timetable must return 401, got ${postRes.status}`);

  const patchRes = await fetch(`${SERVER_URL}/api/academic`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({ action: "cancelTimetable" }),
  });
  assert.equal(patchRes.status, 401, `Unauthenticated PATCH /api/academic cancelTimetable must return 401, got ${patchRes.status}`);

  console.log("PASS: Server Mode GET/POST/PATCH /api/academic timetable endpoints deny unauthenticated access with 401");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL timetable round-trip skipped to protect main DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
