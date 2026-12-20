import assert from "node:assert/strict";
import { existsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { id } from "./fixtures.mjs";
import {
  launchHeadlessChromium,
  openSignedInWorkspace,
  reloadWorkspaceTab,
  selectWorkspaceTab,
} from "./browserLauncher.mjs";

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

  const otherHwForm = new FormData();
  otherHwForm.set("batchId", batchId);
  otherHwForm.set("kind", "homework");
  otherHwForm.set("status", "published");
  otherHwForm.set("resourceType", "Worksheet");
  otherHwForm.set("title", "Homework Kinematics Set 2");
  otherHwForm.set("body", "Keep separate file intact.");
  const otherHwCreate = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base, cookie: teacherCookie },
    body: otherHwForm,
  });
  assert.equal(otherHwCreate.status, 201);
  const otherHwId = (await otherHwCreate.json()).item.id;

  const otherSubmitForm = new FormData();
  otherSubmitForm.set("postId", otherHwId);
  otherSubmitForm.set("answerText", "Second assignment work.");
  otherSubmitForm.set(
    "file",
    new Blob([makeSyntheticPdf("OTHER-HW-WORK")], { type: "application/pdf" }),
    "kinematics-work.pdf",
  );
  const otherSubmitRes = await fetch(`${base}/api/academic/homework`, {
    method: "POST",
    headers: { Origin: base, cookie: studentCookie },
    body: otherSubmitForm,
  });
  assert.equal(otherSubmitRes.status, 201);
  const otherSubmissionItem = (await otherSubmitRes.json()).item;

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
      const { context: tchCtx, page: tchPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        accounts.newTeacher,
        password
      );
      await selectWorkspaceTab(tchPage, "Study Materials", width);
      await tchPage.getByRole("button", { name: "Upload Study Material" }).click();
      const uploadModal = tchPage.locator("[role='dialog'][aria-labelledby='upload-material-modal-title']");
      await uploadModal.waitFor({ timeout: 10000 });
      await uploadModal.locator("#upload-material-title").fill(uniqueTitle);
      await uploadModal.locator("#upload-material-subject").selectOption("Test Subject");
      await uploadModal.locator("#upload-material-class").selectOption("Test Class");
      const batchLabels = uploadModal.locator("label:has(input[type='checkbox'])");
      const batchCount = await batchLabels.count();
      for (let i = 0; i < batchCount; i++) {
        const lbl = batchLabels.nth(i);
        const txt = (await lbl.innerText()).trim();
        const box = lbl.locator("input[type='checkbox']");
        if (txt.includes("Materials Physics Batch")) {
          if (!(await box.isChecked())) await box.check();
        } else if (await box.isChecked()) {
          await box.uncheck();
        }
      }
      await uploadModal.locator("#upload-material-notes").fill("Playwright browser uploaded notes.");
      await uploadModal.locator("#upload-material-file-input").setInputFiles({
        name: `optics-${width}.pdf`,
        mimeType: "application/pdf",
        buffer: makeSyntheticPdf(`OPTICS-${width}`),
      });
      await uploadModal.getByRole("button", { name: "Publish Material", exact: true }).click();
      await uploadModal.waitFor({ state: "hidden", timeout: 15000 });
      await tchPage.getByLabel("Filter by batch", { exact: true }).selectOption(batchId);
      await tchPage.getByRole("heading", { name: uniqueTitle, exact: true }).waitFor({ timeout: 15000 });
      await reloadWorkspaceTab(tchPage, "Study Materials", width);
      await tchPage.getByLabel("Filter by batch", { exact: true }).selectOption(batchId);
      await tchPage.getByRole("heading", { name: uniqueTitle, exact: true }).waitFor({ timeout: 15000 });
      const overflowTeacher = await tchPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflowTeacher, false, `Teacher Study Materials horizontal overflow at ${width}px`);
      await tchCtx.close();

      const { context: stdCtx, page: stdPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        accounts.a,
        password
      );
      await selectWorkspaceTab(stdPage, "Study Materials", width);
      await stdPage.getByLabel("Filter by batch", { exact: true }).selectOption(batchId);
      await stdPage.getByRole("heading", { name: uniqueTitle, exact: true }).waitFor({ timeout: 15000 });
      const dlPromise = stdPage.waitForEvent("download");
      await stdPage.getByRole("button", { name: new RegExp(`Download optics-${width}\\.pdf`) }).first().click();
      const dl = await dlPromise;
      assert.equal(dl.suggestedFilename(), `optics-${width}.pdf`);
      const overflowStudent = await stdPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflowStudent, false, `Student Study Materials horizontal overflow at ${width}px`);
      await stdCtx.close();

      const { context: prtCtx, page: prtPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        accounts.parent,
        password
      );
      await selectWorkspaceTab(prtPage, "Study Materials", width);
      await prtPage.getByLabel("Filter by batch", { exact: true }).selectOption(batchId);
      await prtPage.getByRole("heading", { name: uniqueTitle, exact: true }).waitFor({ timeout: 15000 });
      const overflowParent = await prtPage.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      assert.equal(overflowParent, false, `Parent Study Materials horizontal overflow at ${width}px`);
      await prtCtx.close();

      const { context: admCtx, page: admPage } = await openSignedInWorkspace(
        browser,
        base,
        width,
        accounts.admin,
        password
      );
      await selectWorkspaceTab(admPage, "Study Materials", width);
      await admPage.getByLabel("Filter by batch", { exact: true }).selectOption(batchId);
      await admPage.getByRole("heading", { name: uniqueTitle, exact: true }).waitFor({ timeout: 15000 });
      await selectWorkspaceTab(admPage, "Audit Logs", width);
      await admPage.getByText("academic_material_published").first().waitFor({ timeout: 15000 });
      await admCtx.close();
    }

    const { context: hwTchCtx, page: hwTchPage } = await openSignedInWorkspace(
      browser,
      base,
      1440,
      accounts.newTeacher,
      password
    );
    await selectWorkspaceTab(hwTchPage, "Study Materials", 1440);
    assert.equal(
      await hwTchPage.getByRole("tab", { name: /Homework/i }).count(),
      0,
      "Server Mode Study Materials must not render duplicate Homework & Submissions tab"
    );
    await selectWorkspaceTab(hwTchPage, "Homework & Assignments", 1440);
    await hwTchPage.getByRole("button", { name: "Create Assignment" }).click();
    const hwCreateDialog = hwTchPage.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
    await hwCreateDialog.waitFor({ timeout: 10000 });
    await hwCreateDialog.locator("#hw-modal-title").fill("PW Server Canonical HW");
    await hwCreateDialog.locator("#hw-modal-instructions").fill("Server Mode upload and delete verification.");
    await hwCreateDialog.getByRole("button", { name: "Publish Assignment" }).click();
    await hwCreateDialog.waitFor({ state: "hidden", timeout: 15000 });
    await hwTchPage.getByRole("heading", { name: "PW Server Canonical HW", exact: true }).waitFor({ timeout: 15000 });

    const hwEditRow = hwTchPage.locator("article", { hasText: "PW Server Canonical HW" });
    await hwEditRow.getByRole("button", { name: /Edit/ }).click();
    const hwEditDialog = hwTchPage.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
    await hwEditDialog.waitFor({ timeout: 10000 });
    const acadForConflict = await jsonReq(base, "/api/academic", adminCookie, "GET", null, 200);
    const conflictTarget = acadForConflict.posts.find((p) => p.title === "PW Server Canonical HW" && p.kind === "homework");
    assert.ok(conflictTarget?.version, "Expected version on server homework post");
    await jsonReq(
      base,
      "/api/academic/materials",
      adminCookie,
      "PATCH",
      {
        id: conflictTarget.id,
        version: conflictTarget.version,
        title: "PW Server Canonical HW Updated By Admin",
      },
      200,
    );
    await hwEditDialog.locator("#hw-modal-title").fill("Stale Teacher Overwrite Attempt");
    await hwEditDialog.getByRole("button", { name: "Save Assignment" }).click();
    await hwEditDialog.locator("[role='alert']").waitFor({ timeout: 15000 });
    const conflictAlertText = await hwEditDialog.locator("[role='alert']").innerText();
    assert.match(conflictAlertText, /modified by another session|refresh/i);
    await hwEditDialog.getByRole("button", { name: "Cancel" }).click();
    await hwEditDialog.waitFor({ state: "hidden", timeout: 10000 });
    await hwTchPage.getByRole("heading", { name: "PW Server Canonical HW Updated By Admin", exact: true }).waitFor({ timeout: 15000 });
    await hwTchPage.getByRole("button", { name: "Delete PW Server Canonical HW Updated By Admin" }).click();
    const hwPreDelModal = hwTchPage.locator("[role='dialog'][aria-labelledby='hw-delete-modal-title']");
    await hwPreDelModal.getByRole("button", { name: "Confirm Delete" }).click();
    await hwPreDelModal.waitFor({ state: "hidden", timeout: 15000 });

    const cleanRecreateBtn = hwTchPage.getByRole("button", { name: "Create Assignment" });
    await cleanRecreateBtn.click();
    await hwCreateDialog.waitFor({ timeout: 10000 });
    await hwCreateDialog.locator("#hw-modal-title").fill("PW Server Canonical HW");
    await hwCreateDialog.locator("#hw-modal-instructions").fill("Server Mode upload and delete verification.");
    await hwCreateDialog.getByRole("button", { name: "Publish Assignment" }).click();
    await hwCreateDialog.waitFor({ state: "hidden", timeout: 15000 });
    await hwTchPage.getByRole("heading", { name: "PW Server Canonical HW", exact: true }).waitFor({ timeout: 15000 });
    await hwTchCtx.close();

    const { context: hwStdCtx, page: hwStdPage } = await openSignedInWorkspace(
      browser,
      base,
      1440,
      accounts.a,
      password
    );
    await selectWorkspaceTab(hwStdPage, "Homework & Assignments", 1440);
    const srvStdCard = hwStdPage.locator("article", { hasText: "PW Server Canonical HW" });
    await srvStdCard.waitFor({ timeout: 15000 });
    await srvStdCard.getByRole("button", { name: /Open & Submit/ }).click();
    const srvStdDialog = hwStdPage.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
    await srvStdDialog.locator("textarea[id^='submission-answer-']").fill("Server submission proof.");
    await srvStdDialog.locator("input[id^='submission-file-']").setInputFiles({
      name: "server-std-sol.pdf",
      mimeType: "application/pdf",
      buffer: makeSyntheticPdf("SERVER-STD-SOL"),
    });
    await srvStdDialog.getByRole("button", { name: "Submit Homework" }).click();
    await srvStdDialog.getByText(/Homework submission uploaded and persisted to server\./).waitFor({ timeout: 15000 });
    await reloadWorkspaceTab(hwStdPage, "Homework & Assignments", 1440);
    assert.equal(await hwStdPage.getByRole("button", { name: /^Delete / }).count(), 0);
    await hwStdPage.locator("article", { hasText: "PW Server Canonical HW" }).getByRole("button", { name: /Inspect Details for/ }).click();
    const srvStdReloaded = hwStdPage.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
    const [srvStdDl] = await Promise.all([
      hwStdPage.waitForEvent("download", { timeout: 15000 }),
      srvStdReloaded.getByRole("button", { name: "Download server-std-sol.pdf" }).click(),
    ]);
    assert.equal(srvStdDl.suggestedFilename(), "server-std-sol.pdf");
    await hwStdCtx.close();

    const { context: hwPrtCtx, page: hwPrtPage } = await openSignedInWorkspace(
      browser,
      base,
      1440,
      accounts.parent,
      password
    );
    await selectWorkspaceTab(hwPrtPage, "Homework & Assignments", 1440);
    assert.equal(await hwPrtPage.getByRole("button", { name: /^Delete / }).count(), 0);
    await hwPrtPage.locator("article", { hasText: "PW Server Canonical HW" }).getByRole("button", { name: /Inspect Details for/ }).click();
    const srvPrtDialog = hwPrtPage.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
    const [srvPrtDl] = await Promise.all([
      hwPrtPage.waitForEvent("download", { timeout: 15000 }),
      srvPrtDialog.getByRole("button", { name: "Download server-std-sol.pdf" }).click(),
    ]);
    assert.equal(srvPrtDl.suggestedFilename(), "server-std-sol.pdf");
    await hwPrtCtx.close();

    const { context: hwTchDelCtx, page: hwTchDelPage } = await openSignedInWorkspace(
      browser,
      base,
      1440,
      accounts.newTeacher,
      password
    );
    await selectWorkspaceTab(hwTchDelPage, "Homework & Assignments", 1440);
    await hwTchDelPage.getByRole("button", { name: "Delete PW Server Canonical HW" }).click();
    const srvDelModal = hwTchDelPage.locator("[role='dialog'][aria-labelledby='hw-delete-modal-title']");
    await srvDelModal.getByRole("button", { name: "Confirm Delete" }).click();
    await srvDelModal.waitFor({ state: "hidden", timeout: 15000 });
    await reloadWorkspaceTab(hwTchDelPage, "Homework & Assignments", 1440);
    assert.equal(await hwTchDelPage.getByText("PW Server Canonical HW").count(), 0);
    await hwTchDelCtx.close();
  } finally {
    await browser.close();
  }

  const subRowBefore = (
    await pool.query("SELECT storage_key, file_name, feedback FROM homework_submissions WHERE id = $1", [submissionItem.id])
  ).rows[0];
  const otherSubRowBefore = (
    await pool.query("SELECT storage_key FROM homework_submissions WHERE id = $1", [otherSubmissionItem.id])
  ).rows[0];
  assert.ok(subRowBefore.storage_key && existsSync(join(privateRoot, subRowBefore.storage_key)));
  assert.ok(otherSubRowBefore.storage_key && existsSync(join(privateRoot, otherSubRowBefore.storage_key)));

  await jsonReq(base, `/api/academic/materials?id=${createdItem.id}`, teacherCookie, "DELETE", null, 200);
  const hwDelRes = await jsonReq(base, `/api/academic/materials?id=${hwId}`, teacherCookie, "DELETE", null, 200);
  assert.equal(hwDelRes.item.storageCleanupComplete, true);
  assert.equal(hwDelRes.item.storageCleanupFailedCount, 0);
  assert.equal(
    existsSync(join(privateRoot, subRowBefore.storage_key)),
    false,
    "Deleting homework must remove linked submission file from private storage"
  );
  assert.equal(
    existsSync(join(privateRoot, otherSubRowBefore.storage_key)),
    true,
    "Deleting one homework post must never remove another homework post's submission file"
  );
  const subRowAfter = (
    await pool.query("SELECT storage_key, file_name, feedback FROM homework_submissions WHERE id = $1", [submissionItem.id])
  ).rows[0];
  assert.equal(subRowAfter.storage_key, null);
  assert.equal(subRowAfter.file_name, "vectors-solution.pdf");
  assert.equal(subRowAfter.feedback, "Clear vector decomposition.");
  await jsonReq(base, `/api/academic/materials?id=${otherHwId}`, teacherCookie, "DELETE", null, 200);
  assert.equal(existsSync(join(privateRoot, otherSubRowBefore.storage_key)), false);
  const afterDelete = await jsonReq(base, "/api/academic", studentCookie, "GET", null, 200);
  assert.equal(afterDelete.posts.some((p) => p.id === createdItem.id), false);

  const auditCount = (
    await pool.query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE action IN ('academic_material_drafted','academic_material_published','academic_material_deleted','homework_submitted','homework_reviewed')",
    )
  ).rows[0].n;
  assert.ok(auditCount >= 5);

  const otherTeacherRow = await pool.query("SELECT id, user_id FROM teachers WHERE id = $1", [id(300)]);
  assert.equal(otherTeacherRow.rows.length, 1);
  const teacherAId = otherTeacherRow.rows[0].id;
  await pool.query("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [teacherAId, id(202)]);
  await pool.query("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [teacherId, id(202)]);

  const batchOwn = id(977);
  await pool.query(
    "INSERT INTO batches (id,name,subject_id,class_id,board_id,teacher_id,capacity) VALUES ($1,'Homework Ownership Batch',$2,$3,$4,$5,30) ON CONFLICT (id) DO NOTHING",
    [batchOwn, id(202), id(200), id(201), teacherAId],
  );
  await pool.query(
    "INSERT INTO enrollments (student_id,batch_id,monthly_fee_paise) VALUES ($1,$2,0) ON CONFLICT DO NOTHING",
    [accounts.a.studentId, batchOwn],
  );

  const adminDraftForm = new FormData();
  adminDraftForm.set("batchId", batchOwn);
  adminDraftForm.set("kind", "homework");
  adminDraftForm.set("status", "draft");
  adminDraftForm.set("title", "Admin Authored Draft Homework");
  adminDraftForm.set("body", "Must become editable by assigned teacher.");
  adminDraftForm.set(
    "file",
    new Blob([makeSyntheticPdf("ADMIN-DRAFT-HW")], { type: "application/pdf" }),
    "admin-draft.pdf",
  );
  const adminDraftRes = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base, cookie: adminCookie },
    body: adminDraftForm,
  });
  assert.equal(adminDraftRes.status, 201);
  const adminDraftItem = (await adminDraftRes.json()).item;
  assert.ok(adminDraftItem.version);

  const adminPubForm = new FormData();
  adminPubForm.set("batchId", batchOwn);
  adminPubForm.set("kind", "homework");
  adminPubForm.set("status", "published");
  adminPubForm.set("title", "Admin Authored Published Homework");
  adminPubForm.set("body", "Students submit here for reassignment test.");
  adminPubForm.set(
    "file",
    new Blob([makeSyntheticPdf("ADMIN-PUB-HW")], { type: "application/pdf" }),
    "admin-pub.pdf",
  );
  const adminPubFetch = await fetch(`${base}/api/academic/materials`, {
    method: "POST",
    headers: { Origin: base, cookie: adminCookie },
    body: adminPubForm,
  });
  assert.equal(adminPubFetch.status, 201);
  const adminPubRes = await adminPubFetch.json();
  const adminPubHwId = adminPubRes.item.id;
  const studentOwnSub = await jsonReq(
    base,
    "/api/academic/homework",
    studentCookie,
    "POST",
    { postId: adminPubHwId, answerText: "Initial student answer for ownership check." },
    201,
  );
  const ownSubId = studentOwnSub.item.id;
  assert.ok(studentOwnSub.item.version);

  const studentOwnAcadActive = await jsonReq(base, `/api/academic?batchId=${batchOwn}`, studentCookie, "GET", null, 200);
  const savedStudentPubDlUrl = studentOwnAcadActive.posts.find((p) => p.id === adminPubHwId)?.downloadUrl;
  assert.ok(savedStudentPubDlUrl);

  const teacherAReadBefore = await jsonReq(base, `/api/academic?batchId=${batchOwn}`, otherTeacherCookie, "GET", null, 200);
  const teacherADraft = teacherAReadBefore.posts.find((p) => p.id === adminDraftItem.id);
  const teacherAPub = teacherAReadBefore.posts.find((p) => p.id === adminPubHwId);
  assert.equal(teacherADraft?.canManage, true, "Assigned Teacher A must see canManage on Admin-created draft");
  assert.equal(teacherAPub?.canManage, true, "Assigned Teacher A must see canManage on Admin-created homework");
  const teacherADraftDl = await fetch(`${base}${teacherADraft.downloadUrl}`, {
    headers: { cookie: otherTeacherCookie },
  });
  assert.equal(teacherADraftDl.status, 200);
  const savedTeacherADraftUrl = teacherADraft.downloadUrl;

  await jsonReq(base, `/api/academic?batchId=${batchOwn}`, teacherCookie, "GET", null, 403);
  await jsonReq(
    base,
    "/api/academic/uploads/presign",
    teacherCookie,
    "POST",
    { folder: "materials", kind: "homework", batchId: batchOwn, postId: adminDraftItem.id, fileName: "x.pdf", mimeType: "application/pdf", sizeBytes: 100 },
    403,
  );
  await jsonReq(base, "/api/academic/uploads/presign", teacherCookie, "POST", { folder: "materials", kind: "homework", batchId, postId: adminDraftItem.id, fileName: "cross.pdf", mimeType: "application/pdf", sizeBytes: 100 }, 403);
  await jsonReq(base, "/api/academic/materials", teacherCookie, "PATCH", { id: adminDraftItem.id, title: "Cross-batch hijack" }, 403);
  await jsonReq(base, "/api/academic/homework", teacherCookie, "PATCH", { submissionId: ownSubId, feedback: "Cross-batch review" }, 403);

  const setupForReassign = await jsonReq(base, "/api/admin/setup", adminCookie, "GET", null, 200);
  const batchOwnRow = setupForReassign.batches.find((b) => b.id === batchOwn);
  assert.ok(batchOwnRow);
  await jsonReq(
    base,
    "/api/admin/setup",
    adminCookie,
    "PATCH",
    { kind: "batch", id: batchOwn, version: batchOwnRow.updated_at, teacherId },
    200,
  );

  await jsonReq(base, `/api/academic?batchId=${batchOwn}`, otherTeacherCookie, "GET", null, 403);
  await jsonReq(base, "/api/academic/materials", otherTeacherCookie, "PATCH", { id: adminDraftItem.id, title: "Old Teacher Edit" }, 403);
  await jsonReq(base, `/api/academic/materials?id=${adminDraftItem.id}`, otherTeacherCookie, "DELETE", null, 403);
  await jsonReq(base, "/api/academic/homework", otherTeacherCookie, "PATCH", { submissionId: ownSubId, feedback: "Old teacher review" }, 403);
  await jsonReq(base, "/api/academic/uploads/presign", otherTeacherCookie, "POST", { folder: "materials", kind: "homework", batchId: batchOwn, fileName: "old.pdf", mimeType: "application/pdf", sizeBytes: 100 }, 403);
  await jsonReq(base, "/api/academic/uploads/presign", otherTeacherCookie, "POST", { folder: "materials", kind: "homework", postId: adminDraftItem.id, fileName: "old2.pdf", mimeType: "application/pdf", sizeBytes: 100 }, 403);
  const staleUrlDl = await fetch(`${base}${savedTeacherADraftUrl}`, {
    headers: { cookie: otherTeacherCookie },
  });
  assert.equal(staleUrlDl.status, 403, "Reassigned prior teacher must lose file download access even with saved URL");

  const teacherBReadAfter = await jsonReq(base, `/api/academic?batchId=${batchOwn}`, teacherCookie, "GET", null, 200);
  const teacherBDraft = teacherBReadAfter.posts.find((p) => p.id === adminDraftItem.id);
  const teacherBPub = teacherBReadAfter.posts.find((p) => p.id === adminPubHwId);
  assert.equal(teacherBDraft?.canManage, true, "Reassigned Teacher B must manage Admin-created draft homework");
  assert.equal(teacherBPub?.canManage, true);
  const savedTeacherBPubDlUrl = teacherBPub.downloadUrl;
  assert.ok(savedTeacherBPubDlUrl);
  const teacherBDraftDl = await fetch(`${base}${teacherBDraft.downloadUrl}`, {
    headers: { cookie: teacherCookie },
  });
  assert.equal(teacherBDraftDl.status, 200);
  const teacherBEdited = await jsonReq(
    base,
    "/api/academic/materials",
    teacherCookie,
    "PATCH",
    { id: adminDraftItem.id, version: teacherBDraft.version, title: "Teacher B Updated Reassigned Draft", status: "published" },
    200,
  );
  assert.equal(teacherBEdited.item.status, "published");
  assert.notEqual(teacherBEdited.item.version, teacherBDraft.version);
  await jsonReq(
    base,
    "/api/academic/materials",
    teacherCookie,
    "PATCH",
    { id: adminDraftItem.id, version: teacherBDraft.version, title: "Stale Draft Version" },
    409,
  );
  await jsonReq(base, `/api/academic/materials?id=${adminDraftItem.id}`, teacherCookie, "DELETE", null, 200);

  const race1 = await Promise.all([
    fetch(`${base}/api/academic/homework`, {
      method: "PATCH",
      headers: { Origin: base, cookie: teacherCookie, "content-type": "application/json" },
      body: JSON.stringify({ submissionId: ownSubId, feedback: "Teacher B concurrent review" }),
    }),
    fetch(`${base}/api/academic/homework`, {
      method: "PATCH",
      headers: { Origin: base, cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ submissionId: ownSubId, feedback: "Admin concurrent review" }),
    }),
  ]);
  const race1Statuses = race1.map((r) => r.status).sort((a, b) => a - b);
  assert.deepEqual(race1Statuses, [200, 409], "Concurrent unversioned initial reviews must allow one and reject one with 409");
  const winner1Body = await race1.find((r) => r.status === 200).json();
  const svAfterRace1 = winner1Body.item.version;
  assert.ok(svAfterRace1);

  const race2 = await Promise.all([
    fetch(`${base}/api/academic/homework`, {
      method: "PATCH",
      headers: { Origin: base, cookie: teacherCookie, "content-type": "application/json" },
      body: JSON.stringify({ submissionId: ownSubId, version: svAfterRace1, feedback: "Teacher B versioned update" }),
    }),
    fetch(`${base}/api/academic/homework`, {
      method: "PATCH",
      headers: { Origin: base, cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ submissionId: ownSubId, version: svAfterRace1, feedback: "Admin versioned update" }),
    }),
  ]);
  const race2Statuses = race2.map((r) => r.status).sort((a, b) => a - b);
  assert.deepEqual(race2Statuses, [200, 409], "Concurrent versioned review updates must allow one and reject one with 409");
  const winner2Body = await race2.find((r) => r.status === 200).json();
  const persistedSub = (await pool.query("SELECT feedback FROM homework_submissions WHERE id = $1", [ownSubId])).rows[0];
  assert.equal(persistedSub.feedback, winner2Body.item.feedback, "Database review must match winning transaction only");

  const setupUpcoming = await jsonReq(base, "/api/admin/setup", adminCookie, "GET", null, 200);
  const studentAProfile = setupUpcoming.students.find((s) => s.id === accounts.a.studentId);
  const upcomingHwBatch = (
    await jsonReq(
      base,
      "/api/admin/setup",
      adminCookie,
      "POST",
      {
        kind: "batch",
        name: "Upcoming HW Policy Batch",
        classId: studentAProfile.class_id,
        boardId: studentAProfile.board_id,
        subjectId: id(202),
        teacherId,
        capacity: 20,
        status: "upcoming",
      },
      201,
    )
  ).item;
  const upcomingFeedTeacher = await jsonReq(base, `/api/academic?batchId=${upcomingHwBatch.id}`, teacherCookie, "GET", null, 200);
  assert.equal(upcomingFeedTeacher.batches.find((b) => b.id === upcomingHwBatch.id)?.status, "upcoming");
  await jsonReq(
    base,
    "/api/academic/materials",
    teacherCookie,
    "POST",
    { batchId: upcomingHwBatch.id, kind: "homework", title: "Blocked Upcoming HW", body: "No" },
    400,
  );
  await jsonReq(
    base,
    "/api/academic/materials",
    adminCookie,
    "POST",
    { batchId: upcomingHwBatch.id, kind: "material", title: "Blocked Upcoming Mat", body: "No" },
    400,
  );
  await jsonReq(
    base,
    "/api/academic/uploads/presign",
    teacherCookie,
    "POST",
    { folder: "materials", kind: "homework", batchId: upcomingHwBatch.id, fileName: "up.pdf", mimeType: "application/pdf", sizeBytes: 100 },
    400,
  );

  const setupForTransition = await jsonReq(base, "/api/admin/setup", adminCookie, "GET", null, 200);
  const batchOwnCurr = setupForTransition.batches.find((b) => b.id === batchOwn);
  const transitionedUpcoming = (
    await jsonReq(
      base,
      "/api/admin/setup",
      adminCookie,
      "PATCH",
      { kind: "batch", id: batchOwn, version: batchOwnCurr.updated_at, status: "upcoming" },
      200,
    )
  ).item;
  const studentUpcomingView = await jsonReq(base, `/api/academic?batchId=${batchOwn}`, studentCookie, "GET", null, 200);
  assert.equal(studentUpcomingView.batches.find((b) => b.id === batchOwn)?.status, "upcoming");
  assert.equal(studentUpcomingView.posts.find((p) => p.id === adminPubHwId)?.downloadUrl, null);
  const adminUpcomingView = await jsonReq(base, `/api/academic?batchId=${batchOwn}`, adminCookie, "GET", null, 200);
  assert.equal(adminUpcomingView.posts.find((p) => p.id === adminPubHwId)?.canManage, false);
  await jsonReq(base, "/api/academic/materials", teacherCookie, "PATCH", { id: adminPubHwId, title: "Edit Upcoming" }, 400);
  await jsonReq(base, `/api/academic/materials?id=${adminPubHwId}`, adminCookie, "DELETE", null, 400);
  await jsonReq(base, "/api/academic/homework", studentCookie, "POST", { postId: adminPubHwId, answerText: "Blocked" }, 400);
  await jsonReq(base, "/api/academic/homework", teacherCookie, "PATCH", { submissionId: ownSubId, feedback: "Blocked" }, 400);
  const upcomingTeacherDlRes = await fetch(`${base}${savedTeacherBPubDlUrl}`, { headers: { cookie: teacherCookie } });
  assert.equal(upcomingTeacherDlRes.status, 400);
  const upcomingStudentDlRes = await fetch(`${base}${savedStudentPubDlUrl}`, { headers: { cookie: studentCookie } });
  assert.equal(upcomingStudentDlRes.status, 400);
  const dlUpcomingOwnRes = await jsonReq(base, `/api/academic?batchId=${upcomingHwBatch.id}`, teacherCookie, "GET", null, 200);
  assert.equal(dlUpcomingOwnRes.posts.filter((p) => p.batchId === upcomingHwBatch.id).length, 0);

  const upBrowser = await launchHeadlessChromium();
  try {
    const { context: upTchCtx, page: upTchPage } = await openSignedInWorkspace(upBrowser, base, 1440, accounts.newTeacher, password);
    await selectWorkspaceTab(upTchPage, "Homework & Assignments", 1440);
    await upTchPage.getByRole("button", { name: "Create Assignment" }).click();
    const upFormModal = upTchPage.locator("[role='dialog'][aria-labelledby='hw-form-modal-title']");
    await upFormModal.waitFor({ timeout: 10000 });
    const batchOptionTexts = await upFormModal.locator("#hw-modal-batch option").allInnerTexts();
    assert.equal(
      batchOptionTexts.some((txt) => txt.includes("Upcoming HW Policy Batch")),
      false,
      "Upcoming batch must not appear in Create Assignment batch selector",
    );
    await upTchCtx.close();

    const { context: upCtx, page: upPage } = await openSignedInWorkspace(upBrowser, base, 1440, accounts.a, password);
    await selectWorkspaceTab(upPage, "Homework & Assignments", 1440);
    const upCard = upPage.locator("article", { hasText: "Admin Authored Published Homework" });
    await upCard.waitFor({ timeout: 15000 });
    await upCard.getByRole("button", { name: /Inspect Details for/ }).click();
    const upDialog = upPage.locator("[role='dialog'][aria-labelledby='hw-detail-dialog-title']");
    await upDialog.getByText(/Submissions and downloads are closed while this batch is marked Upcoming\./).waitFor({ timeout: 10000 });
    assert.equal(await upDialog.getByRole("button", { name: "Submit Homework" }).count(), 0);
    await upCtx.close();
  } finally {
    await upBrowser.close();
  }

  await jsonReq(
    base,
    "/api/admin/setup",
    adminCookie,
    "PATCH",
    { kind: "batch", id: batchOwn, version: transitionedUpcoming.updated_at, status: "active" },
    200,
  );
  await jsonReq(base, `/api/academic/materials?id=${adminPubHwId}`, teacherCookie, "DELETE", null, 200);

  const batchPagHw = id(976);
  await pool.query(
    "INSERT INTO batches (id,name,subject_id,class_id,board_id,teacher_id,capacity) VALUES ($1,'Paginated Homework Batch',$2,$3,$4,$5,500) ON CONFLICT (id) DO NOTHING",
    [batchPagHw, id(202), id(200), id(201), teacherId],
  );
  await pool.query(
    "INSERT INTO enrollments (student_id,batch_id,monthly_fee_paise) VALUES ($1,$2,0) ON CONFLICT DO NOTHING",
    [accounts.a.studentId, batchPagHw],
  );
  const teacherBUserId = (await pool.query("SELECT user_id FROM teachers WHERE id = $1", [teacherId])).rows[0].user_id;
  await pool.query(
    "INSERT INTO academic_posts (batch_id,kind,title,body,audience,status,resource_type,published_at,author_id) SELECT $1,'notice','Mass Notice ' || gs,'Body','all','published','Announcement', clock_timestamp() - interval '30 minutes' + (gs * interval '1 second'), $2 FROM generate_series(1, 115) AS gs",
    [batchPagHw, accounts.admin.id],
  );
  await pool.query(
    "INSERT INTO academic_posts (batch_id,kind,title,body,audience,status,resource_type,published_at,author_id) SELECT $1,'material','Mass Material ' || gs,'Body','all','published','PDF Notes', clock_timestamp() - interval '1 hour' + (gs * interval '1 second'), $2 FROM generate_series(1, 105) AS gs",
    [batchPagHw, teacherBUserId],
  );
  await pool.query(
    "INSERT INTO academic_posts (batch_id,kind,title,body,audience,status,resource_type,published_at,author_id) SELECT $1,'homework','Mass Homework ' || gs,'Solve','all','published','Assignment', clock_timestamp() - interval '2 hours' + (gs * interval '1 second'), $2 FROM generate_series(1, 110) AS gs",
    [batchPagHw, teacherBUserId],
  );

  await jsonReq(base, `/api/academic?batchId=${batchPagHw}&postKind=bogus`, teacherCookie, "GET", null, 400);
  await jsonReq(base, `/api/academic?batchId=${batchPagHw}&postsCursor=2026-12-01T00:00:00.000Z|${batchPagHw}`, teacherCookie, "GET", null, 400);
  await jsonReq(base, `/api/academic?batchId=${batchPagHw}&postsLimit=101`, teacherCookie, "GET", null, 400);
  await jsonReq(base, `/api/academic?batchId=${batchPagHw}&submissionsLimit=301`, teacherCookie, "GET", null, 400);

  const pagPage1 = await jsonReq(base, `/api/academic?batchId=${batchPagHw}`, teacherCookie, "GET", null, 200);
  assert.equal(pagPage1.postsPage.byKind.notice.hasMore, true);
  assert.equal(pagPage1.postsPage.byKind.material.hasMore, true);
  assert.equal(pagPage1.postsPage.byKind.homework.hasMore, true);
  assert.equal(pagPage1.posts.filter((p) => p.kind === "homework").length, 100, "High notice and material volume must not truncate homework");
  assert.equal(pagPage1.posts.filter((p) => p.kind === "notice").length, 100);
  assert.equal(pagPage1.posts.filter((p) => p.kind === "material").length, 100);

  const pagHwPage2 = await jsonReq(
    base,
    `/api/academic?batchId=${batchPagHw}&postKind=homework&postsCursor=${encodeURIComponent(pagPage1.postsPage.byKind.homework.nextCursor)}`,
    teacherCookie,
    "GET",
    null,
    200,
  );
  assert.equal(pagHwPage2.postsPage.byKind.homework.hasMore, false);
  const allPagedHwIds = new Set([
    ...pagPage1.posts.filter((p) => p.kind === "homework").map((p) => p.id),
    ...pagHwPage2.posts.map((p) => p.id),
  ]);
  assert.equal(allPagedHwIds.size, 110);

  const newestMassHwId = pagPage1.posts.find((p) => p.kind === "homework").id;
  await pool.query(
    `WITH inserted AS (
       INSERT INTO students (admission_number, name, class_id, board_id, guardian_name, guardian_phone)
       SELECT 'MASS-SUB-' || gs::text, 'Mass Student ' || gs::text, $1, $2, 'Guardian', '9000000000'
       FROM generate_series(1, 315) AS gs
       RETURNING id
     )
     INSERT INTO homework_submissions (post_id, student_id, answer_text, submitted_at)
     SELECT $3, id, 'Mass submission work', clock_timestamp() + (row_number() OVER () * interval '1 millisecond')
     FROM inserted`,
    [id(200), id(201), newestMassHwId],
  );

  const subPage1 = await jsonReq(base, `/api/academic?batchId=${batchPagHw}&postKind=homework`, teacherCookie, "GET", null, 200);
  assert.equal(subPage1.submissions.length, 300);
  assert.equal(subPage1.submissionsPage.hasMore, true);
  assert.ok(subPage1.submissionsPage.nextCursor);
  assert.ok(subPage1.submissions[0].version, "Submission payload must include optimistic version token");

  const subPage2 = await jsonReq(
    base,
    `/api/academic?batchId=${batchPagHw}&postKind=homework&submissionsCursor=${encodeURIComponent(subPage1.submissionsPage.nextCursor)}`,
    teacherCookie,
    "GET",
    null,
    200,
  );
  assert.equal(subPage2.submissions.length, 15);
  assert.equal(subPage2.submissionsPage.hasMore, false);
  const allSubIds = new Set([...subPage1.submissions, ...subPage2.submissions].map((s) => s.id));
  assert.equal(allSubIds.size, 315);

  const pagBrowser = await launchHeadlessChromium();
  try {
    const noticeErrors = [];
    const { context: stPagCtx, page: stPagPage } = await openSignedInWorkspace(
      pagBrowser,
      base,
      1440,
      accounts.a,
      password,
      { errors: noticeErrors },
    );

    let failNoticePage2Once = true;
    let capturedFailedNoticeCursor = null;
    const noticeCursorRequests = [];
    const noticeRouteHandler = async (route) => {
      const reqUrl = new URL(route.request().url());
      if (
        reqUrl.pathname === "/api/academic" &&
        reqUrl.searchParams.get("postKind") === "notice" &&
        reqUrl.searchParams.has("postsCursor")
      ) {
        const cursor = reqUrl.searchParams.get("postsCursor");
        noticeCursorRequests.push(cursor);
        if (failNoticePage2Once) {
          failNoticePage2Once = false;
          capturedFailedNoticeCursor = cursor;
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ ok: false, error: "Transient notice page failure" }),
          });
          return;
        }
      }
      await route.continue();
    };
    await stPagPage.route("**/api/academic*", noticeRouteHandler);

    await selectWorkspaceTab(stPagPage, "Notices & Circulars", 1440);
    await stPagPage.getByText("100 Loaded", { exact: true }).waitFor({ timeout: 15000 });
    assert.equal(await stPagPage.locator("main article").count(), 100);
    await stPagPage.getByRole("button", { name: "Load more notices" }).click();

    const noticeErrAlert = stPagPage.locator("div[role='alert']", { hasText: "Transient notice page failure" });
    await noticeErrAlert.waitFor({ timeout: 10000 });
    await stPagPage.getByText("100 Loaded", { exact: true }).waitFor({ timeout: 5000 });
    assert.equal(await stPagPage.locator("main article").count(), 100, "Failed Load More must keep Page 1 notices visible");
    assert.ok(capturedFailedNoticeCursor, "Failed Page 2 request must have sent postsCursor");

    const retryNoticeBtn = stPagPage.getByRole("button", { name: "Retry loading more notices" });
    await retryNoticeBtn.evaluate((el) => {
      el.click();
      el.click();
    });
    await stPagPage.getByText(/All \d+ authorized notices loaded\./).waitFor({ timeout: 15000 });
    await stPagPage.unroute("**/api/academic*", noticeRouteHandler);

    assert.equal(
      noticeCursorRequests.length,
      2,
      `Rapid Retry double-click must issue only 1 retry cursor request (total 2), got ${noticeCursorRequests.length}`,
    );
    assert.equal(
      noticeCursorRequests[1],
      capturedFailedNoticeCursor,
      "Retry must re-request the exact failed postsCursor without resetting pagination",
    );
    const loadedServerNoticeTitles = await stPagPage.locator("main article h3").allInnerTexts();
    assert.ok(loadedServerNoticeTitles.length >= 115, `Expected >=115 loaded notices, got ${loadedServerNoticeTitles.length}`);
    assert.equal(new Set(loadedServerNoticeTitles).size, loadedServerNoticeTitles.length, "Server notices must have zero duplicate IDs across pages");

    let failMatEmptyPage2Once = true;
    let capturedFailedMatCursor = null;
    const matCursorRequests = [];
    const matRouteHandler = async (route) => {
      const reqUrl = new URL(route.request().url());
      if (
        reqUrl.pathname === "/api/academic" &&
        reqUrl.searchParams.get("postKind") === "material" &&
        reqUrl.searchParams.has("postsCursor")
      ) {
        const cursor = reqUrl.searchParams.get("postsCursor");
        matCursorRequests.push(cursor);
        if (failMatEmptyPage2Once) {
          failMatEmptyPage2Once = false;
          capturedFailedMatCursor = cursor;
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ ok: false, error: "Transient material page failure" }),
          });
          return;
        }
      }
      await route.continue();
    };
    await stPagPage.route("**/api/academic*", matRouteHandler);

    await selectWorkspaceTab(stPagPage, "Study Materials", 1440);
    await stPagPage.getByText("Loaded Resources", { exact: true }).waitFor({ timeout: 15000 });
    await stPagPage.fill("input[aria-label='Search study materials']", "NoSuchMaterialOnPage1XYZ");
    await stPagPage.getByText("No loaded study materials match your current filters", { exact: true }).waitFor({ timeout: 10000 });
    await stPagPage.getByRole("button", { name: "Load more study materials" }).click();

    await stPagPage.locator("div[role='alert']", { hasText: "Transient material page failure" }).waitFor({ timeout: 10000 });
    await stPagPage.getByRole("button", { name: "Retry loading more study materials" }).click();
    await stPagPage.getByText(/All \d+ authorized study materials loaded\./).waitFor({ timeout: 15000 });
    await stPagPage.unroute("**/api/academic*", matRouteHandler);

    assert.equal(matCursorRequests.length, 2);
    assert.equal(matCursorRequests[1], capturedFailedMatCursor);
    await stPagPage.getByRole("button", { name: "Clear Filters" }).click();
    const totalMatText = await stPagPage.getByText(/All \d+ authorized study materials loaded\./).innerText();
    const totalMatNum = Number((totalMatText.match(/\d+/) ?? ["0"])[0]);
    assert.ok(totalMatNum >= 105, `Expected >=105 loaded Server materials, got ${totalMatText}`);

    await stPagPage.setViewportSize({ width: 390, height: 844 });
    const mobileMatOverflow = await stPagPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    assert.equal(mobileMatOverflow, false, "Server Study Materials pagination must not overflow horizontally at 390px");
    assert.equal(noticeErrors.length, 0, `Student pagination browser test had page errors: ${noticeErrors.join("; ")}`);
    await stPagCtx.close();

    const { context: tchPagCtx, page: tchPagPage } = await openSignedInWorkspace(
      pagBrowser,
      base,
      1440,
      accounts.newTeacher,
      password,
    );
    await selectWorkspaceTab(tchPagPage, "Notices", 1440);
    await tchPagPage.getByText("100 Loaded", { exact: true }).waitFor({ timeout: 15000 });

    let releaseHeldStaleRefresh = null;
    let noticeGetCount = 0;
    const staleRaceHandler = async (route) => {
      const reqUrl = new URL(route.request().url());
      if (
        reqUrl.pathname === "/api/academic" &&
        reqUrl.searchParams.get("postKind") === "notice" &&
        !reqUrl.searchParams.has("postsCursor")
      ) {
        noticeGetCount += 1;
        if (noticeGetCount === 1) {
          const response = await route.fetch().catch(() => null);
          const body = response ? await response.text().catch(() => "") : "";
          await new Promise((resolve) => {
            releaseHeldStaleRefresh = resolve;
          });
          if (response) {
            await route.fulfill({ response, body }).catch(() => {});
          } else {
            await route.abort().catch(() => {});
          }
          return;
        }
      }
      await route.continue();
    };
    await tchPagPage.route("**/api/academic*", staleRaceHandler);
    await tchPagPage.getByRole("button", { name: "Refresh" }).click();
    await tchPagPage.waitForTimeout(150);

    await tchPagPage.getByRole("button", { name: "Publish Notice" }).click();
    await tchPagPage.fill("#notice-title", "Server Phase 2I2C Race Guard Notice");
    await tchPagPage.fill("#notice-content", "Verifies stale pre-publish GET cannot overwrite newer post-publish list.");
    await tchPagPage.getByRole("button", { name: "Broadcast Notice" }).click();
    await tchPagPage.getByRole("heading", { name: "Server Phase 2I2C Race Guard Notice", exact: true }).waitFor({ timeout: 15000 });

    if (releaseHeldStaleRefresh) releaseHeldStaleRefresh();
    await tchPagPage.waitForTimeout(350);
    await tchPagPage.unroute("**/api/academic*", staleRaceHandler);
    assert.equal(
      await tchPagPage.getByRole("heading", { name: "Server Phase 2I2C Race Guard Notice", exact: true }).count(),
      1,
      "Stale delayed Page 1 response must never overwrite newer post-publish notice list",
    );

    await tchPagPage.getByRole("button", { name: "Load more notices" }).click();
    await tchPagPage.getByText(/All \d+ authorized notices loaded\./).waitFor({ timeout: 15000 });
    const tchTitles = await tchPagPage.locator("main article h3").allInnerTexts();
    assert.equal(new Set(tchTitles).size, tchTitles.length, "Teacher Notices after publish + Load More must have 0 duplicates");
    await tchPagCtx.close();
  } finally {
    await pagBrowser.close();
  }

  console.log("PASS: private study material storage, signed downloads, homework workflow, RBAC, Phase 2I.2B pagination/reassignment/locking/upcoming/concurrency, Phase 2I.2C browser pagination/retry/race, and 4-portal desktop/mobile Playwright E2E verified");
}
