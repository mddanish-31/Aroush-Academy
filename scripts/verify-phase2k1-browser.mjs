import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const PORT = Number(process.env.PHASE2K1_PORT || "3095");
const BASE_URL = `http://localhost:${PORT}`;
const DIST_DIR = ".next-qa-phase2k1";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");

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
    const mobileSelect = page.locator("#mobile-module-select");
    await mobileSelect.waitFor({ state: "visible", timeout: 15000 });
    await mobileSelect.selectOption(tabName);
  } else {
    const btn = page.locator("aside nav button", { hasText: tabName }).first();
    await btn.waitFor({ state: "visible", timeout: 15000 });
    await btn.click({ timeout: 15000 });
  }
  await page.waitForTimeout(300);
}

async function navigateAndSelectTab(page, tabName, roleLabel, viewportWidth, targetUrl = null) {
  if (targetUrl) {
    await page.goto(targetUrl, { waitUntil: "load" });
  } else {
    await page.reload({ waitUntil: "load" });
  }
  const navLocator =
    viewportWidth < 768 ? page.locator("#mobile-module-select") : page.locator("aside nav button").first();
  await navLocator.waitFor({ state: "visible", timeout: 25000 });
  await page.waitForFunction(
    (label) => {
      const h1 = document.querySelector("h1")?.textContent || "";
      const body = document.querySelector(".dashboard-content-inner")?.textContent || "";
      return body.includes(`Portals / ${label}`) && !h1.includes("Guest Preview");
    },
    roleLabel,
    { timeout: 20000 }
  );
  await selectTab(page, tabName, viewportWidth);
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
  try {
    await page.waitForFunction(
      (expected) => (document.body.textContent || "").includes(expected),
      expectedHeading,
      { timeout: 10000 }
    );
  } catch {
    const sample = await page.evaluate(() => (document.body.innerText || "").slice(0, 600));
    throw new Error(`Expected "${expectedHeading}" on ${page.url()}, got:\n${sample}`);
  }
}

