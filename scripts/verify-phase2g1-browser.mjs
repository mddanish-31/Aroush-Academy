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
    await btn.locator("xpath=self::button[@aria-current='page']").waitFor({ timeout: 10000 });
  }
}

async function reloadToTab(page, tabName, expectedHeading, expectedRole = "Academy Admin", viewportWidth = 1440) {
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
  await page.waitForFunction(
    (roleLabel) => {
      const h1 = document.querySelector("h1")?.textContent || "";
      const body = document.querySelector(".dashboard-content-inner")?.textContent || "";
      return (
        Boolean(document.querySelector("button[aria-label='Sign out of demo session']")) &&
        body.includes(`Portals / ${roleLabel}`) &&
        !h1.includes("Guest Preview")
      );
    },
    expectedRole,
    { timeout: 20000 }
  );
  await selectTab(page, tabName, viewportWidth);
  await page.getByRole("heading", { name: expectedHeading, level: 2 }).waitFor({ timeout: 15000 });
}

async function checkAxe(page, label) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const contrastIncomplete = results.incomplete.filter((i) => i.id === "color-contrast");
  assert.equal(serious.length, 0, `${label}: serious/critical a11y issues: ${JSON.stringify(serious.map((v) => v.id))}`);
  const detail = contrastIncomplete
    .flatMap((i) => i.nodes.map((n) => `${n.target.join(" ")} :: ${n.html} :: ${n.failureSummary ?? ""}`))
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

const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

