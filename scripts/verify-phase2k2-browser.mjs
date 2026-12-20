import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const PORT = Number(process.env.PHASE2K2_PORT || "3096");
const BASE_URL = `http://localhost:${PORT}`;
const DIST_DIR = ".next-qa-phase2k2";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);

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

async function selectTab(page, tabName, viewportWidth, waitForText) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (viewportWidth < 768) {
      const mobileSelect = page.locator("#mobile-module-select");
      await mobileSelect.waitFor({ state: "visible", timeout: 15000 });
      await mobileSelect.selectOption(tabName);
    } else {
      const btn = page.locator("aside nav button", { hasText: tabName }).first();
      await btn.waitFor({ state: "visible", timeout: 15000 });
      await btn.click({ timeout: 15000 });
    }
    if (!waitForText) {
      await page.waitForTimeout(300);
      return;
    }
    try {
      await page.locator("main").getByText(waitForText).first().waitFor({ state: "visible", timeout: 4000 });
      return;
    } catch {
      await page.waitForTimeout(450);
    }
  }
  await page.locator("main").getByText(waitForText).first().waitFor({ state: "visible", timeout: 15000 });
}

async function dismissCookieBanner(page) {
  const rejectBtn = page.getByRole("button", { name: "Reject Non-Essential" });
  if (await rejectBtn.count()) {
    try {
      await rejectBtn.first().click({ timeout: 2000 });
      await page.waitForTimeout(150);
    } catch {
    }
  }
}

async function loginDemo(page, role, identifier, password, expectedHeading, viewportWidth) {
  await page.goto(`${BASE_URL}/login?role=${role}`, { waitUntil: "load", timeout: 60000 });
  const identifierInput = page.locator("#signin-identifier");
  const passwordInput = page.locator("#signin-password");
  await identifierInput.waitFor({ state: "visible", timeout: 20000 });
  await identifierInput.fill(identifier);
  await passwordInput.fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard**", { timeout: 30000 });
  const navLocator =
    viewportWidth < 768 ? page.locator("#mobile-module-select") : page.locator("aside nav").first();
  await navLocator.waitFor({ state: "visible", timeout: 20000 });
  await page.waitForFunction(
    (expected) => (document.body.textContent || "").includes(expected),
    expectedHeading,
    { timeout: 15000 }
  );
  await dismissCookieBanner(page);
}

async function assertNoOverflow(page, label) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    overflow.scrollWidth <= overflow.innerWidth + 2,
    `${label}: horizontal overflow detected (${overflow.scrollWidth} > ${overflow.innerWidth})`
  );
}

async function assertNoPersistedBase64(page, label) {
  const leaks = await page.evaluate(() => {
    const hits = [];
    for (const storeName of ["localStorage", "sessionStorage"]) {
      const store = window[storeName];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        const val = store.getItem(key) || "";
        if (val.includes("data:image/")) {
          hits.push(`${storeName}:${key}`);
        }
      }
    }
    return hits;
  });
  assert.deepEqual(leaks, [], `${label}: persisted data:image URL found in storage`);
}

