import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const PORT = Number(process.env.PHASE2A_PORT || "3099");
const BASE_URL = `http://localhost:${PORT}`;
const DIST_DIR = ".next-qa-phase2a";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");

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

async function selectTab(page, tabName, viewportWidth) {
  if (viewportWidth < 768) {
    await page.selectOption("#mobile-module-select", tabName);
  } else {
    const btn = page.locator("aside nav button", { hasText: tabName }).first();
    try {
      await btn.waitFor({ state: "visible", timeout: 15000 });
      await btn.click({ timeout: 15000 });
    } catch {
      const allBtns = await page.locator("aside nav button").allInnerTexts().catch(() => []);
      throw new Error(`Tab "${tabName}" missing or detached in sidebar nav. Actual tabs: ${JSON.stringify(allBtns)} at ${page.url()}`);
    }
  }
  await page.waitForTimeout(250);
}

async function checkAxe(page, label) {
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

const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const baseEnv = { ...loadEnvLocal(), ...process.env };
const server = spawn(process.execPath, [nextEntry, "dev", "--port", String(PORT)], {
  env: {
    ...baseEnv,
    NEXT_PUBLIC_AUTH_MODE: "demo",
    NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS: "true",
    NEXT_DIST_DIR: DIST_DIR,
    PORT: String(PORT),
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverOutput = "";
server.stdout.on("data", (d) => {
  serverOutput += d.toString();
});
server.stderr.on("data", (d) => {
  serverOutput += d.toString();
});

let browser;
try {
  const ready = await waitForReady(`${BASE_URL}/login`, 90000);
  assert.ok(ready, `Next dev server on ${BASE_URL} failed to start:\n${serverOutput}`);
  await fetch(`${BASE_URL}/dashboard`).catch(() => null);

  browser = await launchBrowser();

  const demoCreds = {
    "academy-admin": {
      identifier: "admin@aroushacademy.in",
      password: "admin2026",
      overviewTab: "Overview & Fee Ledger",
      noticesTab: "Notices & Circulars",
      roleLabel: "Academy Admin",
    },
    teacher: {
      identifier: "azhar.maths@aroush.academy",
      password: "teacher2026",
      overviewTab: "Overview",
      noticesTab: "Notices",
      roleLabel: "Teacher Portal",
    },
    student: {
      identifier: "taha.rahman@student.aroush.in",
      password: "student2026",
      overviewTab: "Overview",
      noticesTab: "Notices & Circulars",
      roleLabel: "Student Workspace",
    },
    parent: {
      identifier: "amina.rahman@parent.aroush.in",
      password: "parent2026",
      overviewTab: "Overview",
      noticesTab: "Notices & Circulars",
      roleLabel: "Parent Oversight",
    },
  };

  for (const role of ["academy-admin", "teacher", "student", "parent"]) {
    const creds = demoCreds[role];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport });
      await context.addInitScript(() => {
        window.localStorage.setItem(
          "aroushh_cookie_preferences_v1",
          JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
        );
      });
      const page = await context.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      const failedRequests = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("response", (res) => {
        if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
      });

      try {
        await page.goto(`${BASE_URL}/login?role=${role}`, { waitUntil: "load" });
        await page.waitForSelector(`button:has-text("Sign In as ${creds.roleLabel}")`, { timeout: 30000 });
        await page.click("button:has-text('Change role')");
        await page.waitForSelector("[role='radiogroup']", { timeout: 15000 });
        await page.click("button:has-text('Change role')");
        await page.fill("#signin-identifier", creds.identifier);
        await page.fill("#signin-password", creds.password);
        await page.click(`button[type='submit']:has-text("Sign In as")`);
        await page.waitForURL("**/dashboard**", { timeout: 45000 });
        await page.waitForSelector(viewport.width < 768 ? "#mobile-module-select" : "aside nav", { timeout: 30000 });
        await page.waitForTimeout(500);
      } catch (err) {
        const currentUrl = page.url();
        const bodyPreview = await page.locator("body").innerText().catch(() => "");
        throw new Error(
          `Navigation failed at ${currentUrl}: ${err instanceof Error ? err.message : String(err)}\nPageErrors: ${pageErrors.join(" | ")}\nConsoleErrors: ${consoleErrors.join(" | ")}\nFailedHTTP: ${failedRequests.join(" | ")}\nServerOut: ${serverOutput.slice(-800)}\nBody: ${bodyPreview.slice(0, 400)}`
        );
      }

      const mainText = await page.locator("main").innerText();
      assert.ok(mainText.length > 50, `${role} @ ${viewport.width}px Overview rendered content`);
      if (role === "teacher") {
        assert.equal(mainText.toLowerCase().includes("fee ledger"), false, "Teacher must not see fee ledger copy");
      }
      await checkAxe(page, `${role} Overview @ ${viewport.width}px`);

      await selectTab(page, creds.noticesTab, viewport.width);
      await page.waitForSelector("h2:has-text('Notices & Circulars')");
      const noticesText = await page.locator("main").innerText();
      if (role === "academy-admin" || role === "teacher") {
        assert.ok(noticesText.includes("Faculty Advisory"), `${role} sees admin/teacher notice not-4`);
      } else {
        assert.equal(noticesText.includes("Faculty Advisory"), false, `${role} must not see faculty-only notice not-4`);
      }
      await checkAxe(page, `${role} Notices @ ${viewport.width}px`);

      if (role === "academy-admin" && viewport.width === 1440) {
        const uniqueTitle = `E2E Phase2A Circular ${Date.now()}`;
        await page.click("button:has-text('Publish Notice')");
        await page.fill("#notice-title", uniqueTitle);
        await page.fill("#notice-content", "End-to-end verified Phase 2A notice body.");
        await page.click("button:has-text('Broadcast Notice')");
        await page.waitForSelector(`text=${uniqueTitle}`);

        await page.reload({ waitUntil: "load" });
        await page.waitForSelector('aside nav button:has-text("Notices & Circulars")', { timeout: 30000 });
        await page.waitForTimeout(300);
        await selectTab(page, "Notices & Circulars", viewport.width);
        await page.waitForSelector(`text=${uniqueTitle}`, { timeout: 30000 });

        await selectTab(page, "Audit Logs", viewport.width);
        await page.waitForSelector("h2:has-text('Institutional Activity & Audit Log')");
        await page.fill("input[aria-label='Search audit log records']", uniqueTitle);
        await page.waitForTimeout(200);
        const firstAuditRow = page.locator("tbody tr", { hasText: "Publish Notice" }).first();
        assert.ok((await firstAuditRow.count()) > 0, "Audit log recorded newly published notice");
        await firstAuditRow.click();
        await page.waitForSelector("#audit-details-title");
        await page.keyboard.press("Escape");
        await checkAxe(page, `${role} Audit Logs @ ${viewport.width}px`);
      }

      if (role !== "academy-admin") {
        const navText =
          viewport.width < 768
            ? await page.locator("#mobile-module-select").innerText()
            : await page.locator("aside nav").innerText();
        assert.equal(navText.includes("Audit Logs"), false, `${role} must not have Audit Logs tab`);
      }

      await selectTab(page, "Account", viewport.width);
      await page.waitForSelector("h2:has-text('Account & Security Profile')");
      const accountText = await page.locator("main").innerText();
      if (role === "academy-admin") {
        assert.ok(accountText.includes("Demo Accounts & Invitation Queue"), "Admin sees Demo Accounts & Invitation Queue");
        assert.ok(accountText.includes("AA-ACTIVATE-7842"), "Admin sees Zayan Sheikh activation invitation");
      } else {
        assert.equal(accountText.includes("Demo Accounts & Invitation Queue"), false, `${role} must not see admin account directory`);
      }
      await checkAxe(page, `${role} Account @ ${viewport.width}px`);

      assert.equal(pageErrors.length, 0, `${role} @ ${viewport.width}px had uncaught page errors: ${pageErrors.join("; ")}`);
      await context.close();
      console.log(`PASS: ${role} @ ${viewport.width}x${viewport.height} (Overview, Notices, Account${role === "academy-admin" ? ", Audit Logs" : ""})`);
    }
  }

  {
    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await guestCtx.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true })
      );
    });
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(`${BASE_URL}/dashboard?role=academy-admin`, { waitUntil: "load" });
    await guestPage.waitForSelector("text=Guest Preview Mode");
    await guestPage.waitForSelector('aside nav button:has-text("Audit Logs")', { timeout: 15000 });
    await guestPage.waitForTimeout(500);
    await selectTab(guestPage, "Account", 1440);
    await guestPage.waitForSelector("h2:has-text('Account & Security Profile')", { timeout: 15000 });
    await guestPage.waitForSelector("text=Open /activate", { timeout: 15000 });
    await guestCtx.close();
    console.log("PASS: Guest Preview mode verified across Overview and Account");
  }
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  fs.rmSync(path.resolve(process.cwd(), DIST_DIR), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
