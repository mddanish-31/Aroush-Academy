import assert from "node:assert/strict";
import { existsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { id } from "./fixtures.mjs";
import { launchHeadlessChromium } from "./browserLauncher.mjs";

function makeSyntheticPdf(markerText) {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% ${markerText}\n%%EOF\n`,
    "utf8",
  );
}

async function loginCookie(base, identifier, password) {
  const response = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { Origin: base, "content-type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  assert.equal(response.status, 200, `Expected login 200 for ${identifier}, got ${response.status}`);
  return response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

async function jsonReq(base, path, cookie, method, payload, expectedStatus) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Origin: base,
      cookie,
      ...(payload ? { "content-type": "application/json" } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  assert.equal(
    response.status,
    expectedStatus,
    `${method} ${path} expected ${expectedStatus}, got ${response.status}: ${(await response.clone().text()).slice(0, 200)}`,
  );
  return response.status === 204 ? null : response.json();
}

export async function verifyMaterialsAndFourPortalE2E(pool, base, fixture, runtimeRoot) {
  const { accounts, password } = fixture;
  const adminCookie = await loginCookie(base, accounts.admin.identifier, password);
  const teacherCookie = await loginCookie(base, accounts.newTeacher.identifier, password);
  const otherTeacherCookie = await loginCookie(base, accounts.teacher.identifier, password);
  const studentCookie = await loginCookie(base, accounts.a.identifier, password);
  const parentCookie = await loginCookie(base, accounts.parent.identifier, password);
  const otherParentCookie = await loginCookie(base, accounts["other-parent"].identifier, password);

  const teacherRow = await pool.query("SELECT id FROM teachers WHERE email = $1", [
    "teacher.new@synthetic.example.test",
  ]);
  assert.equal(teacherRow.rows.length, 1);
  const teacherId = teacherRow.rows[0].id;
  const batchId = id(975);

  await pool.query(
    "INSERT INTO batches (id,name,subject_id,class_id,board_id,teacher_id) VALUES ($1,'Materials Physics Batch',$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING",
    [batchId, id(202), id(200), id(201), teacherId],
  );
  await pool.query(
    "INSERT INTO enrollments (student_id,batch_id,monthly_fee_paise) VALUES ($1,$2,180000) ON CONFLICT DO NOTHING",
    [accounts.a.studentId, batchId],
  );

  const unauthForm = new FormData();
  unauthForm.set("batchId", batchId);
  unauthForm.set("title", "Unauthenticated Upload");
  unauthForm.set("file", new Blob([makeSyntheticPdf("unauth")], { type: "application/pdf" }), "unauth.pdf");
  const unauthUpload = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base },
    body: unauthForm,
  });
  assert.equal(unauthUpload.status, 401);

  const badMagicForm = new FormData();
  badMagicForm.set("batchId", batchId);
  badMagicForm.set("title", "Spoofed Binary");
  badMagicForm.set("file", new Blob([Buffer.from("MZ-EXECUTABLE-NOT-PDF")], { type: "application/pdf" }), "spoof.pdf");
  const badMagicRes = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base, cookie: teacherCookie },
    body: badMagicForm,
  });
  assert.equal(badMagicRes.status, 400);

  const validForm = new FormData();
  validForm.set("batchId", batchId);
  validForm.set("kind", "material");
  validForm.set("status", "draft");
  validForm.set("resourceType", "PDF Notes");
  validForm.set("title", "Kinematics Worksheet Draft");
  validForm.set("body", "Solve Exercise 1 through 5.");
  validForm.set(
    "file",
    new Blob([makeSyntheticPdf("KINEMATICS-V1")], { type: "application/pdf" }),
    "kinematics-v1.pdf",
  );
  const createdRes = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base, cookie: teacherCookie },
    body: validForm,
  });
  assert.equal(createdRes.status, 201, `Create material failed: ${(await createdRes.clone().text()).slice(0, 200)}`);
  const createdBody = await createdRes.json();
  const createdItem = createdBody.item;
  assert.ok(createdItem.id);
  assert.equal(createdItem.status, "draft");

  const dbPostRow = (
    await pool.query(
      "SELECT storage_key, mime_type, file_size_bytes, status FROM academic_posts WHERE id = $1",
      [createdItem.id],
    )
  ).rows[0];
  assert.equal(dbPostRow.status, "draft");
  assert.equal(dbPostRow.mime_type, "application/pdf");
  assert.ok(dbPostRow.file_size_bytes > 20);
  assert.ok(dbPostRow.storage_key);
  const privateRoot = join(runtimeRoot, "private-storage");
  assert.ok(
    existsSync(join(privateRoot, dbPostRow.storage_key)),
    "Uploaded file must exist in private storage",
  );
  assert.equal(
    existsSync(join(process.cwd(), "public", dbPostRow.storage_key)),
    false,
    "Private academic uploads must never reside inside public/",
  );

  const teacherViewDraft = await jsonReq(base, "/api/academic", teacherCookie, "GET", null, 200);
  const teacherDraftEntry = teacherViewDraft.posts.find((p) => p.id === createdItem.id);
  assert.ok(teacherDraftEntry);
  assert.ok(teacherDraftEntry.downloadUrl);
  assert.equal("storageKey" in teacherDraftEntry, false, "Internal storageKey must not leak in API response");

  const studentViewDraft = await jsonReq(base, "/api/academic", studentCookie, "GET", null, 200);
  assert.equal(
    studentViewDraft.posts.some((p) => p.id === createdItem.id),
    false,
    "Draft material must be strictly hidden from students",
  );
  const parentViewDraft = await jsonReq(
    base,
    `/api/academic?studentId=${accounts.a.studentId}`,
    parentCookie,
    "GET",
    null,
    200,
  );
  assert.equal(
    parentViewDraft.posts.some((p) => p.id === createdItem.id),
    false,
    "Draft material must be strictly hidden from parents",
  );

  const studentDraftDownload = await fetch(`${base}${teacherDraftEntry.downloadUrl}`, {
    headers: { cookie: studentCookie },
  });
  assert.equal(studentDraftDownload.status, 403);

  await jsonReq(base, `/api/academic?studentId=${accounts.a.studentId}`, otherParentCookie, "GET", null, 403);
  await jsonReq(
    base,
    "/api/academic/materials",
    otherTeacherCookie,
    "PATCH",
    { id: createdItem.id, status: "published" },
    403,
  );

  const publishedRes = await jsonReq(
    base,
    "/api/academic/materials",
    teacherCookie,
    "PATCH",
    {
      id: createdItem.id,
      status: "published",
      title: "Kinematics Notes Published",
      body: "Updated formulas for uniform acceleration.",
    },
    200,
  );
  assert.equal(publishedRes.item.status, "published");

  const studentPublished = await jsonReq(base, "/api/academic", studentCookie, "GET", null, 200);
  const studentMatch = studentPublished.posts.find((p) => p.id === createdItem.id);
  assert.ok(studentMatch, "Published material must appear in enrolled student portal");
  assert.equal(studentMatch.title, "Kinematics Notes Published");
  assert.ok(studentMatch.downloadUrl);

  const parentPublished = await jsonReq(
    base,
    `/api/academic?studentId=${accounts.a.studentId}`,
    parentCookie,
    "GET",
    null,
    200,
  );
  assert.ok(
    parentPublished.posts.some((p) => p.id === createdItem.id),
    "Published material must appear in linked parent portal",
  );

  const adminPublished = await jsonReq(base, "/api/academic", adminCookie, "GET", null, 200);
  assert.ok(adminPublished.posts.some((p) => p.id === createdItem.id));

  const dlRes = await fetch(`${base}${studentMatch.downloadUrl}`, {
    headers: { cookie: studentCookie },
  });
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.headers.get("content-type"), "application/pdf");
  const dlBuffer = Buffer.from(await dlRes.arrayBuffer());
  assert.ok(dlBuffer.toString("utf8").includes("KINEMATICS-V1"));

  const tamperedDownload = await fetch(`${base}/api/academic/materials/${createdItem.id}/download?token=invalid.token`, {
    headers: { cookie: studentCookie },
  });
  assert.equal(tamperedDownload.status, 403);

  const hwForm = new FormData();
  hwForm.set("batchId", batchId);
  hwForm.set("kind", "homework");
  hwForm.set("status", "published");
  hwForm.set("resourceType", "Worksheet");
  hwForm.set("title", "Homework Vectors Set 1");
  hwForm.set("body", "Submit PDF by Friday.");
  const hwCreate = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base, cookie: teacherCookie },
    body: hwForm,
  });
  assert.equal(hwCreate.status, 201);
  const hwId = (await hwCreate.json()).item.id;

  const submitForm = new FormData();
  submitForm.set("postId", hwId);
  submitForm.set("answerText", "Completed all 5 derivations.");
  submitForm.set(
    "file",
    new Blob([makeSyntheticPdf("STUDENT-WORK-1")], { type: "application/pdf" }),
    "vectors-solution.pdf",
  );
  const submitRes = await fetch(`${base}/api/academic/homework`, {
    method: "POST",
    headers: { Origin: base, cookie: studentCookie },
    body: submitForm,
  });
  assert.equal(submitRes.status, 201);
  const submissionItem = (await submitRes.json()).item;
  assert.ok(submissionItem.id);
  assert.equal(submissionItem.status, "submitted");

  await jsonReq(
    base,
    "/api/academic/homework",
    studentCookie,
    "PATCH",
    { submissionId: submissionItem.id, feedback: "Unauthorized self review" },
    403,
  );

  const reviewRes = await jsonReq(
    base,
    "/api/academic/homework",
    teacherCookie,
    "PATCH",
    {
      submissionId: submissionItem.id,
      feedback: "Clear vector decomposition.",
    },
    200,
  );
  assert.equal(reviewRes.item.status, "reviewed");
  assert.equal(reviewRes.item.feedback, "Clear vector decomposition.");

  const parentAfterReview = await jsonReq(
    base,
    `/api/academic?studentId=${accounts.a.studentId}`,
    parentCookie,
    "GET",
    null,
    200,
  );
  assert.ok(
    parentAfterReview.submissions.some(
      (s) => s.id === submissionItem.id && s.status === "reviewed" && s.feedback === "Clear vector decomposition.",
    ),
  );

  unlinkSync(join(privateRoot, dbPostRow.storage_key));
  const missingFileRes = await fetch(`${base}${studentMatch.downloadUrl}`, {
    headers: { cookie: studentCookie },
  });
  assert.equal(missingFileRes.status, 404);
  const missingJson = await missingFileRes.json();
  assert.equal(missingJson.reason, "file_missing");

  const browser = await launchHeadlessChromium();
  try {
    for (const width of [1440, 390]) {
      const uniqueTitle = `PW Material ${width} Optics`;
      const tchCtx = await browser.newContext({ viewport: { width, height: 900 } });
      const tchPage = await tchCtx.newPage();
      await tchPage.goto(`${base}/login`);
      const tchCookieBtn = tchPage.getByRole("button", { name: "Essential Only" });
      if (await tchCookieBtn.isVisible()) await tchCookieBtn.click();
      await tchPage.locator("#signin-identifier").fill(accounts.newTeacher.identifier);
      await tchPage.locator("#signin-password").fill(password);
      await tchPage.getByRole("button", { name: "Sign in", exact: true }).click();
      await tchPage.locator(".server-navigation").getByRole("button", { name: "Study Materials", exact: true }).click();
      await tchPage.locator("#academic-batch").waitFor({ timeout: 10000 });
      await tchPage.locator("#academic-batch").selectOption(batchId);
      await tchPage.getByLabel("Title").fill(uniqueTitle);
      await tchPage.getByLabel(/Description \/ Notes/).fill("Playwright browser uploaded notes.");
      await tchPage.getByLabel(/Attachment/).setInputFiles({
        name: `optics-${width}.pdf`,
        mimeType: "application/pdf",
        buffer: makeSyntheticPdf(`OPTICS-${width}`),
      });
      await tchPage.getByLabel("Publication status").selectOption("published");
      await tchPage.getByRole("button", { name: /^Save and publish$/ }).click();
      await tchPage.getByText(uniqueTitle).waitFor({ timeout: 10000 });
      await tchPage.reload();
      await tchPage.locator(".server-navigation").getByRole("button", { name: "Study Materials", exact: true }).click();
      await tchPage.locator("#academic-batch").waitFor({ timeout: 10000 });
      await tchPage.locator("#academic-batch").selectOption(batchId);
      await tchPage.getByText(uniqueTitle).waitFor({ timeout: 10000 });
      const overflowTeacher = await tchPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflowTeacher, false, `Teacher Study Materials horizontal overflow at ${width}px`);
      await tchCtx.close();

      const stdCtx = await browser.newContext({ viewport: { width, height: 900 } });
      const stdPage = await stdCtx.newPage();
      await stdPage.goto(`${base}/login`);
      const stdCookieBtn = stdPage.getByRole("button", { name: "Essential Only" });
      if (await stdCookieBtn.isVisible()) await stdCookieBtn.click();
      await stdPage.locator("#signin-identifier").fill(accounts.a.identifier);
      await stdPage.locator("#signin-password").fill(password);
      await stdPage.getByRole("button", { name: "Sign in", exact: true }).click();
      await stdPage.locator(".server-navigation").getByRole("button", { name: "Study Materials", exact: true }).click();
      await stdPage.locator("#academic-batch").waitFor({ timeout: 10000 });
      await stdPage.locator("#academic-batch").selectOption(batchId);
      await stdPage.getByText(uniqueTitle).waitFor({ timeout: 10000 });
      const dlPromise = stdPage.waitForEvent("download");
      await stdPage.getByRole("button", { name: new RegExp(`Download optics-${width}\\.pdf`) }).first().click();
      const dl = await dlPromise;
      assert.equal(dl.suggestedFilename(), `optics-${width}.pdf`);
      const overflowStudent = await stdPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflowStudent, false, `Student Study Materials horizontal overflow at ${width}px`);
      await stdCtx.close();

      const prtCtx = await browser.newContext({ viewport: { width, height: 900 } });
      const prtPage = await prtCtx.newPage();
      await prtPage.goto(`${base}/login`);
      const prtCookieBtn = prtPage.getByRole("button", { name: "Essential Only" });
      if (await prtCookieBtn.isVisible()) await prtCookieBtn.click();
      await prtPage.locator("#signin-identifier").fill(accounts.parent.identifier);
      await prtPage.locator("#signin-password").fill(password);
      await prtPage.getByRole("button", { name: "Sign in", exact: true }).click();
      await prtPage.locator(".server-navigation").getByRole("button", { name: "Study Materials", exact: true }).click();
      await prtPage.locator("#academic-batch").waitFor({ timeout: 10000 });
      await prtPage.locator("#academic-batch").selectOption(batchId);
      await prtPage.getByText(uniqueTitle).waitFor({ timeout: 10000 });
      const overflowParent = await prtPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflowParent, false, `Parent Study Materials horizontal overflow at ${width}px`);
      await prtCtx.close();

      const admCtx = await browser.newContext({ viewport: { width, height: 900 } });
      const admPage = await admCtx.newPage();
      await admPage.goto(`${base}/login`);
      const admCookieBtn = admPage.getByRole("button", { name: "Essential Only" });
      if (await admCookieBtn.isVisible()) await admCookieBtn.click();
      await admPage.locator("#signin-identifier").fill(accounts.admin.identifier);
      await admPage.locator("#signin-password").fill(password);
      await admPage.getByRole("button", { name: "Sign in", exact: true }).click();
      await admPage.locator(".server-navigation").getByRole("button", { name: "Study Materials", exact: true }).click();
      await admPage.locator("#academic-batch").waitFor({ timeout: 10000 });
      await admPage.locator("#academic-batch").selectOption(batchId);
      await admPage.getByText(uniqueTitle).waitFor({ timeout: 10000 });
      await admPage.locator(".server-navigation").getByRole("button", { name: "Audit Logs", exact: true }).click();
      await admPage.getByText("academic_material_published").first().waitFor({ timeout: 10000 });
      await admCtx.close();
    }
  } finally {
    await browser.close();
  }

  await jsonReq(base, `/api/academic/materials?id=${createdItem.id}`, teacherCookie, "DELETE", null, 200);
  await jsonReq(base, `/api/academic/materials?id=${hwId}`, teacherCookie, "DELETE", null, 200);
  const afterDelete = await jsonReq(base, "/api/academic", studentCookie, "GET", null, 200);
  assert.equal(afterDelete.posts.some((p) => p.id === createdItem.id), false);

  const auditCount = (
    await pool.query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE action IN ('academic_material_drafted','academic_material_published','academic_material_deleted','homework_submitted','homework_reviewed')",
    )
  ).rows[0].n;
  assert.ok(auditCount >= 5);

  console.log("PASS: private study material storage, signed downloads, homework workflow, RBAC, and 4-portal desktop/mobile Playwright E2E verified");
}