const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextEntry, "dev", "--port", String(PORT)], {
  env: {
    ...process.env,
    NODE_ENV: "development",
    NEXT_PUBLIC_AUTH_MODE: "demo",
    NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS: "true",
    NEXT_DIST_DIR: DIST_DIR,
    PORT: String(PORT),
    ID_CARD_SIGNING_SECRET: "phase2k2-browser-id-signing-secret-64chars-strong-key",
    FILE_SIGNING_SECRET: "phase2k2-browser-file-signing-secret-64chars-strong-key",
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
let activePage = null;
const pageErrors = [];
const results = [];
let failed = false;

try {
  const ready = await waitForReady(`${BASE_URL}/login`, 90000);
  assert.ok(ready, `Next dev server failed to start:\n${serverOutput}`);
  browser = await launchBrowser();

  const tokenOkRes = await fetch(`${BASE_URL}/api/id-cards/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({
      cardId: "idc-std-101",
      formattedId: "AA-2026-101",
      studentId: "std-101",
      studentName: "Taha Rahman",
      session: "2026-2027",
      validFrom: "2026-04-01",
      validThru: "2028-03-31",
      status: "approved",
    }),
  });
  assert.equal(tokenOkRes.status, 200);
  const tokenPayload = await tokenOkRes.json();
  assert.equal(tokenPayload.ok, true);
  assert.ok(typeof tokenPayload.token === "string" && tokenPayload.token.length > 20);

  const tokenDraftRes = await fetch(`${BASE_URL}/api/id-cards/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({
      cardId: "idc-std-104",
      formattedId: "AA-2026-104",
      studentId: "std-104",
      studentName: "Fatima Sheikh",
      session: "2026-2027",
      validFrom: "2026-04-01",
      validThru: "2028-03-31",
      status: "draft",
    }),
  });
  assert.equal(tokenDraftRes.status, 403);

  const tokenExpiredRes = await fetch(`${BASE_URL}/api/id-cards/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({
      cardId: "idc-std-101",
      formattedId: "AA-2026-101",
      studentId: "std-101",
      studentName: "Taha Rahman",
      session: "2019-2020",
      validFrom: "2019-04-01",
      validThru: "2020-01-01",
      status: "approved",
    }),
  });
  assert.equal(tokenExpiredRes.status, 403);
  results.push("PASS: /api/id-cards/token signs active approved cards and rejects draft/expired cards");

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await ctx.newPage();
    activePage = page;
    page.on("pageerror", (err) => pageErrors.push(`[verify-id-${viewport.name}] ${err.message}`));

    const resUnsigned = await page.goto(`${BASE_URL}/verify/id?studentId=std-101`, { waitUntil: "domcontentloaded" });
    if (resUnsigned && resUnsigned.status() >= 400) {
      throw new Error(`HTTP ${resUnsigned.status()} on /verify/id: ${(await page.locator("body").innerText()).slice(0, 500)}`);
    }
    await page.getByRole("heading", { name: "Credential Verification Failed" }).waitFor({ state: "visible" });
    const unsignedText = await page.locator("main").innerText();
    assert.equal(unsignedText.includes("Verified Student Credential"), false);
    await assertNoOverflow(page, `verify-id-unsigned-${viewport.name}`);

    await page.goto(`${BASE_URL}/verify/id?token=${encodeURIComponent(tokenPayload.token)}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Verified Student Credential" }).waitFor({ state: "visible" });
    const signedText = await page.locator("main").innerText();
    assert.equal(signedText.includes("AA-2026-101"), true);
    assert.equal(signedText.includes("Taha Rahman"), true);
    assert.equal(signedText.includes("2028-03-31"), true);
    assert.equal(signedText.includes("guardian"), false);
    assert.equal(signedText.includes("98830"), false);
    await assertNoOverflow(page, `verify-id-signed-${viewport.name}`);

    await page.goto(`${BASE_URL}/verify/id?token=${encodeURIComponent(`${tokenPayload.token}x`)}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Credential Verification Failed" }).waitFor({ state: "visible" });
    await ctx.close();
    results.push(`PASS: /verify/id ${viewport.name} (unsigned fail-closed, signed non-PII verified, tamper blocked)`);
  }

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true, version: "1.0.0" })
      );
    });
    const page = await context.newPage();
    activePage = page;
    page.on("pageerror", (err) => pageErrors.push(`[admin-${viewport.name}] ${err.message}`));

    await loginDemo(page, "academy-admin", "admin@aroushacademy.in", "admin2026", "Academy Administrator", viewport.width);
    await selectTab(page, "Digital Student IDs", viewport.width, "Student ID Card Management System");
    await page.locator("main").getByRole("button", { name: "Create Student ID" }).waitFor({ state: "visible", timeout: 15000 });

    const expiredOptionCount = await page.locator('option[value="expired"]').count();
    assert.ok(expiredOptionCount >= 1, "Expired filter option missing in ID card ledger");

    await page.locator("main").getByRole("button", { name: "Create Student ID" }).click();
    const createDialog = page.getByRole("dialog");
    await createDialog.waitFor({ state: "visible", timeout: 10000 });

    const fileInput = createDialog.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "disguised.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"10\" height=\"10\"/></svg>"),
    });
    await createDialog.getByText(/Please correct the following errors:/i).waitFor({ state: "visible", timeout: 10000 });
    const svgErrText = await createDialog.innerText();
    assert.match(svgErrText, /svg|image|invalid|unsupported/i);

    await fileInput.setInputFiles({
      name: "valid-photo.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await page.waitForTimeout(200);
    await createDialog.locator('input[type="text"]').nth(1).fill(`AA-2026-99-${viewport.name}`);
    await createDialog.getByRole("button", { name: "Save as Draft" }).click();
    await createDialog.waitFor({ state: "hidden", timeout: 10000 });
    await assertNoPersistedBase64(page, `admin-id-after-photo-${viewport.name}`);

    await page.evaluate(() => {
      const raw = window.localStorage.getItem("aroush_demo_student_id_cards_v1");
      if (!raw) return;
      const cards = JSON.parse(raw).map((c, idx) => {
        if (idx === 0) return { ...c, status: "draft" };
        if (idx === 1) return { ...c, status: "approved", validThru: "2020-01-01" };
        return c;
      });
      const s = JSON.stringify(cards);
      window.localStorage.setItem("aroush_demo_student_id_cards_v1", s);
      window.sessionStorage.setItem("aroush_demo_student_id_cards_v1", s);
    });
    await page.reload({ waitUntil: "load" });
    await dismissCookieBanner(page);
    await selectTab(page, "Digital Student IDs", viewport.width, "Student ID Card Management System");

    const statusFilter = page.locator("main select").filter({ has: page.locator('option[value="expired"]') });
    await statusFilter.selectOption("draft");
    await page.waitForTimeout(200);
    await page.locator("main").getByRole("button", { name: "Preview" }).first().click();
    const previewDialog = page.getByRole("dialog");
    await previewDialog.waitFor({ state: "visible", timeout: 10000 });
    const previewText = await previewDialog.innerText();
    assert.equal(previewText.includes("SECURE ID"), false);
    assert.equal(previewText.includes("VERIFIED CREDENTIAL"), false);
    assert.equal(await previewDialog.getByRole("button", { name: /Print \/ Save as PDF/i }).count(), 0);
    const lockedPrintBtn = previewDialog.getByRole("button", { name: /Approval Required to Print|Expired \(Print Locked\)/i }).first();
    assert.equal(await lockedPrintBtn.isDisabled(), true);
    await page.keyboard.press("Escape");
    await previewDialog.waitFor({ state: "hidden", timeout: 10000 });

    await statusFilter.selectOption("expired");
    await page.waitForTimeout(200);
    await page.locator("main").getByRole("button", { name: "Reissue" }).first().waitFor({ state: "visible", timeout: 10000 });
    assert.equal((await page.locator("main").innerText()).includes("Expired"), true);
    await page.locator("main").getByRole("button", { name: "Reissue" }).first().click();
    const reissueDialog = page.getByRole("dialog");
    await reissueDialog.waitFor({ state: "visible", timeout: 10000 });
    await reissueDialog.getByRole("button", { name: "Confirm Reissue" }).click();
    await reissueDialog.waitFor({ state: "hidden", timeout: 10000 });

    const hasReissueHistory = await page.evaluate(() => {
      const raw = window.localStorage.getItem("aroush_demo_student_id_cards_v1") || "[]";
      const cards = JSON.parse(raw);
      return cards.some((c) => Array.isArray(c.history) && c.history.some((h) => h.action === "reissued"));
    });
    assert.equal(hasReissueHistory, true, "Reissue audit history entry missing");
    await assertNoPersistedBase64(page, `admin-id-after-reissue-${viewport.name}`);
    await assertNoOverflow(page, `admin-id-${viewport.name}`);
    await context.close();
    results.push(`PASS: admin Digital ID ${viewport.name} (Expired filter, SVG rejected, ephemeral PNG without base64 persistence, unapproved stamp hidden, Reissue history)`);
  }

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true, version: "1.0.0" })
      );
    });
    const page = await context.newPage();
    activePage = page;
    page.on("pageerror", (err) => pageErrors.push(`[teacher-${viewport.name}] ${err.message}`));

    await loginDemo(page, "teacher", "azhar.maths@aroush.academy", "teacher2026", "Azhar Sir", viewport.width);
    await selectTab(page, "Online Classroom", viewport.width, "Faculty Online Lectures");
    await page.locator("main").getByRole("button", { name: "+ Schedule Online Class" }).waitFor({ state: "visible", timeout: 15000 });

    await page.locator("main").getByRole("button", { name: "+ Schedule Online Class" }).click();
    const schedDialog = page.getByRole("dialog");
    await schedDialog.waitFor({ state: "visible", timeout: 10000 });
    await schedDialog.locator('input[placeholder*="Quadratic Equations"]').fill("QA Domain Gate Check");
    await schedDialog.locator('input[placeholder*="meet.google.com"]').fill("https://evil.example.com/room");
    await schedDialog.getByRole("button", { name: "Save & Schedule" }).click();
    await schedDialog.getByRole("alert").waitFor({ state: "visible", timeout: 10000 });

    await schedDialog.locator('input[placeholder*="meet.google.com"]').fill("https://meet.google.com/abc-defg-hij");
    await schedDialog.getByRole("button", { name: "Save & Schedule" }).click();
    await schedDialog.waitFor({ state: "hidden", timeout: 10000 });
    await page.locator("main h3", { hasText: "QA Domain Gate Check" }).waitFor({ state: "visible", timeout: 10000 });

    const joinCountBefore = await page.locator("main").getByRole("button", { name: /Join Meeting/i }).count();
    await page.locator("main").getByRole("button", { name: "Complete", exact: true }).first().click();
    await page.locator("main").getByText(/Marked as completed:/i).waitFor({ state: "visible", timeout: 10000 });
    const joinCountAfterComplete = await page.locator("main").getByRole("button", { name: /Join Meeting/i }).count();
    assert.ok(joinCountAfterComplete <= joinCountBefore, "Completed session must not increase Join Meeting buttons");

    await page.locator("main").getByRole("button", { name: "Cancel", exact: true }).first().click();
    await page.locator("main").getByText("Meeting Cancelled").first().waitFor({ state: "visible", timeout: 10000 });
    const joinCountAfterCancel = await page.locator("main").getByRole("button", { name: /Join Meeting/i }).count();
    assert.ok(joinCountAfterCancel <= joinCountAfterComplete);
    await assertNoOverflow(page, `teacher-classroom-${viewport.name}`);
    await context.close();
    results.push(`PASS: teacher Online Classroom ${viewport.name} (disallowed URL rejected, valid Meet scheduled, Complete/Cancel gating)`);
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ necessary: true, functional: false, analytics: false, marketing: false, consented: true, version: "1.0.0" })
      );
    });
    const page = await context.newPage();
    activePage = page;
    page.on("pageerror", (err) => pageErrors.push(`[student] ${err.message}`));

    await loginDemo(page, "student", "taha.rahman@student.aroush.in", "student2026", "Taha Rahman", 1440);
    await selectTab(page, "Online Classroom", 1440, "My Online Classes & Meeting Links");
    assert.equal(await page.getByRole("button", { name: "+ Schedule Online Class" }).count(), 0);
    assert.equal(await page.locator("main").getByRole("button", { name: "Cancel", exact: true }).count(), 0);
    await page.locator("main").getByRole("button", { name: /Cancelled \(1\)/i }).click();
    await page.locator("main").getByText("Meeting Cancelled").first().waitFor({ state: "visible", timeout: 10000 });
    assert.equal(await page.locator("main").getByRole("button", { name: /Join Meeting/i }).count(), 0);

    await selectTab(page, "Digital Student ID", 1440, "Official Digital Student Identity Card");
    const qrPaths = await page.locator("main svg path").count();
    assert.ok(qrPaths > 0, "Expected SVG paths rendered directly in React for Digital ID QR");

    await page.evaluate(() => {
      const fallbackCards = [
        {
          id: "idc-std-101",
          studentId: "std-101",
          studentName: "Taha Rahman",
          studentFormattedId: "AA-2026-101",
          classGrade: "Class X",
          board: "ICSE",
          session: "2026-2027",
          joiningDate: "2026-04-10",
          enrolledSubjects: ["Mathematics"],
          batches: ["Batch Alpha (Class IX-X)"],
          guardianName: "Tariq Rahman",
          guardianPhone: "9883000001",
          campusName: "ArousH Academy",
          campusAddress: "Park Circus",
          campusPhone: "9883000000",
          campusEmail: "info@aroush.academy",
          validFrom: "2026-04-01",
          validThru: "2027-03-31",
          status: "draft",
          createdAt: "2026-04-01T00:00:00Z",
          updatedAt: "2026-04-01T00:00:00Z",
          history: [],
        },
      ];
      const raw = window.localStorage.getItem("aroush_demo_student_id_cards_v1");
      const cards = raw
        ? JSON.parse(raw).map((c) => (c.studentId === "std-101" ? { ...c, status: "draft" } : c))
        : fallbackCards;
      const serialized = JSON.stringify(cards);
      window.localStorage.setItem("aroush_demo_student_id_cards_v1", serialized);
      window.sessionStorage.setItem("aroush_demo_student_id_cards_v1", serialized);
    });
    await page.reload({ waitUntil: "load" });
    await dismissCookieBanner(page);
    await selectTab(page, "Digital Student ID", 1440, "Portals / Student / Digital Student ID");
    await page.locator("main").getByText(/being prepared by the administration/i).waitFor({ state: "visible", timeout: 10000 });
    const studentTextDraft = await page.locator("main").innerText();
    assert.equal(studentTextDraft.includes("SECURE ID"), false);
    assert.equal(studentTextDraft.includes("VERIFIED CREDENTIAL"), false);
    assert.equal(await page.locator("main").getByRole("button", { name: /Print/i }).count(), 0);
    await assertNoOverflow(page, "student-classroom-and-id");
    await context.close();
    results.push("PASS: student Online Classroom read-only cancellation & Digital ID SVG/draft-print gating verified");
  }

  assert.equal(pageErrors.length, 0, `Page errors detected:\n${pageErrors.join("\n")}`);
  for (const line of results) {
    console.log(line);
  }
  console.log("PHASE 2K.2 BROWSER VERIFICATION PASSED");
} catch (err) {
  failed = true;
  if (activePage) {
    try {
      console.error("ACTIVE URL:", activePage.url());
      console.error("BODY TEXT:", (await activePage.locator("body").innerText()).slice(0, 800));
    } catch {
    }
  }
  if (results.length > 0) console.error("COMPLETED:\n" + results.join("\n"));
  if (pageErrors.length > 0) console.error("PAGE ERRORS:\n" + pageErrors.join("\n"));
  console.error("SERVER OUTPUT TAIL:\n" + serverOutput.slice(-1500));
  console.error(err);
} finally {
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
  if (browser) {
    await Promise.race([
      browser.close().catch(() => {}),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  }
  server.stdout?.destroy();
  server.stderr?.destroy();
  if (process.platform === "win32" && server.pid) {
    spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } else if (!server.killed) {
    server.kill("SIGTERM");
  }
  await new Promise((r) => setTimeout(r, 1200));
  if (fs.existsSync(DIST_DIR)) {
    try {
      fs.rmSync(DIST_DIR, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
    } catch {
    }
  }
}
process.exit(failed ? 1 : 0);
