import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { freePort, startDatabase } from "./attendance-integration/runtime.mjs";
import { launchHeadlessChromium } from "./attendance-integration/browserLauncher.mjs";
import { createFixtures } from "./attendance-integration/fixtures.mjs";
import { initialCmsContent } from "../src/lib/cms/content";
import { readValidatedSnapshot, writeSnapshotFiles } from "../src/lib/cms/sync/snapshot";
import { verifyGeneratedContentIntegrity } from "../src/lib/cms/sync/sourceExport";
import { hasLocalMediaAsset } from "../src/lib/cms/sync/mediaSync";

const execFileAsync = promisify(execFile);

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);

function createWorkspaceCopy(root) {
  const project = join(root, "app");
  let workDir = project;
  let localTempApp = null;
  const populateApp = (targetDir) => {
    mkdirSync(targetDir, { recursive: true });
    cpSync(resolve("src"), join(targetDir, "src"), { recursive: true });
    cpSync(resolve("package.json"), join(targetDir, "package.json"));
    const tsconfig = join(targetDir, "tsconfig.json");
    const tsconfigData = JSON.parse(readFileSync("tsconfig.json", "utf8"));
    tsconfigData.compilerOptions.incremental = false;
    writeFileSync(tsconfig, JSON.stringify(tsconfigData));
  };

  try {
    mkdirSync(project, { recursive: true });
    symlinkSync(resolve("node_modules"), join(project, "node_modules"), process.platform === "win32" ? "junction" : "dir");
    populateApp(project);
  } catch (error) {
    if (error && error.code === "EPERM") {
      rmSync(project, { recursive: true, force: true });
      localTempApp = resolve(`.tmp-pg-app-cms-${process.pid}-${Date.now()}`);
      workDir = localTempApp;
      populateApp(workDir);
    } else {
      throw error;
    }
  }
  return { workDir, localTempApp };
}

async function configureAppNextConfig(workDir) {
  const { default: baseConfig } = await import("../next.config.ts");
  writeFileSync(
    join(workDir, "next.config.mjs"),
    `export default ${JSON.stringify({
      ...baseConfig,
      distDir: ".next",
      serverExternalPackages: ["@neondatabase/serverless", "ws"],
      typescript: { tsconfigPath: "./tsconfig.json" },
    })};\n`
  );
}

