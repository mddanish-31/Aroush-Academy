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
