import assert from "node:assert/strict";
import { id } from "./fixtures.mjs";

export async function verifyAcademic(pool, base, fixture) {
  const login = async (account) => {
    const response = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ identifier: account.identifier, password: fixture.password }) });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  };
  const teacher = await login(fixture.accounts.newTeacher);
  const student = await login(fixture.accounts.a);
  const parent = await login(fixture.accounts.parent);
  const otherParent = await login(fixture.accounts["other-parent"]);
  const admin = await login(fixture.accounts.admin);
  const teacherId = (await pool.query("SELECT id FROM teachers WHERE email='teacher.new@synthetic.example.test'")).rows[0].id;
  const batchId = id(970);
  await pool.query("INSERT INTO batches (id,name,subject_id,class_id,board_id,teacher_id) VALUES ($1,'Academic Test Batch',$2,$3,$4,$5)", [batchId, id(202), id(200), id(201), teacherId]);
  await pool.query("INSERT INTO enrollments (student_id,batch_id,monthly_fee_paise) VALUES ($1,$2,0)", [fixture.accounts.a.studentId, batchId]);
  const request = async (cookie, method, body, status, search = "") => {
    const response = await fetch(`${base}/api/academic${search}`, { method, headers: { Origin: base, Cookie: cookie, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    assert.equal(response.status, status, `${method} /api/academic ${response.status}: ${(await response.clone().text()).slice(0, 200)}`);
    return response.json();
  };
  await request(otherParent, "GET", null, 403, `?studentId=${fixture.accounts.a.studentId}`);
  await request(student, "POST", { action: "attendance", batchId, studentId: fixture.accounts.a.studentId, date: fixture.today, status: "present" }, 403);
  await request(teacher, "POST", { action: "attendance", batchId: id(401), studentId: fixture.accounts.a.studentId, date: fixture.today, status: "present" }, 403);
  const date = fixture.shift(fixture.today, -2);
  const first = (await request(teacher, "POST", { action: "attendance", batchId, studentId: fixture.accounts.a.studentId, date, status: "present" }, 201)).item;
  await request(teacher, "POST", { action: "attendance", batchId, studentId: fixture.accounts.a.studentId, date, status: "absent" }, 409);
  await request(teacher, "POST", { action: "attendance", batchId, studentId: fixture.accounts.a.studentId, date, status: "absent", version: first.updatedAt, reason: "Synthetic correction" }, 201);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM attendance_corrections WHERE attendance_id=$1", [first.id])).rows[0].n, 1);
  const start = new Date(Date.now() + 3 * 86400000).toISOString();
  const end = new Date(Date.now() + 3 * 86400000 + 3600000).toISOString();
  const timetable = (await request(teacher, "POST", { action: "timetable", batchId, title: "Synthetic lesson", startsAt: start, endsAt: end }, 201)).item;
  await request(teacher, "POST", { action: "timetable", batchId, title: "Overlap", startsAt: start, endsAt: end }, 409);
  const view = await request(teacher, "GET", null, 200, `?batchId=${batchId}&date=${date}`);
  assert.equal(view.roster.length, 1);
  assert.equal(view.dayMarks[0].status, "absent");
  await request(teacher, "PATCH", { action: "cancelTimetable", id: timetable.id, version: "stale", reason: "Synthetic change" }, 409);
  await request(teacher, "PATCH", { action: "cancelTimetable", id: timetable.id, version: view.events.find((event) => event.id === timetable.id).version, reason: "Synthetic change" }, 200);
  const post = (await request(teacher, "POST", { action: "post", kind: "material", batchId, title: "Synthetic notes", body: "Synthetic lesson text" }, 201)).item;
  assert.ok(post.id);
  await request(admin, "POST", { action: "post", kind: "notice", title: "Synthetic notice", body: "Synthetic announcement", audience: "parents" }, 201);
  assert.equal((await request(teacher, "GET", null, 200, `?batchId=${batchId}`)).posts.some((item) => item.title === "Synthetic notice"), false);
  assert.equal((await request(student, "GET", null, 200)).posts.some((item) => item.title === "Synthetic notice"), false);
  await request(teacher, "POST", { action: "post", kind: "notice", title: "Global", body: "Denied" }, 403);
  const result = (await request(teacher, "POST", { action: "assessment", batchId, title: "Synthetic assessment", maxMarks: 20 }, 201)).item;
  await request(teacher, "POST", { action: "mark", assessmentId: result.id, studentId: fixture.accounts.a.studentId, marks: 25 }, 400);
  await request(teacher, "PATCH", { action: "publishAssessment", id: result.id, confirm: true }, 409);
  assert.equal((await request(student, "GET", null, 200)).assessments.some((item) => item.id === result.id), false);
  await request(teacher, "POST", { action: "mark", assessmentId: result.id, studentId: fixture.accounts.a.studentId, marks: 18 }, 201);
  await request(teacher, "PATCH", { action: "publishAssessment", id: result.id, confirm: true }, 200);
  await request(teacher, "POST", { action: "mark", assessmentId: result.id, studentId: fixture.accounts.a.studentId, marks: 19 }, 409);
  const published = await request(parent, "GET", null, 200, `?studentId=${fixture.accounts.a.studentId}`);
  assert.equal(published.marks.find((mark) => mark.assessmentId === result.id).marks, 18);
  assert.ok(published.posts.some((item) => item.title === "Synthetic notice"));
  await request(teacher, "POST", { action: "remark", batchId, studentId: fixture.accounts.a.studentId, body: "Synthetic progress remark" }, 201);
  assert.ok((await request(parent, "GET", null, 200, `?studentId=${fixture.accounts.a.studentId}`)).remarks.some((item) => item.body === "Synthetic progress remark"));
  assert.ok((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action LIKE 'assessment_%' OR action LIKE 'attendance_%' OR action LIKE 'timetable_%'")).rows[0].n >= 6);

  const teacherA = await login(fixture.accounts.teacher);
  const teacherAId = id(300);
  await pool.query("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [teacherAId, id(202)]);
  await pool.query("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [teacherId, id(202)]);
  const batchReassignA = id(971);
  const batchReassignB = id(972);
  const batchUnrelatedA = id(973);
  await pool.query(
    "INSERT INTO batches (id,name,subject_id,class_id,board_id,teacher_id) VALUES ($1,'Reassign Batch One',$2,$3,$4,$5),($6,'Reassign Batch Two',$2,$3,$4,$7),($8,'Unrelated Teacher A Batch',$2,$3,$4,$5)",
    [batchReassignA, id(202), id(200), id(201), teacherAId, batchReassignB, teacherId, batchUnrelatedA],
  );
  const setupRequest = async (method, body, status) => {
    const response = await fetch(`${base}/api/admin/setup`, {
      method,
      headers: { Origin: base, Cookie: admin, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(response.status, status, `${method} /api/admin/setup ${response.status}: ${(await response.clone().text()).slice(0, 200)}`);
    return response.json();
  };
  const d5Start = Date.now() + 5 * 86400000;
  const isoAt = (offsetMs) => new Date(d5Start + offsetMs).toISOString();
  const evTransfer = (await request(teacherA, "POST", { action: "timetable", batchId: batchReassignA, title: "Transfer Scheduled", startsAt: isoAt(0), endsAt: isoAt(3600000) }, 201)).item;
  const evCancel = (await request(teacherA, "POST", { action: "timetable", batchId: batchReassignA, title: "Cancelled Historical", startsAt: isoAt(14400000), endsAt: isoAt(18000000) }, 201)).item;
  const batchViewA = await request(teacherA, "GET", null, 200, `?batchId=${batchReassignA}`);
  await request(teacherA, "PATCH", { action: "cancelTimetable", id: evCancel.id, version: batchViewA.events.find((e) => e.id === evCancel.id).version, reason: "Cancelled before reassignment" }, 200);
  const evUnrelated = (await request(teacherA, "POST", { action: "timetable", batchId: batchUnrelatedA, title: "Unrelated Batch Event", startsAt: isoAt(7200000), endsAt: isoAt(10800000) }, 201)).item;
  const evConflict = (await request(teacher, "POST", { action: "timetable", batchId: batchReassignB, title: "Teacher B Overlapping", startsAt: isoAt(1800000), endsAt: isoAt(5400000) }, 201)).item;

  const setupBefore = await setupRequest("GET", null, 200);
  const b971Row = setupBefore.batches.find((b) => b.id === batchReassignA);
  assert.ok(b971Row);
  await setupRequest("PATCH", { kind: "batch", id: batchReassignA, version: b971Row.updated_at, teacherId }, 409);
  const rollbackCheck = await pool.query(
    "SELECT (SELECT teacher_id FROM batches WHERE id=$1) AS batch_tid, (SELECT updated_at::text FROM batches WHERE id=$1) AS batch_ver, (SELECT teacher_id FROM timetable_events WHERE id=$2) AS ev_tid, (SELECT teacher_id FROM timetable_events WHERE id=$3) AS cancel_tid",
    [batchReassignA, evTransfer.id, evCancel.id],
  );
  assert.equal(rollbackCheck.rows[0].batch_tid, teacherAId);
  assert.equal(rollbackCheck.rows[0].batch_ver, b971Row.updated_at);
  assert.equal(rollbackCheck.rows[0].ev_tid, teacherAId);
  assert.equal(rollbackCheck.rows[0].cancel_tid, teacherAId);

  const batchViewB = await request(teacher, "GET", null, 200, `?batchId=${batchReassignB}`);
  await request(teacher, "PATCH", { action: "cancelTimetable", id: evConflict.id, version: batchViewB.events.find((e) => e.id === evConflict.id).version, reason: "Cleared conflict" }, 200);
  const evAbutting = (await request(teacher, "POST", { action: "timetable", batchId: batchReassignB, title: "Teacher B Abutting", startsAt: isoAt(3600000), endsAt: isoAt(7200000) }, 201)).item;

  await setupRequest("PATCH", { kind: "batch", id: batchReassignA, version: b971Row.updated_at, teacherId }, 200);
  const postRows = (
    await pool.query(
      "SELECT id, teacher_id, status FROM timetable_events WHERE id = ANY($1::uuid[])",
      [[evTransfer.id, evCancel.id, evUnrelated.id, evAbutting.id]],
    )
  ).rows;
  const byId = Object.fromEntries(postRows.map((row) => [row.id, row]));
  assert.equal(byId[evTransfer.id].teacher_id, teacherId);
  assert.equal(byId[evTransfer.id].status, "scheduled");
  assert.equal(byId[evCancel.id].teacher_id, teacherAId);
  assert.equal(byId[evCancel.id].status, "cancelled");
  assert.equal(byId[evUnrelated.id].teacher_id, teacherAId);
  assert.equal(byId[evAbutting.id].teacher_id, teacherId);

  await request(teacherA, "POST", { action: "timetable", batchId: batchUnrelatedA, title: "Teacher A Freed Slot", startsAt: isoAt(0), endsAt: isoAt(3600000) }, 201);
  await request(teacher, "POST", { action: "timetable", batchId: batchReassignB, title: "Blocked By Transferred Slot", startsAt: isoAt(900000), endsAt: isoAt(2700000) }, 409);
  assert.ok((await pool.query("SELECT count(*)::int AS n FROM audit_logs WHERE action='setup_batch_updated' AND entity_id=$1", [batchReassignA])).rows[0].n >= 1);

  const batchPaginated = id(974);
  await pool.query(
    "INSERT INTO batches (id,name,subject_id,class_id,board_id,teacher_id,capacity) VALUES ($1,'Paginated Timetable Batch',$2,$3,$4,$5,50)",
    [batchPaginated, id(202), id(200), id(201), teacherAId],
  );
  await pool.query(
    "INSERT INTO enrollments (student_id,batch_id,monthly_fee_paise) VALUES ($1,$2,0)",
    [fixture.accounts.a.studentId, batchPaginated],
  );
  const teacherAUserId = (await pool.query("SELECT user_id FROM teachers WHERE id=$1", [teacherAId])).rows[0].user_id;
  await pool.query(
    "INSERT INTO timetable_events (batch_id,teacher_id,title,starts_at,ends_at,status,created_by_id) SELECT $1,$2,'Paginated Slot ' || gs::text, (date_trunc('hour', now()) + interval '10 days' + (gs * interval '1 day')), (date_trunc('hour', now()) + interval '10 days' + (gs * interval '1 day') + interval '1 hour'), 'scheduled', $3 FROM generate_series(1, 115) AS gs",
    [batchPaginated, teacherAId, teacherAUserId],
  );

  const unauthAcademic = await fetch(`${base}/api/academic?batchId=${batchPaginated}`);
  assert.equal(unauthAcademic.status, 401);
  await request(teacherA, "GET", null, 400, `?batchId=${batchPaginated}&eventsLimit=101`);
  await request(teacherA, "GET", null, 400, `?batchId=${batchPaginated}&eventsLimit=0`);
  await request(teacherA, "GET", null, 400, `?batchId=${batchPaginated}&eventsCursor=invalid-cursor`);
  await request(teacherA, "GET", null, 400, `?batchId=${batchPaginated}&eventsFrom=2020-01-01`);
  await request(teacherA, "GET", null, 400, `?batchId=${batchPaginated}&eventsFrom=2027-02-10&eventsTo=2027-02-01`);

  const drainAcademicEvents = async (cookie, searchBase) => {
    const firstPage = await request(cookie, "GET", null, 200, searchBase);
    const collected = [...firstPage.events];
    let page = firstPage.eventsPage;
    assert.ok(page && typeof page.hasMore === "boolean" && typeof page.limit === "number");
    let guard = 0;
    while (page.hasMore && page.nextCursor) {
      guard += 1;
      assert.ok(guard <= 20, "Pagination loop exceeded safety bound");
      const sep = searchBase.includes("?") ? "&" : "?";
      const nextPage = await request(
        cookie,
        "GET",
        null,
        200,
        `${searchBase}${sep}eventsFrom=${encodeURIComponent(page.from)}&eventsLimit=${page.limit}&eventsCursor=${encodeURIComponent(page.nextCursor)}`,
      );
      for (const ev of nextPage.events) collected.push(ev);
      page = nextPage.eventsPage;
    }
    assert.equal(page.hasMore, false);
    assert.equal(page.nextCursor, null);
    return { firstPage, collected };
  };

  const teacherPaged = await drainAcademicEvents(teacherA, `?batchId=${batchPaginated}`);
  assert.equal(teacherPaged.firstPage.events.length, 100);
  assert.equal(teacherPaged.firstPage.eventsPage.hasMore, true);
  assert.equal(new Set(teacherPaged.collected.map((e) => e.id)).size, 115);

  const studentPaged = await drainAcademicEvents(student, `?batchId=${batchPaginated}`);
  assert.equal(new Set(studentPaged.collected.map((e) => e.id)).size, 115);
  const parentPaged = await drainAcademicEvents(parent, `?studentId=${fixture.accounts.a.studentId}&batchId=${batchPaginated}`);
  assert.equal(new Set(parentPaged.collected.map((e) => e.id)).size, 115);
  await request(otherParent, "GET", null, 403, `?studentId=${fixture.accounts.a.studentId}&batchId=${batchPaginated}`);

  const winStart = new Date(Date.now() + 11 * 86400000).toISOString();
  const winEnd = new Date(Date.now() + 23 * 86400000).toISOString();
  const windowPage1 = await request(
    teacherA,
    "GET",
    null,
    200,
    `?batchId=${batchPaginated}&eventsFrom=${encodeURIComponent(winStart)}&eventsTo=${encodeURIComponent(winEnd)}&eventsLimit=8`,
  );
  assert.equal(windowPage1.events.length, 8);
  assert.equal(windowPage1.eventsPage.hasMore, true);
  const windowPage2 = await request(
    teacherA,
    "GET",
    null,
    200,
    `?batchId=${batchPaginated}&eventsFrom=${encodeURIComponent(winStart)}&eventsTo=${encodeURIComponent(winEnd)}&eventsLimit=8&eventsCursor=${encodeURIComponent(windowPage1.eventsPage.nextCursor)}`,
  );
  assert.equal(windowPage2.eventsPage.hasMore, false);
  const combinedWindowIds = new Set([...windowPage1.events, ...windowPage2.events].map((e) => e.id));
  assert.equal(combinedWindowIds.size, windowPage1.events.length + windowPage2.events.length);
  assert.ok(combinedWindowIds.size >= 11 && combinedWindowIds.size <= 13);

  const setupSnapForStudent = await setupRequest("GET", null, 200);
  const studentAProfile = setupSnapForStudent.students.find((s) => s.id === fixture.accounts.a.studentId);
  assert.ok(studentAProfile);
  await setupRequest("POST", { kind: "batch", name: "Invalid Status Batch", classId: studentAProfile.class_id, boardId: studentAProfile.board_id, subjectId: id(202), teacherId: teacherAId, capacity: 20, status: "archived" }, 400);
  const upcomingBatch = (await setupRequest("POST", { kind: "batch", name: "Upcoming Consistency Batch", classId: studentAProfile.class_id, boardId: studentAProfile.board_id, subjectId: id(202), teacherId: teacherAId, capacity: 20, status: "upcoming" }, 201)).item;
  assert.equal(upcomingBatch.status, "upcoming");

  await setupRequest("POST", { kind: "enrollment", studentId: fixture.accounts.a.studentId, batchId: upcomingBatch.id, monthlyFeePaise: 0 }, 400);

  const assignRequest = async (cookie, path, status) => {
    const response = await fetch(`${base}${path}`, { headers: { Cookie: cookie } });
    assert.equal(response.status, status, `GET ${path}: ${response.status}`);
    return response.json();
  };
  const teacherAssignList = await assignRequest(teacherA, "/api/assignments", 200);
  assert.equal(teacherAssignList.batches.find((b) => b.id === upcomingBatch.id)?.status, "upcoming");
  await assignRequest(teacherA, `/api/assignments?batchId=${upcomingBatch.id}`, 200);
  await assignRequest(teacher, `/api/assignments?batchId=${upcomingBatch.id}`, 403);

  const upStart = new Date(Date.now() + 140 * 86400000).toISOString();
  const upEnd = new Date(Date.now() + 140 * 86400000 + 3600000).toISOString();
  const upcomingEv = (await request(teacherA, "POST", { action: "timetable", batchId: upcomingBatch.id, title: "Upcoming Orientation", startsAt: upStart, endsAt: upEnd }, 201)).item;
  await request(teacher, "POST", { action: "timetable", batchId: upcomingBatch.id, title: "Unauthorized Teacher", startsAt: upStart, endsAt: upEnd }, 403);
  await request(student, "POST", { action: "timetable", batchId: upcomingBatch.id, title: "Student Write", startsAt: upStart, endsAt: upEnd }, 403);

  const teacherUpcomingAcad = await request(teacherA, "GET", null, 200, `?batchId=${upcomingBatch.id}`);
  assert.equal(teacherUpcomingAcad.batches.find((b) => b.id === upcomingBatch.id)?.status, "upcoming");
  assert.ok(teacherUpcomingAcad.events.some((e) => e.id === upcomingEv.id));
  const adminUpcomingAcad = await request(admin, "GET", null, 200, `?batchId=${upcomingBatch.id}`);
  assert.equal(adminUpcomingAcad.batches.find((b) => b.id === upcomingBatch.id)?.status, "upcoming");
  assert.ok(adminUpcomingAcad.events.some((e) => e.id === upcomingEv.id));
  await request(teacher, "GET", null, 403, `?batchId=${upcomingBatch.id}`);

  const setupWithUpcoming = await setupRequest("GET", null, 200);
  const upRow1 = setupWithUpcoming.batches.find((b) => b.id === upcomingBatch.id);
  await setupRequest("PATCH", { kind: "batch", id: upcomingBatch.id, version: upRow1.updated_at, status: "archived" }, 409);

  const activatedBatch = (await setupRequest("PATCH", { kind: "batch", id: upcomingBatch.id, version: upRow1.updated_at, status: "active" }, 200)).item;
  assert.equal(activatedBatch.status, "active");
  const upEnrollment = (await setupRequest("POST", { kind: "enrollment", studentId: fixture.accounts.a.studentId, batchId: upcomingBatch.id, monthlyFeePaise: 0 }, 201)).item;

  const returnedToUpcoming = (await setupRequest("PATCH", { kind: "batch", id: upcomingBatch.id, version: activatedBatch.updated_at, status: "upcoming" }, 200)).item;
  assert.equal(returnedToUpcoming.status, "upcoming");

  const studentUpcomingAcad = await request(student, "GET", null, 200, `?batchId=${upcomingBatch.id}`);
  assert.equal(studentUpcomingAcad.batches.find((b) => b.id === upcomingBatch.id)?.status, "upcoming");
  assert.ok(studentUpcomingAcad.events.some((e) => e.id === upcomingEv.id));
  const parentUpcomingAcad = await request(parent, "GET", null, 200, `?studentId=${fixture.accounts.a.studentId}&batchId=${upcomingBatch.id}`);
  assert.ok(parentUpcomingAcad.events.some((e) => e.id === upcomingEv.id));
  await request(otherParent, "GET", null, 403, `?studentId=${fixture.accounts.a.studentId}&batchId=${upcomingBatch.id}`);

  const evMetaRow = (await request(teacherA, "GET", null, 200, `?batchId=${upcomingBatch.id}`)).events.find((e) => e.id === upcomingEv.id);
  await request(teacherA, "PATCH", { action: "cancelTimetable", id: upcomingEv.id, version: evMetaRow.version, reason: "Archive cleanup" }, 200);
  const upSetupSnap = await setupRequest("GET", null, 200);
  const upEnrVersion = upSetupSnap.enrollments.find((e) => e.id === upEnrollment.id).updated_at;
  await setupRequest("PATCH", { kind: "enrollment", id: upEnrollment.id, version: upEnrVersion, status: "paused" }, 200);
  const archivedBatch = (await setupRequest("PATCH", { kind: "batch", id: upcomingBatch.id, version: returnedToUpcoming.updated_at, status: "archived" }, 200)).item;
  assert.equal(archivedBatch.status, "archived");

  await setupRequest("PATCH", { kind: "batch", id: upcomingBatch.id, version: archivedBatch.updated_at, status: "active" }, 409);
  const teacherAssignAfterArchive = await assignRequest(teacherA, "/api/assignments", 200);
  assert.equal(teacherAssignAfterArchive.batches.some((b) => b.id === upcomingBatch.id), false);
  await assignRequest(teacherA, `/api/assignments?batchId=${upcomingBatch.id}`, 403);
  await request(teacherA, "POST", { action: "timetable", batchId: upcomingBatch.id, title: "Archived Write", startsAt: upStart, endsAt: upEnd }, 403);
  await request(admin, "GET", null, 403, `?batchId=${upcomingBatch.id}`);
  await request(teacherA, "GET", null, 403, `?batchId=${upcomingBatch.id}`);
  await request(student, "GET", null, 403, `?batchId=${upcomingBatch.id}`);
  await request(parent, "GET", null, 403, `?studentId=${fixture.accounts.a.studentId}&batchId=${upcomingBatch.id}`);

  const adminFeed = await request(admin, "GET", null, 200);
  assert.equal(adminFeed.batches.some((b) => b.id === upcomingBatch.id), false);
  const teacherFeed = await request(teacherA, "GET", null, 200);
  assert.equal(teacherFeed.batches.some((b) => b.id === upcomingBatch.id), false);
  const studentFeed = await request(student, "GET", null, 200);
  assert.equal(studentFeed.batches.some((b) => b.id === upcomingBatch.id), false);

  console.log("PASS: academic marking and correction, timetable pagination/completeness, upcoming batch consistency, publication gates, parent scope and audit in PostgreSQL");
}