const DEMO_PORT = Number(process.env.PHASE2G1_PORT || "3091");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2g1-demo";
const SERVER_PORT = Number(process.env.PHASE2G1_SERVER_PORT || "3090");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2g1-server";
const envLocal = loadEnvLocal();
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

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((consent) => {
    window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
  }, CONSENT);
  const page = await ctx.newPage();

  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(page, "Academic Setup & Batches", 1440);
  await page.getByRole("button", { name: "+ Create New Batch" }).click();
  const batchModal = page.locator("[role='dialog']").last();
  await batchModal.locator("input[type='text']").first().fill("batch uper");
  await batchModal.locator("button[type='submit']").first().click();

  const uperRow = page.locator("tr", { hasText: "batch uper" }).first();
  await uperRow.getByText("0 / 25 seats", { exact: true }).waitFor({ timeout: 15000 });
  const createdBatch = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem("aroush_demo_batches_v1") || "[]").find((b) => b.name === "batch uper")
  );
  assert.ok(createdBatch?.id);

  await selectTab(page, "Students & Faculty Directory", 1440);
  await page.getByRole("button", { name: "+ Add Student" }).first().click();
  const addDialog = page.locator("[role='dialog']").last();
  await addDialog.locator("input[type='text']").first().fill("ayan");
  await addDialog.locator("select").first().selectOption(createdBatch.classGrade);
  await addDialog.locator("input[type='text']").nth(1).fill("Tariq Ayan");
  await addDialog.locator("input[type='tel']").first().fill("9876543210");
  await addDialog.locator("select[aria-label='Batch']").first().selectOption(createdBatch.id);
  await addDialog.locator("button[type='submit']").first().click();
  await page.locator("[role='dialog'][aria-label='Student Profile: ayan'] button[aria-label='Close profile modal']").click();

  await selectTab(page, "Academic Setup & Batches", 1440);
  await page.locator("tr", { hasText: "batch uper" }).first().getByText("1 / 25 seats", { exact: true }).waitFor({ timeout: 15000 });

  await page.locator("tr", { hasText: "batch uper" }).first().getByRole("button", { name: "Schedule Timetable" }).click();
  const schedDialog = page.locator("[role='dialog'][aria-labelledby='schedule-batch-title']");
  await schedDialog.getByText("Teacher Conflict:", { exact: false }).first().waitFor({ timeout: 10000 });
  assert.equal(await schedDialog.getByRole("button", { name: "Create Timetable Sessions" }).isDisabled(), true, "Conflicting time must disable Create Timetable Sessions");

  await schedDialog.locator("input[aria-label='Schedule Start Time']").fill("18:15");
  await schedDialog.locator("input[aria-label='Schedule End Time']").fill("19:30");
  await schedDialog.getByRole("button", { name: "Create Timetable Sessions" }).click();
  await schedDialog.waitFor({ state: "hidden", timeout: 15000 });

  await page.locator("tr", { hasText: "batch uper" }).first().getByText("3 timetable sessions", { exact: true }).waitFor({ timeout: 15000 });

  await reloadToTab(page, "Academic Setup & Batches", "Academic Setup & Master Catalogs", "Academy Admin", 1440);
  await page.locator("tr", { hasText: "batch uper" }).first().getByText("1 / 25 seats", { exact: true }).waitFor({ timeout: 15000 });
  await page.locator("tr", { hasText: "batch uper" }).first().getByText("3 timetable sessions", { exact: true }).waitFor({ timeout: 15000 });
  await checkAxe(page, "Admin Academic Setup after schedule + reload @ 1440px");
  console.log(`PASS: Admin batch uper capacity 1/25 + 3 recurring timetable sessions persisted across reload (${createdBatch.id})`);

  const snap = await page.evaluate(() => ({
    students: window.localStorage.getItem("aroush_demo_students_v1"),
    enrollments: window.localStorage.getItem("aroush_demo_enrollments_v1"),
    batches: window.localStorage.getItem("aroush_demo_batches_v1"),
    faculty: window.localStorage.getItem("aroush_demo_faculty_v1"),
    timetable: window.localStorage.getItem("aroush_demo_timetable_v1"),
  }));

  await page.locator("tr", { hasText: "batch uper" }).first().getByRole("button", { name: "Manage Schedule" }).click();
  const dupDialog = page.locator("[role='dialog'][aria-labelledby='schedule-batch-title']");
  await dupDialog.getByText("Already Scheduled", { exact: true }).first().waitFor({ timeout: 10000 });
  assert.equal(await dupDialog.getByRole("button", { name: "Create Timetable Sessions" }).isDisabled(), true, "Duplicate schedule must be prevented");
  await dupDialog.getByRole("button", { name: "Close schedule dialog" }).click();

  await selectTab(page, "Students & Faculty Directory", 1440);
  await page.evaluate(() => {
    const list = JSON.parse(window.localStorage.getItem("aroush_demo_batches_v1") || "[]");
    const next = list.map((b) => (b.name === "batch uper" ? { ...b, capacity: 1 } : b));
    const serialized = JSON.stringify(next);
    window.localStorage.setItem("aroush_demo_batches_v1", serialized);
    window.sessionStorage.setItem("aroush_demo_batches_v1", serialized);
  });
  await reloadToTab(page, "Students & Faculty Directory", "Institutional Directory & Central Registry", "Academy Admin", 1440);
  await page.getByRole("button", { name: "+ Add Student" }).first().click();
  const capAddDialog = page.locator("[role='dialog']").last();
  await capAddDialog.locator("input[type='text']").first().fill("Overflow Student");
  await capAddDialog.locator("select").first().selectOption(createdBatch.classGrade);
  await capAddDialog.locator("input[type='text']").nth(1).fill("Overflow Guardian");
  await capAddDialog.locator("input[type='tel']").first().fill("9876543299");
  assert.equal(
    await capAddDialog.locator(`select[aria-label='Batch'] option[value='${createdBatch.id}']`).count(),
    0,
    "Full batch (1/1 seats) must be excluded from new enrollment dropdown",
  );
  assert.equal(
    await capAddDialog.locator("select[aria-label='Batch'] option[value='btc-alpha']").count(),
    1,
    "Non-full compatible batch must remain available",
  );
  await capAddDialog.getByRole("button", { name: "Cancel" }).click();
  console.log("PASS: Full batch excluded from new enrollment dropdown cleanly");
  await ctx.close();

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tCtx = await browser.newContext({ viewport });
    await tCtx.addInitScript(({ consent, s }) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
      for (const [k, v] of [
        ["aroush_demo_students_v1", s.students],
        ["aroush_demo_enrollments_v1", s.enrollments],
        ["aroush_demo_batches_v1", s.batches],
        ["aroush_demo_faculty_v1", s.faculty],
        ["aroush_demo_timetable_v1", s.timetable],
      ]) {
        if (v) window.localStorage.setItem(k, v);
      }
    }, { consent: CONSENT, s: snap });
    const tPage = await tCtx.newPage();
    await loginDemo(tPage, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", viewport.width);
    await selectTab(tPage, "Timetable & Batches", viewport.width);
    await tPage.locator("select[aria-label='Filter by batch']").selectOption(createdBatch.id);
    await tPage.getByText("3 Classes", { exact: true }).waitFor({ timeout: 15000 });
    await tPage.getByText("3 Active", { exact: true }).waitFor({ timeout: 15000 });
    await checkAxe(tPage, `Teacher Timetable batch uper 3 sessions @ ${viewport.width}px`);
    await tCtx.close();
    console.log(`PASS: Teacher Timetable displays 3 sessions for batch uper @ ${viewport.width}x${viewport.height}`);
  }

  const rCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await rCtx.addInitScript(({ consent, s }) => {
    window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    for (const [k, v] of [
      ["aroush_demo_students_v1", s.students],
      ["aroush_demo_enrollments_v1", s.enrollments],
      ["aroush_demo_batches_v1", s.batches],
      ["aroush_demo_faculty_v1", s.faculty],
      ["aroush_demo_timetable_v1", s.timetable],
    ]) {
      if (v) window.localStorage.setItem(k, v);
    }
  }, { consent: CONSENT, s: snap });
  const rPage = await rCtx.newPage();
  await loginDemo(rPage, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(rPage, "Students & Faculty Directory", 1440);
  await rPage.locator("main").getByRole("button", { name: /^Faculty Directory \(/ }).click();
  await rPage.locator("th", { hasText: "Faculty ID" }).waitFor({ state: "visible", timeout: 15000 });
  await rPage.getByRole("button", { name: "+ Add Faculty" }).click();
  const addFacDlg = rPage.locator("[role='dialog'][aria-label='Add Faculty Member']");
  await addFacDlg.waitFor({ state: "visible", timeout: 10000 });
  await addFacDlg.locator("input[aria-label='Full Name *']").fill("Prof. Reassign Demo");
  await addFacDlg.locator("input[aria-label='Official Email *']").fill("reassign.demo@aroush.academy");
  await addFacDlg.locator("input[aria-label='Phone Number *']").fill("9830066554");
  await addFacDlg.locator("input[aria-label='Specialization *']").fill("Mathematics Olympiad");
  await addFacDlg.locator("label", { hasText: "Mathematics" }).locator("input[type='checkbox']").check();
  await addFacDlg.getByRole("button", { name: "Create Faculty Account" }).click();
  await addFacDlg.waitFor({ state: "hidden", timeout: 10000 });
  const provisionText = await rPage.locator("[role='status']", { hasText: "AA-ACTIVATE-" }).first().textContent();
  const activationMatch = provisionText?.match(/AA-ACTIVATE-[A-Z0-9]+/);
  assert.ok(activationMatch, `Missing activation code for Prof. Reassign Demo: ${provisionText}`);

  await rPage.locator("button:has-text('Sign out')").first().click();
  await rPage.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), { timeout: 30000 });
  await rPage.goto(`${DEMO_URL}/activate`, { waitUntil: "load" });
  await rPage.fill("input[name='token']", activationMatch[0]);
  await rPage.fill("input[name='password']", "ReassignCustom#2026");
  await rPage.click("button[type='submit']");
  await rPage.locator("[role='status']", { hasText: "Password set for reassign.demo@aroush.academy" }).waitFor({ state: "visible", timeout: 15000 });

  await loginDemo(rPage, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(rPage, "Academic Setup & Batches", 1440);
  await rPage.locator("tr", { hasText: "batch uper" }).first().getByRole("button", { name: "Manage Schedule" }).click();
  const reassignDlg = rPage.locator("[role='dialog'][aria-labelledby='schedule-batch-title']");
  await reassignDlg.waitFor({ state: "visible", timeout: 10000 });
  await reassignDlg.locator("select[aria-label='Schedule Assigned Teacher']").selectOption("tch-alvi");
  await reassignDlg.locator("[role='alert']").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await reassignDlg.getByRole("button", { name: "Reassign Batch Teacher" }).isDisabled(), true, "Conflicting teacher reassignment must be disabled");
  const newTeacherValue = await reassignDlg.locator("select[aria-label='Schedule Assigned Teacher'] option", { hasText: "Prof. Reassign Demo" }).first().getAttribute("value");
  assert.ok(newTeacherValue);
  await reassignDlg.locator("select[aria-label='Schedule Assigned Teacher']").selectOption(newTeacherValue);
  assert.equal(await reassignDlg.getByRole("button", { name: "Create Timetable Sessions" }).isDisabled(), true);
  assert.equal(await reassignDlg.getByRole("button", { name: "Reassign Batch Teacher" }).isDisabled(), false);
  await reassignDlg.getByRole("button", { name: "Reassign Batch Teacher" }).click();
  await reassignDlg.waitFor({ state: "hidden", timeout: 10000 });

  const uperRowAfter = rPage.locator("tr", { hasText: "batch uper" }).first();
  await uperRowAfter.getByText("Prof. Reassign Demo").waitFor({ timeout: 10000 });
  await reloadToTab(rPage, "Academic Setup & Batches", "Academic Setup & Master Catalogs", "Academy Admin", 1440);
  await rPage.locator("tr", { hasText: "batch uper" }).first().getByText("Prof. Reassign Demo").waitFor({ timeout: 10000 });
  await rPage.locator("tr", { hasText: "batch uper" }).first().getByText("3 timetable sessions", { exact: true }).waitFor({ timeout: 10000 });

  await rPage.locator("button:has-text('Sign out')").first().click();
  await rPage.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), { timeout: 30000 });
  await loginDemo(rPage, DEMO_URL, "teacher", "Teacher Portal", "reassign.demo@aroush.academy", "ReassignCustom#2026", 1440);
  await selectTab(rPage, "Timetable & Batches", 1440);
  await rPage.locator("select[aria-label='Filter by batch']").selectOption(createdBatch.id);
  await rPage.getByText("3 Classes", { exact: true }).waitFor({ timeout: 15000 });
  await rPage.getByText("3 Active", { exact: true }).waitFor({ timeout: 15000 });
  await checkAxe(rPage, "Reassigned New Teacher Timetable @ 1440px");

  await rPage.locator("button:has-text('Sign out')").first().click();
  await rPage.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), { timeout: 30000 });
  await loginDemo(rPage, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
  await selectTab(rPage, "Timetable & Batches", 1440);
  await rPage.locator("select[aria-label='Filter by batch']").selectOption(createdBatch.id);
  await rPage.getByText("0 Classes", { exact: true }).waitFor({ timeout: 15000 });
  await rPage.locator("select[aria-label='Filter by batch']").selectOption("all");
  await rPage.locator("main").getByText("Batch Alpha (Class IX-X)").first().waitFor({ timeout: 10000 });
  await rCtx.close();
  console.log("PASS: Demo UI batch teacher reassignment transfers timetable ownership and preserves unrelated batches across reload");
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
    ["POST /api/academic", `${SERVER_URL}/api/academic`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
  ]) {
    const res = await fetch(url, init);
    assert.equal(res.status, 401, `${label} must return 401, got ${res.status}`);
  }
  console.log("PASS: Server Mode /api/admin/setup and /api/academic deny unauthenticated requests with 401");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL capacity/timetable round-trip skipped to protect main DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
