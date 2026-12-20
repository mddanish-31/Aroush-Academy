import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const PORT = Number(process.env.PHASE2IC_PORT || "3095");
const BASE_URL = `http://localhost:${PORT}`;
const DIST_DIR = ".next-qa-phase2ic";
const tsconfigPath = path.resolve(process.cwd(), "tsconfig.json");
const originalTsconfig = fs.readFileSync(tsconfigPath, "utf8");
const CONSENT = JSON.stringify({
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
  consented: true,
});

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
  await page.waitForTimeout(250);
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

function buildSeedNotices() {
  return Array.from({ length: 115 }, (_, idx) => {
    const num = String(idx + 1).padStart(3, "0");
    const day = 1 + Math.floor(idx / 5);
    const staffOnly = idx < 10;
    const isHolidayPage2 = idx === 10;
    return {
      id: `not-pag-${num}`,
      title: isHolidayPage2 ? `Holiday Schedule Notice ${num}` : `Paginated Notice ${num}`,
      content: `Official circular details ${num}.`,
      date: isHolidayPage2 ? "2026-08-01" : `2026-09-${String(day).padStart(2, "0")}`,
      author: "Academy Admin",
      targetRoles: staffOnly
        ? ["academy-admin", "teacher"]
        : ["academy-admin", "teacher", "student", "parent"],
      priority: staffOnly ? "urgent" : "normal",
      category: isHolidayPage2 ? "Holiday" : "Academic",
    };
  });
}

function buildSeedMaterials() {
  return [
    {
      id: "mat-pag-wide",
      title: "All Classes Wide Paginated Python",
      description: "Older institution-wide guide located on page 2.",
      subject: "Computer Science",
      classGrade: "All Classes",
      type: "PDF Notes",
      batchId: "All Batches",
      batchName: "All Classes - All Batches",
      teacherId: "tch-azhar",
      uploadedBy: "Azhar Sir",
      date: "2026-08-01",
      status: "published",
      audience: "all",
      institutionWide: true,
      attachmentName: "python-wide.pdf",
      attachmentType: "application/pdf",
      attachmentSize: 2048,
    },
    ...Array.from({ length: 114 }, (_, idx) => {
      const num = String(idx + 1).padStart(3, "0");
      const day = 1 + Math.floor(idx / 5);
      const isCommerceOnly = idx < 2;
      const isDraft = idx >= 2 && idx < 6;
      return {
        id: `mat-pag-${num}`,
        title: `Mass Study Material ${num}`,
        description: `Reference sheet ${num}`,
        subject: isCommerceOnly ? "Accountancy" : "Mathematics",
        classGrade: isCommerceOnly ? "XII (Commerce)" : "IX-X",
        type: "PDF Notes",
        batchId: isCommerceOnly ? "btc-com" : "btc-alpha",
        batchName: isCommerceOnly ? "Batch Commerce (Class XII)" : "Batch Alpha (Class IX-X)",
        teacherId: "tch-azhar",
        uploadedBy: "Azhar Sir",
        date: `2026-09-${String(day).padStart(2, "0")}`,
        status: isDraft ? "draft" : "published",
        audience: "all",
        institutionWide: false,
        attachmentName: `mat-${num}.pdf`,
        attachmentType: "application/pdf",
        attachmentSize: 1024,
      };
    }),
  ];
}

