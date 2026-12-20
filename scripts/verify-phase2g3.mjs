import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createDemoWorkspaceAdapter } from "../src/lib/workspace/demoAdapter.ts";
import { createServerWorkspaceAdapter } from "../src/lib/workspace/serverAdapter.ts";
import { clearAllDemoStorage } from "../src/lib/demoStorage.ts";

const root = process.cwd();
const filesToCheck = [
  "src/lib/academic/read.ts",
  "src/lib/academic/timetable.ts",
  "src/lib/academy/setup.ts",
  "src/lib/workspace/types.ts",
  "src/lib/workspace/serverAdapter.ts",
  "src/lib/workspace/demoAdapter.ts",
  "src/components/dashboard/TimetableModule.tsx",
];
for (const rel of filesToCheck) {
  const txt = fs.readFileSync(path.join(root, rel), "utf8");
  assert.equal(/[\u2013\u2014]/.test(txt), false, `${rel} must not contain en/em dashes`);
  assert.equal(/(^|\s)\/\/|\/\*/m.test(txt.replace(/https?:\/\//g, "")), false, `${rel} must not contain code comments`);
}

clearAllDemoStorage();
const demoTeacher = createDemoWorkspaceAdapter(() => ({
  userId: "t1",
  role: "teacher",
  profileId: "tch-azhar",
  name: "Azhar Sir",
}));
const demoAcad = await demoTeacher.readAcademic({ eventsLimit: 50 });
assert.equal(demoAcad.ok, true);
assert.deepEqual(demoAcad.data.eventsPage?.hasMore, false);
assert.equal(demoAcad.data.eventsPage?.nextCursor, null);
assert.equal(demoAcad.data.eventsPage?.limit, 50);

const totalMockEvents = 125;
const mockBatchId = "00000000-0000-4000-8000-000000000401";
const mockClassId = "00000000-0000-4000-8000-000000000200";
const mockBoardId = "00000000-0000-4000-8000-000000000201";
const mockSubjectId = "00000000-0000-4000-8000-000000000202";
const mockTeacherId = "00000000-0000-4000-8000-000000000300";
const mockStudentId = "00000000-0000-4000-8000-000000000101";

const generatedEvents = Array.from({ length: totalMockEvents }, (_, idx) => {
  const startMs = Date.UTC(2027, 0, 1) + idx * 86400000;
  return {
    id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
    batchId: mockBatchId,
    title: `Session ${idx + 1}`,
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(startMs + 3600000).toISOString(),
    status: "scheduled",
    version: "v1",
  };
});

const requests = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input);
  requests.push({ url, method: init?.method ?? "GET", body: init?.body ? String(init.body) : undefined });
  if (url.startsWith("/api/academic?")) {
    const qs = new URLSearchParams(url.split("?")[1] || "");
    const limit = Number(qs.get("eventsLimit") || "100");
    const cursor = qs.get("eventsCursor");
    let startIdx = 0;
    if (cursor) {
      const [, idPart] = cursor.split("|");
      const found = generatedEvents.findIndex((e) => e.id === idPart);
      startIdx = found >= 0 ? found + 1 : generatedEvents.length;
    }
    const slice = generatedEvents.slice(startIdx, startIdx + limit);
    const hasMore = startIdx + limit < generatedEvents.length;
    const last = slice[slice.length - 1];
    return new Response(
      JSON.stringify({
        ok: true,
        batches: [
          {
            id: mockBatchId,
            name: "Upcoming Alpha",
            status: "upcoming",
            className: "Class X",
            boardName: "ICSE",
            subjectName: "Mathematics",
            teacherId: mockTeacherId,
            teacherName: "Azhar Sir",
          },
        ],
        posts: [],
        submissions: [],
        events: slice,
        eventsPage: {
          limit,
          hasMore,
          nextCursor: hasMore && last ? `${last.startsAt}|${last.id}` : null,
          from: qs.get("eventsFrom") || "2026-12-01T00:00:00.000Z",
          to: qs.get("eventsTo") || null,
        },
        assessments: [],
        marks: [],
        remarks: [],
        roster: [],
        dayMarks: [],
        selectedBatch: mockBatchId,
        date: "2026-12-16",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }
  return new Response(JSON.stringify({ ok: true, item: { id: mockBatchId, updated_at: "v2", status: "upcoming" } }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

try {
  const parentAdapter = createServerWorkspaceAdapter(() => ({
    userId: "p1",
    role: "parent",
    profileId: "par-1",
    allowedStudentIds: [mockStudentId],
    name: "Parent User",
  }));
  const deniedWard = await parentAdapter.readAcademic({ studentId: "00000000-0000-4000-8000-000000000199" });
  assert.equal(deniedWard.ok, false);
  assert.equal(deniedWard.reason, "forbidden");

  const collectedIds = new Set();
  let cursor;
  let pages = 0;
  do {
    const res = await parentAdapter.readAcademic({
      studentId: mockStudentId,
      eventsFrom: "2027-01-01",
      eventsTo: "2027-12-31",
      eventsCursor: cursor,
      eventsLimit: 100,
    });
    assert.equal(res.ok, true);
    assert.equal(res.data.batches[0]?.status, "upcoming");
    for (const ev of res.data.events) collectedIds.add(ev.id);
    cursor = res.data.eventsPage?.hasMore ? res.data.eventsPage.nextCursor : null;
    pages += 1;
  } while (cursor);
  assert.equal(pages, 2);
  assert.equal(collectedIds.size, totalMockEvents);

  const page1Qs = new URLSearchParams(requests[0].url.split("?")[1]);
  assert.equal(page1Qs.get("studentId"), mockStudentId);
  assert.equal(page1Qs.get("eventsFrom"), "2027-01-01");
  assert.equal(page1Qs.get("eventsTo"), "2027-12-31");
  assert.equal(page1Qs.get("eventsLimit"), "100");

  const adminAdapter = createServerWorkspaceAdapter(() => ({
    userId: "a1",
    role: "academy-admin",
    profileId: null,
    name: "Admin",
  }));
  const badCreateStatus = await adminAdapter.createSetupItem({
    kind: "batch",
    name: "Bad Batch",
    classId: mockClassId,
    boardId: mockBoardId,
    subjectId: mockSubjectId,
    teacherId: mockTeacherId,
    capacity: 25,
    status: "archived",
  });
  assert.equal(badCreateStatus.ok, false);
  assert.equal(badCreateStatus.reason, "invalid_request");

  const okCreateUpcoming = await adminAdapter.createSetupItem({
    kind: "batch",
    name: "Upcoming Physics",
    classId: mockClassId,
    boardId: mockBoardId,
    subjectId: mockSubjectId,
    teacherId: mockTeacherId,
    capacity: 25,
    status: "upcoming",
  });
  assert.equal(okCreateUpcoming.ok, true);

  const badUpdateStatus = await adminAdapter.updateSetupItem({
    kind: "batch",
    id: mockBatchId,
    version: "v1",
    status: "completed",
  });
  assert.equal(badUpdateStatus.ok, false);
  assert.equal(badUpdateStatus.reason, "invalid_request");

  const emptyBatchUpdate = await adminAdapter.updateSetupItem({
    kind: "batch",
    id: mockBatchId,
    version: "v1",
  });
  assert.equal(emptyBatchUpdate.ok, false);
  assert.equal(emptyBatchUpdate.reason, "invalid_request");

  const okTransition = await adminAdapter.updateSetupItem({
    kind: "batch",
    id: mockBatchId,
    version: "v1",
    status: "upcoming",
  });
  assert.equal(okTransition.ok, true);
} finally {
  globalThis.fetch = originalFetch;
  clearAllDemoStorage();
}

console.log("PASS: Phase 2G.3 timetable pagination/date-window contracts, upcoming batch setup validation, and demo/server alignment verified");