async function startCmsServer({ runtime, workDir, syncDir, mediaDir, dbMode = "connected", simulateExportFailure = false, logName }) {
  const httpPort = await freePort();
  const closedPort = dbMode === "unreachable" ? await freePort() : 0;
  const configPath = join(runtime.root, `cms-config-${httpPort}.json`);
  writeFileSync(
    configPath,
    JSON.stringify({
      appUrl: runtime.appUrl,
      proxyPort: runtime.proxyPort,
      closedPort,
      httpPort,
      workDir,
      dbMode,
    }),
    { mode: 0o600 }
  );

  mkdirSync(resolve("qa-output"), { recursive: true });
  const logPath = resolve(`qa-output/${logName}.log`);
  const log = createWriteStream(logPath, { mode: 0o600 });

  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    APPDATA: process.env.APPDATA,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    SYSTEMROOT: process.env.SYSTEMROOT,
    SystemDrive: process.env.SystemDrive,
    USERPROFILE: process.env.USERPROFILE,
    ComSpec: process.env.ComSpec,
    PRIVATE_STORAGE_DIR: join(runtime.root, "private-storage"),
    FILE_SIGNING_SECRET: "synthetic-cms-sync-secret",
    CMS_SYNC_DIR: syncDir,
    CMS_MEDIA_DIR: mediaDir,
    CMS_CONTENT_GENERATED_DIR: process.env.CMS_CONTENT_GENERATED_DIR,
    CMS_SIMULATE_EXPORT_FAILURE: simulateExportFailure ? "1" : "0",
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_AUTH_MODE: "server",
    TZ: "UTC",
    LOCAL_CMS_TEST_CONFIG: configPath,
    NODE_OPTIONS: `--import ${pathToFileURL(resolve("scripts/cms-sync-driver.mjs")).href}`,
  };
  if (dbMode !== "unset") {
    env.DATABASE_URL = runtime.appUrl;
    env.DATABASE_URL_UNPOOLED = runtime.appUrl;
    env.TEST_DATABASE_URL = runtime.appUrl;
  }

  let capturedStdout = "";
  const child = spawn(process.execPath, [resolve("scripts/cms-sync-http.mjs")], {
    cwd: workDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => {
    const str = chunk.toString();
    capturedStdout += str;
    log.write(str);
  });
  child.stderr.on("data", (chunk) => {
    log.write(chunk.toString());
  });

  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
      await new Promise((resolveExit) => {
        const timeout = setTimeout(() => child.kill("SIGKILL"), 10000);
        child.once("exit", () => {
          clearTimeout(timeout);
          resolveExit();
        });
      });
    }
    log.end();
  };

  try {
    await new Promise((resolveReady, reject) => {
      const timeout = setTimeout(() => reject(new Error(`CMS Next.js startup timed out; see ${logPath}`)), 120000);
      child.stdout.on("data", (chunk) => {
        if (chunk.toString().includes("CMS_LOCAL_READY")) {
          clearTimeout(timeout);
          resolveReady();
        }
      });
      child.once("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
      child.once("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`CMS Next.js exited ${code}; see ${logPath}`));
      });
    });
    return {
      baseUrl: `http://127.0.0.1:${httpPort}`,
      configPath,
      getStdout: () => capturedStdout,
      stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

async function loginApi(baseUrl, identifier, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: baseUrl },
    body: JSON.stringify({ identifier, password }),
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(res.status, 200, `Expected 200 login for ${identifier}, got ${res.status}`);
  const cookie = res.headers.get("set-cookie");
  assert.ok(cookie, "Login must set cookie");
  return cookie.split(";")[0];
}

async function loginBrowser(page, baseUrl, identifier, password, targetUrl) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(
    () => {
      const el = document.querySelector("#signin-password");
      return Boolean(el && Object.keys(el).some((k) => k.startsWith("__reactProps")));
    },
    null,
    { timeout: 30000 }
  );
  const cookieChoice = page.getByRole("button", { name: "Reject Non-Essential" });
  if (await cookieChoice.isVisible().catch(() => false)) {
    await cookieChoice.click();
  }
  await page.getByRole("textbox", { name: "Email Address or Mobile Phone" }).fill(identifier);
  await page.locator("#signin-password").fill(password);
  const [loginRes] = await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/auth/login") && res.request().method() === "POST", {
      timeout: 20000,
    }),
    page.getByRole("button", { name: "Sign in", exact: true }).click(),
  ]);
  assert.equal(loginRes.status(), 200, "Browser login form must receive 200 from /api/auth/login");
  await page.waitForURL("**/dashboard**", { timeout: 30000 });
  if (targetUrl) {
    await page.goto(`${baseUrl}${targetUrl}`, { waitUntil: "load", timeout: 45000 });
  }
}

async function authedJson(baseUrl, cookie, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      cookie,
      Origin: baseUrl,
      ...(options.body && typeof options.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(options.headers ?? {}),
    },
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function runCli(command, configPath, syncDir, mediaDir, runtime) {
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      ["--conditions=react-server", "--import", "tsx", resolve("scripts/cms-sync.ts"), command],
      {
        cwd: resolve("."),
        env: {
          ...process.env,
          CMS_SYNC_DIR: syncDir,
          CMS_MEDIA_DIR: mediaDir,
          CMS_CONTENT_GENERATED_DIR: process.env.CMS_CONTENT_GENERATED_DIR,
          LOCAL_CMS_TEST_CONFIG: configPath,
          DATABASE_URL: runtime.appUrl,
          DATABASE_URL_UNPOOLED: runtime.appUrl,
          TEST_DATABASE_URL: runtime.appUrl,
          NODE_OPTIONS: `--import ${pathToFileURL(resolve("scripts/cms-sync-driver.mjs")).href}`,
        },
        timeout: 30000,
      }
    );
    return { code: 0, stdout, stderr };
  } catch (err) {
    return {
      code: typeof err?.code === "number" ? err.code : 1,
      stdout: String(err?.stdout ?? ""),
      stderr: String(err?.stderr ?? ""),
    };
  }
}

const runtime = await startDatabase();
const syncDir = join(runtime.root, "generated-cms");
const mediaDir = join(runtime.root, "persistent-media");
mkdirSync(syncDir, { recursive: true });
mkdirSync(mediaDir, { recursive: true });

process.env.CMS_SYNC_DIR = syncDir;
process.env.CMS_MEDIA_DIR = mediaDir;

const { workDir, localTempApp } = createWorkspaceCopy(runtime.root);
const generatedContentDir = join(workDir, "src", "content", "generated");
mkdirSync(generatedContentDir, { recursive: true });
process.env.CMS_CONTENT_GENERATED_DIR = generatedContentDir;
await configureAppNextConfig(workDir);

let server = null;
let browser = null;

