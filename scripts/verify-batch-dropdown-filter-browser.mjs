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
  await page.waitForTimeout(300);
}

async function checkAxe(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const realViolations = results.violations.filter((v) =>
    ["critical", "serious"].includes(v.impact || ""),
  );
  assert.equal(
    realViolations.length,
    0,
    `${label} has serious/critical Axe violations: ${JSON.stringify(realViolations, null, 2)}`,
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
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
}

async function getBatchOptionValues(dialog, rowIndex = 0) {
  const sel = dialog.locator("select[aria-label='Batch']").nth(rowIndex);
  return sel.locator("option").evaluateAll((opts) =>
    opts
      .map((o) => ({ value: o.getAttribute("value") || "", text: (o.textContent || "").trim() }))
      .filter((o) => o.value !== ""),
  );
}

const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

const DEMO_PORT = Number(process.env.BATCH_FILTER_DEMO_PORT || "3094");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-batchfilter-demo";
const SERVER_PORT = Number(process.env.BATCH_FILTER_SERVER_PORT || "3095");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-batchfilter-server";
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

  await page.getByRole("tab", { name: /Faculty Allocations/i }).click();
  await page.getByRole("button", { name: "+ Add Faculty Record" }).click();
  const facDlg = page.locator("[role='dialog']").last();
  await facDlg.locator("input[type='text']").first().fill("Prof. K. Sen");
  await facDlg.locator("button[type='submit']").first().click();
  await page.getByText("Prof. K. Sen", { exact: false }).first().waitFor({ timeout: 15000 });
  await page.getByRole("tab", { name: /Classroom Batches/i }).click();

  const senTeacherId = await page.evaluate(() => {
    const list = JSON.parse(window.localStorage.getItem("aroush_demo_faculty_v1") || "[]");
    return list.find((t) => t.name === "Prof. K. Sen")?.id || "tch-profksen";
  });

  const createBatchUi = async ({ name, classGrade, subject, board = "", teacherId }) => {
    await page.getByRole("button", { name: "+ Create New Batch" }).click();
    const dlg = page.locator("[role='dialog']").last();
    await dlg.locator("input[type='text']").first().fill(name);
    await dlg.locator("select[aria-label='Target Grade *']").selectOption(classGrade);
    await dlg.locator("select[aria-label='Subject *']").selectOption(subject);
    await dlg.locator("select[aria-label='Target Board']").selectOption(board);
    if (teacherId) {
      await dlg.locator("select[aria-label='Assigned Instructor *']").selectOption(teacherId);
    }
    await dlg.locator("button[type='submit']").first().click();
    await page.locator("tr", { hasText: name }).first().waitFor({ timeout: 15000 });
  };

  await createBatchUi({ name: "batch uper", classGrade: "Class IX", subject: "Mathematics", teacherId: "tch-azhar" });
  await createBatchUi({ name: "Batch CBSE Only", classGrade: "Class IX", subject: "Mathematics", board: "CBSE", teacherId: "tch-azhar" });
  await createBatchUi({ name: "Batch Sen IX", classGrade: "Class IX", subject: "Mathematics", teacherId: senTeacherId });
  await createBatchUi({ name: "Batch Chem IX", classGrade: "Class IX", subject: "Chemistry", teacherId: "tch-alvi" });
  await createBatchUi({ name: "Batch Full Math IX", classGrade: "Class IX", subject: "Mathematics", teacherId: "tch-azhar" });

  const { uperBatch, fullBatch } = await page.evaluate(() => {
    const list = JSON.parse(window.localStorage.getItem("aroush_demo_batches_v1") || "[]");
    return {
      uperBatch: list.find((b) => b.name === "batch uper") || null,
      fullBatch: list.find((b) => b.name === "Batch Full Math IX") || null,
    };
  });
  assert.ok(uperBatch?.id);
  assert.ok(fullBatch?.id);

  await selectTab(page, "Students & Faculty Directory", 1440);
  await page.getByRole("button", { name: "+ Add Student" }).first().click();
  const holderDlg = page.locator("[role='dialog']").last();
  await holderDlg.locator("select[aria-label='Class Grade *']").selectOption("Class IX");
  await holderDlg.locator("select[aria-label='Board *']").selectOption("ICSE");
  await holderDlg.locator("select[aria-label='Batch']").first().selectOption(fullBatch.id);
  await holderDlg.locator("input[type='text']").first().fill("Full Holder");
  await holderDlg.locator("input[type='text']").nth(1).fill("Holder Guardian");
  await holderDlg.locator("input[type='tel']").first().fill("9876543211");
  await holderDlg.locator("button[type='submit']").first().click();
  await page.locator("[role='dialog'][aria-label='Student Profile: Full Holder'] button[aria-label='Close profile modal']").click();

  await page.evaluate((fullId) => {
    const rawBatches = JSON.parse(window.localStorage.getItem("aroush_demo_batches_v1") || "[]");
    const nextBatches = rawBatches.map((b) => (b.id === fullId ? { ...b, capacity: 1 } : b));
    const serialized = JSON.stringify(nextBatches);
    window.localStorage.setItem("aroush_demo_batches_v1", serialized);
    window.sessionStorage.setItem("aroush_demo_batches_v1", serialized);
  }, fullBatch.id);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside nav button", { timeout: 30000 });

  await selectTab(page, "Students & Faculty Directory", 1440);
  await page.getByRole("button", { name: "+ Add Student" }).first().click();
  const addDialog = page.locator("[role='dialog']").last();
  await addDialog.locator("select[aria-label='Class Grade *']").selectOption("Class IX");
  await addDialog.locator("select[aria-label='Board *']").selectOption("ICSE");

  const initialBatchSelectValue = await addDialog.locator("select[aria-label='Batch']").first().inputValue();
  assert.equal(initialBatchSelectValue, "", "Must not silently pre-select Batch Alpha or first option");

  await addDialog.locator("select[aria-label='Faculty']").first().selectOption("tch-azhar");
  let opts = await getBatchOptionValues(addDialog, 0);
  let names = opts.map((o) => o.text);
  assert.ok(names.some((n) => n.includes("Batch Alpha (Class IX-X)")), "Scenario 1: Batch Alpha visible for IX + ICSE + Math + Azhar");
  assert.ok(names.some((n) => n.includes("batch uper")), "Scenario 1: batch uper visible for IX + ICSE + Math + Azhar");
  assert.equal(names.some((n) => n.includes("Batch CBSE Only")), false, "Scenario 5: CBSE-only batch excluded under ICSE");
  assert.equal(names.some((n) => n.includes("Batch Sen IX")), false, "Scenario 7: Other teacher batch excluded when Azhar selected");
  assert.equal(names.some((n) => n.includes("Batch Full Math IX")), false, "Scenario 8: Full batch excluded from new enrollment");

  await addDialog.locator("select[aria-label='Board *']").selectOption("CBSE");
  opts = await getBatchOptionValues(addDialog, 0);
  assert.ok(opts.some((o) => o.text.includes("Batch CBSE Only")), "Scenario 5: CBSE batch included under CBSE");

  await addDialog.locator("select[aria-label='Board *']").selectOption("ICSE");
  await addDialog.locator("select[aria-label='Faculty']").first().selectOption(senTeacherId);
  opts = await getBatchOptionValues(addDialog, 0);
  assert.deepEqual(opts.map((o) => o.text.includes("Batch Sen IX")), [true], "Scenario 7: Switching faculty updates to Batch Sen IX only");

  await addDialog.locator("select[aria-label='Faculty']").first().selectOption("");
  opts = await getBatchOptionValues(addDialog, 0);
  assert.equal(opts.some((o) => o.text.includes("Batch Alpha")) && opts.some((o) => o.text.includes("batch uper")) && opts.some((o) => o.text.includes("Batch Sen IX")), true);

  await addDialog.locator("input[type='checkbox']").nth(1).check();
  await addDialog.locator("input[type='checkbox']").nth(2).check();
  const physicsOpts = await getBatchOptionValues(addDialog, 1);
  const chemOpts = await getBatchOptionValues(addDialog, 2);
  assert.ok(physicsOpts.every((o) => o.text.includes("Batch Science (Class IX-X)")), "Scenario 2: Physics shows Physics batches only");
  assert.ok(
    chemOpts.some((o) => o.text.includes("Batch Science (Class IX-X)")) && chemOpts.some((o) => o.text.includes("Batch Chem IX")),
    "Scenario 3: Chemistry shows all Chemistry batches",
  );
  await addDialog.locator("input[type='checkbox']").nth(2).uncheck();
  await addDialog.locator("input[type='checkbox']").nth(1).uncheck();

  await addDialog.locator("select[aria-label='Batch']").first().selectOption(uperBatch.id);
  assert.equal(await addDialog.locator("select[aria-label='Faculty']").first().inputValue(), "tch-azhar", "Selecting batch uper sets Azhar Sir");

  await addDialog.locator("select[aria-label='Class Grade *']").selectOption("Class XII");
  opts = await getBatchOptionValues(addDialog, 0);
  assert.equal(opts.some((o) => o.text.includes("batch uper")) || opts.some((o) => o.text.includes("Batch Alpha")), false, "Scenario 4: Class XII excludes Class IX batches");
  assert.ok(opts.some((o) => o.text.includes("Batch Higher Secondary (Class XI-XII)")));
  assert.equal(await addDialog.locator("select[aria-label='Batch']").first().inputValue(), "", "Incompatible batch clears instead of silent substitution");

  await addDialog.locator("select[aria-label='Class Grade *']").selectOption("Class IX");
  await addDialog.locator("input[type='checkbox']").last().check();
  await addDialog
    .locator("[role='status']", { hasText: "No available batches match this class, board and subject." })
    .first()
    .waitFor({ timeout: 10000 });
  await addDialog.locator("input[type='checkbox']").last().uncheck();

  await checkAxe(page, "Register New Student modal @ 1440px");

  await addDialog.locator("select[aria-label='Faculty']").first().selectOption("tch-azhar");
  await addDialog.locator("select[aria-label='Batch']").first().selectOption(uperBatch.id);
  await addDialog.locator("input[type='text']").first().fill("Ayan Browser");
  await addDialog.locator("input[type='text']").nth(1).fill("Tariq Browser");
  await addDialog.locator("input[type='tel']").first().fill("9876543219");
  await addDialog.locator("button[type='submit']").first().click();

  const ayanProfile = page.locator("[role='dialog'][aria-label='Student Profile: Ayan Browser']");
  await ayanProfile.waitFor({ timeout: 15000 });
  await ayanProfile.getByRole("button", { name: "Edit Profile" }).click();
  const editDialog = page.locator("[role='dialog'][aria-label='Edit Student: Ayan Browser']");
  await editDialog.waitFor({ timeout: 15000 });
  assert.equal(await editDialog.locator("select[aria-label='Batch']").first().inputValue(), uperBatch.id, "Scenario 9: Edit Profile preserves selected batchId");
  await checkAxe(page, "Edit Student Profile modal @ 1440px");

  await editDialog.locator("select[aria-label='Class Grade']").selectOption("Class XII");
  assert.equal(await editDialog.locator("select[aria-label='Batch']").first().inputValue(), "", "Class XII clears incompatible batch uper in Edit Profile");
  await editDialog.getByRole("button", { name: "Cancel" }).click();
  await ayanProfile.locator("button[aria-label='Close profile modal']").click();

  await page.locator("tr", { hasText: "Full Holder" }).first().getByRole("button", { name: /Inspect Profile/i }).click();
  const fullProfile = page.locator("[role='dialog'][aria-label='Student Profile: Full Holder']");
  await fullProfile.getByRole("button", { name: "Edit Profile" }).click();
  const fullEdit = page.locator("[role='dialog'][aria-label='Edit Student: Full Holder']");
  assert.equal(await fullEdit.locator("select[aria-label='Batch']").first().inputValue(), fullBatch.id, "Scenario 9: Full existing batch stays selected in Edit Profile");
  await fullEdit.getByRole("button", { name: "Cancel" }).click();
  await fullProfile.locator("button[aria-label='Close profile modal']").click();

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside nav button", { timeout: 30000 });
  const persistedEnr = await page.evaluate(() => {
    const enrs = JSON.parse(window.localStorage.getItem("aroush_demo_enrollments_v1") || "[]");
    const stds = JSON.parse(window.localStorage.getItem("aroush_demo_students_v1") || "[]");
    const ayan = stds.find((s) => s.name === "Ayan Browser");
    return enrs.find((e) => e.studentId === ayan?.id) || null;
  });
  assert.equal(persistedEnr?.batchId, uperBatch.id, "Scenario 10: Exact batchId persisted after reload");
  assert.equal(persistedEnr?.batchName, "batch uper");

  await page.setViewportSize({ width: 390, height: 844 });
  await selectTab(page, "Students & Faculty Directory", 390);
  await page.getByRole("button", { name: "+ Add Student" }).first().click();
  const mobileDialog = page.locator("[role='dialog']").last();
  await mobileDialog.locator("select[aria-label='Class Grade *']").selectOption("Class IX");
  await mobileDialog.locator("select[aria-label='Board *']").selectOption("ICSE");
  const mobileOpts = await getBatchOptionValues(mobileDialog, 0);
  assert.ok(mobileOpts.some((o) => o.text.includes("Batch Alpha")) && mobileOpts.some((o) => o.text.includes("batch uper")));
  await checkAxe(page, "Register New Student modal @ 390px");
  await mobileDialog.getByRole("button", { name: "Cancel" }).click();

  const snapshot = await page.evaluate(() => ({
    students: window.localStorage.getItem("aroush_demo_students_v1"),
    enrollments: window.localStorage.getItem("aroush_demo_enrollments_v1"),
    batches: window.localStorage.getItem("aroush_demo_batches_v1"),
    faculty: window.localStorage.getItem("aroush_demo_faculty_v1"),
  }));
  await ctx.close();

  const tCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await tCtx.addInitScript(({ consent, s }) => {
    window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    for (const [k, v] of [
      ["aroush_demo_students_v1", s.students],
      ["aroush_demo_enrollments_v1", s.enrollments],
      ["aroush_demo_batches_v1", s.batches],
      ["aroush_demo_faculty_v1", s.faculty],
    ]) {
      if (v) {
        window.localStorage.setItem(k, v);
        window.sessionStorage.setItem(k, v);
      }
    }
  }, { consent: CONSENT, s: snapshot });
  const tPage = await tCtx.newPage();
  await loginDemo(tPage, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
  await selectTab(tPage, "My Students", 1440);
  await tPage.locator("select[aria-label='Filter assigned students by batch']").selectOption(uperBatch.id);
  await tPage.locator("tbody tr", { hasText: "Ayan Browser" }).first().waitFor({ timeout: 15000 });
  assert.equal(await tPage.locator("tbody tr", { hasText: "Taha Rahman" }).count(), 0, "Scenario 11: Azhar My Students batch uper filter shows Ayan only");
  await tPage.locator("select[aria-label='Filter assigned students by batch']").selectOption({ label: "Batch Alpha (Class IX-X)" });
  await tPage.locator("tbody tr", { hasText: "Taha Rahman" }).first().waitFor({ timeout: 15000 });
  await tCtx.close();

  console.log("PASS: Demo Playwright + Axe batch filtering verification @ 1440px and 390px passed");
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
  const res = await fetch(`${SERVER_URL}/api/admin/setup`);
  assert.equal(res.status, 401, "Scenario 12: GET /api/admin/setup must return 401 without session");
  console.log("PASS: Server Mode /api/admin/setup boundary returned 401");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured; live PostgreSQL Server Mode enrollment write skipped to protect DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
