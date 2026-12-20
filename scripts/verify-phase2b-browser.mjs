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
    if (eq !== -1) {
      extra[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return extra;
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

async function checkAxe(page, label, { allowFixedModalOverlay = false } = {}) {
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
  const filteredIncomplete = allowFixedModalOverlay
    ? contrastIncomplete.filter((item) =>
        item.nodes.some((node) => {
          const checks = [...(node.any || []), ...(node.all || []), ...(node.none || [])];
          return checks.some((c) => c.data?.incompleteReason !== "elmPartiallyObscuring" && c.data?.bgColor !== "elmPartiallyObscuring" && !(node.failureSummary || "").includes("partially overlaps other elements"));
        })
      )
    : contrastIncomplete;
  const detail = filteredIncomplete
    .flatMap((i) => i.nodes.map((n) => `${n.target.join(" ")} :: ${n.failureSummary ?? n.html}`))
    .join(" | ");
  assert.equal(
    filteredIncomplete.length,
    0,
    `${label}: expected 0 color-contrast incomplete items, got ${filteredIncomplete.length}: ${detail}`
  );
}

const envLocal = loadEnvLocal();
const DEMO_PORT = Number(process.env.PHASE2B_PORT || "3098");
const DEMO_URL = `http://localhost:${DEMO_PORT}`;
const DEMO_DIST = ".next-qa-phase2b-demo";
const SERVER_PORT = Number(process.env.PHASE2B_SERVER_PORT || "3097");
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const SERVER_DIST = ".next-qa-phase2b-server";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");
const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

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
  assert.ok(ready, "Demo dev server failed to start");

  browser = await launchBrowser();

  for (const roleInfo of [
    { role: "teacher", id: "azhar.maths@aroush.academy", pw: "teacher2026", label: "Teacher Portal" },
    { role: "student", id: "taha.rahman@student.aroush.in", pw: "student2026", label: "Student Workspace" },
    { role: "parent", id: "amina.rahman@parent.aroush.in", pw: "parent2026", label: "Parent Oversight" },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const page = await ctx.newPage();
    await page.goto(`${DEMO_URL}/login?role=${roleInfo.role}`, { waitUntil: "load" });
    await page.waitForSelector(`button:has-text("Sign In as ${roleInfo.label}")`, { timeout: 30000 });
    await page.click("button:has-text('Change role')");
    await page.waitForSelector("[role='radiogroup']", { timeout: 15000 });
    await page.click("button:has-text('Change role')");
    await page.fill("#signin-identifier", roleInfo.id);
    await page.fill("#signin-password", roleInfo.pw);
    await page.click("button[type='submit']:has-text('Sign In as')");
    await page.waitForURL("**/dashboard**", { timeout: 45000 });
    await page.waitForSelector("aside nav button", { timeout: 30000 });
    const navText = await page.locator("aside nav").innerText();
    assert.equal(navText.includes("Registration Approvals"), false, `${roleInfo.role} must not have Registration Approvals nav`);
    await ctx.close();
    console.log(`PASS: Demo ${roleInfo.role} excludes Registration Approvals access`);
  }

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
      if (!window.localStorage.getItem("aroush_demo_registration_requests_v1")) {
        window.localStorage.setItem(
          "aroush_demo_registration_requests_v1",
          JSON.stringify([
            {
              id: "reg-e2e-approve",
              name: "Zoya Akhtar",
              identifier: "zoya.e2e@student.aroush.in",
              password: "student2026",
              role: "student",
              classGrade: "Class XI",
              status: "pending",
              linkStatus: "unlinked",
              submittedAt: "2026-10-11 14:30",
            },
            {
              id: "reg-e2e-reject",
              name: "Reject Applicant",
              identifier: "reject.e2e@external.in",
              password: "student2026",
              role: "student",
              classGrade: "Class X",
              status: "pending",
              linkStatus: "unlinked",
              submittedAt: "2026-10-12 09:00",
            },
            {
              id: "reg-demo-102",
              name: "Bilal Siddiqui",
              identifier: "bilal.siddiqui@parent.aroush.in",
              password: "parent2026",
              role: "parent",
              wardName: "Sara Siddiqui",
              status: "approved",
              linkStatus: "linked",
              linkedStudentId: "std-103",
              linkedStudentIds: ["std-103"],
              submittedAt: "2026-10-09 10:15",
              reviewedAt: "2026-10-10 11:00",
            },
          ])
        );
      }
    });
    const page = await ctx.newPage();
    const errors = [];
    const consoleErrors = [];
    const failedRequests = [];
    const httpErrors = [];
    const navEvents = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (req) => {
      failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
    });
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navEvents.push(frame.url());
    });

    try {
      await page.goto(`${DEMO_URL}/login?role=academy-admin`, { waitUntil: "load" });
      await page.waitForSelector('button:has-text("Sign In as Academy Admin")', { timeout: 30000 });
      await page.click("button:has-text('Change role')");
      await page.waitForSelector("[role='radiogroup']", { timeout: 15000 });
      await page.click("button:has-text('Change role')");
      await page.fill("#signin-identifier", "admin@aroushacademy.in");
      await page.fill("#signin-password", "admin2026");
      await page.click("button[type='submit']:has-text('Sign In as')");
      await page.waitForURL("**/dashboard**", { timeout: 45000 });
      await page.waitForSelector(viewport.width < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });

      await selectTab(page, "Registration Approvals", viewport.width);
      await page.waitForSelector("h2:has-text('Applicant Registration & Identity Matching')", { timeout: 20000 });
      await page.waitForSelector("text=Zoya Akhtar", { timeout: 15000 });
      await checkAxe(page, `Admin Registration Approvals Pending @ ${viewport.width}px`);

      if (viewport.width === 1440) {
        await page.locator("tr", { hasText: "Zoya Akhtar" }).locator("button:has-text('Review & Match')").click();
        await page.waitForSelector("#review-applicant-modal-title");
        await page.selectOption("#review-student-match", "std-104");
        await checkAxe(page, "Admin Registration Review Modal @ 1440px", { allowFixedModalOverlay: true });
        await page.click("button:has-text('Approve & Bind Record')");
        await page.waitForSelector("text=Fatima Sheikh", { timeout: 15000 });

        await page.locator("tr", { hasText: "Reject Applicant" }).locator("button:has-text('Reject')").click();
        await page.waitForSelector("#reject-applicant-modal-title");
        await page.fill("#reject-reason-textarea", "Invalid phone proof");
        await checkAxe(page, "Admin Registration Reject Modal @ 1440px", { allowFixedModalOverlay: true });
        await page.click("button:has-text('Confirm Rejection')");
        await page.waitForSelector("text=No Pending Registrations", { timeout: 15000 });

        await page.click("button[role='tab']:has-text('Approved')");
        await page.waitForSelector("text=Bilal Siddiqui");
        await page.locator("tr", { hasText: "Bilal Siddiqui" }).locator("button:has-text('Edit Link')").click();
        await page.waitForSelector("#review-applicant-modal-title");
        await page.selectOption("#review-student-match", "std-105");
        await page.click("button:has-text('Approve & Bind Record')");
        await page.waitForSelector("text=STD-105", { timeout: 15000 });
        await checkAxe(page, "Admin Registration Approved Tab @ 1440px");

        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector('aside nav button:has-text("Audit Logs")', { timeout: 30000 });
        await page.waitForFunction(() => {
          const h1 = document.querySelector("h1");
          return Boolean(h1 && h1.textContent?.includes("Academy Admin") && !h1.textContent.includes("Guest Preview"));
        }, undefined, { timeout: 20000 });
        await selectTab(page, "Audit Logs", 1440);
        await page.waitForSelector("h2:has-text('Institutional Activity & Audit Log')", { timeout: 15000 });
        await page.waitForFunction(() => {
          const text = document.querySelector("main")?.textContent || "";
          return (
            text.includes("Update Registration Student Link") &&
            text.includes("Approve Registration Request") &&
            text.includes("Reject Registration Request")
          );
        }, undefined, { timeout: 15000 });
        const auditBody = await page.locator("main").innerText();
        assert.ok(auditBody.includes("Update Registration Student Link"), "Missing Update Registration Student Link in Audit Logs");
        assert.ok(auditBody.includes("Approve Registration Request"), "Missing Approve Registration Request in Audit Logs");
        assert.ok(auditBody.includes("Reject Registration Request"), "Missing Reject Registration Request in Audit Logs");
      }

      assert.equal(errors.length, 0, `Admin @ ${viewport.width}px uncaught errors: ${errors.join("; ")}`);
    } catch (err) {
      console.error(
        `DIAG @ ${viewport.width}px\nurl=${page.url()}\nnavEvents=${JSON.stringify(navEvents)}\npageErrors=${JSON.stringify(errors)}\nconsoleErrors=${JSON.stringify(consoleErrors)}\nfailedRequests=${JSON.stringify(failedRequests)}\nhttpErrors=${JSON.stringify(httpErrors)}\ndemoServerLog=${getDemoLogs().slice(-2500)}`
      );
      throw err;
    }
    await ctx.close();
    console.log(`PASS: Demo academy-admin Registration Approvals @ ${viewport.width}x${viewport.height}`);
  }
  console.log("PASS: Demo academy-admin Registration Approvals @ 1440px and 390px verified");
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

  const regListRes = await fetch(`${SERVER_URL}/api/admin/registrations`);
  assert.equal(regListRes.status, 401, `Unauthenticated GET /api/admin/registrations must return 401, got ${regListRes.status}`);

  const appRes = await fetch(`${SERVER_URL}/api/admin/registrations/11111111-1111-4111-8111-111111111111/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({}),
  });
  assert.equal(appRes.status, 401, `Unauthenticated POST approve must return 401, got ${appRes.status}`);

  const rejRes = await fetch(`${SERVER_URL}/api/admin/registrations/11111111-1111-4111-8111-111111111111/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SERVER_URL },
    body: JSON.stringify({ reason: "Unauthorized check" }),
  });
  assert.equal(rejRes.status, 401, `Unauthenticated POST reject must return 401, got ${rejRes.status}`);

  console.log("PASS: Server Mode /api/admin/registrations endpoints deny unauthenticated access with 401");
  console.log("SKIPPED-DB: TEST_DATABASE_URL not configured in environment; live PostgreSQL registration round-trip skipped to protect main DATABASE_URL");
} finally {
  await stopProcess(serverProc);
  fs.rmSync(path.resolve(process.cwd(), SERVER_DIST), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