try {
  await migrate(drizzle(runtime.pool), { migrationsFolder: "./drizzle" });
  await runtime.pool.query(`CREATE ROLE attendance_app LOGIN PASSWORD '${runtime.password}'`);
  await runtime.pool.query("GRANT USAGE ON SCHEMA public TO attendance_app");
  await runtime.pool.query("GRANT SELECT ON ALL TABLES IN SCHEMA public TO attendance_app");
  await runtime.pool.query(
    "GRANT INSERT, UPDATE, DELETE ON cms_documents, cms_revisions, cms_pages, cms_media_assets, settings, sessions, login_attempts TO attendance_app"
  );
  await runtime.pool.query(
    "GRANT INSERT ON users, students, parents, parent_student_links, registrations, teachers, password_reset_tokens, audit_logs, enrollments TO attendance_app"
  );
  await runtime.pool.query("GRANT UPDATE ON users TO attendance_app");

  const clock = new Date();
  const fixture = await createFixtures(runtime.pool, clock);
  const devUserId = "00000000-0000-4000-8000-000000000999";
  await runtime.pool.query(
    "INSERT INTO users (id, identifier, password_hash, role, name) SELECT $1, 'dev@attendance.example.test', password_hash, 'developer', 'Synthetic Developer' FROM users WHERE id=$2",
    [devUserId, fixture.accounts.admin.id]
  );

  await runtime.pool.query(
    "INSERT INTO cms_documents (key, draft, published, version, published_version) VALUES ('website', $1::jsonb, $1::jsonb, 1, 1)",
    [JSON.stringify(initialCmsContent)]
  );
  await runtime.pool.query(
    "INSERT INTO cms_revisions (document_key, version, action, snapshot, performed_by_id) VALUES ('website', 1, 'publish', $1::jsonb, $2)",
    [JSON.stringify(initialCmsContent), fixture.accounts.admin.id]
  );

  server = await startCmsServer({
    runtime,
    workDir,
    syncDir,
    mediaDir,
    dbMode: "connected",
    logName: "cms-sync-server-1",
  });

  const adminCookie = await loginApi(server.baseUrl, fixture.accounts.admin.identifier, fixture.password);

  browser = await launchHeadlessChromium();
  const makeContext = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.route("**/*", (route) => {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.origin === server.baseUrl) return route.continue();
      return route.abort();
    });
    return context;
  };

  console.log("Running Test A: Edit, Draft vs Publish, DB Persistence, Snapshot Export & Live DOM...");
  {
    const editorRes = await authedJson(server.baseUrl, adminCookie, "/api/cms");
    assert.equal(editorRes.status, 200);
    const v1Draft = structuredClone(editorRes.data.draft);
    v1Draft.hero.headline = "TEST_HERO_SYNC_HEADLINE_V3";
    v1Draft.landing.sectionHeaders.faculty.heading = "Synchronized Faculty Showcase v2";
    v1Draft.site.footerBadgeText = "Premier Coaching Synced v2";

    const saveRes = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "save", version: editorRes.data.version, draft: v1Draft }),
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.data.version, 2);
    assert.equal(saveRes.data.publishedVersion, 1);

    const publicBeforeRes = await fetch(`${server.baseUrl}/`);
    const publicBeforeHtml = await publicBeforeRes.text();
    assert.ok(!publicBeforeHtml.includes("TEST_HERO_SYNC_HEADLINE_V3"), "Unpublished hero headline must not appear live");
    assert.ok(!publicBeforeHtml.includes("Synchronized Faculty Showcase v2"), "Unpublished draft must not appear live");

    const ctx = await makeContext();
    const page = await ctx.newPage();
    await loginBrowser(page, server.baseUrl, fixture.accounts.admin.identifier, fixture.password, "/cms");
    await page.getByTestId("cms-sync-status-label").waitFor({ timeout: 45000 });
    await page.getByRole("button", { name: "Publish Live" }).click();
    await page.waitForFunction(
      () => {
        const status = document.querySelector('[role="status"]')?.textContent ?? "";
        const syncText = document.querySelector('[data-testid="cms-sync-status-label"]')?.textContent?.trim() ?? "";
        const bodyText = document.body?.textContent ?? "";
        return status.includes("Published") && syncText === "Synced" && bodyText.includes("Synced (v3)");
      },
      null,
      { timeout: 45000 }
    );
    const syncLabel = await page.getByTestId("cms-sync-status-label").textContent();
    assert.equal(syncLabel?.trim(), "Synced");
    await page.close();

    const snap = readValidatedSnapshot();
    assert.equal(snap.ok, true, "Snapshot must exist and pass checksum validation after publish");
    assert.equal(snap.manifest.publishedVersion, 3);
    assert.equal(snap.payload.content.hero.headline, "TEST_HERO_SYNC_HEADLINE_V3");
    assert.equal(snap.payload.content.landing.sectionHeaders.faculty.heading, "Synchronized Faculty Showcase v2");

    const sourceVerifyA = verifyGeneratedContentIntegrity({
      publishedVersion: 3,
      contentChecksum: snap.manifest.contentChecksum,
      pagesChecksum: snap.manifest.pagesChecksum,
    });
    assert.equal(sourceVerifyA.ok, true, `Generated src/content/generated must match v3: ${sourceVerifyA.issues.join("; ")}`);
    const publishedHeroTs = readFileSync(join(generatedContentDir, "publishedHero.ts"), "utf8");
    assert.ok(publishedHeroTs.includes("TEST_HERO_SYNC_HEADLINE_V3"), "Generated publishedHero.ts must contain published hero headline");
    const contentIndexMod = await import(`${pathToFileURL(join(workDir, "src", "content", "index.ts")).href}?testA=1`);
    assert.equal(contentIndexMod.heroContent.headline, "TEST_HERO_SYNC_HEADLINE_V3");
    assert.equal(contentIndexMod.CMS_GENERATED_SOURCE.publishedVersion, 3);
    assert.equal((await contentIndexMod.getSiteContent()).site.footerBadgeText, "Premier Coaching Synced v2");

    const homePage = await ctx.newPage();
    await homePage.goto(`${server.baseUrl}/`, { waitUntil: "load" });
    await homePage.getByText("TEST_HERO_SYNC_HEADLINE_V3").waitFor({ timeout: 15000 });
    await homePage.getByText("Synchronized Faculty Showcase v2").waitFor({ timeout: 15000 });
    await homePage.getByText("Premier Coaching Synced v2").waitFor({ timeout: 15000 });
    await ctx.close();
  }
  console.log("PASS: Test A completed");

  console.log("Running Test B: Server Stop & Restart Persistence...");
  {
    const editorRes = await authedJson(server.baseUrl, adminCookie, "/api/cms");
    const draft = structuredClone(editorRes.data.draft);
    draft.landing.faculty.push({
      id: "fac-persistence-verify",
      name: "Prof. Persistence Verify",
      role: "Senior Mathematics Specialist",
      subjects: "Mathematics",
      qualifications: "M.Sc. Mathematics",
      bio: "Verified Faculty Bio Across Restart",
      initials: "PV",
      visible: true,
    });
    const saveRes = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "save", version: editorRes.data.version, draft }),
    });
    assert.equal(saveRes.status, 200);
    const pubRes = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "publish", version: saveRes.data.version }),
    });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.data.sync.ok, true);

    await server.stop();
    server = await startCmsServer({
      runtime,
      workDir,
      syncDir,
      mediaDir,
      dbMode: "connected",
      logName: "cms-sync-server-2-restart",
    });

    const ctx = await makeContext();
    const page = await ctx.newPage();
    await page.goto(`${server.baseUrl}/`, { waitUntil: "load" });
    await page.getByText("TEST_HERO_SYNC_HEADLINE_V3").waitFor({ timeout: 15000 });
    await page.getByText("Prof. Persistence Verify").waitFor({ timeout: 15000 });
    await page.getByText("Synchronized Faculty Showcase v2").waitFor({ timeout: 15000 });
    assert.ok(
      readFileSync(join(generatedContentDir, "publishedLanding.ts"), "utf8").includes("Prof. Persistence Verify"),
      "Generated publishedLanding.ts must contain persisted faculty member"
    );

    await loginBrowser(page, server.baseUrl, fixture.accounts.admin.identifier, fixture.password, "/cms");
    await page.waitForFunction(
      () => document.querySelector('[data-testid="cms-sync-status-label"]')?.textContent?.trim() === "Synced",
      null,
      { timeout: 45000 }
    );
    const statusText = await page.getByTestId("cms-sync-status-label").textContent();
    assert.equal(statusText?.trim(), "Synced");
    await ctx.close();
  }
  console.log("PASS: Test B completed");

  console.log("Running Test E (Part 1 - Media Upload, Dedup & Broken-Reference Guard)...");
  let uploadedMediaUrl = "";
  let uploadedMediaId = "";
  {
    const form1 = new FormData();
    form1.append("file", new Blob([TINY_PNG], { type: "image/png" }), "faculty-avatar.png");
    form1.append("folder", "faculty");
    form1.append("alt", "Faculty Photo");
    const up1 = await fetch(`${server.baseUrl}/api/cms/media`, {
      method: "POST",
      headers: { cookie: adminCookie, Origin: server.baseUrl },
      body: form1,
    });
    assert.equal(up1.status, 201);
    const up1Data = await up1.json();
    assert.equal(up1Data.ok, true);
    uploadedMediaId = up1Data.asset.id;
    uploadedMediaUrl = up1Data.asset.url;
    assert.ok(hasLocalMediaAsset(uploadedMediaId), "Uploaded media must persist locally immediately");

    const form2 = new FormData();
    form2.append("file", new Blob([TINY_PNG], { type: "image/png" }), "faculty-avatar-copy.png");
    form2.append("folder", "faculty");
    const up2 = await fetch(`${server.baseUrl}/api/cms/media`, {
      method: "POST",
      headers: { cookie: adminCookie, Origin: server.baseUrl },
      body: form2,
    });
    assert.equal(up2.status, 201);
    const up2Data = await up2.json();
    const objectFiles = readdirSync(join(mediaDir, "objects"));
    assert.equal(objectFiles.length, 1, "Duplicate image bytes must share one content-addressed object file");

    const del2 = await authedJson(server.baseUrl, adminCookie, `/api/cms/media?id=${up2Data.asset.id}`, {
      method: "DELETE",
    });
    assert.equal(del2.status, 200);
    assert.ok(hasLocalMediaAsset(uploadedMediaId), "Deleting duplicate asset must keep shared binary for live asset");

    const invalidForm = new FormData();
    invalidForm.append("file", new Blob([Buffer.from("<html>not-image</html>")], { type: "image/png" }), "fake.png");
    invalidForm.append("folder", "faculty");
    const badUp = await fetch(`${server.baseUrl}/api/cms/media`, {
      method: "POST",
      headers: { cookie: adminCookie, Origin: server.baseUrl },
      body: invalidForm,
    });
    assert.equal(badUp.status, 400, "Invalid image signature must be rejected");

    const editorRes = await authedJson(server.baseUrl, adminCookie, "/api/cms");
    const badDraft = structuredClone(editorRes.data.draft);
    badDraft.landing.faculty[badDraft.landing.faculty.length - 1].photoUrl =
      "/api/media/00000000-0000-4000-8000-000000009999";
    const saveBad = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "save", version: editorRes.data.version, draft: badDraft }),
    });
    assert.equal(saveBad.status, 200);
    const pubBad = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "publish", version: saveBad.data.version }),
    });
    assert.equal(pubBad.status, 400);
    assert.equal(pubBad.data.reason, "media_missing");

    const validDraft = structuredClone(badDraft);
    validDraft.landing.faculty[validDraft.landing.faculty.length - 1].photoUrl = uploadedMediaUrl;
    const saveGood = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "save", version: saveBad.data.version, draft: validDraft }),
    });
    const pubGood = await authedJson(server.baseUrl, adminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "publish", version: saveGood.data.version }),
    });
    assert.equal(pubGood.status, 200);
    assert.equal(pubGood.data.sync.ok, true);

    const syncReportRes = await authedJson(server.baseUrl, adminCookie, "/api/cms/sync");
    assert.equal(syncReportRes.status, 200);
    assert.equal(syncReportRes.data.report.mediaMissingCount, 0);
    assert.ok(syncReportRes.data.report.mediaVerifiedCount >= 1);
  }
  console.log("PASS: Test E Part 1 completed");

  console.log("Running Test C & Test E (Part 2 - DB Unavailable Startup, Snapshot Fallback & Offline Media Serving)...");
  {
    await server.stop();
    const startMs = Date.now();
    server = await startCmsServer({
      runtime,
      workDir,
      syncDir,
      mediaDir,
      dbMode: "unset",
      logName: "cms-sync-server-3-offline",
    });
    const elapsedMs = Date.now() - startMs;
    assert.ok(elapsedMs < 30000, `Offline startup must not hang (took ${elapsedMs}ms)`);

    const mediaRes = await fetch(`${server.baseUrl}${uploadedMediaUrl}`);
    assert.equal(mediaRes.status, 200);
    assert.equal(mediaRes.headers.get("content-type"), "image/png");
    const mediaBytes = Buffer.from(await mediaRes.arrayBuffer());
    assert.equal(mediaBytes.equals(TINY_PNG), true);

    const ctx = await makeContext();
    const page = await ctx.newPage();
    await page.goto(`${server.baseUrl}/`, { waitUntil: "load" });
    await page.getByText("Prof. Persistence Verify").waitFor({ timeout: 20000 });
    await page.getByText("Synchronized Faculty Showcase v2").waitFor({ timeout: 20000 });
    const cardHeading = page.getByRole("heading", { name: "Prof. Persistence Verify" });
    await cardHeading.scrollIntoViewIfNeeded();
    try {
      const facultyImg = page.locator(`img[src$="${uploadedMediaUrl}"]`);
      await facultyImg.waitFor({ state: "attached", timeout: 20000 });
      await facultyImg.scrollIntoViewIfNeeded();
      await page.waitForFunction(
        (url) => {
          const imgs = Array.from(document.querySelectorAll("img"));
          return imgs.some(
            (img) =>
              (img.getAttribute("src") ?? "").endsWith(url) &&
              img.complete &&
              img.naturalWidth > 0
          );
        },
        uploadedMediaUrl,
        { timeout: 20000 }
      );
    } catch (waitErr) {
      const ssrHtml = await (await fetch(`${server.baseUrl}/`)).text();
      const diag = await page.evaluate((url) => {
        return {
          imgs: Array.from(document.querySelectorAll("img")).map((img) => ({
            src: img.getAttribute("src"),
            currentSrc: img.currentSrc,
            complete: img.complete,
            naturalWidth: img.naturalWidth,
          })),
          facultyCardHtml:
            Array.from(document.querySelectorAll("article")).find((a) =>
              a.textContent?.includes("Prof. Persistence Verify")
            )?.innerHTML ?? null,
          matchesUrl: url,
        };
      }, uploadedMediaUrl);
      console.error("Image diagnostic:", JSON.stringify({ ssrIncludesUrl: ssrHtml.includes(uploadedMediaUrl), ...diag }, null, 2));
      throw waitErr;
    }
    await ctx.close();

    await server.stop();
    server = await startCmsServer({
      runtime,
      workDir,
      syncDir,
      mediaDir,
      dbMode: "unreachable",
      logName: "cms-sync-server-3b-unreachable",
    });
    const fallbackHome = await fetch(`${server.baseUrl}/`);
    assert.equal(fallbackHome.status, 200);
    const fallbackHtml = await fallbackHome.text();
    assert.ok(fallbackHtml.includes("Synchronized Faculty Showcase v2"), "Unreachable DB must fall back to snapshot");
  }
  console.log("PASS: Test C & Test E Part 2 completed");

  console.log("Running Test D: Export Failure Fault Injection, Truthful Status & Retry Synchronization...");
  {
    await server.stop();
    server = await startCmsServer({
      runtime,
      workDir,
      syncDir,
      mediaDir,
      dbMode: "connected",
      simulateExportFailure: true,
      logName: "cms-sync-server-4-fail-export",
    });

    const adminCookieFail = await loginApi(server.baseUrl, fixture.accounts.admin.identifier, fixture.password);
    const editorRes = await authedJson(server.baseUrl, adminCookieFail, "/api/cms");
    const prevSnapshotVersion = readValidatedSnapshot().manifest.publishedVersion;

    const failDraft = structuredClone(editorRes.data.draft);
    failDraft.landing.sectionHeaders.faculty.heading = "Resilient DB Publish During Export Failure";
    const saveRes = await authedJson(server.baseUrl, adminCookieFail, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "save", version: editorRes.data.version, draft: failDraft }),
    });
    const pubRes = await authedJson(server.baseUrl, adminCookieFail, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "publish", version: saveRes.data.version }),
    });
    assert.equal(pubRes.status, 200, "DB publish must still succeed when post-commit export fails");
    assert.equal(pubRes.data.sync.ok, false, "Sync report in response must honestly indicate failure");

    const dbRow = (
      await runtime.pool.query("SELECT published_version, published FROM cms_documents WHERE key='website'")
    ).rows[0];
    assert.equal(dbRow.published_version, pubRes.data.publishedVersion);
    assert.equal(
      dbRow.published.landing.sectionHeaders.faculty.heading,
      "Resilient DB Publish During Export Failure"
    );

    const snapAfterFail = readValidatedSnapshot();
    assert.equal(snapAfterFail.ok, true, "Previous snapshot must remain intact when atomic write fails");
    assert.equal(snapAfterFail.manifest.publishedVersion, prevSnapshotVersion);
    assert.ok(
      !readFileSync(join(generatedContentDir, "publishedLanding.ts"), "utf8").includes("Resilient DB Publish During Export Failure"),
      "Generated source must retain previous valid content when export fails"
    );

    const ctx = await makeContext();
    const page = await ctx.newPage();
    await loginBrowser(page, server.baseUrl, fixture.accounts.admin.identifier, fixture.password, "/cms");
    await page.waitForFunction(
      () => document.querySelector('[data-testid="cms-sync-status-label"]')?.textContent?.trim() === "Sync Failed",
      null,
      { timeout: 45000 }
    );
    const failStatus = await page.getByTestId("cms-sync-status-label").textContent();
    assert.equal(failStatus?.trim(), "Sync Failed", "UI must show Sync Failed rather than Synced");
    await ctx.close();

    await server.stop();
    server = await startCmsServer({
      runtime,
      workDir,
      syncDir,
      mediaDir,
      dbMode: "connected",
      simulateExportFailure: false,
      logName: "cms-sync-server-5-retry",
    });

    const ctx2 = await makeContext();
    const page2 = await ctx2.newPage();
    await loginBrowser(page2, server.baseUrl, fixture.accounts.admin.identifier, fixture.password, "/cms");
    await page2.getByTestId("cms-sync-status-label").waitFor({ timeout: 45000 });
    await page2.getByRole("button", { name: "Retry Synchronization" }).click();
    await page2.waitForFunction(
      () => document.querySelector('[data-testid="cms-sync-status-label"]')?.textContent?.trim() === "Synced",
      null,
      { timeout: 30000 }
    );
    const recoveredSnap = readValidatedSnapshot();
    assert.equal(recoveredSnap.ok, true);
    assert.equal(
      recoveredSnap.payload.content.landing.sectionHeaders.faculty.heading,
      "Resilient DB Publish During Export Failure"
    );
    assert.ok(
      readFileSync(join(generatedContentDir, "publishedLanding.ts"), "utf8").includes("Resilient DB Publish During Export Failure"),
      "Generated publishedLanding.ts must contain new heading after retry synchronization"
    );
    await ctx2.close();
  }
  console.log("PASS: Test D completed");

  console.log("Running Test F & Test G: History, Rollback, Custom Page, Multi-Portal, RBAC & CLI...");
  {
    const freshAdminCookie = await loginApi(server.baseUrl, fixture.accounts.admin.identifier, fixture.password);
    const freshTeacherCookie = await loginApi(server.baseUrl, fixture.accounts.teacher.identifier, fixture.password);
    const freshStudentCookie = await loginApi(server.baseUrl, fixture.accounts.a.identifier, fixture.password);
    const freshParentCookie = await loginApi(server.baseUrl, fixture.accounts.parent.identifier, fixture.password);
    const freshDevCookie = await loginApi(server.baseUrl, "dev@attendance.example.test", fixture.password);

    const unauthGet = await fetch(`${server.baseUrl}/api/cms/sync`);
    assert.equal(unauthGet.status, 401);
    const unauthPost = await fetch(`${server.baseUrl}/api/cms/sync`, {
      method: "POST",
      headers: { Origin: server.baseUrl },
    });
    assert.equal(unauthPost.status, 401);

    for (const [roleName, cookie] of [
      ["teacher", freshTeacherCookie],
      ["student", freshStudentCookie],
      ["parent", freshParentCookie],
    ]) {
      const rGet = await authedJson(server.baseUrl, cookie, "/api/cms/sync");
      assert.equal(rGet.status, 403, `${roleName} must receive 403 on GET /api/cms/sync`);
      const rPost = await authedJson(server.baseUrl, cookie, "/api/cms/sync", { method: "POST" });
      assert.equal(rPost.status, 403, `${roleName} must receive 403 on POST /api/cms/sync`);
    }

    const rDev = await authedJson(server.baseUrl, freshDevCookie, "/api/cms/sync");
    assert.equal(rDev.status, 200, "Developer role must retain CMS sync inspection access");

    const customPageRes = await authedJson(server.baseUrl, freshAdminCookie, "/api/cms/pages", {
      method: "POST",
      body: JSON.stringify({
        slug: "sync-verification-page",
        title: "Sync Verification Info",
        eyebrow: "Admissions Notice",
        summary: "Published page reflected in snapshot and public portal.",
        status: "published",
        showInNav: true,
        navGroupId: "about",
        sections: [{ id: "s1", heading: "Snapshot Backed", paragraphs: ["Rendered cleanly."] }],
        seo: { title: "Sync Verification Info", description: "Custom page sync check" },
      }),
    });
    assert.equal(customPageRes.status, 200);
    assert.equal(customPageRes.data.sync.ok, true);

    const editorForDraft = await authedJson(server.baseUrl, freshAdminCookie, "/api/cms");
    const secretDraft = structuredClone(editorForDraft.data.draft);
    secretDraft.landing.sectionHeaders.faculty.heading = "SECRET_UNPUBLISHED_DRAFT_HEADING";
    const draftSave = await authedJson(server.baseUrl, freshAdminCookie, "/api/cms", {
      method: "PATCH",
      body: JSON.stringify({ action: "save", version: editorForDraft.data.version, draft: secretDraft }),
    });
    assert.equal(draftSave.status, 200);

    const snapCheck = readValidatedSnapshot();
    assert.ok(
      snapCheck.ok &&
        snapCheck.payload.pages.some((p) => p.slug === "sync-verification-page") &&
        !JSON.stringify(snapCheck.payload).includes("SECRET_UNPUBLISHED_DRAFT_HEADING"),
      "Snapshot must include published custom page and never include unpublished draft"
    );

    const ctx = await makeContext();
    const page = await ctx.newPage();
    await page.goto(`${server.baseUrl}/sync-verification-page`, { waitUntil: "load" });
    await page.getByRole("heading", { name: "Sync Verification Info" }).waitFor({ timeout: 15000 });
    await page.getByText("Premier Coaching Synced v2").waitFor({ timeout: 15000 });
    const homeHtml = await (await fetch(`${server.baseUrl}/`)).text();
    assert.ok(!homeHtml.includes("SECRET_UNPUBLISHED_DRAFT_HEADING"), "Draft must remain hidden on homepage");

    await loginBrowser(page, server.baseUrl, fixture.accounts.a.identifier, fixture.password, "/dashboard");
    await page.getByText("Premier Coaching Synced v2").waitFor({ timeout: 15000 });
    await ctx.close();

    const revisions = (await runtime.pool.query("SELECT id, action FROM cms_revisions ORDER BY created_at ASC")).rows;
    assert.ok(revisions.length >= 4, "Revision history must remain preserved across publishes");

    const cliExport = await runCli("export", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(cliExport.code, 0, `cms:export failed: ${cliExport.stdout} ${cliExport.stderr}`);

    const cliVerify = await runCli("verify", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(cliVerify.code, 0, `cms:sync:verify failed: ${cliVerify.stdout} ${cliVerify.stderr}`);

    const currentSnap = readValidatedSnapshot();
    const higherVersion = currentSnap.manifest.publishedVersion + 50;
    writeSnapshotFiles(
      { ...currentSnap.payload, publishedVersion: higherVersion },
      { ...currentSnap.manifest, publishedVersion: higherVersion }
    );
    const staleOverwrite = await runCli("sync", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(staleOverwrite.code, 1, "Older DB version must never overwrite a newer local snapshot");
    const preservedSnap = readValidatedSnapshot();
    assert.equal(preservedSnap.ok, true);
    assert.equal(preservedSnap.manifest.publishedVersion, higherVersion);

    writeFileSync(join(syncDir, "published-content.json"), "{\"corrupted\":true}\n");
    const badVerify = await runCli("verify", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(badVerify.code, 1, "Corrupted snapshot must fail cms:sync:verify");

    const cliSyncRecover = await runCli("sync", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(cliSyncRecover.code, 0, `cms:sync recovery failed: ${cliSyncRecover.stdout}`);
    const finalVerify = await runCli("verify", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(finalVerify.code, 0, "Verify must pass after CLI recovery");

    assert.ok(
      readFileSync(join(generatedContentDir, "publishedLegal.ts"), "utf8").includes("sync-verification-page"),
      "Generated publishedLegal.ts must include published custom CMS pages"
    );
    assert.ok(
      !readFileSync(join(generatedContentDir, "publishedLanding.ts"), "utf8").includes("SECRET_UNPUBLISHED_DRAFT_HEADING"),
      "Generated source files must never contain unpublished drafts"
    );

    const origHeroFile = readFileSync(join(generatedContentDir, "publishedHero.ts"), "utf8");
    writeFileSync(join(generatedContentDir, "publishedHero.ts"), origHeroFile.replace("TEST_HERO_SYNC_HEADLINE_V3", "TAMPERED_SOURCE"));
    const tamperedVerify = await runCli("verify", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(tamperedVerify.code, 1, "Tampered src/content/generated file must fail cms:sync:verify");

    const recoverSourceCli = await runCli("sync", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(recoverSourceCli.code, 0, "CLI sync must restore tampered generated source files cleanly");
    const postRecoverVerify = await runCli("verify", server.configPath, syncDir, mediaDir, runtime);
    assert.equal(postRecoverVerify.code, 0, "Verify must pass after generated source recovery");
  }
  console.log("PASS: Test F & Test G completed");
  console.log("PASS: All CMS synchronization E2E tests (Tests A-G) passed cleanly");
} finally {
  await browser?.close();
  await server?.stop();
  if (localTempApp && existsSync(localTempApp)) {
    rmSync(localTempApp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  await runtime.close();
}
