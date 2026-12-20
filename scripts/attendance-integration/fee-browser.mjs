import assert from "node:assert/strict";
import {
  launchHeadlessChromium,
  openSignedInWorkspace,
  reloadWorkspaceTab,
  selectOptionMatching,
  selectWorkspaceTab,
} from "./browserLauncher.mjs";

export async function verifyFeeBrowser(base, fixture) {
  const browser = await launchHeadlessChromium();
  try {
    for (const width of [1440, 390]) {
      const contexts = [];
      const open = async (account) => {
        const result = await openSignedInWorkspace(browser, base, width, account, fixture.password, {
          acceptDownloads: true,
          permissions: ["clipboard-read", "clipboard-write"],
        });
        contexts.push(result.context);
        return result.page;
      };
      try {
        const admin = await open(fixture.accounts.admin);
        await admin.getByRole("heading", { name: "Academy Financial Control & Subject-Wise Fee Management" }).waitFor();
        const createCard = admin.locator(".surface-card").filter({
          has: admin.getByRole("heading", { name: "Create Fee Obligation", exact: true }),
        });
        await selectOptionMatching(createCard.locator("label", { hasText: "Enrollment" }).locator("select"), "Test Child a");
        await createCard.getByLabel("Period", { exact: true }).fill(`Browser Fee ${width}`);
        await createCard.getByLabel("Amount in rupees", { exact: true }).fill("90.00");
        await createCard.getByRole("button", { name: "Create obligation", exact: true }).click();
        await admin.getByRole("region", { name: "Fee obligations table" }).getByText(`Browser Fee ${width}`, { exact: false }).waitFor();

        await admin.getByRole("tab", { name: "Cash & Adjustments", exact: true }).click();
        const cashCard = admin.locator(".surface-card").filter({
          has: admin.getByRole("heading", { name: "Record cash collection", exact: true }),
        });
        await selectOptionMatching(cashCard.locator("label", { hasText: "Obligation" }).locator("select"), `Browser Fee ${width}`);
        await cashCard.getByLabel("Collected amount in rupees", { exact: true }).fill("30.00");
        await cashCard.getByRole("button", { name: "Issue cash receipt", exact: true }).click();
        await admin.getByText(/Cash payment recorded \(₹30\.00\)/i).waitFor();

        const student = await open(fixture.accounts.a);
        await selectWorkspaceTab(student, "Fee Receipts & History", width);
        const card = student.locator(".surface-card").filter({
          has: student.getByRole("heading", { name: `Browser Fee ${width}`, exact: true }),
        });
        await card.getByText("Balance ₹60.00", { exact: false }).waitFor();
        await student.getByRole("region", { name: "Student receipts table" }).locator("tr", { hasText: /FEE-\d{4}-\d{6}/ }).filter({ hasText: "₹30.00" }).first().waitFor();
        const qr = card.getByRole("img", { name: /UPI QR/ });
        const qrResponse = await student.request.get(new URL(await qr.getAttribute("src"), base).toString());
        assert.equal(qrResponse.status(), 200);
        assert.match(await qrResponse.text(), /<svg/);
        assert.match(await card.getByRole("link", { name: /Open in UPI app/ }).getAttribute("href"), /^upi:\/\/pay\?pa=fixture%40upi.test&pn=Synthetic/);
        const download = student.waitForEvent("download");
        await card.getByRole("link", { name: "Download QR", exact: true }).click();
        assert.match((await download).suggestedFilename(), /aroush-fee-qr.svg/);
        await card.getByRole("button", { name: "Copy UPI ID", exact: true }).click();
        await card.getByText("UPI ID copied.").waitFor();
        await student.evaluate(() => {
          try {
            Object.defineProperty(navigator, "clipboard", {
              value: { writeText: async () => { throw new Error("denied"); } },
              configurable: true,
            });
          } catch {
            navigator.clipboard.writeText = async () => { throw new Error("denied"); };
          }
        });
        await card.getByRole("button", { name: "Copy UPI ID", exact: true }).click();
        await card.getByText("Could not copy automatically.", { exact: false }).waitFor();

        const parent = await open(fixture.accounts.parent);
        await selectWorkspaceTab(parent, "Fee Receipts & Ledger", width);
        const parentCard = parent.locator(".surface-card").filter({
          has: parent.getByRole("heading", { name: `Browser Fee ${width}`, exact: true }),
        });
        await parentCard.getByText("Balance ₹60.00", { exact: false }).waitFor();
        await parentCard.getByLabel(/Intended amount in rupees/).fill("20.00");
        await parentCard.getByLabel("UPI reference", { exact: true }).fill(`BROWSER-${width}`);
        await parentCard.getByRole("button", { name: "Submit for review", exact: true }).click();
        await parentCard.getByText(`UPI Ref BROWSER-${width}: ₹20.00`, { exact: false }).waitFor();
        await parentCard.getByText("Balance ₹60.00", { exact: false }).waitFor();

        await reloadWorkspaceTab(admin, "Overview & Fee Ledger", width);
        await admin.getByRole("tab", { name: /^UPI Review Queue / }).click();
        const pending = admin.locator(".server-list-row").filter({ hasText: `Reference: BROWSER-${width}` });
        await pending.getByText("Do not approve based only", { exact: false }).waitFor();
        await pending.getByLabel("I checked settlement in the receiving account", { exact: true }).check();
        await pending.getByRole("button", { name: "Verify and issue receipt", exact: true }).click();
        await pending.waitFor({ state: "hidden" });

        await reloadWorkspaceTab(parent, "Fee Receipts & Ledger", width);
        await parent.locator(".surface-card").filter({
          has: parent.getByRole("heading", { name: `Browser Fee ${width}`, exact: true }),
        }).getByText("Balance ₹40.00", { exact: false }).waitFor();
        assert.ok(await parent.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } finally { for (const context of contexts) await context.close(); }
    }
    console.log("PASS: authenticated Chromium desktop/mobile fee obligation, cash receipt, parent UPI review, QR download, clipboard success/failure and scoped balances; UPI app link inspected, not executed");
  } finally { await browser.close(); }
}
