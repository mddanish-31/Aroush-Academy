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
  await page.waitForSelector(viewportWidth < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
}

const envLocal = loadEnvLocal();
const DEMO_PORT = Number(process.env.PHASE2C_PORT || "3096");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2c-demo";
const SERVER_PORT = Number(process.env.PHASE2C_SERVER_PORT || "3095");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2c-server";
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

  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
    const navText = await page.locator("aside nav").innerText();
    assert.equal(navText.toLowerCase().includes("fee ledger"), false, "Teacher must not see fee ledger nav");
    await ctx.close();
    console.log("PASS: Demo teacher excludes fee ledger access");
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
    await selectTab(page, "Fee Receipts & History", viewport.width);
    await page.waitForSelector("h2:has-text('My Enrolled Subject Fees & Receipts')", { timeout: 20000 });
    await page.waitForSelector("text=Demo Bank Transfer & Screenshot Proof Upload", { timeout: 15000 });
    await checkAxe(page, `Student Fees @ ${viewport.width}px`);

    if (viewport.width === 1440) {
      await page.locator("button:has-text('View / Print Receipt')").first().click();
      await page.waitForSelector("text=Demo copy, not a legal record", { timeout: 15000 });
      await page.keyboard.press("Escape");
    }
    assert.equal(errors.length, 0, `Student @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo student Fees & Receipts @ ${viewport.width}x${viewport.height}`);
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
    await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", 1440);
    await selectTab(page, "Fee Receipts & Ledger", 1440);
    await page.waitForSelector("h2:has-text('Ward Fee Account & Receipts')", { timeout: 20000 });
    await page.fill("input[placeholder='UTR / reference number']", "UTR2CBROWSER");
    await page.click("button:has-text('Submit for review')");
    await page.waitForSelector("text=UTR2CBROWSER", { timeout: 15000 });
    await checkAxe(page, "Parent Fees @ 1440px");
    assert.equal(errors.length, 0, `Parent errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log("PASS: Demo parent Fees & UPI submit @ 1440x900");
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
    await page.waitForSelector("h2:has-text('Academy Financial Control & Subject-Wise Fee Management')", { timeout: 20000 });
    await page.waitForSelector("text=Obligations and dues", { timeout: 15000 });
    await checkAxe(page, `Admin Fees Ledgers @ ${viewport.width}px`);

    if (viewport.width === 1440) {
      await page.locator("section[aria-label='Fees and Receipts'] form select").first().selectOption({ index: 1 });
      await page.fill("input[placeholder='e.g. November 2026']", "Phase 2C Browser Cycle");
      await page.fill("input[placeholder='e.g. 1400.00']", "1250.50");
      await page.click("button:has-text('Create obligation')");
      await page.waitForSelector("text=Phase 2C Browser Cycle", { timeout: 15000 });
      await page.waitForSelector("text=₹1250.50", { timeout: 15000 });

      await page.locator("tr", { hasText: "Phase 2C Browser Cycle" }).locator("button:has-text('Collect / Adjust')").click();
      await page.waitForSelector("h3:has-text('Record cash collection')", { timeout: 15000 });
      await checkAxe(page, "Admin Fees Cash & Adjustments @ 1440px");
      await page.click("button:has-text('Issue cash receipt')");
      await page.waitForSelector("text=Cash payment recorded (₹1250.50)", { timeout: 15000 });

      await page.click("button[role='tab']:has-text('UPI Review Queue')");
      await page.waitForSelector("h3:has-text('Pending UPI review')", { timeout: 15000 });
      await checkAxe(page, "Admin Fees UPI Review @ 1440px");

      await page.click("button[role='tab']:has-text('Official Receipts')");
      await page.waitForSelector("h3:has-text('Official Fee Receipts')", { timeout: 15000 });
      await checkAxe(page, "Admin Fees Receipts @ 1440px");
      await page.locator("button:has-text('View / Print Receipt')").first().click();
      await page.waitForSelector("text=Demo copy, not a legal record", { timeout: 15000 });
      await page.keyboard.press("Escape");

      await page.click("button[role='tab']:has-text('Receiving Details')");
      await page.waitForSelector("h3:has-text('Central receiving details')", { timeout: 15000 });
      await checkAxe(page, "Admin Fees Payee @ 1440px");
      await page.waitForSelector("h3:has-text('Demo-Only Fee Extensions')", { timeout: 15000 });
    }
    assert.equal(errors.length, 0, `Admin @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo academy-admin Fees & Receipts @ ${viewport.width}x${viewport.height}`);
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

  const getRes = await fetch(`${SERVER_URL}/api/fees`);
  assert.equal(getRes.status, 401, `Unauthenticated GET /api/fees must return 401, got ${getRes.status}`);

  const postRes = await fetch(`${SERVER_URL}/api/fees`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({ action: "cash" }),
  });
  assert.equal(postRes.status, 401, `Unauthenticated POST /api/fees must return 401, got ${postRes.status}`);

  const patchRes = await fetch(`${SERVER_URL}/api/fees`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({}),
  });
  assert.equal(patchRes.status, 401, `Unauthenticated PATCH /api/fees must return 401, got ${patchRes.status}`);

  const payeeRes = await fetch(`${SERVER_URL}/api/fees/payee`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({}),
  });
  assert.equal(payeeRes.status, 401, `Unauthenticated PUT /api/fees/payee must return 401, got ${payeeRes.status}`);

  const qrRes = await fetch(
    `${SERVER_URL}/api/fees/qr?obligationId=11111111-1111-4111-8111-111111111111&amountPaise=1000`
  );
  assert.equal(qrRes.status, 401, `Unauthenticated GET /api/fees/qr must return 401, got ${qrRes.status}`);

  console.log("PASS: Server Mode /api/fees, /api/fees/payee, and /api/fees/qr deny unauthenticated access with 401");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL fee round-trip skipped to protect main DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
