import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

export async function launchHeadlessChromium() {
  if (process.env.PLAYWRIGHT_CHANNEL) {
    return chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL });
  }
  try {
    return await chromium.launch({ headless: true });
  } catch {
    for (const executablePath of [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    ]) {
      if (existsSync(executablePath)) {
        return chromium.launch({ headless: true, executablePath });
      }
    }
    return chromium.launch({ headless: true, channel: "chrome" });
  }
}

export async function dismissCookieBanner(page) {
  for (const label of ["Reject Non-Essential", "Essential Only"]) {
    const btn = page.getByRole("button", { name: label });
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await btn.waitFor({ state: "hidden" }).catch(() => {});
      return;
    }
  }
}

export async function waitForWorkspaceHydrated(page, width) {
  await page.waitForSelector(width < 768 ? "#mobile-module-select" : ".dashboard-sidebar-nav button", {
    timeout: 30000,
  });
  await page.waitForFunction(
    () => {
      const h1 = document.querySelector("h1")?.textContent || "";
      return Boolean(document.querySelector(".dashboard-workspace")) && !h1.includes("Sign in required");
    },
    undefined,
    { timeout: 20000 }
  );
}

export async function openSignedInWorkspace(browser, base, width, account, password, options = {}) {
  const {
    startPath = "/login",
    verifyPasswordToggle = false,
    acceptDownloads = false,
    permissions = [],
    errors = null,
  } = options;
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    acceptDownloads,
    ...(permissions.length > 0 ? { permissions } : {}),
  });
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === base ? route.continue() : route.abort()
  );
  const page = await context.newPage();
  if (errors) page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}${startPath}`, { waitUntil: "load" });
  if (startPath !== "/login") await page.waitForURL("**/login**", { timeout: 30000 });
  await dismissCookieBanner(page);
  await page.locator("#signin-identifier").fill(account.identifier);
  await page.locator("#signin-password").fill(password);
  if (verifyPasswordToggle) {
    await page.getByRole("button", { name: "Show password key" }).click();
    assert.equal(await page.locator("#signin-password").getAttribute("type"), "text");
    await page.getByRole("button", { name: "Hide password key" }).click();
  }
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard**", { timeout: 90000 });
  await waitForWorkspaceHydrated(page, width);
  await dismissCookieBanner(page);
  return { context, page };
}

export async function selectWorkspaceTab(page, tabName, width) {
  if (width < 768) {
    await page.selectOption("#mobile-module-select", tabName);
  } else {
    const btn = page.locator(".dashboard-sidebar-nav").getByRole("button", { name: tabName, exact: true });
    await btn.waitFor({ state: "visible", timeout: 15000 });
    await btn.click({ timeout: 15000 });
  }
}

export async function reloadWorkspaceTab(page, tabName, width) {
  await page.reload({ waitUntil: "load" });
  await waitForWorkspaceHydrated(page, width);
  if (tabName) await selectWorkspaceTab(page, tabName, width);
}

export function getWardSelect(page, width) {
  return width < 768
    ? page.getByLabel("Select linked child", { exact: true })
    : page.getByLabel("Select ward", { exact: true });
}

export async function selectOptionMatching(selectLocator, textPart) {
  const opt = selectLocator.locator("option", { hasText: textPart }).first();
  await opt.waitFor({ state: "attached", timeout: 15000 });
  const value = await opt.getAttribute("value");
  assert.ok(value, `No option matching "${textPart}"`);
  await selectLocator.selectOption(value);
}

export async function signOutWorkspace(page, width) {
  await dismissCookieBanner(page);
  if (width < 768) {
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await page.getByRole("button", { name: "Sign Out", exact: true }).click();
  } else {
    await page.locator(".dashboard-sidebar-footer").getByRole("button", { name: "Sign out", exact: true }).click();
  }
  await page.waitForURL("**/login**", { timeout: 30000 });
}
