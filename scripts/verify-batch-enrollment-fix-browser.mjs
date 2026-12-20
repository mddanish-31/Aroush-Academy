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

async function checkAxe(page, label, scopeSelector) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const builder = new AxeBuilder({ page });
  if (scopeSelector) builder.include(scopeSelector);
  const results = await builder.analyze();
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

const DEMO_PORT = Number(process.env.BATCH_FIX_PORT || "3092");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-batch-fix";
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
  const batchDialog = page.locator("[role='dialog']").last();
  await batchDialog.locator("input[type='text']").first().fill("batch uper");
  await batchDialog.getByRole("button", { name: /Create Batch|Save Batch|Submit/i }).click();
  await page.getByText("batch uper", { exact: false }).first().waitFor({ timeout: 15000 });

  const createdBatch = await page.evaluate(() => {
    const list = JSON.parse(window.localStorage.getItem("aroush_demo_batches_v1") || "[]");
    return list.find((b) => b.name === "batch uper") || null;
  });
  assert.ok(createdBatch && createdBatch.id, "Created batch uper must persist with a unique id");
  const initialSlots = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem("aroush_demo_timetable_v1") || "[]")
  );
  assert.equal(initialSlots.some((s) => s.batchId === createdBatch.id || s.batch === "batch uper"), false, "Creating batch uper must not fabricate timetable sessions");

  const azharFaculty = await page.evaluate(() => {
    const list = JSON.parse(window.localStorage.getItem("aroush_demo_faculty_v1") || "[]");
    return list.find((t) => t.id === "tch-azhar");
  });
  assert.ok(azharFaculty.batches.includes("batch uper"), "Azhar Sir's batches list must include newly created batch uper");
  console.log(`PASS: Created batch uper (${createdBatch.id}) with zero auto-created timetable slots`);

  await selectTab(page, "Students & Faculty Directory", 1440);
  await page.getByRole("button", { name: "+ Add Student" }).first().click();
  const addDialog = page.locator("[role='dialog']").last();
  await addDialog.locator("input[type='text']").first().fill("ayan");
  const classSelect = addDialog.locator("select").first();
  if (await classSelect.count()) {
    await classSelect.selectOption(createdBatch.classGrade);
  }
  const addInputs = addDialog.locator("input[type='text']");
  await addInputs.nth(1).fill("Tariq Ayan");
  await addDialog.locator("input[type='tel']").first().fill("9876543210");
  await addDialog.locator("select[aria-label='Batch']").first().selectOption("btc-alpha");
  await addDialog.locator("button[type='submit']").first().click();
  await page.locator("tr", { hasText: "ayan" }).first().waitFor({ timeout: 15000 });

  await page.locator("[role='dialog'][aria-label='Student Profile: ayan']").getByRole("button", { name: /Edit Profile/i }).click();
  const editDialog = page.locator("[role='dialog']").last();
  await editDialog.locator("select[aria-label='Batch']").first().selectOption(createdBatch.id);
  await editDialog.locator("button[type='submit']").first().click();
  await page.waitForTimeout(500);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside nav button", { timeout: 30000 });
  await selectTab(page, "Students & Faculty Directory", 1440);
  await page.locator("tr", { hasText: "ayan" }).first().getByRole("button", { name: /Inspect Profile/i }).click();
  const ayanProfileDialog = page.locator("[role='dialog'][aria-label='Student Profile: ayan']");
  await ayanProfileDialog.getByRole("button", { name: /Subject Enrollments/i }).click();
  await ayanProfileDialog.getByText("batch uper", { exact: false }).first().waitFor({ timeout: 15000 });
  assert.equal(await ayanProfileDialog.getByText("Batch Alpha (Class IX-X)", { exact: true }).count(), 0, "Ayan Subject Enrollments must not display Batch Alpha");

  const afterEdit = await page.evaluate(() => {
    const enrs = JSON.parse(window.localStorage.getItem("aroush_demo_enrollments_v1") || "[]");
    const students = JSON.parse(window.localStorage.getItem("aroush_demo_students_v1") || "[]");
    const ayan = students.find((s) => s.name === "ayan");
    const ayanEnr = enrs.find((e) => e.studentId === ayan?.id);
    const tahaEnr = enrs.find((e) => e.studentId === "std-101" && e.subjectName === "Mathematics");
    return { ayan, ayanEnr, tahaEnr };
  });
  assert.equal(afterEdit.ayanEnr.batchId, createdBatch.id, "Ayan enrollment must persist exact batchId");
  assert.equal(afterEdit.ayanEnr.batchName, "batch uper", "Ayan enrollment must persist exact batchName");
  assert.equal(afterEdit.tahaEnr.batchName, "Batch Alpha (Class IX-X)", "Existing Batch Alpha student must stay in Batch Alpha");

  await page.getByRole("button", { name: /Edit Profile/i }).first().click();
  const phoneDialog = page.locator("[role='dialog']").last();
  await phoneDialog.locator("input[type='tel']").first().fill("9999988888");
  await phoneDialog.locator("button[type='submit']").first().click();
  await page.waitForTimeout(400);
  const afterPhoneEdit = await page.evaluate((ayanId) => {
    const enrs = JSON.parse(window.localStorage.getItem("aroush_demo_enrollments_v1") || "[]");
    return enrs.find((e) => e.studentId === ayanId);
  }, afterEdit.ayan.id);
  assert.equal(afterPhoneEdit.batchId, createdBatch.id, "Editing student phone must preserve exact batchId");
  assert.equal(afterPhoneEdit.batchName, "batch uper", "Editing student phone must preserve batchName");
  await page.locator("[role='dialog'][aria-label='Edit Student Profile']").waitFor({ state: "hidden", timeout: 10000 }).catch(() => {});
  await page.locator("[role='dialog'][aria-label='Student Profile: ayan'] button[aria-label='Close profile modal']").click();
  await checkAxe(page, "Admin Directory after Ayan batch uper edit @ 1440px");
  console.log("PASS: Ayan enrolled in batch uper, persisted across reload and phone edit, Batch Alpha untouched");

  const teacherCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const snapshotStorage = await page.evaluate(() => ({
    students: window.localStorage.getItem("aroush_demo_students_v1"),
    enrollments: window.localStorage.getItem("aroush_demo_enrollments_v1"),
    batches: window.localStorage.getItem("aroush_demo_batches_v1"),
    faculty: window.localStorage.getItem("aroush_demo_faculty_v1"),
    timetable: window.localStorage.getItem("aroush_demo_timetable_v1"),
  }));
  await teacherCtx.addInitScript(({ consent, snap }) => {
    window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    for (const [k, v] of [
      ["aroush_demo_students_v1", snap.students],
      ["aroush_demo_enrollments_v1", snap.enrollments],
      ["aroush_demo_batches_v1", snap.batches],
      ["aroush_demo_faculty_v1", snap.faculty],
      ["aroush_demo_timetable_v1", snap.timetable],
    ]) {
      if (v) window.localStorage.setItem(k, v);
    }
  }, { consent: CONSENT, snap: snapshotStorage });
  await ctx.close();

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tCtx = await browser.newContext({ viewport });
    await tCtx.addInitScript(({ consent, snap }) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
      for (const [k, v] of [
        ["aroush_demo_students_v1", snap.students],
        ["aroush_demo_enrollments_v1", snap.enrollments],
        ["aroush_demo_batches_v1", snap.batches],
        ["aroush_demo_faculty_v1", snap.faculty],
        ["aroush_demo_timetable_v1", snap.timetable],
      ]) {
        if (v) window.localStorage.setItem(k, v);
      }
    }, { consent: CONSENT, snap: snapshotStorage });
    const tPage = await tCtx.newPage();
    await loginDemo(tPage, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", viewport.width);
    await selectTab(tPage, "My Students", viewport.width);
    await tPage.locator("select[aria-label='Filter assigned students by batch']").selectOption(createdBatch.id);
    await tPage.getByText("ayan", { exact: false }).first().waitFor({ timeout: 15000 });
    assert.equal(await tPage.locator("tbody tr", { hasText: "Taha Rahman" }).count(), 0, "Filtering My Students by batch uper must not show Batch Alpha students");
    await checkAxe(tPage, `Teacher My Students batch uper @ ${viewport.width}px`);

    await selectTab(tPage, "Timetable & Batches", viewport.width);
    await tPage.locator("select[aria-label='Filter by batch']").selectOption(createdBatch.id);
    await tPage.getByText("No timetable sessions have been scheduled for batch uper yet.", { exact: false }).waitFor({ timeout: 15000 });
    await checkAxe(tPage, `Teacher Timetable batch uper empty @ ${viewport.width}px`);
    await tCtx.close();
    console.log(`PASS: Teacher My Students & Timetable filter by batch uper id (${createdBatch.id}) @ ${viewport.width}x${viewport.height}`);
  }
  await teacherCtx.close();
} finally {
  if (browser) await browser.close();
  await stopProcess(demoServer);
  fs.rmSync(path.resolve(process.cwd(), DEMO_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
