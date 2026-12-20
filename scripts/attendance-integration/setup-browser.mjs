import assert from "node:assert/strict";
import {
  getWardSelect,
  launchHeadlessChromium,
  openSignedInWorkspace,
  reloadWorkspaceTab,
  selectOptionMatching,
  selectWorkspaceTab,
} from "./browserLauncher.mjs";

export async function verifySetupBrowser(base, fixture) {
  const browser = await launchHeadlessChromium();
  try {
    for (const width of [1440, 390]) {
      const contexts = [];
      const open = async (account) => {
        const result = await openSignedInWorkspace(browser, base, width, account, fixture.password);
        contexts.push(result.context);
        return result.page;
      };
      try {
        const admin = await open(fixture.accounts.admin);
        await selectWorkspaceTab(admin, "Academic Setup & Batches", width);
        await admin.getByRole("heading", { name: "Academic Setup & Master Catalogs" }).waitFor();

        await admin.getByRole("tab", { name: /^Classes / }).click();
        await admin.getByRole("button", { name: "+ Add Class", exact: true }).click();
        const classDialog = admin.getByRole("dialog", { name: "Add Class" });
        await classDialog.getByLabel("Name", { exact: true }).fill("Duplicate browser class");
        await classDialog.getByLabel("Code", { exact: true }).fill("SYN-ADV");
        await classDialog.getByRole("button", { name: "Add Class", exact: true }).click();
        await admin.getByRole("alert").getByText('A class with code "SYN-ADV" already exists.').waitFor();
        await classDialog.getByRole("button", { name: "Cancel", exact: true }).click();
        await classDialog.waitFor({ state: "hidden" });
        assert.equal(await admin.getByRole("region", { name: "Academic class catalog table" }).getByText("Duplicate browser class").count(), 0);

        await admin.getByRole("tab", { name: /^Classroom Batches / }).click();
        await admin.getByRole("button", { name: "+ Create New Batch", exact: true }).click();
        const createBatchDialog = admin.getByRole("dialog", { name: "Create Batch" });
        await createBatchDialog.getByLabel("Batch name", { exact: true }).fill(`Browser Batch ${width}`);
        await createBatchDialog.locator("label", { hasText: "Class" }).locator("select").selectOption({ label: "Synthetic Advanced" });
        await createBatchDialog.locator("label", { hasText: "Board" }).locator("select").selectOption({ label: "Synthetic Board" });
        await createBatchDialog.locator("label", { hasText: "Subject" }).locator("select").selectOption({ label: "Synthetic Subject" });
        const teacherSelect = createBatchDialog.locator("label", { hasText: "Qualified teacher" }).locator("select");
        await teacherSelect.locator("option", { hasText: "Synthetic Teacher" }).waitFor({ state: "attached", timeout: 15000 });
        await teacherSelect.selectOption({ label: "Synthetic Teacher" });
        await createBatchDialog.getByLabel("Capacity (1-500)", { exact: true }).fill("12");
        await createBatchDialog.getByRole("button", { name: "Create Batch", exact: true }).click();
        await createBatchDialog.waitFor({ state: "hidden" });
        await admin.getByRole("region", { name: "Academic batches table" }).getByText(`Browser Batch ${width}`, { exact: true }).waitFor();

        await selectWorkspaceTab(admin, "Students & Faculty Directory", width);
        await admin.getByRole("heading", { name: "Students & Faculty Directory", exact: true }).waitFor();
        await admin.locator("tr", { hasText: "Test Child a" }).first().getByRole("button", { name: /Manage|Selected/ }).click();
        const batchSelect = admin.getByLabel("Enroll Batch", { exact: true });
        await selectOptionMatching(batchSelect, `Browser Batch ${width}`);
        await admin.getByLabel("Monthly Fee (INR)", { exact: true }).fill("1200");
        await admin.getByRole("button", { name: "Enroll Student", exact: true }).click();
        await admin.locator("strong", { hasText: `Browser Batch ${width}` }).first().waitFor();

        const teacher = await open(fixture.accounts.newTeacher);
        await selectWorkspaceTab(teacher, "My Students", width);
        const teacherBatchRow = teacher.locator("tr", { hasText: `Browser Batch ${width}` }).filter({ hasText: "Test Child a" });
        await teacherBatchRow.first().waitFor();
        await teacherBatchRow.getByText("TEST-a", { exact: false }).first().waitFor();

        const student = await open(fixture.accounts.a);
        await selectWorkspaceTab(student, "Enrolled Subjects", width);
        await student.locator("tr", { hasText: `Browser Batch ${width}` }).first().waitFor();

        const parent = await open(fixture.accounts.parent);
        await selectWorkspaceTab(parent, "Child's Subjects", width);
        const parentBatchRow = parent.locator("tr", { hasText: `Browser Batch ${width}` }).first();
        await parentBatchRow.waitFor();
        await getWardSelect(parent, width).selectOption(fixture.accounts.b.studentId);
        await parentBatchRow.waitFor({ state: "hidden" });
        await getWardSelect(parent, width).selectOption(fixture.accounts.a.studentId);
        await parentBatchRow.waitFor();
        assert.ok(await parent.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        await reloadWorkspaceTab(admin, "Academic Setup & Batches", width);
        await admin.getByRole("heading", { name: "Academic Setup & Master Catalogs" }).waitFor();
        await admin.getByRole("region", { name: "Academic batches table" }).getByText(`Browser Batch ${width}`, { exact: true }).waitFor();
        assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } finally { for (const context of contexts) await context.close(); }
    }
    console.log("PASS: real Chromium admin batch and enrollment persist for independent teacher, student and parent sessions at desktop/mobile sizes");
  } finally { await browser.close(); }
}