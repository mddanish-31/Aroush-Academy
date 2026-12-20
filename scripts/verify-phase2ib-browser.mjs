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

async function reloadToHomework(page, expectedHeader, viewportWidth = 1440) {
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", {
    timeout: 30000,
  });
  await page.waitForFunction(
    (label) => {
      const h1 = document.querySelector("h1")?.textContent || "";
      const body = document.querySelector(".dashboard-content-inner")?.textContent || "";
      return (
        Boolean(document.querySelector("button[aria-label='Sign out of demo session']")) &&
        body.includes(`Portals / ${label}`) &&
        !h1.includes("Guest Preview")
      );
    },
    expectedHeader,
    { timeout: 20000 }
  );
  await selectTab(page, "Homework & Assignments", viewportWidth);
  await page.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({
    timeout: 15000,
  });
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
  assert.equal(
    serious.length,
    0,
    `${label}: serious/critical a11y issues: ${JSON.stringify(serious.map((v) => v.id))}`
  );
  const contrastIncomplete = results.incomplete.filter((i) => i.id === "color-contrast");
  const realIssues = [];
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
      const isBackdropOnly =
        insideOpaqueModal &&
        (n.any ?? []).length > 0 &&
        (n.any ?? []).every((c) => c.data?.messageKey === "elmPartiallyObscuring");
      if (!isBackdropOnly) realIssues.push(`${selector} :: ${n.failureSummary ?? ""}`);
    }
  }
  assert.equal(realIssues.length, 0, `${label}: color-contrast incomplete: ${realIssues.join(" | ")}`);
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
const DEMO_PORT = Number(process.env.PHASE2IB_PORT || "3096");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2ib-demo";
const SERVER_PORT = Number(process.env.PHASE2IB_SERVER_PORT || "3097");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2ib-server";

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

  const tabAdmin = await ctx.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const unexpected500s = [];
  const devChunk404s = [];
  const attachErrorWatchers = (p) => {
    p.on("console", (msg) => {
      if (msg.type() === "error") {
        const locUrl = msg.location()?.url || "";
        if (locUrl.includes("/_next/image?url=https")) return;
        if (locUrl.includes("/_next/static/chunks/")) {
          devChunk404s.push(`${msg.text()} (${locUrl}) on ${p.url()}`);
          return;
        }
        consoleErrors.push(`${msg.text()} (${locUrl})`);
      }
    });
    p.on("pageerror", (err) => pageErrors.push(err.message));
    p.on("response", (res) => {
      if (res.status() >= 500 && !res.url().includes("/_next/image?url=https")) {
        unexpected500s.push(`${res.status()} ${res.url()}`);
      }
    });
  };
  attachErrorWatchers(tabAdmin);

  await loginDemo(tabAdmin, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(tabAdmin, "Homework & Assignments", 1440);
  await tabAdmin.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({ timeout: 15000 });
  await tabAdmin.getByText(/Demo Mode Persistence Active:/).waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(tabAdmin, "Admin Homework Table @ 1440px");

  await tabAdmin.getByRole("button", { name: "Create Assignment" }).click();
  const createModal = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
  await createModal.waitFor({ timeout: 10000 });
  const futureDueDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + 2 * 86400000));
  await createModal.locator("#hw-modal-title").fill("Phase 2I-B Algebra Persisted");
  await createModal.locator("#hw-modal-instructions").fill("Solve Q1 to Q8 showing steps.");
  await createModal.locator("#hw-modal-due-date").fill(futureDueDate);
  await createModal.locator("#hw-modal-due-time").fill("19:30");
  await createModal.locator("#hw-modal-max-marks").fill("40");
  await createModal.locator("input[type='file']").setInputFiles({
    name: "algebra-sheet.pdf",
    mimeType: "application/pdf",
    buffer: TINY_PDF,
  });
  await createModal.getByRole("button", { name: "Publish Assignment" }).click();
  await createModal.waitFor({ state: "hidden", timeout: 15000 });
  await tabAdmin.getByText("Phase 2I-B Algebra Persisted").first().waitFor({ timeout: 15000 });

  await reloadToHomework(tabAdmin, "Academy Admin", 1440);
  await tabAdmin.getByText("Phase 2I-B Algebra Persisted").first().waitFor({ timeout: 15000 });

  await tabAdmin.getByRole("button", { name: "Edit Phase 2I-B Algebra Persisted" }).click();
  const editModal = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
  await editModal.locator("#hw-modal-title").fill("Phase 2I-B Algebra Persisted v2");
  await editModal.getByRole("button", { name: "Save Assignment" }).click();
  await editModal.waitFor({ state: "hidden", timeout: 15000 });

  await tabAdmin.getByText("Phase 2I-B Algebra Persisted v2").first().waitFor({ timeout: 15000 });
  await tabAdmin.getByRole("button", { name: "Inspect Phase 2I-B Algebra Persisted v2" }).click();
  const admDetail = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  assert.equal(
    await admDetail.getByText("Class XII Higher Mathematics - Integration Techniques & Standard Forms").count(),
    0,
    "Cross-class Class XII Mathematics material must NOT appear inside Class X Mathematics homework"
  );
  await admDetail.getByText("Class X Mathematics - Coordinate Geometry Master Formula Guide").waitFor({ timeout: 10000 });
  await admDetail.getByRole("button", { name: "Archive" }).click();
  await admDetail.getByRole("button", { name: "Close", exact: true }).click();
  await admDetail.waitFor({ state: "hidden", timeout: 10000 });
  await tabAdmin.getByRole("button", { name: "Include Archived" }).click();
  await tabAdmin.getByRole("button", { name: "Inspect Phase 2I-B Algebra Persisted v2" }).click();
  const restoreDetail = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await restoreDetail.getByRole("button", { name: "Restore" }).click();
  await restoreDetail.getByRole("button", { name: "Close", exact: true }).click();
  await restoreDetail.waitFor({ state: "hidden", timeout: 10000 });
  await tabAdmin.getByRole("button", { name: "Hiding Unarchived Only: ON" }).click();

  await reloadToHomework(tabAdmin, "Academy Admin", 1440);
  await tabAdmin.getByText("Phase 2I-B Algebra Persisted v2").first().waitFor({ timeout: 15000 });
  console.log("PASS: Admin Demo create, reload persistence, edit, archive/restore verified");

  const tabStudent = await ctx.newPage();
  attachErrorWatchers(tabStudent);
  await loginDemo(tabStudent, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", 1440);
  await selectTab(tabStudent, "Homework & Assignments", 1440);
  await tabStudent.getByText("Phase 2I-B Algebra Persisted v2").first().waitFor({ timeout: 15000 });

  await tabAdmin.getByRole("button", { name: "Create Assignment" }).click();
  const liveModal = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
  await liveModal.locator("#hw-modal-title").fill("Phase 2I-B Cross Tab Live");
  await liveModal.locator("#hw-modal-instructions").fill("Cross-tab BroadcastChannel verification assignment.");
  await liveModal.getByRole("button", { name: "Publish Assignment" }).click();
  await liveModal.waitFor({ state: "hidden", timeout: 15000 });

  await tabStudent.getByRole("heading", { name: "Phase 2I-B Cross Tab Live", exact: true }).waitFor({ timeout: 15000 });
  console.log("PASS: Live cross-tab BroadcastChannel sync verified (Admin Tab -> Student Tab without reload)");

  const targetCard = tabStudent.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" });
  await targetCard.getByRole("button", { name: /Open & Submit/ }).click();
  const stdDialog = tabStudent.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await stdDialog.getByRole("button", { name: "Submit Homework" }).click();
  await stdDialog.locator("[role='alert']").waitFor({ timeout: 10000 });
  await stdDialog.locator("textarea[id^='submission-answer-']").fill("First proof solution steps.");
  await stdDialog.locator("input[id^='submission-file-']").setInputFiles({
    name: "taha-sol.pdf",
    mimeType: "application/pdf",
    buffer: TINY_PDF,
  });
  await stdDialog.getByRole("button", { name: "Submit Homework" }).click();
  await stdDialog.getByText(/Homework submission saved to Demo storage across reloads and tabs\./).waitFor({ timeout: 15000 });
  await stdDialog.getByRole("button", { name: "Close", exact: true }).click();

  await reloadToHomework(tabStudent, "Student", 1440);
  assert.equal(await tabStudent.getByRole("button", { name: /^Delete / }).count(), 0, "Student must never see card Delete buttons");
  await tabStudent.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" }).getByRole("button", { name: /Inspect Details for/ }).click();
  const stdReloaded = tabStudent.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await stdReloaded.getByText("Previously uploaded: taha-sol.pdf").waitFor({ timeout: 15000 });
  assert.equal(await stdReloaded.getByRole("button", { name: "Delete Assignment" }).count(), 0, "Student must never see Delete Assignment button");
  const [stdSubDl] = await Promise.all([
    tabStudent.waitForEvent("download", { timeout: 15000 }),
    stdReloaded.getByRole("button", { name: "Download taha-sol.pdf" }).click(),
  ]);
  assert.equal(stdSubDl.suggestedFilename(), "taha-sol.pdf");
  await checkAxeAndOverflow(tabStudent, "Student Submission Detail @ 1440px");
  await stdReloaded.getByRole("button", { name: "Close", exact: true }).click();

  await tabStudent.setViewportSize({ width: 768, height: 1024 });
  await tabStudent.waitForTimeout(200);
  await checkAxeAndOverflow(tabStudent, "Student Homework @ 768x1024");
  await tabStudent.setViewportSize({ width: 390, height: 844 });
  await tabStudent.waitForTimeout(200);
  await checkAxeAndOverflow(tabStudent, "Student Homework @ 390x844");
  await tabStudent.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Student text+file submission reload persistence & responsive Axe verified");

  await logoutDemo(tabAdmin, DEMO_URL);
  await loginDemo(tabAdmin, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
  await selectTab(tabAdmin, "Homework & Assignments", 1440);
  await tabAdmin.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" }).getByRole("button", { name: /Inspect Details for/ }).click();
  const tchDialog = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  const urBtn = tchDialog.getByRole("button", { name: "Mark Under Review" });
  await urBtn.click();
  await urBtn.waitFor({ state: "hidden", timeout: 10000 });
  await tchDialog.locator("span", { hasText: /^Under Review$/ }).waitFor({ timeout: 10000 });
  await tchDialog.getByRole("button", { name: "Close", exact: true }).click();

  await reloadToHomework(tabAdmin, "Teacher", 1440);
  await tabAdmin.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" }).getByRole("button", { name: /Inspect Details for/ }).click();
  const tchReloaded = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await tchReloaded.locator("span", { hasText: /^Under Review$/ }).waitFor({ timeout: 10000 });
  await tchReloaded.locator("input[id^='grade-marks-']").first().fill("36");
  await tchReloaded.locator("input[id^='grade-feedback-']").first().fill("Verified steps cleanly across portals.");
  await tchReloaded.getByRole("button", { name: "Save Evaluation" }).first().click();
  await tchReloaded.getByText("36 / 40 Marks").first().waitFor({ timeout: 10000 });
  await tchReloaded.getByRole("button", { name: "Close", exact: true }).click();

  await tabAdmin.setViewportSize({ width: 390, height: 844 });
  await tabAdmin.waitForTimeout(200);
  await checkAxeAndOverflow(tabAdmin, "Teacher Homework @ 390x844");
  await tabAdmin.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Teacher Under Review persistence, marks (36/40), feedback & mobile Axe verified");

  await loginDemo(tabStudent, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", 1440);
  await selectTab(tabStudent, "Homework & Assignments", 1440);
  await tabStudent.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" }).getByText("Verified steps cleanly across portals.").waitFor({ timeout: 15000 });
  await tabStudent.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" }).getByRole("button", { name: /Inspect Details for/ }).click();
  const stdResubDialog = tabStudent.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await stdResubDialog.locator("textarea[id^='submission-answer-']").fill("Revised proof correcting sign.");
  await stdResubDialog.getByRole("button", { name: "Resubmit Homework" }).click();
  await stdResubDialog.locator("ol[aria-label='Assignment submission timeline']").getByText("Resubmitted by Student").waitFor({ timeout: 15000 });
  await stdResubDialog.getByRole("button", { name: "Close", exact: true }).click();
  await tabStudent.close();
  console.log("PASS: Student sees faculty review, resubmits, and history updates cleanly");

  await logoutDemo(tabAdmin, DEMO_URL);
  await loginDemo(tabAdmin, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", 1440);
  await selectTab(tabAdmin, "Homework & Assignments", 1440);
  assert.equal(await tabAdmin.getByRole("button", { name: /^Delete / }).count(), 0, "Parent must never see card Delete buttons");
  await tabAdmin.locator("article", { hasText: "Phase 2I-B Algebra Persisted v2" }).getByRole("button", { name: /Inspect Details for/ }).click();
  const parentDialog = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await parentDialog.getByText(/Guardian Progress View \(Read-Only\):/).waitFor({ timeout: 10000 });
  await parentDialog.locator("ol[aria-label='Assignment submission timeline']").getByText("Resubmitted by Student").waitFor({ timeout: 10000 });
  assert.equal(await parentDialog.locator("textarea[id^='submission-answer-']").count(), 0);
  assert.equal(await parentDialog.getByRole("button", { name: "Submit Homework" }).count(), 0);
  assert.equal(await parentDialog.getByRole("button", { name: "Save Evaluation" }).count(), 0);
  assert.equal(await parentDialog.getByRole("button", { name: "Delete Assignment" }).count(), 0, "Parent must never see Delete Assignment button");
  const [parentSubDl] = await Promise.all([
    tabAdmin.waitForEvent("download", { timeout: 15000 }),
    parentDialog.getByRole("button", { name: "Download taha-sol.pdf" }).click(),
  ]);
  assert.equal(parentSubDl.suggestedFilename(), "taha-sol.pdf");
  await parentDialog.getByRole("button", { name: "Close", exact: true }).click();
  await checkAxeAndOverflow(tabAdmin, "Parent Homework @ 1440px");
  await tabAdmin.setViewportSize({ width: 390, height: 844 });
  await tabAdmin.waitForTimeout(200);
  await checkAxeAndOverflow(tabAdmin, "Parent Homework @ 390x844");
  await tabAdmin.setViewportSize({ width: 1440, height: 900 });

  await selectTab(tabAdmin, "Study Materials", 1440);
  await tabAdmin.getByText("Class X Mathematics - Coordinate Geometry Master Formula Guide").waitFor({ timeout: 15000 });
  assert.equal(await tabAdmin.getByRole("tab", { name: /Homework/i }).count(), 0, "Duplicate Homework & Submissions tab must be absent in Study Materials");
  console.log("PASS: Parent read-only oversight, ward submission download, resubmission history, responsive Axe & Study Materials preservation verified");

  await logoutDemo(tabAdmin, DEMO_URL);
  await loginDemo(tabAdmin, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(tabAdmin, "Homework & Assignments", 1440);
  await tabAdmin.getByRole("heading", { name: "Homework & Assignments", level: 2, exact: true }).waitFor({ timeout: 15000 });

  await tabAdmin.getByRole("button", { name: "Delete Phase 2I-B Cross Tab Live" }).click();
  const delConfirmModal = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-delete-modal-title']");
  await delConfirmModal.waitFor({ timeout: 10000 });
  await checkAxeAndOverflow(tabAdmin, "Admin Homework Delete Modal @ 1440px");
  await delConfirmModal.getByRole("button", { name: "Cancel" }).click();
  await delConfirmModal.waitFor({ state: "hidden", timeout: 10000 });
  await tabAdmin.getByText("Phase 2I-B Cross Tab Live").first().waitFor({ timeout: 10000 });

  await tabAdmin.getByRole("button", { name: "Inspect Phase 2I-B Cross Tab Live" }).click();
  const delDetailModal = tabAdmin.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
  await delDetailModal.getByRole("button", { name: "Delete Assignment" }).click();
  await delConfirmModal.waitFor({ timeout: 10000 });
  await delConfirmModal.getByRole("button", { name: "Confirm Delete" }).click();
  await delConfirmModal.waitFor({ state: "hidden", timeout: 15000 });
  await delDetailModal.waitFor({ state: "hidden", timeout: 15000 });
  await reloadToHomework(tabAdmin, "Academy Admin", 1440);
  assert.equal(await tabAdmin.getByText("Phase 2I-B Cross Tab Live").count(), 0, "Deleted assignment must remain absent after reload");
  console.log("PASS: Canonical Delete confirmation modal (Cancel + Confirm + persistence + Axe) verified");

  if (devChunk404s.length > 0) {
    console.log(`DEV-CHUNK-404-COUNT: ${devChunk404s.length} (${Array.from(new Set(devChunk404s)).join(" | ")})`);
    const devChunksDir = path.resolve(process.cwd(), DEMO_DIST, "dev", "static", "chunks");
    const devMatches = fs.existsSync(devChunksDir)
      ? fs.readdirSync(devChunksDir).filter((f) => f.includes("dashboard"))
      : [];
    console.log("DEV-DASHBOARD-CHUNKS:", JSON.stringify(devMatches));
  }
  assert.equal(unexpected500s.length, 0, `Unexpected HTTP 500s: ${JSON.stringify(Array.from(new Set(unexpected500s)))}`);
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

  const fakeId = "00000000-0000-4000-8000-000000000777";
  for (const [label, url, init] of [
    ["GET /api/academic", `${SERVER_URL}/api/academic`, {}],
    ["POST /api/academic/materials", `${SERVER_URL}/api/academic/materials`, { method: "POST", headers: { Origin: SERVER_URL } }],
    ["POST /api/academic/homework", `${SERVER_URL}/api/academic/homework`, { method: "POST", headers: { Origin: SERVER_URL } }],
    ["PATCH /api/academic/homework", `${SERVER_URL}/api/academic/homework`, { method: "PATCH", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["GET /api/academic/materials/[id]/download", `${SERVER_URL}/api/academic/materials/${fakeId}/download?scope=submission&token=invalid`, {}],
  ]) {
    const res = await fetch(url, init);
    assert.equal(res.status, 401, `${label} must return 401 unauthenticated, got ${res.status}`);
  }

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
  assert.equal(await sPage.locator("text=Instant Demo Quick-Fill").count(), 0);
  await checkAxeAndOverflow(sPage, "Server /login @ 1440px");
  await sCtx.close();
  console.log("PASS: Server Mode auth boundaries (401) and Demo UI isolation verified");
  console.log("SKIPPED-DB: TEST_DATABASE_URL is not configured; live Server Mode authenticated DB walkthrough deferred");
} finally {
  if (srvBrowser) await srvBrowser.close();
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
