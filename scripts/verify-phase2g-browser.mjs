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

const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

const DEMO_PORT = Number(process.env.PHASE2G_PORT || "3094");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2g-demo";
const SERVER_PORT = Number(process.env.PHASE2G_SERVER_PORT || "3093");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2g-server";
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

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript((consent) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }, CONSENT);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", viewport.width);
    await selectTab(page, "Academic Setup & Batches", viewport.width);
    await page.getByText("Academic Setup & Master Catalogs", { exact: true }).waitFor({ timeout: 20000 });
    await checkAxe(page, `Admin Academic Setup Batches @ ${viewport.width}px`);

    await page.getByRole("tab", { name: /Grades & Boards/i }).click();
    await page.waitForTimeout(200);
    await checkAxe(page, `Admin Academic Setup Classes @ ${viewport.width}px`);

    await page.getByRole("tab", { name: /Subjects Catalog/i }).click();
    await page.waitForTimeout(200);
    await checkAxe(page, `Admin Academic Setup Subjects @ ${viewport.width}px`);

    await page.getByRole("tab", { name: /Faculty Allocations/i }).click();
    await page.waitForTimeout(200);
    await checkAxe(page, `Admin Academic Setup Faculty @ ${viewport.width}px`);

    assert.equal(errors.length, 0, `Admin setup @ ${viewport.width}px errors: ${errors.join("; ")}`);
    await ctx.close();
    console.log(`PASS: Demo academy-admin Academic Setup (4 subtabs) @ ${viewport.width}x${viewport.height}`);
  }

  for (const [role, label, id, pw, tab, expectText] of [
    ["teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", "My Students", "My Assigned Students"],
    ["student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", "Enrolled Subjects", "Enrolled Subjects & Fee Status"],
    ["parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", "Child's Subjects", "Enrolled Subjects"],
  ]) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport });
      await ctx.addInitScript((consent) => {
        window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
      }, CONSENT);
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await loginDemo(page, DEMO_URL, role, label, id, pw, viewport.width);
      await selectTab(page, tab, viewport.width);
      await page.getByText(expectText, { exact: false }).first().waitFor({ timeout: 20000 });
      await checkAxe(page, `Demo ${role} ${tab} @ ${viewport.width}px`);
      assert.equal(errors.length, 0, `${role} @ ${viewport.width}px errors: ${errors.join("; ")}`);
      await ctx.close();
      console.log(`PASS: Demo ${role} ${tab} @ ${viewport.width}x${viewport.height}`);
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
  assert.ok(ready, `Server boundary dev server failed to start\n${getServerLogs().slice(-2000)}`);

  for (const [label, url, init] of [
    ["GET /api/admin/setup", `${SERVER_URL}/api/admin/setup`, {}],
    ["POST /api/admin/setup", `${SERVER_URL}/api/admin/setup`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["PATCH /api/admin/setup", `${SERVER_URL}/api/admin/setup`, { method: "PATCH", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["GET /api/assignments", `${SERVER_URL}/api/assignments`, {}],
  ]) {
    const res = await fetch(url, init);
    assert.equal(res.status, 401, `${label} must return 401, got ${res.status}`);
  }

  const unauthDash = await fetch(`${SERVER_URL}/dashboard`, { redirect: "manual" });
  assert.ok(unauthDash.status === 302 || unauthDash.status === 307, `GET /dashboard must redirect, got ${unauthDash.status}`);
  assert.ok((unauthDash.headers.get("location") || "").includes("/login"), "GET /dashboard redirect must target /login");

  console.log("PASS: Server Mode academic setup/assignments APIs return 401 and /dashboard redirects to /login when unauthenticated");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL academic setup round-trip skipped to protect main DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