async function openDemoSession(browser, role, cred, viewport) {
  const notices = buildSeedNotices();
  const materials = buildSeedMaterials();
  const context = await browser.newContext({ viewport });
  await context.addInitScript(
    ({ consent, noticesJson, materialsJson }) => {
      window.localStorage.setItem("aroushh_cookie_preferences_v1", consent);
      if (!window.localStorage.getItem("aroush_demo_notices_v1")) {
        window.localStorage.setItem("aroush_demo_notices_v1", noticesJson);
      }
      if (!window.localStorage.getItem("aroush_demo_study_materials_v1")) {
        window.localStorage.setItem("aroush_demo_study_materials_v1", materialsJson);
      }
    },
    {
      consent: CONSENT,
      noticesJson: JSON.stringify(notices),
      materialsJson: JSON.stringify(materials),
    }
  );
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  await page.goto(`${BASE_URL}/login?role=${role}`, { waitUntil: "load" });
  await page.waitForSelector(`button:has-text("Sign In as ${cred.roleLabel}")`, { timeout: 30000 });
  await page.fill("#signin-identifier", cred.identifier);
  await page.fill("#signin-password", cred.password);
  await page.click(`button[type='submit']:has-text("Sign In as")`);
  await page.waitForURL("**/dashboard**", { timeout: 45000 });
  await page.waitForSelector(viewport.width < 768 ? "#mobile-module-select" : "aside nav button", { timeout: 30000 });
  await page.waitForTimeout(400);

  return { context, page, pageErrors, consoleErrors };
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
  assert.ok(ready, `Demo dev server failed to start:\n${serverOutput.slice(-1200)}`);
  browser = await launchBrowser();

  {
    const { context, page, pageErrors, consoleErrors } = await openDemoSession(
      browser,
      "academy-admin",
      {
        identifier: "admin@aroushacademy.in",
        password: "admin2026",
        roleLabel: "Academy Admin",
      },
      { width: 1440, height: 900 }
    );

    await selectTab(page, "Notices & Circulars", 1440);
    await page.getByText("100 Loaded", { exact: true }).waitFor({ timeout: 15000 });
    assert.equal(await page.locator("main article").count(), 100, "Admin initial notice page must render 100 notices");
    await page.getByRole("button", { name: "Load more notices" }).waitFor({ timeout: 10000 });
    assert.equal(await page.getByText(/All \d+ authorized notices loaded\./).count(), 0);

    await page.getByRole("tab", { name: /^Holiday/ }).click();
    await page.getByText("No loaded notices in this category yet", { exact: true }).waitFor({ timeout: 10000 });
    const loadMoreNoticesBtn = page.getByRole("button", { name: "Load more notices" });
    await loadMoreNoticesBtn.waitFor({ timeout: 10000 });
    await loadMoreNoticesBtn.evaluate((el) => {
      el.click();
      el.click();
    });

    await page.getByRole("heading", { name: "Holiday Schedule Notice 011", exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole("tab", { name: /^All Notices/ }).click();
    await page.getByText("All 115 authorized notices loaded.", { exact: true }).waitFor({ timeout: 15000 });
    await page.getByText("115 Total", { exact: true }).waitFor({ timeout: 10000 });
    assert.equal(await page.getByRole("button", { name: "Load more notices" }).count(), 0);

    const noticeHeadings = await page.locator("main article h3").allInnerTexts();
    assert.equal(noticeHeadings.length, 115);
    assert.equal(new Set(noticeHeadings).size, 115, "Loaded notices across pages must have zero duplicates");

    await page.getByRole("button", { name: "Publish Notice" }).click();
    await page.fill("#notice-title", "Phase 2I2C Live Pagination Notice");
    await page.fill("#notice-content", "Verified freshly published notice with 115+ notices loaded.");
    await page.getByRole("button", { name: "Broadcast Notice" }).click();
    await page.getByRole("heading", { name: "Phase 2I2C Live Pagination Notice", exact: true }).waitFor({ timeout: 15000 });
    await page.getByText("100 Loaded", { exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "Load more notices" }).click();
    await page.getByText("All 116 authorized notices loaded.", { exact: true }).waitFor({ timeout: 15000 });
    const postPublishHeadings = await page.locator("main article h3").allInnerTexts();
    assert.equal(postPublishHeadings.length, 116);
    assert.equal(new Set(postPublishHeadings).size, 116);
    await checkAxe(page, "Admin Notices Pagination @ 1440px");

    await page.setViewportSize({ width: 390, height: 844 });
    await checkAxe(page, "Admin Notices Pagination @ 390x844");
    const noticeMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    assert.equal(noticeMobileOverflow, false, "Notices pagination must not overflow horizontally at 390px");
    await page.setViewportSize({ width: 1440, height: 900 });
    console.log("PASS: Admin Notices Demo pagination (>100), category filter + Load More, rapid dblclick dedup, publish, mobile & Axe verified");

    await selectTab(page, "Study Materials", 1440);
    await page.getByText("Loaded Resources", { exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Load more study materials" }).waitFor({ timeout: 10000 });
    assert.equal(await page.getByText(/All \d+ authorized study materials loaded\./).count(), 0);

    await page.fill("input[aria-label='Search study materials']", "All Classes Wide Paginated Python");
    await page.getByText("No loaded study materials match your current filters", { exact: true }).waitFor({ timeout: 10000 });
    const loadMoreMatBtn = page.getByRole("button", { name: "Load more study materials" });
    await loadMoreMatBtn.evaluate((el) => {
      el.click();
      el.click();
    });

    await page.getByRole("heading", { name: "All Classes Wide Paginated Python", exact: true }).waitFor({ timeout: 15000 });
    await page.getByText("All 115 authorized study materials loaded.", { exact: true }).waitFor({ timeout: 15000 });
    await page.getByText("Visible Resources", { exact: true }).waitFor({ timeout: 10000 });
    assert.equal(await page.getByRole("button", { name: "Load more study materials" }).count(), 0);

    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await page.getByText(/\(Page 1 of 13\)/).waitFor({ timeout: 10000 });
    const seenMatTitles = [];
    for (let p = 1; p <= 13; p += 1) {
      const titles = await page.locator("main article h3").allInnerTexts();
      seenMatTitles.push(...titles);
      if (p < 13) {
        await page.getByRole("button", { name: "Next", exact: true }).click();
        await page.getByText(new RegExp(`\\(Page ${p + 1} of 13\\)`)).waitFor({ timeout: 10000 });
      }
    }
    assert.equal(seenMatTitles.length, 115);
    assert.equal(new Set(seenMatTitles).size, 115, "Study Materials pagination across all 13 UI sub-pages must have 0 duplicates");

    await page.getByRole("button", { name: "Upload Study Material" }).click();
    const uModal = page.locator("[role='dialog'][aria-labelledby='upload-material-modal-title']");
    await uModal.locator("#upload-material-title").fill("Phase 2I2C Fresh Demo Material");
    await uModal.locator("#upload-material-faculty").selectOption("tch-azhar");
    await uModal.locator("#upload-material-notes").fill("Added after Load More all.");
    await uModal.getByRole("button", { name: "Publish Material" }).click();
    await uModal.waitFor({ state: "hidden", timeout: 15000 });
    await page.getByRole("heading", { name: "Phase 2I2C Fresh Demo Material", exact: true }).waitFor({ timeout: 15000 });
    await page.getByText("Loaded Resources", { exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "Load more study materials" }).click();
    await page.getByText("All 116 authorized study materials loaded.", { exact: true }).waitFor({ timeout: 15000 });
    await checkAxe(page, "Admin Study Materials Pagination @ 1440px");

    await page.setViewportSize({ width: 390, height: 844 });
    await checkAxe(page, "Admin Study Materials Pagination @ 390x844");
    const matMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    assert.equal(matMobileOverflow, false, "Study Materials pagination must not overflow horizontally at 390px");

    assert.equal(pageErrors.length, 0, `Admin had pageErrors: ${pageErrors.join("; ")}`);
    assert.equal(consoleErrors.length, 0, `Admin had consoleErrors: ${consoleErrors.join("; ")}`);
    await context.close();
    console.log("PASS: Admin Study Materials Demo pagination (>100), empty-filter Load More, 115 dedup, upload, mobile & Axe verified");
  }

  for (const roleCfg of [
    {
      role: "teacher",
      identifier: "azhar.maths@aroush.academy",
      password: "teacher2026",
      roleLabel: "Teacher Portal",
      noticesTab: "Notices",
      expectedNoticesTotal: 115,
      expectedMaterialsTotal: 115,
      mustHideStaffNotice: false,
      mustHideDraftOrCommerce: false,
    },
    {
      role: "student",
      identifier: "taha.rahman@student.aroush.in",
      password: "student2026",
      roleLabel: "Student Workspace",
      noticesTab: "Notices & Circulars",
      expectedNoticesTotal: 105,
      expectedMaterialsTotal: 109,
      mustHideStaffNotice: true,
      mustHideDraftOrCommerce: true,
    },
    {
      role: "parent",
      identifier: "amina.rahman@parent.aroush.in",
      password: "parent2026",
      roleLabel: "Parent Oversight",
      noticesTab: "Notices & Circulars",
      expectedNoticesTotal: 105,
      expectedMaterialsTotal: 109,
      mustHideStaffNotice: true,
      mustHideDraftOrCommerce: true,
    },
  ]) {
    const { context, page, pageErrors, consoleErrors } = await openDemoSession(
      browser,
      roleCfg.role,
      roleCfg,
      { width: 1440, height: 900 }
    );

    await selectTab(page, roleCfg.noticesTab, 1440);
    await page.getByText("100 Loaded", { exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Load more notices" }).click();
    await page.getByText(`All ${roleCfg.expectedNoticesTotal} authorized notices loaded.`, { exact: true }).waitFor({ timeout: 15000 });
    const nTitles = await page.locator("main article h3").allInnerTexts();
    assert.equal(nTitles.length, roleCfg.expectedNoticesTotal);
    assert.equal(new Set(nTitles).size, roleCfg.expectedNoticesTotal);
    if (roleCfg.mustHideStaffNotice) {
      assert.equal(nTitles.includes("Paginated Notice 001"), false, `${roleCfg.role} must not see staff-only notice 001`);
    }

    await selectTab(page, "Study Materials", 1440);
    await page.getByText("Loaded Resources", { exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Load more study materials" }).click();
    await page.getByText(`All ${roleCfg.expectedMaterialsTotal} authorized study materials loaded.`, { exact: true }).waitFor({ timeout: 15000 });
    await page.fill("input[aria-label='Search study materials']", "All Classes Wide Paginated Python");
    await page.getByRole("heading", { name: "All Classes Wide Paginated Python", exact: true }).waitFor({ timeout: 10000 });
    if (roleCfg.mustHideDraftOrCommerce) {
      await page.fill("input[aria-label='Search study materials']", "Mass Study Material 001");
      await page.getByText("No matching study materials", { exact: true }).waitFor({ timeout: 10000 });
      await page.fill("input[aria-label='Search study materials']", "Mass Study Material 003");
      await page.getByText("No matching study materials", { exact: true }).waitFor({ timeout: 10000 });
    }
    await checkAxe(page, `${roleCfg.role} Study Materials Pagination @ 1440px`);

    assert.equal(pageErrors.length, 0, `${roleCfg.role} had pageErrors: ${pageErrors.join("; ")}`);
    assert.equal(consoleErrors.length, 0, `${roleCfg.role} had consoleErrors: ${consoleErrors.join("; ")}`);
    await context.close();
    console.log(`PASS: ${roleCfg.role} Notices (${roleCfg.expectedNoticesTotal}) & Study Materials (${roleCfg.expectedMaterialsTotal}) pagination + RBAC + Axe verified`);
  }
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  fs.rmSync(path.resolve(process.cwd(), DIST_DIR), { recursive: true, force: true });
  fs.writeFileSync(tsconfigPath, originalTsconfig, "utf8");
}
