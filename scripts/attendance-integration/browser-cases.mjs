import assert from "node:assert/strict";
import {
  dismissCookieBanner,
  getWardSelect,
  launchHeadlessChromium,
  openSignedInWorkspace,
  selectWorkspaceTab,
  signOutWorkspace,
} from "./browserLauncher.mjs";

export async function verifyBrowser(base, fixture) {
  const browser = await launchHeadlessChromium();
  try {
    for (const width of [1440, 390]) {
      const errors = [];
      const { context, page } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.parent,
        fixture.password,
        { startPath: "/dashboard", verifyPasswordToggle: true, errors }
      );
      await getWardSelect(page, width).waitFor();
      await selectWorkspaceTab(page, "Attendance Record", width);
      await page.getByText("Page Summary", { exact: true }).waitFor();
      await page.getByText("4 Classes", { exact: true }).waitFor();
      await page.getByText("2 Present", { exact: true }).waitFor();
      await page.getByText("No attendance records match the selected filters.").waitFor({ state: "hidden" });
      if (width === 1440) {
        let release;
        let signalHeld;
        let signalFinished;
        let holdNext = true;
        const held = new Promise((resolve) => { signalHeld = resolve; });
        const finished = new Promise((resolve) => { signalFinished = resolve; });
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route("**/api/attendance?**", async (route) => {
          if (holdNext && route.request().url().includes(fixture.accounts.b.studentId)) {
            holdNext = false;
            signalHeld();
            await gate;
            await route.continue().catch(() => {});
            signalFinished();
            return;
          }
          await route.continue();
        });
        await getWardSelect(page, width).selectOption(fixture.accounts.b.studentId);
        await held;
        await getWardSelect(page, width).selectOption(fixture.accounts.a.studentId);
        await page.getByText("4 Classes", { exact: true }).waitFor();
        await page.getByText("2 Present", { exact: true }).waitFor();
        release();
        await finished;
        assert.equal(await page.getByText("0 Present", { exact: true }).count(), 0);
        await page.unroute("**/api/attendance?**");
      }
      await getWardSelect(page, width).selectOption(fixture.accounts.b.studentId);
      await page.getByText("1 Classes", { exact: true }).waitFor();
      await page.getByText("0 Present", { exact: true }).waitFor();
      await page.getByLabel("From Date", { exact: true }).fill("2024-02-29");
      await page.getByLabel("To Date", { exact: true }).fill("2024-02-29");
      await page.getByRole("button", { name: "Apply dates" }).click();
      await page.getByText("No attendance records match the selected filters.").waitFor();
      await dismissCookieBanner(page);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `${process.env.TEMP || "/tmp"}/aroush-account-attendance-${width}.png`, fullPage: true });
      assert.deepEqual(errors, []);
      await context.close();

      const adminErrors = [];
      const { context: adminContext, page: adminPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.admin,
        fixture.password,
        { errors: adminErrors }
      );
      await selectWorkspaceTab(adminPage, "Account", width);
      await adminPage.getByLabel("Teacher name").fill("Browser Teacher");
      await adminPage.getByLabel("Email", { exact: true }).fill(`browser.teacher.${width}@synthetic.example.test`);
      await adminPage.getByRole("button", { name: "Create teacher" }).click();
      await adminPage.getByText("One-time code:", { exact: false }).waitFor();
      await adminPage.getByRole("link", { name: "Set up password" }).click();
      await adminPage.getByRole("heading", { name: "Set up your password" }).waitFor();
      assert.ok(await adminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(adminErrors, []);
      await adminContext.close();

      const studentErrors = [];
      const { context: studentContext, page: studentPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.a,
        fixture.password,
        { errors: studentErrors }
      );
      await selectWorkspaceTab(studentPage, "Attendance Record", width);
      await studentPage.getByText("4 Classes", { exact: true }).waitFor();
      await studentPage.getByText("2 Present", { exact: true }).waitFor();
      assert.equal(await studentPage.getByLabel("Select ward", { exact: true }).count(), 0);
      assert.equal(await studentPage.getByLabel("Select linked child", { exact: true }).count(), 0);
      await signOutWorkspace(studentPage, width);
      assert.deepEqual(studentErrors, []);
      await studentContext.close();
    }
    console.log("PASS: real Chromium student/parent login, child attendance, date filtering, logout, admin teacher provisioning and activation entry at desktop/mobile sizes");
  } finally { await browser.close(); }
}

