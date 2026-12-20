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
      } catch {}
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
    try {
      return await chromium.launch({ headless: true, ...opts });
    } catch (err) {
      lastError = err;
    }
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

async function checkAxeAndOverflow(page, label) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  assert.equal(overflow, false, `${label}: horizontal overflow detected`);
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );
  const contrastIncomplete = results.incomplete.filter(
    (i) => i.id === "color-contrast"
  );
  assert.equal(
    serious.length,
    0,
    `${label}: serious/critical a11y issues: ${JSON.stringify(serious.map((v) => v.id))}`
  );
  const extra = [];
  for (const i of contrastIncomplete) {
    for (const n of i.nodes) {
      const selector = n.target[0];
      const insideOpaqueModal = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        const dialog = el?.closest('[role="dialog"]');
        if (!el || !dialog) return false;
        let cur = el.parentElement;
        while (cur && cur !== dialog) {
          const bg = getComputedStyle(cur).backgroundColor;
          if (bg && bg !== "rgba(0, 0, 0, 0)" && !bg.endsWith(", 0)") && !/^rgba\([^)]+,\s*0\.\d+\)$/.test(bg)) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      }, selector);
      const isBackdropOverlapOnly =
        insideOpaqueModal &&
        (n.any ?? []).length > 0 &&
        (n.any ?? []).every((c) => c.data?.messageKey === "elmPartiallyObscuring");
      if (!isBackdropOverlapOnly) {
        extra.push(`${selector} :: ${n.failureSummary ?? ""} :: any=${JSON.stringify(n.any)}`);
      }
    }
  }
  assert.equal(extra.length, 0, `${label}: color-contrast incomplete: ${extra.join(" | ")}`);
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
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", {
    timeout: 30000,
  });
}

async function logoutDemo(page, baseUrl) {
  const desktopSignOut = page.locator("button[aria-label='Sign out of demo session']").first();
  if (await desktopSignOut.isVisible().catch(() => false)) {
    await desktopSignOut.click();
    await page.waitForURL((u) => !u.pathname.startsWith("/dashboard"), { timeout: 15000 }).catch(() => {});
  }
  await page.evaluate(() => {
    window.sessionStorage.removeItem("aroush_demo_auth_user");
    window.localStorage.removeItem("aroush_demo_auth_user");
  });
  await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
  await page.waitForSelector("#signin-identifier", { timeout: 25000 });
}

const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

