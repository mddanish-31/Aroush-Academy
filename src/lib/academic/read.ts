import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { academic_posts, academic_remarks, assessments, assessment_marks, homework_submissions, timetable_events } from "@/db/schema/academic";
import { attendance } from "@/db/schema/attendance";
import { batches, enrollments } from "@/db/schema/cohorts";
import { users } from "@/db/schema/identity";
import { students, teachers } from "@/db/schema/people";
import { academic_boards, academic_classes, academic_subjects } from "@/db/schema/taxonomy";
import type { ServerIdentity } from "@/lib/auth/profileTypes";
import { calendarDate, forbidden, invalid, studentFor, uuid } from "./access";
import { signDownloadToken } from "./downloadToken";

const DAY_MS = 86400000;
const MAX_TIMETABLE_WINDOW_MS = 366 * DAY_MS;
const DEFAULT_TIMETABLE_LOOKBACK_MS = 30 * DAY_MS;
const DEFAULT_TIMETABLE_LIMIT = 100;
const DEFAULT_POST_KIND_LIMIT = 100;
const DEFAULT_SUBMISSIONS_LIMIT = 300;
const POST_KINDS = ["notice", "material", "homework"] as const;
type AcademicPostKind = (typeof POST_KINDS)[number];
const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function parseEventBoundary(value: string, edge: "from" | "to") {
  if (calendarDate(value)) {
    const startMs = Date.parse(`${value}T00:00:00+05:30`);
    if (!Number.isFinite(startMs)) return invalid();
    return {
      date: new Date(edge === "to" ? startMs + DAY_MS : startMs),
      exclusiveTo: edge === "to",
    };
  }
  if (ISO_INSTANT_RE.test(value)) {
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) return invalid();
    return { date: new Date(ms), exclusiveTo: false };
  }
  return invalid();
}

function parseTimeIdCursor(raw: string) {
  const parts = raw.split("|");
  if (parts.length !== 2 || !ISO_INSTANT_RE.test(parts[0]) || !uuid(parts[1])) return invalid();
  const ms = Date.parse(parts[0]);
  if (!Number.isFinite(ms)) return invalid();
  return { at: new Date(ms), id: parts[1].toLowerCase() };
}

function parseBoundedLimit(raw: string | null, defaultLimit: number, maxLimit: number) {
  if (raw === null) return defaultLimit;
  if (!/^\d{1,3}$/.test(raw)) return invalid();
  const parsed = Number(raw);
  if (parsed < 1 || parsed > maxLimit) return invalid();
  return parsed;
}

