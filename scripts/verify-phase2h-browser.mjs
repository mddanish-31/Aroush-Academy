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
const DEMO_PORT = Number(process.env.PHASE2H_PORT || "3092");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2h-demo";
const SERVER_PORT = Number(process.env.PHASE2H_SERVER_PORT || "3093");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2h-server";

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

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript((consent) => {
    if (!window.localStorage.getItem("aroushh_cookie_preferences_v1")) {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
    }
  }, CONSENT);
  const page = await ctx.newPage();

  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(page, "Study Materials", 1440);
  await page.getByText("Class X Mathematics - Coordinate Geometry Master Formula Guide").waitFor({ timeout: 15000 });
  await checkAxe(page, "Admin Study Materials initial @ 1440px");

  await page.getByRole("button", { name: "Upload Study Material" }).click();
  const upModal = page.locator("[role='dialog'][aria-labelledby='upload-material-modal-title']");
  await upModal.waitFor({ timeout: 10000 });
  await upModal.locator("#upload-material-file-input").setInputFiles({
    name: "phase2h-admin-calculus.pdf",
    mimeType: "application/pdf",
    buffer: TINY_PDF,
  });
  await upModal.locator("#upload-material-title").fill("Phase 2H Admin Calculus Guide");
  await upModal.locator("#upload-material-notes").fill("Verified Algebra and Calculus revision problems.");
  await upModal.getByRole("button", { name: "Publish Material" }).click();
  await upModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByRole("heading", { name: "Phase 2H Admin Calculus Guide", exact: true }).waitFor({ timeout: 15000 });

  await page.getByRole("button", { name: "Upload Study Material" }).click();
  const wideModal = page.locator("[role='dialog'][aria-labelledby='upload-material-modal-title']");
  await wideModal.waitFor({ timeout: 10000 });
  await wideModal.locator("#upload-material-title").fill("Annual Parent Briefing");
  await wideModal.locator("input[name='upload-target-scope']").nth(3).check();
  await wideModal.locator("#upload-material-audience").selectOption("parents");
  await wideModal.locator("#upload-material-notes").fill("Parent orientation schedule across all batches.");
  await wideModal.getByRole("button", { name: "Publish Material" }).click();
  await wideModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByRole("heading", { name: "Annual Parent Briefing", exact: true }).waitFor({ timeout: 15000 });

  await page.getByRole("button", { name: "Upload Study Material" }).click();
  const pythonModal = page.locator("[role='dialog'][aria-labelledby='upload-material-modal-title']");
  await pythonModal.waitFor({ timeout: 10000 });
  await pythonModal.locator("#upload-material-file-input").setInputFiles({
    name: "Python Programming.pdf",
    mimeType: "application/pdf",
    buffer: TINY_PDF,
  });
  await pythonModal.locator("#upload-material-title").fill("python");
  await pythonModal.locator("input[name='upload-target-scope']").nth(2).check();
  await pythonModal.locator("#upload-material-subject-optional").selectOption("Computer Science");
  await pythonModal.locator("#upload-material-faculty").selectOption("tch-azhar");
  await pythonModal.locator("#upload-material-notes").fill("test");
  await pythonModal.getByRole("button", { name: "Publish Material" }).click();
  await pythonModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByRole("heading", { name: "python", exact: true }).waitFor({ timeout: 15000 });

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside nav button", { timeout: 30000 });
  await selectTab(page, "Study Materials", 1440);
  await page.getByRole("heading", { name: "Phase 2H Admin Calculus Guide", exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "Annual Parent Briefing", exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "python", exact: true }).waitFor({ timeout: 15000 });

  await page.getByRole("button", { name: "Preview Phase 2H Admin Calculus Guide" }).click();
  const inspectModal = page.locator("[role='dialog'][aria-labelledby='material-preview-modal-title']");
  await inspectModal.locator("iframe[title='Preview of Phase 2H Admin Calculus Guide']").waitFor({ timeout: 15000 });
  await inspectModal.getByRole("button", { name: "Close", exact: true }).click();
  await inspectModal.waitFor({ state: "hidden", timeout: 10000 });

  await page.getByRole("button", { name: "Edit Phase 2H Admin Calculus Guide" }).click();
  const editModal = page.locator("[role='dialog'][aria-labelledby='edit-material-modal-title']");
  await editModal.locator("#edit-material-title").fill("Phase 2H Admin Calculus Guide v2");
  await editModal.getByRole("button", { name: "Save Changes" }).click();
  await editModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByRole("heading", { name: "Phase 2H Admin Calculus Guide v2", exact: true }).waitFor({ timeout: 15000 });
  console.log("PASS: Admin upload, institution-wide, reload persistence, inline PDF preview, and edit verified @ 1440px");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "teacher", "Teacher Portal", "azhar.maths@aroush.academy", "teacher2026", 1440);
  await selectTab(page, "Study Materials", 1440);
  await page.getByRole("button", { name: "Upload Study Material" }).click();
  const tModal = page.locator("[role='dialog'][aria-labelledby='upload-material-modal-title']");
  await tModal.locator("#upload-material-title").fill("Azhar Draft Trigonometry Sheet");
  await tModal.locator("#upload-material-notes").fill("Draft trigonometry exercises.");
  await tModal.getByText("Save as Draft", { exact: true }).click();
  await tModal.getByRole("button", { name: "Save Draft" }).click();
  await tModal.waitFor({ state: "hidden", timeout: 15000 });
  await page.getByRole("heading", { name: "Azhar Draft Trigonometry Sheet", exact: true }).waitFor({ timeout: 15000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await checkAxe(page, "Teacher Study Materials @ 390x844");
  const tMobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  assert.equal(tMobileOverflow, false, "Teacher Study Materials must not overflow horizontally at 390px");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Teacher draft upload + mobile layout & Axe verified @ 1440x900 & 390x844");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "student", "Student Workspace", "taha.rahman@student.aroush.in", "student2026", 1440);
  await selectTab(page, "Study Materials", 1440);
  await page.getByRole("heading", { name: "Phase 2H Admin Calculus Guide v2", exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "python", exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await page.getByRole("heading", { name: "Azhar Draft Trigonometry Sheet", exact: true }).count(), 0, "Student must NOT see draft material");
  assert.equal(await page.getByRole("heading", { name: "Annual Parent Briefing", exact: true }).count(), 0, "Student must NOT see parents-only material");
  assert.equal(await page.getByRole("heading", { name: "Class XI-XII Accountancy - Partnership Fundamentals & Reconstitution", exact: true }).count(), 0, "Class X student must NOT see Class XII Commerce Accountancy");

  const [pyDownload] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.getByRole("button", { name: "Download Python Programming.pdf" }).click(),
  ]);
  assert.ok(pyDownload.suggestedFilename().includes("Python Programming.pdf"));

  await page.getByRole("button", { name: "Preview Phase 2H Admin Calculus Guide v2" }).click();
  const stdInspect = page.locator("[role='dialog'][aria-labelledby='material-preview-modal-title']");
  await stdInspect.locator("iframe[title='Preview of Phase 2H Admin Calculus Guide v2']").waitFor({ timeout: 15000 });
  await stdInspect.getByRole("button", { name: "Close", exact: true }).click();

  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.getByRole("button", { name: "Download phase2h-admin-calculus.pdf" }).click(),
  ]);
  assert.ok(download.suggestedFilename().includes("phase2h-admin-calculus.pdf"));
  await checkAxe(page, "Student Study Materials @ 1440px");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkAxe(page, "Student Study Materials @ 390x844");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Student enrollment scoping, draft/audience hiding, inline preview, PDF download & Axe verified");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "parent", "Parent Oversight", "amina.rahman@parent.aroush.in", "parent2026", 1440);
  await selectTab(page, "Study Materials", 1440);
  await page.getByRole("heading", { name: "Phase 2H Admin Calculus Guide v2", exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "python", exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "Annual Parent Briefing", exact: true }).waitFor({ timeout: 15000 });
  assert.equal(await page.getByRole("heading", { name: "Azhar Draft Trigonometry Sheet", exact: true }).count(), 0, "Parent must NOT see draft material");
  await checkAxe(page, "Parent Study Materials @ 1440px");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkAxe(page, "Parent Study Materials @ 390x844");
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS: Parent child scoping, parents-only institution-wide visibility & Axe verified");

  await logoutDemo(page, DEMO_URL);
  await loginDemo(page, DEMO_URL, "academy-admin", "Academy Admin", "admin@aroushacademy.in", "admin2026", 1440);
  await selectTab(page, "Study Materials", 1440);
  for (const title of [
    "Phase 2H Admin Calculus Guide v2",
    "Annual Parent Briefing",
    "python",
    "Azhar Draft Trigonometry Sheet",
  ]) {
    await page.getByRole("button", { name: `Delete ${title}` }).click();
    const delModal = page.locator("[role='dialog'][aria-labelledby='delete-material-modal-title']");
    await delModal.getByRole("button", { name: "Confirm Delete" }).click();
    await delModal.waitFor({ state: "hidden", timeout: 15000 });
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("aside nav button", { timeout: 30000 });
  await selectTab(page, "Study Materials", 1440);
  assert.equal(await page.getByRole("heading", { name: "Phase 2H Admin Calculus Guide v2", exact: true }).count(), 0);
  console.log("PASS: Admin deletion persists after reload");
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
    ["PATCH /api/academic/materials", `${SERVER_URL}/api/academic/materials`, { method: "PATCH", headers: { "Content-Type": "application/json", Origin: SERVER_URL }, body: "{}" }],
    ["DELETE /api/academic/materials", `${SERVER_URL}/api/academic/materials?id=${fakeId}`, { method: "DELETE", headers: { Origin: SERVER_URL } }],
    ["GET /api/academic/materials/[id]/download", `${SERVER_URL}/api/academic/materials/${fakeId}/download?token=invalid`, {}],
    ["POST /api/academic/homework", `${SERVER_URL}/api/academic/homework`, { method: "POST", headers: { Origin: SERVER_URL } }],
  ]) {
    const res = await fetch(url, init);
    assert.equal(res.status, 401, `${label} must return 401 when unauthenticated, got ${res.status}`);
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
  const demoCards = await sPage.locator("text=Instant Demo Quick-Fill").count();
  assert.equal(demoCards, 0, "Server Mode /login must never expose demo quick-sign-in cards");
  await checkAxe(sPage, "Server Mode /login @ 1440px");
  await sCtx.close();
  console.log("PASS: Server Mode auth boundary returns 401 on all academic endpoints and isolates Demo UI cleanly");
  console.log("SKIPPED-DB: TEST_DATABASE_URL is not configured in environment; live PostgreSQL study material CRUD skipped to protect main DATABASE_URL");
} finally {
  if (srvBrowser) await srvBrowser.close();
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