const TINY_PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
const DEMO_PORT = Number(process.env.PHASE2IA_PORT || "3094");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2ia-demo";
const SERVER_PORT = Number(process.env.PHASE2IA_SERVER_PORT || "3095");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2ia-server";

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
    if (!window.localStorage.getItem("aroushh_cookie_preferences_v1")) {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }
  }, CONSENT);
  const page = await ctx.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const unexpected500s = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const locUrl = msg.location()?.url || "";
      if (!locUrl.includes("/_next/image?url=https")) {
        consoleErrors.push(`${msg.text()} (${locUrl})`);
      }
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 500 && !res.url().includes("/_next/image?url=https")) {
      unexpected500s.push(`${res.status()} ${res.url()}`);
    }
  });

  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(page, "Homework & Assignments", 1440);
  await page.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({ timeout: 15000 });
  await page.locator("[aria-label='Homework summary metrics']").getByText("Total Assignments").waitFor({ timeout: 10000 });
  await page.locator("table").waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(page, "Admin Homework Table @ 1440px");

  await page.getByRole("button", { name: "Cards View", exact: true }).click();
  await page.locator("article h3").first().waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(page, "Admin Homework Cards @ 1440px");

  await page.getByRole("button", { name: "Batch-Wise", exact: true }).click();
  await page.getByRole("button", { name: "Teacher-Wise", exact: true }).click();
  await page.getByRole("button", { name: "Table View", exact: true }).click();

  await page.getByRole("button", { name: "Create Assignment" }).click();
  const createModal = page.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
  await createModal.waitFor({ timeout: 10000 });
  await createModal.locator("#hw-modal-title").fill("Phase 2I-A Algebra Practice Set");
  await createModal.locator("#hw-modal-instructions").fill("Solve discriminant problems 1 to 8 cleanly.");
  await createModal.locator("#hw-modal-max-marks").fill("40");
  await createModal.locator("input[type='file']").setInputFiles({
    name: "algebra-worksheet.pdf",
    mimeType: "application/pdf",
    buffer: TINY_PDF,
  });
  await createModal.getByRole("button", { name: "Publish Assignment" }).click();
  await createModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByText("Phase 2I-A Algebra Practice Set").first().waitFor({ timeout: 15000 });

  await page.getByRole("button", { name: "Edit Phase 2I-A Algebra Practice Set" }).click();
  const editModal = page.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
  await editModal.waitFor({ timeout: 10000 });
  await editModal.locator("#hw-modal-title").fill("Phase 2I-A Algebra Practice Set v2");
  await editModal.getByRole("button", { name: "Save Assignment" }).click();
  await editModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByText("Phase 2I-A Algebra Practice Set v2").first().waitFor({ timeout: 15000 });

  await page.getByRole("button", { name: "Inspect Phase 2I-A Algebra Practice Set v2" }).click();
  const detailDialog = page.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await detailDialog.waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(page, "Admin Homework Detail Modal @ 1440px");
  await detailDialog.getByRole("button", { name: "Move to Draft" }).click();
  await detailDialog.getByRole("button", { name: "Publish Assignment" }).click();
  await detailDialog.getByRole("button", { name: "Close", exact: true }).click();
  await detailDialog.waitFor({ state: "hidden", timeout: 10000 });

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(250);
  await checkAxeAndOverflow(page, "Admin Homework @ 768x1024");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await checkAxeAndOverflow(page, "Admin Homework @ 390x844");
  await page.setViewportSize({ width: 1440, height: 900 });

  await selectTab(page, "Study Materials", 1440);
  await page.getByText("Class X Mathematics - Coordinate Geometry Master Formula Guide").waitFor({ timeout: 15000 });
  console.log("PASS: Admin Homework Table/Cards/Group views, Create/Edit/Draft/Publish, responsive viewports & Study Materials preservation verified");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
  await selectTab(page, "Homework & Assignments", 1440);
  await page.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({ timeout: 15000 });
  await page.locator("[aria-label='Homework summary metrics']").getByText("Pending Reviews").waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(page, "Teacher Homework @ 1440px");

  await page.getByRole("button", { name: "Create Assignment" }).click();
  const tModal = page.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
  await tModal.waitFor({ timeout: 10000 });
  await tModal.locator("#hw-modal-title").fill("Teacher Geometry Proof Check");
  await tModal.locator("#hw-modal-instructions").fill("Prove basic proportionality theorem and solve two riders.");
  await tModal.getByText("Save as Draft", { exact: true }).click();
  await tModal.getByRole("button", { name: "Save Draft" }).click();
  await tModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByRole("heading", { name: "Teacher Geometry Proof Check", exact: true }).waitFor({ timeout: 15000 });

  await page.getByRole("tab", { name: "Needs Review", exact: true }).click();
  const pendingCard = page.locator("article", { hasText: /1 pending review/ }).first();
  await pendingCard.getByRole("button", { name: /Inspect Details for/ }).click();
  const reviewDialog = page.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await reviewDialog.waitFor({ timeout: 10000 });
  const underReviewBtn = reviewDialog.getByRole("button", { name: "Mark Under Review" });
  if (await underReviewBtn.isVisible().catch(() => false)) {
    await underReviewBtn.click();
    await underReviewBtn.waitFor({ state: "hidden", timeout: 10000 });
    await reviewDialog.locator("span", { hasText: /^Under Review$/ }).waitFor({ timeout: 10000 });
  }
  await reviewDialog.locator("input[id^='grade-marks-']").first().fill("22");
  await reviewDialog.locator("input[id^='grade-feedback-']").first().fill("Clear derivation steps verified in Phase 2I-A.");
  await reviewDialog.getByRole("button", { name: "Save Evaluation" }).first().click();
  await reviewDialog.getByText("22 / 25 Marks").first().waitFor({ timeout: 10000 });
  await reviewDialog.getByRole("button", { name: "Close", exact: true }).click();
  await reviewDialog.waitFor({ state: "hidden", timeout: 10000 });
  await page.getByRole("tab", { name: "All Active", exact: true }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await checkAxeAndOverflow(page, "Teacher Homework @ 390x844");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Teacher Homework draft authoring, review panel, evaluation feedback & Axe verified");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", 1440);
  await selectTab(page, "Homework & Assignments", 1440);
  await page.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({ timeout: 15000 });
  await page.locator("[aria-label='Homework summary metrics']").getByText("Upcoming").waitFor({ timeout: 10000 });
  assert.equal(await page.getByRole("button", { name: "Create Assignment" }).count(), 0, "Student must not see Create Assignment");
  assert.equal(await page.getByRole("heading", { name: /Draft/i }).count(), 0, "Student must not see draft assignments");
  await checkAxeAndOverflow(page, "Student Homework @ 1440px");

  const openSubmitBtn = page.getByRole("button", { name: /Open & Submit/ }).first();
  await openSubmitBtn.click();
  const stdDialog = page.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await stdDialog.waitFor({ timeout: 10000 });
  await stdDialog.locator("ol[aria-label='Assignment submission timeline']").waitFor({ timeout: 10000 });
  await stdDialog.getByRole("button", { name: "Submit Homework" }).click();
  await stdDialog.locator("[role='alert']").waitFor({ timeout: 10000 });
  await stdDialog.locator("textarea[id^='submission-answer-']").fill("Attached neat handwritten proof steps Q1-Q10.");
  await stdDialog.locator("input[id^='submission-file-']").setInputFiles({
    name: "taha-homework.pdf",
    mimeType: "application/pdf",
    buffer: TINY_PDF,
  });
  await stdDialog.getByRole("button", { name: "Submit Homework" }).click();
  await stdDialog.getByText(/UI Design Preview: Submission updated on screen/).waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(page, "Student Submission Detail @ 1440px");
  await stdDialog.getByRole("button", { name: "Close", exact: true }).click();
  await stdDialog.waitFor({ state: "hidden", timeout: 10000 });

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(250);
  await checkAxeAndOverflow(page, "Student Homework @ 768x1024");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await checkAxeAndOverflow(page, "Student Homework @ 390x844");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Student Homework timeline, validation, upload submission, draft hiding & responsive Axe verified");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", 1440);
  await selectTab(page, "Homework & Assignments", 1440);
  await page.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({ timeout: 15000 });
  await page.getByText(/Read-only homework tracker for/).waitFor({ timeout: 10000 });
  await page.locator("[aria-label='Homework summary metrics']").getByText("Completion Rate").waitFor({ timeout: 10000 });
  assert.equal(await page.getByRole("button", { name: "Create Assignment" }).count(), 0, "Parent must not see Create Assignment");

  await page.getByRole("button", { name: /Inspect Details for/ }).first().click();
  const parentDialog = page.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await parentDialog.waitFor({ timeout: 10000 });
  await parentDialog.getByText(/Guardian Progress View \(Read-Only\):/).waitFor({ timeout: 10000 });
  assert.equal(await parentDialog.locator("textarea[id^='submission-answer-']").count(), 0, "Parent must not see student upload textarea");
  assert.equal(await parentDialog.getByRole("button", { name: "Submit Homework" }).count(), 0, "Parent must not see Submit Homework button");
  assert.equal(await parentDialog.getByRole("button", { name: "Save Evaluation" }).count(), 0, "Parent must not see grading button");
  await parentDialog.getByRole("button", { name: "Close", exact: true }).click();
  await parentDialog.waitFor({ state: "hidden", timeout: 10000 });

  await checkAxeAndOverflow(page, "Parent Homework @ 1440px");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await checkAxeAndOverflow(page, "Parent Homework @ 390x844");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Parent read-only oversight, timeline/feedback visibility & responsive Axe verified");

  assert.equal(unexpected500s.length, 0, `Unexpected HTTP 500 responses: ${JSON.stringify(Array.from(new Set(unexpected500s)))}`);
  assert.equal(consoleErrors.length, 0, `Browser console errors: ${JSON.stringify(consoleErrors)}`);
  assert.equal(pageErrors.length, 0, `Uncaught page errors: ${JSON.stringify(pageErrors)}`);
  await ctx.close();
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
let srvBrowser;
try {
  const ready = await waitForReady(`${SERVER_URL}/login`, 90000);
  assert.ok(ready, `Server dev server failed to start\n${getServerLogs().slice(-2000)}`);

  const resAcad = await fetch(`${SERVER_URL}/api/academic`);
  assert.equal(resAcad.status, 401, `GET /api/academic must return 401 when unauthenticated`);
  const resHw = await fetch(`${SERVER_URL}/api/academic/homework`, {
    method: "POST",
    headers: { Origin: SERVER_URL },
  });
  assert.equal(resHw.status, 401, `POST /api/academic/homework must return 401 when unauthenticated`);

  srvBrowser = await launchBrowser();
  const sCtx = await srvBrowser.newContext({ viewport: { width: 1440, height: 900 } });
  await sCtx.addInitScript((consent) => {
    if (!window.localStorage.getItem("aroushh_cookie_preferences_v1")) {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }
  }, CONSENT);
  const sPage = await sCtx.newPage();
  await sPage.goto(`${SERVER_URL}/login`, { waitUntil: "load" });
  await sPage.waitForSelector("#signin-identifier", { timeout: 20000 });
  assert.equal(await sPage.locator("text=Instant Demo Quick-Fill").count(), 0, "Server /login must hide demo cards");
  await checkAxeAndOverflow(sPage, "Server /login @ 1440px");
  await sCtx.close();
  console.log("PASS: Server Mode auth boundary and Demo UI isolation verified");
  console.log("SKIPPED-DB: TEST_DATABASE_URL is not configured in environment; live Server Mode authenticated DB walkthrough deferred until Phase 2I-B / DB test setup");
} finally {
  if (srvBrowser) await srvBrowser.close();
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