export async function verifyParityBrowser(base, fixture) {
  const browser = await launchHeadlessChromium();
  try {
    for (const width of [1440, 390]) {
      const parityAdminErrors = [];
      const { context: parityAdminCtx, page: parityAdminPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.admin,
        fixture.password,
        { errors: parityAdminErrors }
      );
      const regAlertCount = await parityAdminPage.getByText("Registration Applications Awaiting Review").count();
      assert.ok(regAlertCount <= 1, `Expected at most 1 pending registration alert, got ${regAlertCount}`);
      await selectWorkspaceTab(parityAdminPage, "Students & Faculty Directory", width);
      await parityAdminPage.getByText(/Active Roll:/).waitFor();
      await selectWorkspaceTab(parityAdminPage, "Examinations", width);
      await parityAdminPage.getByText(/Read-only oversight/).waitFor();
      assert.equal(await parityAdminPage.getByRole("button", { name: "+ Create Assessment" }).count(), 0);
      await parityAdminPage.locator("main").getByRole("button", { name: /Certificates/ }).click();
      await parityAdminPage.getByText("Examination Certificates Not Enabled").waitFor();
      await selectWorkspaceTab(parityAdminPage, "Student Remarks", width);
      await parityAdminPage.getByText("Student Remarks Oversight").waitFor();
      assert.equal(await parityAdminPage.getByText("Post New Student Remark").count(), 0);
      assert.ok(await parityAdminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(parityAdminErrors, []);
      await parityAdminCtx.close();

      const teacherErrors = [];
      const { context: teacherCtx, page: teacherPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.newTeacher,
        fixture.password,
        { errors: teacherErrors }
      );
      await teacherPage.getByText(/Teaching Workspace & Assigned Students/).waitFor();
      await teacherPage.getByText(/Weekly & Scheduled Class Routine/).waitFor();
      await teacherPage.getByText("Academic Modules & Quick Tools").waitFor();
      await selectWorkspaceTab(teacherPage, "Student Remarks", width);
      await teacherPage.getByText("Post New Student Remark").waitFor();
      if (width === 1440) {
        await teacherPage.locator("#remark-body").fill("Parity desktop remark");
        await teacherPage.getByRole("button", { name: "Save Remark" }).click();
        await teacherPage.getByText("Parity desktop remark").waitFor();
      }
      await selectWorkspaceTab(teacherPage, "Test Series & Marks", width);
      await teacherPage.getByText("Faculty Assessment Desk & Examination Ledger").waitFor();
      await teacherPage.locator("main").getByRole("button", { name: /Certificates/ }).click();
      await teacherPage.getByText("Examination Certificates Not Enabled").waitFor();
      if (width === 1440) {
        await teacherPage.getByRole("button", { name: "+ Create Assessment" }).click();
        const createDlg = teacherPage.getByRole("dialog");
        await createDlg.getByPlaceholder(/Class X Mathematics/).fill("Parity Draft Quiz");
        await createDlg.locator('input[type="number"]').fill("25");
        await createDlg.getByRole("button", { name: "Create Assessment", exact: true }).click();
        await teacherPage.locator("main").getByRole("button", { name: /Tests & Marks/ }).click();
        await teacherPage.getByRole("heading", { name: "Parity Draft Quiz" }).waitFor();
        await teacherPage.getByText("Publish Results").first().waitFor();
      }
      assert.ok(await teacherPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(teacherErrors, []);
      await teacherCtx.close();

      const stdParityErrors = [];
      const { context: stdParityCtx, page: stdParityPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.a,
        fixture.password,
        { errors: stdParityErrors }
      );
      await stdParityPage.getByText("Official Fee Receipts").waitFor();
      if (width === 1440) {
        const viewReceiptBtn = stdParityPage.getByRole("button", { name: /View & Print Receipt/ }).first();
        if (await viewReceiptBtn.isVisible().catch(() => false)) {
          await viewReceiptBtn.click();
          await stdParityPage.getByRole("dialog").waitFor();
          await stdParityPage.getByRole("dialog").getByRole("button", { name: /Close/i }).first().click();
        }
      }
      await selectWorkspaceTab(stdParityPage, "Student Remarks", width);
      await stdParityPage.getByText("Faculty Remarks & Feedback").waitFor();
      assert.equal(await stdParityPage.getByText("Post New Student Remark").count(), 0);
      await stdParityPage.getByText("Parity desktop remark").waitFor();
      await selectWorkspaceTab(stdParityPage, "Tests & Marks", width);
      await stdParityPage.getByText("Academic Assessments & Examination Records").waitFor();
      await stdParityPage.getByText("Synthetic assessment").first().waitFor();
      await stdParityPage.locator("main").getByRole("button", { name: /Results & Reports/ }).click();
      await stdParityPage.getByText("18 / 20").first().waitFor();
      assert.equal(await stdParityPage.getByRole("button", { name: "+ Create Assessment" }).count(), 0);
      assert.equal(await stdParityPage.getByText("Parity Draft Quiz").count(), 0);
      assert.ok(await stdParityPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(stdParityErrors, []);
      await stdParityCtx.close();

      const prtParityErrors = [];
      const { context: prtParityCtx, page: prtParityPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        fixture.accounts.parent,
        fixture.password,
        { errors: prtParityErrors }
      );
      await selectWorkspaceTab(prtParityPage, "Student Remarks", width);
      await prtParityPage.getByText(/Ward:/).first().waitFor();
      await prtParityPage.getByText("Parity desktop remark").waitFor();
      await selectWorkspaceTab(prtParityPage, "Tests & Marks", width);
      await prtParityPage.getByText("Ward's Assessment Management & Performance Reports").waitFor();
      await prtParityPage.getByText("Synthetic assessment").first().waitFor();
      assert.equal(await prtParityPage.getByText("Parity Draft Quiz").count(), 0);
      await getWardSelect(prtParityPage, width).selectOption(fixture.accounts.b.studentId);
      await prtParityPage.getByText("Synthetic assessment").waitFor({ state: "hidden" });
      await selectWorkspaceTab(prtParityPage, "Student Remarks", width);
      await prtParityPage.getByText("Parity desktop remark").waitFor({ state: "hidden" });
      assert.ok(await prtParityPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(prtParityErrors, []);
      await prtParityCtx.close();
    }
    console.log("PASS: four-portal server parity (Assessments, Remarks, Overview, Directory badge, un-duplicated alerts, capability gating) at desktop/mobile sizes");
  } finally { await browser.close(); }
}
