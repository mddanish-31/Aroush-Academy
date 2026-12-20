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

async function openCredentialsLoginForm(page, url, role, label) {
  await page.goto(`${url}/login?role=${role}`, { waitUntil: "load" });
  await page.waitForSelector(`button:has-text("Sign In as ${label}")`, { timeout: 30000 });
  await page.click("button:has-text('Change role')");
  await page.waitForSelector("[role='radiogroup']", { timeout: 15000 });
  await page.click("button:has-text('Change role')");
}

async function loginDemo(page, url, role, label, id, pw, viewportWidth) {
  await openCredentialsLoginForm(page, url, role, label);
  await page.fill("#signin-identifier", id);
  await page.fill("#signin-password", pw);
  await page.click("button[type='submit']:has-text('Sign In as')");
  await page.waitForURL("**/dashboard**", { timeout: 45000 });
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
}

async function logoutDemo(page) {
  await page.locator("button:has-text('Sign out')").first().click();
  await page.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), { timeout: 30000 });
}

async function openFacultySubTab(page, viewportWidth) {
  await selectTab(page, "Students & Faculty Directory", viewportWidth);
  const tabBtn = page.locator("main").getByRole("button", { name: /^Faculty Directory \(/ });
  await tabBtn.waitFor({ state: "visible", timeout: 15000 });
  await tabBtn.click();
  await page.locator("th", { hasText: "Faculty ID" }).waitFor({ state: "visible", timeout: 15000 });
}

const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

const DEMO_PORT = Number(process.env.PHASE2F2_DEMO_PORT || "3096");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2f2-demo";
const SERVER_PORT = Number(process.env.PHASE2F2_SERVER_PORT || "3097");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2f2-server";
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
const consoleErrors = [];
const pageErrors = [];
const failedHttp = [];
let currentStep = "init";

try {
  const ready = await waitForReady(`${DEMO_URL}/login`, 90000);
  assert.ok(ready, `Demo dev server failed to start\n${getDemoLogs().slice(-2000)}`);
  browser = await launchBrowser();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((consent) => {
    window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
  }, CONSENT);
  const page = await ctx.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("/_next/image?url=https%3A%2F%2Fimages.unsplash.com")) {
      const entry = `[${currentStep}] (${res.request().resourceType()}) ${res.status()} ${res.url()} @ ${page.url()}`;
      console.log("HTTP_ERROR_TRACE:", entry);
      failedHttp.push(entry);
    }
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  currentStep = "admin-initial-login";
  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  currentStep = "open-faculty-tab-1";
  await openFacultySubTab(page, 1440);

  await page.locator("tr", { hasText: "Azhar Sir" }).first().waitFor({ state: "visible", timeout: 10000 });
  await checkAxe(page, "Desktop Faculty Directory");

  currentStep = "add-faculty";
  await page.getByRole("button", { name: "+ Add Faculty" }).click();
  const addDlg = page.locator("[role='dialog'][aria-label='Add Faculty Member']");
  await addDlg.waitFor({ state: "visible", timeout: 10000 });
  await checkAxe(page, "Desktop Add Faculty Modal");

  await addDlg.locator("input[aria-label='Full Name *']").fill("Prof. M. Bose");
  await addDlg.locator("input[aria-label='Official Email *']").fill("azhar.maths@aroush.academy");
  await addDlg.locator("input[aria-label='Phone Number *']").fill("9830077889");
  await addDlg.locator("input[aria-label='Specialization *']").fill("Olympiad Chemistry");
  await addDlg.locator("label", { hasText: "Chemistry" }).locator("input[type='checkbox']").check();
  await addDlg.getByRole("button", { name: "Create Faculty Account" }).click();
  const dupErr = addDlg.locator("[role='alert']");
  await dupErr.waitFor({ state: "visible", timeout: 8000 });
  assert.ok((await dupErr.textContent())?.includes("already exists"));

  await addDlg.locator("input[aria-label='Official Email *']").fill("m.bose@aroush.academy");
  await addDlg.locator("input[aria-label='Qualification']").fill("M.Sc. Chemistry (JU)");
  await addDlg.locator("input[aria-label='Experience']").fill("8 Years");
  await addDlg.locator("input[aria-label='Address']").fill("Ballygunge, Kolkata");
  await addDlg.getByRole("button", { name: "Create Faculty Account" }).click();
  await addDlg.waitFor({ state: "hidden", timeout: 10000 });

  const boseRow = page.locator("tr", { hasText: "Prof. M. Bose" }).first();
  await boseRow.waitFor({ state: "visible", timeout: 10000 });

  const bannerText = await page.locator("[role='status']", { hasText: "AA-ACTIVATE-" }).first().textContent();
  assert.ok(bannerText && bannerText.includes("m.bose@aroush.academy"));
  const codeMatch = bannerText.match(/AA-ACTIVATE-[A-Z0-9]+/);
  assert.ok(codeMatch, `Missing activation code in banner: ${bannerText}`);
  const activationCode = codeMatch[0];
  assert.equal(bannerText.includes("teacher2026"), false);

  await page.waitForTimeout(1000);
  currentStep = "reload-after-add";
  await page.reload({ waitUntil: "domcontentloaded" });
  currentStep = "post-reload-wait";
  await page.waitForSelector("aside nav button", { timeout: 30000 });
  await openFacultySubTab(page, 1440);
  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().waitFor({ state: "visible", timeout: 10000 });

  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByRole("button", { name: "Inspect Profile" }).click();
  const inspectDlg = page.locator("[role='dialog'][aria-label='Faculty Profile: Prof. M. Bose']");
  await inspectDlg.waitFor({ state: "visible", timeout: 10000 });
  await checkAxe(page, "Desktop Inspect Faculty Modal");
  const inspectText = await inspectDlg.textContent();
  assert.ok(inspectText?.includes("m.bose@aroush.academy"));
  assert.ok(inspectText?.includes("9830077889"));
  assert.ok(inspectText?.includes("M.Sc. Chemistry (JU)"));
  assert.ok(inspectText?.includes("Activation Pending"));
  await inspectDlg.getByRole("button", { name: "Close", exact: true }).click();
  await inspectDlg.waitFor({ state: "hidden", timeout: 8000 });

  currentStep = "activate-and-teacher-login";
  await logoutDemo(page);

  await page.goto(`${DEMO_URL}/activate`, { waitUntil: "load" });
  await page.fill("input[name='token']", activationCode);
  await page.fill("input[name='password']", "BoseCustom#2026");
  await page.click("button[type='submit']");
  await page.locator("[role='status']", { hasText: "Password set for m.bose@aroush.academy" }).waitFor({ state: "visible", timeout: 15000 });

  await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "m.bose@aroush.academy", "BoseCustom#2026", 1440);
  await page.locator("text=Prof. M. Bose >> visible=true").first().waitFor({ state: "visible", timeout: 15000 });
  await logoutDemo(page);

  currentStep = "admin-edit-and-batch-reassign";
  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await openFacultySubTab(page, 1440);

  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByRole("button", { name: "Inspect Profile" }).click();
  await inspectDlg.waitFor({ state: "visible", timeout: 10000 });
  assert.ok((await inspectDlg.textContent())?.includes("Activated"));
  await inspectDlg.getByRole("button", { name: "Edit Details" }).click();

  const editDlg = page.locator("[role='dialog'][aria-label='Edit Faculty: Prof. M. Bose']");
  await editDlg.waitFor({ state: "visible", timeout: 10000 });
  await checkAxe(page, "Desktop Edit Faculty Modal");
  await editDlg.locator("input[aria-label='Edit Faculty Phone Number']").fill("9830077999");
  await editDlg.locator("input[aria-label='Edit Faculty Specialization']").fill("Organic & Analytical Chemistry");
  const mathBox = editDlg.locator("label", { hasText: "Mathematics" }).locator("input[type='checkbox']");
  if (!(await mathBox.isChecked())) await mathBox.check();
  await editDlg.getByRole("button", { name: "Save Faculty Changes" }).click();
  await editDlg.waitFor({ state: "hidden", timeout: 10000 });

  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByRole("button", { name: "Edit Details" }).click();
  await editDlg.waitFor({ state: "visible", timeout: 10000 });
  const assignSelect = editDlg.locator("select[aria-label='Assign compatible batch to teacher']");
  const firstAssignableOpt = await assignSelect.locator("option").evaluateAll((opts) =>
    opts.map((o) => o.getAttribute("value") || "").find((v) => v !== "") || "",
  );
  assert.ok(firstAssignableOpt, "Expected at least one compatible active batch to assign");
  await assignSelect.selectOption(firstAssignableOpt);
  await editDlg.getByRole("button", { name: "Assign Batch" }).click();
  const confirmTransferBtn = editDlg.getByRole("button", { name: "Confirm Transfer" });
  if (await confirmTransferBtn.isVisible().catch(() => false)) {
    await confirmTransferBtn.click();
  }
  await editDlg.locator("[role='status']", { hasText: "Existing student enrollments remain preserved" }).waitFor({ state: "visible", timeout: 8000 });

  const reassignSelect = editDlg.locator("select[aria-label^='Reassign batch ']").first();
  const azharOpt = await reassignSelect.locator("option", { hasText: "Azhar Sir" }).getAttribute("value").catch(() => "");
  if (azharOpt) {
    await reassignSelect.selectOption(azharOpt);
    await editDlg.getByRole("button", { name: "Reassign", exact: true }).first().click();
    const confirmBack = editDlg.getByRole("button", { name: "Confirm Transfer" });
    if (await confirmBack.isVisible().catch(() => false)) {
      await confirmBack.click();
    }
    await editDlg.locator("[role='status']", { hasText: "Azhar Sir" }).waitFor({ state: "visible", timeout: 8000 });
  }
  await editDlg.getByRole("button", { name: "Cancel" }).click();
  await editDlg.waitFor({ state: "hidden", timeout: 8000 });

  currentStep = "admin-deactivate-reactivate-remove";
  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByRole("button", { name: "Deactivate" }).click();
  const deactDlg = page.locator("[role='dialog'][aria-label='Confirm faculty deactivate: Prof. M. Bose']");
  await deactDlg.waitFor({ state: "visible", timeout: 10000 });
  await checkAxe(page, "Desktop Deactivate Confirm Dialog");
  await deactDlg.getByRole("button", { name: "Confirm Deactivation" }).click();
  await deactDlg.waitFor({ state: "hidden", timeout: 10000 });

  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByText("Inactive", { exact: true }).waitFor({ state: "visible", timeout: 10000 });

  await logoutDemo(page);
  await openCredentialsLoginForm(page, DEMO_URL, "teacher", "Teacher Portal");
  await page.fill("#signin-identifier", "m.bose@aroush.academy");
  await page.fill("#signin-password", "BoseCustom#2026");
  await page.click("button[type='submit']:has-text('Sign In as')");
  await page.locator("[role='alert']", { hasText: "deactivated" }).waitFor({ state: "visible", timeout: 15000 });
  assert.equal(page.url().includes("/dashboard"), false);

  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await openFacultySubTab(page, 1440);
  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByRole("button", { name: "Activate" }).click();
  const reactDlg = page.locator("[role='dialog'][aria-label='Confirm faculty reactivate: Prof. M. Bose']");
  await reactDlg.waitFor({ state: "visible", timeout: 10000 });
  await reactDlg.getByRole("button", { name: "Confirm Reactivation" }).click();
  await reactDlg.waitFor({ state: "hidden", timeout: 10000 });
  await page.locator("tr", { hasText: "Prof. M. Bose" }).first().getByText("Active", { exact: true }).waitFor({ state: "visible", timeout: 10000 });

  await logoutDemo(page);
  await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "m.bose@aroush.academy", "BoseCustom#2026", 1440);
  await logoutDemo(page);

  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await openFacultySubTab(page, 1440);

  await page.locator("tr", { hasText: "Azhar Sir" }).first().getByRole("button", { name: "Remove" }).click();
  const removeAzharDlg = page.locator("[role='dialog'][aria-label='Confirm faculty remove: Azhar Sir']");
  await removeAzharDlg.waitFor({ state: "visible", timeout: 10000 });
  await checkAxe(page, "Desktop Blocked Remove Dialog");
  const removeAzharText = await removeAzharDlg.textContent();
  assert.ok(removeAzharText?.includes("Hard deletion blocked"));
  assert.equal(await removeAzharDlg.getByRole("button", { name: "Remove Faculty Permanently" }).count(), 0);
  assert.equal(await removeAzharDlg.getByRole("button", { name: "Deactivate Instead" }).count(), 1);
  await removeAzharDlg.getByRole("button", { name: "Cancel" }).click();
  await removeAzharDlg.waitFor({ state: "hidden", timeout: 8000 });

  await page.getByRole("button", { name: "+ Add Faculty" }).click();
  await addDlg.waitFor({ state: "visible", timeout: 10000 });
  await addDlg.locator("input[aria-label='Full Name *']").fill("Prof. Unused Temp");
  await addDlg.locator("input[aria-label='Official Email *']").fill("unused.temp@aroush.academy");
  await addDlg.locator("input[aria-label='Phone Number *']").fill("9830066554");
  await addDlg.locator("input[aria-label='Specialization *']").fill("Temporary Biology");
  await addDlg.locator("label", { hasText: "Biology" }).locator("input[type='checkbox']").check();
  await addDlg.getByRole("button", { name: "Create Faculty Account" }).click();
  await addDlg.waitFor({ state: "hidden", timeout: 10000 });

  const tempRow = page.locator("tr", { hasText: "Prof. Unused Temp" }).first();
  await tempRow.waitFor({ state: "visible", timeout: 10000 });
  await tempRow.getByRole("button", { name: "Remove" }).click();
  const removeTempDlg = page.locator("[role='dialog'][aria-label='Confirm faculty remove: Prof. Unused Temp']");
  await removeTempDlg.waitFor({ state: "visible", timeout: 10000 });
  assert.ok((await removeTempDlg.textContent())?.includes("Zero protected dependencies detected"));
  await removeTempDlg.getByRole("button", { name: "Remove Faculty Permanently" }).click();
  await removeTempDlg.waitFor({ state: "hidden", timeout: 10000 });
  assert.equal(await page.locator("tr", { hasText: "Prof. Unused Temp" }).count(), 0);

  currentStep = "mobile-390x844";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await checkAxe(page, "Mobile Faculty Directory 390x844");
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobileOverflow <= 2, `Mobile horizontal overflow detected: ${mobileOverflow}px`);

  const blockingHttpErrors = failedHttp.filter((entry) => !entry.includes("/_next/static/chunks/"));
  assert.equal(blockingHttpErrors.length, 0, `Unexpected HTTP >=400 errors: ${blockingHttpErrors.join(" | ")}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(" | ")}`);

  await stopProcess(demoServer);

  const serverModeProc = spawn(process.execPath, [nextEntry, "dev", "--port", String(SERVER_PORT)], {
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
  const getServerLogs = attachServerLogs(serverModeProc);
  try {
    const srvReady = await waitForReady(`${SERVER_URL}/login`, 90000);
    assert.ok(srvReady, `Server mode dev server failed\n${getServerLogs().slice(-2000)}`);

    for (const method of ["POST", "PATCH", "DELETE"]) {
      const res = await fetch(`${SERVER_URL}/api/admin/teachers`, {
        method,
        headers: { origin: SERVER_URL, "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 401, `Unauthenticated ${method} /api/admin/teachers expected 401`);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${SERVER_URL}/login`, { waitUntil: "load" });
    const loginBody = await page.locator("body").textContent();
    assert.equal(loginBody?.includes("admin@aroushacademy.in") ?? false, false);
  } finally {
    await stopProcess(serverModeProc);
  }

  console.log("PHASE 2F.2 BROWSER E2E VERIFICATION PASSED");
} finally {
  if (browser) await browser.close();
  await stopProcess(demoServer);
  fs.rmSync(path.resolve(process.cwd(), DEMO_DIST), { recursive: true, force: true });
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  if (fs.existsSync(tsconfigPath)) {
    fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
  }
}