async function seedPeerCertAndEligiblePeerScore(page) {
  await page.evaluate(() => {
    const rawExams =
      window.sessionStorage.getItem("aroush_demo_assessments_v1") ||
      window.localStorage.getItem("aroush_demo_assessments_v1");
    if (rawExams) {
      const exams = JSON.parse(rawExams);
      const updated = exams.map((exam) => {
        if (exam.id !== "exam-4") return exam;
        return {
          ...exam,
          studentScores: exam.studentScores.map((s) =>
            s.studentId === "std-102" ? { ...s, marksObtained: 92 } : s
          ),
        };
      });
      const serializedExams = JSON.stringify(updated);
      window.sessionStorage.setItem("aroush_demo_assessments_v1", serializedExams);
      window.localStorage.setItem("aroush_demo_assessments_v1", serializedExams);
    }
    const rawCerts =
      window.sessionStorage.getItem("aroush_demo_issued_certificates_v1") ||
      window.localStorage.getItem("aroush_demo_issued_certificates_v1");
    const baseCerts = rawCerts
      ? JSON.parse(rawCerts)
      : [
          {
            id: "cert-exam-4-std-101",
            certificateNumber: "AA-2026-MERIT-MAT-101",
            certificateType: "merit",
            title: "Certificate of Academic Distinction (Board Mock)",
            studentId: "std-101",
            studentName: "Taha Rahman",
            classGrade: "Class X",
            board: "ICSE",
            subject: "Mathematics",
            assessmentId: "exam-4",
            assessmentName: "Class X Board Preparation Mock Test 1 (All-Bengal)",
            assessmentDate: "2026-10-10",
            scoreObtained: 86,
            totalMarks: 100,
            percentage: 86,
            criteriaMet: "Secured 86% in Board Preparation Mock Test 1 (Policy Threshold: >= 80%)",
            issuedDate: "2026-10-11",
            issuedBy: "Azhar Sir",
            issuedByRole: "teacher",
            facultyName: "Azhar Sir",
            status: "issued",
          },
        ];
    const peerCert = {
      id: "cert-exam-4-std-102",
      certificateNumber: "AA-2026-MERIT-MAT-102",
      certificateType: "merit",
      title: "Certificate of Academic Distinction (Board Mock)",
      studentId: "std-102",
      studentName: "Ananya Verma",
      classGrade: "Class X",
      board: "CBSE",
      subject: "Mathematics",
      assessmentId: "exam-4",
      assessmentName: "Class X Board Preparation Mock Test 1 (All-Bengal)",
      assessmentDate: "2026-10-10",
      scoreObtained: 92,
      totalMarks: 100,
      percentage: 92,
      criteriaMet: "Secured 92% in Board Preparation Mock Test 1",
      issuedDate: "2026-10-11",
      issuedBy: "Azhar Sir",
      issuedByRole: "teacher",
      facultyName: "Azhar Sir",
      status: "issued",
    };
    const nextCerts = [...baseCerts.filter((c) => c.id !== peerCert.id), peerCert];
    const serializedCerts = JSON.stringify(nextCerts);
    window.sessionStorage.setItem("aroush_demo_issued_certificates_v1", serializedCerts);
    window.localStorage.setItem("aroush_demo_issued_certificates_v1", serializedCerts);
  });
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

const nextEntry = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextEntry, "dev", "--port", String(PORT)], {
  env: {
    ...process.env,
    NODE_ENV: "development",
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
const pageErrors = [];
const results = [];

try {
  const ready = await waitForReady(`${BASE_URL}/login`, 90000);
  assert.ok(ready, `Next dev server failed to start:\n${serverOutput}`);
  browser = await launchBrowser();

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ essential: true, functional: true, analytics: false, savedAt: "2026-10-01" })
      );
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => pageErrors.push(`[admin-${viewport.name}] ${err.message}`));

    await page.goto(`${BASE_URL}/login?role=academy-admin`, { waitUntil: "load", timeout: 60000 });
    await page.getByText("Demo Accounts & Quick Sign In").waitFor({ state: "visible", timeout: 15000 });
    await loginDemo(page, "academy-admin", "admin@aroushacademy.in", "admin2026", "Academy Administrator", viewport.width);

    await selectTab(page, "Students & Faculty Directory", viewport.width);
    await page.locator("main").getByRole("button", { name: /Faculty Directory/i }).first().waitFor({ state: "visible", timeout: 15000 });
    await selectTab(page, "Academic Setup & Batches", viewport.width);
    await page.locator("main").getByText("Batch Alpha").first().waitFor({ state: "visible", timeout: 15000 });

    await selectTab(page, "Examinations", viewport.width);
    await page.locator("main").getByText("Academy Assessment Management").waitFor({ state: "visible", timeout: 15000 });
    await seedPeerCertAndEligiblePeerScore(page);
    await navigateAndSelectTab(page, "Examinations", "Academy Admin", viewport.width);
    await page.locator("main").getByText("Academy Assessment Management").waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await page.getByRole("button", { name: "+ Create Assessment" }).isVisible(), true);
    assert.equal(await page.getByRole("button", { name: "+ Record Marks" }).isVisible(), true);
    await page.getByRole("button", { name: /Certificate Management/i }).click();
    await page.getByText("Official Certificates Ledger (2)").waitFor({ state: "visible", timeout: 10000 });
    const adminCertText = await page.locator("main").innerText();
    assert.equal(adminCertText.includes("Taha Rahman"), true);
    assert.equal(adminCertText.includes("Ananya Verma"), true);
    assert.equal(adminCertText.includes("AA-2026-MERIT-MAT-101"), true);
    assert.equal(adminCertText.includes("AA-2026-MERIT-MAT-102"), true);
    await assertNoOverflow(page, `admin-exams-${viewport.name}`);
    results.push(`PASS: admin ${viewport.name} (Directory, Setup, Examinations, 2-cert ledger, overflow)`);
    await context.close();
  }

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ essential: true, functional: true, analytics: false, savedAt: "2026-10-01" })
      );
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => pageErrors.push(`[teacher-${viewport.name}] ${err.message}`));

    await loginDemo(page, "teacher", "azhar.maths@aroush.academy", "teacher2026", "Azhar Sir", viewport.width);
    await selectTab(page, "Test Series & Marks", viewport.width);
    await page.locator("main").getByText("Faculty Assessment Desk").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("main").getByRole("button", { name: /Tests & Marks \(/i }).click();
    const teacherTestsText = await page.locator("main").innerText();
    assert.equal(teacherTestsText.includes("ICSE Class X Mathematics Periodic Mock Test 1"), true);
    assert.equal(teacherTestsText.includes("Class X Mathematics Trigonometric Identities Class Test"), true);
    assert.equal(teacherTestsText.includes("Class X Physics Mechanics & Optics Test"), false);

    await page.getByRole("button", { name: "+ Record Marks" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ state: "visible", timeout: 10000 });
    await dialog.locator('select[aria-label="Target Assessment"]').selectOption("exam-1");
    await dialog.locator('input[type="number"]').fill("75");
    await dialog.getByRole("button", { name: "Save Marks Entry" }).click();
    await dialog.getByText(/cannot be modified after an assessment is published/i).waitFor({ state: "visible", timeout: 10000 });

    await dialog.locator('select[aria-label="Target Assessment"]').selectOption("exam-7");
    await dialog.locator('select[aria-label="Student"]').selectOption("std-101");
    await dialog.locator('input[type="number"]').fill("38");
    await dialog.getByRole("button", { name: "Save Marks Entry" }).click();
    await page.getByText("Recorded score of 38/40").waitFor({ state: "visible", timeout: 10000 });
    const persistedMark = await page.evaluate(() => {
      const raw =
        window.sessionStorage.getItem("aroush_demo_assessments_v1") ||
        window.localStorage.getItem("aroush_demo_assessments_v1") ||
        "[]";
      const exams = JSON.parse(raw);
      const draft = exams.find((e) => e.id === "exam-7");
      return draft?.studentScores?.find((s) => s.studentId === "std-101")?.marksObtained;
    });
    assert.equal(persistedMark, 38);
    await assertNoOverflow(page, `teacher-exams-${viewport.name}`);
    results.push(`PASS: teacher ${viewport.name} (own-only scope, published-edit blocked, draft mark saved, overflow)`);
    await context.close();
  }

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ essential: true, functional: true, analytics: false, savedAt: "2026-10-01" })
      );
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => pageErrors.push(`[student-${viewport.name}] ${err.message}`));

    await loginDemo(page, "student", "taha.rahman@student.aroush.in", "student2026", "Taha Rahman", viewport.width);
    await selectTab(page, "Tests & Marks", viewport.width);
    await page.locator("main").getByText("Academic Assessments & Examination Records").waitFor({ state: "visible", timeout: 15000 });
    await seedPeerCertAndEligiblePeerScore(page);
    await navigateAndSelectTab(page, "Tests & Marks", "Student", viewport.width);
    await page.locator("main").getByText("Academic Assessments & Examination Records").waitFor({ state: "visible", timeout: 15000 });

    assert.equal(await page.getByRole("button", { name: "+ Create Assessment" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "+ Record Marks" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "+ Create Mock Exam" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Edit Settings" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /Confirm & Issue/i }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Revoke" }).count(), 0);

    const overviewText = await page.locator("main").innerText();
    assert.equal(overviewText.includes("Ananya Verma"), false);
    assert.equal(overviewText.includes("AA-2026-MERIT-MAT-102"), false);

    await page.locator("main").getByRole("button", { name: /Tests & Marks \(/i }).click();
    const testsText = await page.locator("main").innerText();
    assert.equal(testsText.includes("Trigonometric Identities Class Test"), false);
    assert.equal(testsText.includes("evaluated score(s)"), false);
    assert.equal(testsText.includes("Your Status:"), true);

    await page.getByRole("button", { name: /Results & Reports/i }).click();
    const resultsText = await page.locator("main").innerText();
    assert.equal(resultsText.includes("Taha Rahman"), true);
    assert.equal(resultsText.includes("Ananya Verma"), false);
    assert.equal(resultsText.includes("std-102"), false);

    await page.getByRole("button", { name: /Certificate Management/i }).click();
    await page.getByText("Official Certificates Ledger (1)").waitFor({ state: "visible", timeout: 10000 });
    const certText = await page.locator("main").innerText();
    assert.equal(certText.includes("Taha Rahman"), true);
    assert.equal(certText.includes("AA-2026-MERIT-MAT-101"), true);
    assert.equal(certText.includes("Ananya Verma"), false);
    assert.equal(certText.includes("std-102"), false);
    assert.equal(certText.includes("AA-2026-MERIT-MAT-102"), false);
    assert.equal(certText.includes("92%"), false);

    await navigateAndSelectTab(page, "Tests & Marks", "Student", viewport.width, `${BASE_URL}/dashboard?role=student&studentId=std-102`);
    await page.getByRole("button", { name: /Certificate Management/i }).click();
    await page.getByText("Official Certificates Ledger (1)").waitFor({ state: "visible", timeout: 10000 });
    const tamperedText = await page.locator("main").innerText();
    assert.equal(tamperedText.includes("Ananya Verma"), false);
    assert.equal(tamperedText.includes("AA-2026-MERIT-MAT-102"), false);
    await assertNoOverflow(page, `student-exams-${viewport.name}`);
    results.push(`PASS: student ${viewport.name} (own-only results/certs, count=1, no peer leak, URL tamper blocked, no write controls, overflow)`);
    await context.close();
  }

  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addInitScript(() => {
      window.localStorage.setItem(
        "aroushh_cookie_preferences_v1",
        JSON.stringify({ essential: true, functional: true, analytics: false, savedAt: "2026-10-01" })
      );
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => pageErrors.push(`[parent-${viewport.name}] ${err.message}`));

    await loginDemo(page, "parent", "amina.rahman@parent.aroush.in", "parent2026", "Taha Rahman", viewport.width);
    await selectTab(page, "Tests & Marks", viewport.width);
    await page.locator("main").getByText("Ward's Assessment Management").waitFor({ state: "visible", timeout: 15000 });
    await seedPeerCertAndEligiblePeerScore(page);
    await navigateAndSelectTab(page, "Tests & Marks", "Parent", viewport.width);
    await page.locator("main").getByText("Ward's Assessment Management").waitFor({ state: "visible", timeout: 15000 });

    assert.equal(await page.getByRole("button", { name: "+ Create Assessment" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "+ Record Marks" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /Take Mock Exam/i }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /Confirm & Issue/i }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Revoke" }).count(), 0);

    await page.getByRole("button", { name: /Certificate Management/i }).click();
    await page.getByText("Official Certificates Ledger (1)").waitFor({ state: "visible", timeout: 10000 });
    const certText = await page.locator("main").innerText();
    assert.equal(certText.includes("Taha Rahman"), true);
    assert.equal(certText.includes("AA-2026-MERIT-MAT-101"), true);
    assert.equal(certText.includes("Ananya Verma"), false);
    assert.equal(certText.includes("std-102"), false);
    assert.equal(certText.includes("AA-2026-MERIT-MAT-102"), false);

    await navigateAndSelectTab(page, "Tests & Marks", "Parent", viewport.width, `${BASE_URL}/dashboard?role=parent&studentId=std-102`);
    await page.getByRole("button", { name: /Certificate Management/i }).click();
    await page.getByText("Official Certificates Ledger (1)").waitFor({ state: "visible", timeout: 10000 });
    const tamperedText = await page.locator("main").innerText();
    assert.equal(tamperedText.includes("Ananya Verma"), false);
    assert.equal(tamperedText.includes("AA-2026-MERIT-MAT-102"), false);
    await assertNoOverflow(page, `parent-exams-${viewport.name}`);
    results.push(`PASS: parent ${viewport.name} (linked-child only, count=1, no peer leak, URL tamper blocked, no write controls, overflow)`);
    await context.close();
  }

  assert.equal(pageErrors.length, 0, `Page errors detected:\n${pageErrors.join("\n")}`);
  for (const line of results) {
    console.log(line);
  }
  console.log("PHASE 2K.1 BROWSER VERIFICATION PASSED");
} catch (err) {
  if (results.length > 0) console.error("COMPLETED BEFORE FAILURE:\n" + results.join("\n"));
  if (pageErrors.length > 0) console.error("PAGE ERRORS:\n" + pageErrors.join("\n"));
  throw err;
} finally {
  if (browser) await browser.close();
  if (!server.killed) server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 800));
  if (fs.existsSync(DIST_DIR)) {
    fs.rmSync(DIST_DIR, { recursive: true, force: true });
  }
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