export async function readAcademic(identity: ServerIdentity, query: URLSearchParams) {
  const allowedKeys = [
    "studentId",
    "batchId",
    "date",
    "eventsFrom",
    "eventsTo",
    "eventsCursor",
    "eventsLimit",
    "postKind",
    "postsCursor",
    "postsLimit",
    "submissionsCursor",
    "submissionsLimit",
  ];
  if (query.toString().length > 1024 || [...query.keys()].some((key) => !allowedKeys.includes(key) || query.getAll(key).length !== 1)) return invalid();
  if (identity.role !== "academy-admin" && identity.role !== "teacher" && identity.role !== "student" && identity.role !== "parent") return forbidden();
  if (identity.profileStatus !== "ready" && identity.role !== "academy-admin") return forbidden();
  const studentId = identity.role === "student" || identity.role === "parent" ? studentFor(identity, query.get("studentId") ?? undefined) : null;
  const selectedBatch = query.get("batchId");
  const date = query.get("date") ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (!calendarDate(date) || (selectedBatch !== null && !uuid(selectedBatch))) return invalid();

  const eventsLimit = parseBoundedLimit(query.get("eventsLimit"), DEFAULT_TIMETABLE_LIMIT, 100);
  const rawPostKind = query.get("postKind");
  const postKind =
    rawPostKind === null
      ? null
      : POST_KINDS.includes(rawPostKind as AcademicPostKind)
        ? (rawPostKind as AcademicPostKind)
        : invalid();
  const postsLimit = parseBoundedLimit(query.get("postsLimit"), DEFAULT_POST_KIND_LIMIT, 100);
  const rawPostsCursor = query.get("postsCursor");
  if (rawPostsCursor !== null && !postKind) return invalid();
  const postsCursor = rawPostsCursor !== null ? parseTimeIdCursor(rawPostsCursor) : null;
  const submissionsLimit = parseBoundedLimit(query.get("submissionsLimit"), DEFAULT_SUBMISSIONS_LIMIT, 300);
  const rawSubmissionsCursor = query.get("submissionsCursor");
  const submissionsCursor = rawSubmissionsCursor !== null ? parseTimeIdCursor(rawSubmissionsCursor) : null;

  const nowMs = Date.now();
  const rawFrom = query.get("eventsFrom");
  const rawTo = query.get("eventsTo");
  const parsedTo = rawTo !== null ? parseEventBoundary(rawTo, "to") : null;
  const parsedFrom = rawFrom !== null ? parseEventBoundary(rawFrom, "from") : null;
  const eventsFromDate = parsedFrom
    ? parsedFrom.date
    : parsedTo
      ? new Date(Math.min(nowMs - DEFAULT_TIMETABLE_LOOKBACK_MS, parsedTo.date.getTime() - DEFAULT_TIMETABLE_LOOKBACK_MS))
      : new Date(nowMs - DEFAULT_TIMETABLE_LOOKBACK_MS);
  if (nowMs - eventsFromDate.getTime() > MAX_TIMETABLE_WINDOW_MS) return invalid();
  if (parsedTo) {
    const emptyOrInverted = parsedTo.exclusiveTo
      ? parsedTo.date.getTime() <= eventsFromDate.getTime()
      : parsedTo.date.getTime() < eventsFromDate.getTime();
    if (emptyOrInverted || parsedTo.date.getTime() - eventsFromDate.getTime() > MAX_TIMETABLE_WINDOW_MS + (parsedTo.exclusiveTo ? DAY_MS : 0)) {
      return invalid();
    }
  }
  const rawCursor = query.get("eventsCursor");
  const eventsCursor = rawCursor !== null ? parseTimeIdCursor(rawCursor) : null;

  const batchSelect = {
    id: batches.id,
    name: batches.name,
    status: batches.status,
    teacherId: batches.teacher_id,
    subjectId: batches.subject_id,
    classId: batches.class_id,
    boardId: batches.board_id,
    subjectName: academic_subjects.name,
    className: academic_classes.name,
    boardName: academic_boards.name,
    teacherName: teachers.name,
  };
  const batchRows = identity.role === "academy-admin"
    ? await db.select(batchSelect)
      .from(batches)
      .innerJoin(academic_subjects, eq(batches.subject_id, academic_subjects.id))
      .innerJoin(academic_classes, eq(batches.class_id, academic_classes.id))
      .leftJoin(academic_boards, eq(batches.board_id, academic_boards.id))
      .innerJoin(teachers, eq(batches.teacher_id, teachers.id))
      .where(inArray(batches.status, ["active", "upcoming"])).orderBy(asc(batches.status), asc(batches.name)).limit(100)
    : identity.role === "teacher"
      ? await db.select(batchSelect)
        .from(batches)
        .innerJoin(academic_subjects, eq(batches.subject_id, academic_subjects.id))
        .innerJoin(academic_classes, eq(batches.class_id, academic_classes.id))
        .leftJoin(academic_boards, eq(batches.board_id, academic_boards.id))
        .innerJoin(teachers, eq(batches.teacher_id, teachers.id))
        .where(and(eq(batches.teacher_id, identity.profile!.id), inArray(batches.status, ["active", "upcoming"]))).orderBy(asc(batches.status), asc(batches.name)).limit(100)
      : await db.select(batchSelect)
        .from(enrollments).innerJoin(batches, eq(batches.id, enrollments.batch_id))
        .innerJoin(academic_subjects, eq(batches.subject_id, academic_subjects.id))
        .innerJoin(academic_classes, eq(batches.class_id, academic_classes.id))
        .leftJoin(academic_boards, eq(batches.board_id, academic_boards.id))
        .innerJoin(teachers, eq(batches.teacher_id, teachers.id))
        .where(and(eq(enrollments.student_id, studentId!), eq(enrollments.status, "active"), inArray(batches.status, ["active", "upcoming"]))).orderBy(asc(batches.status), asc(batches.name)).limit(100);
  const ids = batchRows.map((row) => row.id);
  const batchById = new Map(batchRows.map((row) => [row.id, row]));
  if (selectedBatch && !ids.includes(selectedBatch)) return forbidden();
  const activeBatch = selectedBatch ?? ids[0] ?? null;
  const eventBatchIds = selectedBatch ? [selectedBatch] : ids;
  const roleAudience = identity.role === "academy-admin" ? "all" : identity.role === "teacher" ? "teachers" : identity.role === "parent" ? "parents" : "students";
  const postSelect = {
    id: academic_posts.id,
    batchId: academic_posts.batch_id,
    kind: academic_posts.kind,
    title: academic_posts.title,
    body: academic_posts.body,
    audience: academic_posts.audience,
    status: academic_posts.status,
    resourceType: academic_posts.resource_type,
    fileName: academic_posts.file_name,
    mimeType: academic_posts.mime_type,
    fileSizeBytes: academic_posts.file_size_bytes,
    hasFile: sql<boolean>`${academic_posts.storage_key} IS NOT NULL`,
    dueOn: academic_posts.due_on,
    publishedAt: academic_posts.published_at,
    updatedAt: academic_posts.updated_at,
    version: sql<string>`${academic_posts.updated_at}::text`,
    authorId: academic_posts.author_id,
  };
  const postCursorCond = postsCursor
    ? or(
        lt(academic_posts.published_at, postsCursor.at),
        and(eq(academic_posts.published_at, postsCursor.at), lt(academic_posts.id, postsCursor.id)),
      )
    : undefined;
  const kindsToFetch: readonly AcademicPostKind[] = postKind ? [postKind] : POST_KINDS;
  const postBuckets = await Promise.all(
    kindsToFetch.map(async (kind) => {
      const batchScopeCond =
        kind === "homework"
          ? ids.length
            ? inArray(academic_posts.batch_id, ids)
            : sql`false`
          : ids.length
            ? or(isNull(academic_posts.batch_id), inArray(academic_posts.batch_id, ids))
            : isNull(academic_posts.batch_id);
      const roleConds =
        identity.role === "academy-admin"
          ? []
          : identity.role === "teacher"
            ? kind === "homework"
              ? []
              : kind === "material"
                ? [
                    or(
                      isNotNull(academic_posts.batch_id),
                      and(
                        eq(academic_posts.status, "published"),
                        or(eq(academic_posts.audience, "all"), eq(academic_posts.audience, roleAudience)),
                      ),
                    ),
                  ]
                : [
                    eq(academic_posts.status, "published"),
                    or(eq(academic_posts.audience, "all"), eq(academic_posts.audience, roleAudience)),
                  ]
            : [
                eq(academic_posts.status, "published"),
                or(eq(academic_posts.audience, "all"), eq(academic_posts.audience, roleAudience)),
              ];
      const rows = await db
        .select(postSelect)
        .from(academic_posts)
        .where(
          and(
            isNull(academic_posts.deleted_at),
            eq(academic_posts.kind, kind),
            kind === "homework" ? isNotNull(academic_posts.batch_id) : undefined,
            batchScopeCond,
            ...roleConds,
            kind === postKind ? postCursorCond : undefined,
          ),
        )
        .orderBy(desc(academic_posts.published_at), desc(academic_posts.id))
        .limit(postsLimit + 1);
      const slice = rows.slice(0, postsLimit);
      const hasMore = rows.length > postsLimit;
      const last = slice.at(-1);
      return {
        kind,
        slice,
        page: {
          limit: postsLimit,
          hasMore,
          nextCursor: hasMore && last ? `${new Date(last.publishedAt).toISOString()}|${last.id}` : null,
        },
      };
    }),
  );
  const byKind = {
    notice: { limit: postsLimit, hasMore: false, nextCursor: null as string | null },
    material: { limit: postsLimit, hasMore: false, nextCursor: null as string | null },
    homework: { limit: postsLimit, hasMore: false, nextCursor: null as string | null },
  };
  const rawPosts = [];
  for (const bucket of postBuckets) {
    byKind[bucket.kind] = bucket.page;
    rawPosts.push(...bucket.slice);
  }
  rawPosts.sort((a, b) => {
    const timeDiff = new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
  const postsPage = postKind
    ? {
        limit: postsLimit,
        kind: postKind,
        hasMore: byKind[postKind].hasMore,
        nextCursor: byKind[postKind].nextCursor,
        byKind,
      }
    : {
        limit: postsLimit,
        hasMore: byKind.notice.hasMore || byKind.material.hasMore || byKind.homework.hasMore,
        nextCursor: null,
        byKind,
      };

  const authorIds = Array.from(new Set(rawPosts.map((post) => post.authorId).filter(Boolean)));
  const authorRows = authorIds.length
    ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, authorIds))
    : [];
  const authorMap = new Map(authorRows.map((row) => [row.id, row.name]));

  const posts = rawPosts
    .filter((post) => {
      if (post.batchId || post.kind === "notice") return true;
      if (post.kind !== "material") return false;
      if (identity.role === "academy-admin") return true;
      return identity.profileStatus === "ready";
    })
    .map((post) => {
      const batch = post.batchId ? batchById.get(post.batchId) : null;
      const batchIsActive = !post.batchId || batch?.status === "active";
      const token = post.hasFile && batchIsActive ? signDownloadToken(identity.id, post.id, "material") : null;
      const downloadUrl = token
        ? `/api/academic/materials/${post.id}/download?token=${encodeURIComponent(token)}${studentId ? `&studentId=${encodeURIComponent(studentId)}` : ""}`
        : null;
      const canManage =
        identity.role === "academy-admin"
          ? post.kind === "notice" || batchIsActive
          : identity.role === "teacher" &&
            post.kind !== "notice" &&
            Boolean(post.batchId && batch && batch.teacherId === identity.profile?.id && batch.status === "active");
      return {
        ...post,
        institutionWide: post.kind === "material" && post.batchId === null,
        subjectId: batch?.subjectId ?? null,
        classId: batch?.classId ?? null,
        boardId: batch?.boardId ?? null,
        boardName: batch?.boardName ?? null,
        teacherId: batch?.teacherId ?? null,
        batchName: batch?.name ?? null,
        subjectName: batch?.subjectName ?? null,
        className: batch?.className ?? null,
        authorName: authorMap.get(post.authorId) ?? batch?.teacherName ?? "Academy Administration",
        canManage,
        downloadUrl,
      };
    });

  const homeworkPostMap = new Map(posts.filter((post) => post.kind === "homework").map((post) => [post.id, post]));
  const homeworkPostIds = Array.from(homeworkPostMap.keys());
  const subCursorCond = submissionsCursor
    ? or(
        lt(homework_submissions.submitted_at, submissionsCursor.at),
        and(eq(homework_submissions.submitted_at, submissionsCursor.at), lt(homework_submissions.id, submissionsCursor.id)),
      )
    : undefined;
  const rawSubmissions = homeworkPostIds.length
    ? await db.select({
        id: homework_submissions.id,
        postId: homework_submissions.post_id,
        studentId: homework_submissions.student_id,
        studentName: students.name,
        admissionNumber: students.admission_number,
        answerText: homework_submissions.answer_text,
        fileName: homework_submissions.file_name,
        mimeType: homework_submissions.mime_type,
        fileSizeBytes: homework_submissions.file_size_bytes,
        hasFile: sql<boolean>`${homework_submissions.storage_key} IS NOT NULL`,
        status: homework_submissions.status,
        feedback: homework_submissions.feedback,
        submittedAt: homework_submissions.submitted_at,
        reviewedAt: homework_submissions.reviewed_at,
        updatedAt: homework_submissions.updated_at,
        version: sql<string>`${homework_submissions.updated_at}::text`,
      })
      .from(homework_submissions)
      .innerJoin(students, eq(students.id, homework_submissions.student_id))
      .where(and(
        inArray(homework_submissions.post_id, homeworkPostIds),
        studentId ? eq(homework_submissions.student_id, studentId) : undefined,
        subCursorCond,
      ))
      .orderBy(desc(homework_submissions.submitted_at), desc(homework_submissions.id))
      .limit(submissionsLimit + 1)
    : [];
  const submissionsSlice = rawSubmissions.slice(0, submissionsLimit);
  const submissionsHasMore = rawSubmissions.length > submissionsLimit;
  const lastSubmission = submissionsSlice.at(-1);
  const submissionsPage = {
    limit: submissionsLimit,
    hasMore: submissionsHasMore,
    nextCursor:
      submissionsHasMore && lastSubmission
        ? `${new Date(lastSubmission.submittedAt).toISOString()}|${lastSubmission.id}`
        : null,
  };

  const submissions = submissionsSlice.map((sub) => {
    const hwPost = homeworkPostMap.get(sub.postId);
    const hwBatch = hwPost?.batchId ? batchById.get(hwPost.batchId) : null;
    const hwBatchIsActive = Boolean(hwBatch && hwBatch.status === "active");
    const token = sub.hasFile && hwBatchIsActive ? signDownloadToken(identity.id, sub.id, "submission") : null;
    const downloadUrl = token
      ? `/api/academic/materials/${sub.id}/download?scope=submission&token=${encodeURIComponent(token)}${studentId ? `&studentId=${encodeURIComponent(studentId)}` : ""}`
      : null;
    return { ...sub, downloadUrl };
  });

  const eventCursorCond = eventsCursor
    ? or(
        gt(timetable_events.starts_at, eventsCursor.at),
        and(eq(timetable_events.starts_at, eventsCursor.at), gt(timetable_events.id, eventsCursor.id)),
      )
    : undefined;
  const eventToCond = parsedTo
    ? parsedTo.exclusiveTo
      ? lt(timetable_events.starts_at, parsedTo.date)
      : lte(timetable_events.starts_at, parsedTo.date)
    : undefined;
  const rawEvents = eventBatchIds.length
    ? await db
        .select({
          id: timetable_events.id,
          batchId: timetable_events.batch_id,
          title: timetable_events.title,
          startsAt: timetable_events.starts_at,
          endsAt: timetable_events.ends_at,
          status: timetable_events.status,
          version: sql<string>`${timetable_events.updated_at}::text`,
        })
        .from(timetable_events)
        .where(
          and(
            inArray(timetable_events.batch_id, eventBatchIds),
            eq(timetable_events.status, "scheduled"),
            gte(timetable_events.starts_at, eventsFromDate),
            eventToCond,
            eventCursorCond,
          ),
        )
        .orderBy(asc(timetable_events.starts_at), asc(timetable_events.id))
        .limit(eventsLimit + 1)
    : [];
  const eventsHasMore = rawEvents.length > eventsLimit;
  const events = rawEvents.slice(0, eventsLimit);
  const lastEvent = events.at(-1);
  const eventsPage = {
    limit: eventsLimit,
    hasMore: eventsHasMore,
    nextCursor:
      eventsHasMore && lastEvent
        ? `${new Date(lastEvent.startsAt).toISOString()}|${lastEvent.id}`
        : null,
    from: eventsFromDate.toISOString(),
    to: parsedTo ? parsedTo.date.toISOString() : null,
  };
  const results = ids.length ? await db.select({ id: assessments.id, batchId: assessments.batch_id, title: assessments.title, maxMarks: assessments.max_marks, status: assessments.status, publishedAt: assessments.published_at })
    .from(assessments).where(and(inArray(assessments.batch_id, ids), identity.role === "student" || identity.role === "parent" ? eq(assessments.status, "published") : undefined))
    .orderBy(desc(assessments.created_at)).limit(100) : [];
  const resultIds = results.map((result) => result.id);
  const marks = resultIds.length ? await db.select({ assessmentId: assessment_marks.assessment_id, studentId: assessment_marks.student_id, marks: assessment_marks.marks })
    .from(assessment_marks).where(and(inArray(assessment_marks.assessment_id, resultIds), studentId ? eq(assessment_marks.student_id, studentId) : undefined)).limit(500) : [];
  const remarks = studentId
    ? await db.select({ id: academic_remarks.id, batchId: academic_remarks.batch_id, studentName: students.name, body: academic_remarks.body, createdAt: academic_remarks.created_at })
      .from(academic_remarks)
      .innerJoin(students, eq(students.id, academic_remarks.student_id))
      .where(and(eq(academic_remarks.student_id, studentId), ids.length ? inArray(academic_remarks.batch_id, ids) : sql`false`))
      .orderBy(desc(academic_remarks.created_at)).limit(100)
    : ids.length
      ? await db.select({ id: academic_remarks.id, batchId: academic_remarks.batch_id, studentName: students.name, body: academic_remarks.body, createdAt: academic_remarks.created_at })
        .from(academic_remarks)
        .innerJoin(students, eq(students.id, academic_remarks.student_id))
        .where(inArray(academic_remarks.batch_id, ids))
        .orderBy(desc(academic_remarks.created_at)).limit(100)
      : [];
  const roster = (identity.role === "teacher" || identity.role === "academy-admin") && activeBatch ? await db.select({ id: students.id, name: students.name, admissionNumber: students.admission_number }).from(enrollments)
    .innerJoin(students, eq(students.id, enrollments.student_id)).where(and(eq(enrollments.batch_id, activeBatch), eq(enrollments.status, "active"))).orderBy(students.name).limit(200) : [];
  const batchRosters = (identity.role === "teacher" || identity.role === "academy-admin") && ids.length
    ? await db.select({ batchId: enrollments.batch_id, id: students.id, name: students.name, admissionNumber: students.admission_number })
      .from(enrollments)
      .innerJoin(students, eq(students.id, enrollments.student_id))
      .where(and(inArray(enrollments.batch_id, ids), eq(enrollments.status, "active")))
      .orderBy(students.name)
      .limit(500)
    : undefined;
  const dayMarks = roster.length ? await db.select({ id: attendance.id, studentId: attendance.student_id, status: attendance.status, version: sql<string>`${attendance.updated_at}::text` })
    .from(attendance).where(and(eq(attendance.batch_id, activeBatch!), eq(attendance.date, date), inArray(attendance.student_id, roster.map((row) => row.id)))) : [];
  const rosterAttendanceSummary = (identity.role === "teacher" || identity.role === "academy-admin") && ids.length
    ? await db.select({
        batchId: attendance.batch_id,
        studentId: attendance.student_id,
        total: sql<number>`count(*)::int`,
        attended: sql<number>`count(*) filter (where ${attendance.status} in ('present', 'late'))::int`,
      })
      .from(attendance)
      .where(inArray(attendance.batch_id, ids))
      .groupBy(attendance.batch_id, attendance.student_id)
    : undefined;
  return { batches: batchRows, posts, postsPage, submissions, submissionsPage, events, eventsPage, assessments: results, marks, remarks, roster, batchRosters, rosterAttendanceSummary, dayMarks, selectedBatch: activeBatch, date };
}
