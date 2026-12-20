import { SERVER_WORKSPACE_CAPABILITIES } from "./capabilities";
import {
  failWorkspace,
  isValidUuid,
  normalizeUpiReference,
  requestWorkspaceBlob,
  requestWorkspaceJson,
  validateAcademicAttachment,
} from "./httpClient";
import { isValidCalendarDate, isValidNonNegativePaise, isValidPaise, kolkataToday } from "./money";
import type {
  WorkspaceAcademicSnapshot,
  WorkspaceAccountSummary,
  WorkspaceActionResult,
  WorkspaceAssignmentsData,
  WorkspaceAttendancePage,
  WorkspaceAuditItem,
  WorkspaceActorContext,
  WorkspaceDataProvider,
  WorkspaceFeeReceipt,
  WorkspaceFeesData,
  WorkspacePayeeConfig,
  WorkspaceRegistrationRow,
  WorkspaceSetupData,
} from "./types";
import type { AttendanceStatus, UserRole } from "@/types";

const ISO_INSTANT_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function isIsoInstant(value: unknown): value is string {
  return typeof value === "string" && ISO_INSTANT_REGEX.test(value) && Number.isFinite(Date.parse(value));
}

const DIRECT_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;

interface UploadedObjectRef {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadToken: string;
}

async function cleanupDirectUpload(ref: UploadedObjectRef | null) {
  if (!ref) return;
  try {
    await requestWorkspaceJson(
      `/api/academic/uploads/presign?key=${encodeURIComponent(ref.storageKey)}`,
      { method: "DELETE", headers: { "x-upload-token": ref.uploadToken } }
    );
  } catch {
  }
}

async function tryPrepareAndPutDirectUpload(
  file: File,
  presignPayload: Record<string, unknown>
): Promise<WorkspaceActionResult<{ mode: "direct"; ref: UploadedObjectRef } | { mode: "multipart" }>> {
  if (file.size <= DIRECT_UPLOAD_THRESHOLD_BYTES) {
    return { ok: true, data: { mode: "multipart" } };
  }
  const presignRes = await requestWorkspaceJson<{
    mode?: string;
    putUrl?: string;
    storageKey?: string;
    uploadToken?: string;
    contentType?: string;
  }>("/api/academic/uploads/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...presignPayload,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    }),
  });
  if (!presignRes.ok) return presignRes;
  if (presignRes.data.mode !== "direct") {
    return { ok: true, data: { mode: "multipart" } };
  }
  const { putUrl, storageKey, uploadToken, contentType } = presignRes.data;
  if (!putUrl || !storageKey || !uploadToken || !contentType) {
    return failWorkspace("server_error");
  }
  const ref: UploadedObjectRef = {
    storageKey,
    fileName: file.name,
    mimeType: contentType,
    sizeBytes: file.size,
    uploadToken,
  };
  try {
    const putRes = await fetch(putUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: file,
    });
    if (!putRes.ok) {
      await cleanupDirectUpload(ref);
      return failWorkspace("unavailable", "Direct file upload failed and was cleaned up.");
    }
  } catch {
    await cleanupDirectUpload(ref);
    return failWorkspace("unavailable", "Direct file upload failed and was cleaned up.");
  }
  return { ok: true, data: { mode: "direct", ref } };
}

function unwrapEntityId(
  res: WorkspaceActionResult<{ id?: string; item?: { id?: string } }>,
  fallbackId?: string
): WorkspaceActionResult<{ id: string }> {
  if (!res.ok) return res;
  const id = res.data.item?.id ?? res.data.id ?? fallbackId;
  if (!id) return failWorkspace("server_error");
  return { ok: true, data: { id } };
}

function checkActorRole(
  actor: WorkspaceActorContext | null | undefined,
  allowedRoles: UserRole[]
): WorkspaceActionResult<never> | null {
  if (!actor) return null;
  if (!allowedRoles.includes(actor.role)) {
    return failWorkspace("forbidden");
  }
  return null;
}

function resolveStudentScope(
  actor: WorkspaceActorContext | null | undefined,
  requestedStudentId?: string,
  requireStudentForParent = true
): WorkspaceActionResult<string | undefined> {
  if (!actor) {
    return { ok: true, data: requestedStudentId };
  }
  if (actor.role === "student") {
    if (!actor.profileId) {
      return failWorkspace("incomplete_setup");
    }
    if (requestedStudentId !== undefined && requestedStudentId !== actor.profileId) {
      return failWorkspace("forbidden");
    }
    return { ok: true, data: actor.profileId };
  }
  if (actor.role === "parent") {
    const wards = actor.allowedStudentIds ?? [];
    if (!requestedStudentId) {
      if (wards.length === 0) {
        return failWorkspace("incomplete_setup", "No linked ward record is available for your account.");
      }
      return requireStudentForParent
        ? failWorkspace("forbidden", "Select a linked ward record before viewing or submitting.")
        : { ok: true, data: undefined };
    }
    if (!wards.includes(requestedStudentId)) {
      return failWorkspace("forbidden");
    }
    return { ok: true, data: requestedStudentId };
  }
  if (actor.role === "teacher" && requestedStudentId !== undefined) {
    return failWorkspace("forbidden");
  }
  return { ok: true, data: requestedStudentId };
}

function buildServerAcademicCatalog(
  snapshot: WorkspaceAcademicSnapshot,
  actor: WorkspaceActorContext | null,
  scopedStudentId?: string
): WorkspaceAcademicSnapshot["catalog"] {
  const subjectNames = Array.from(
    new Set(
      snapshot.batches
        .map((b) => b.subjectName)
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const classNames = Array.from(
    new Set(
      snapshot.batches
        .map((b) => b.className)
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const boardNames = Array.from(
    new Set(
      snapshot.batches
        .map((b) => b.boardName)
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const teacherMap = new Map<string, { id: string; name: string; assignedSubjects: string[]; status: string }>();
  for (const b of snapshot.batches) {
    if (!b.teacherId || !b.teacherName) continue;
    const prev = teacherMap.get(b.teacherId) ?? {
      id: b.teacherId,
      name: b.teacherName,
      assignedSubjects: [],
      status: "active",
    };
    if (b.subjectName && !prev.assignedSubjects.includes(b.subjectName)) {
      prev.assignedSubjects.push(b.subjectName);
    }
    teacherMap.set(b.teacherId, prev);
  }
  const resourceTypes = Array.from(
    new Set(
      snapshot.posts
        .filter((p) => p.kind === "material")
        .map((p) => p.resourceType)
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  );
  const studentCatalog =
    actor?.role === "student" || actor?.role === "parent"
      ? {
          id: scopedStudentId ?? actor.profileId ?? "",
          name: actor.name ?? "Student",
          classGrade: classNames[0] ?? "",
          board: boardNames[0] ?? undefined,
          enrolledSubjects: subjectNames,
          enrolledBatches: snapshot.batches.map((b) => b.name),
          enrolledBatchIds: snapshot.batches.map((b) => b.id),
        }
      : null;
  return {
    subjects: subjectNames.map((name) => ({ id: name, name })),
    classes: classNames.map((name) => ({ id: name, name, supportedBoards: boardNames })),
    boards: boardNames.map((name) => ({ id: name, name })),
    teachers: Array.from(teacherMap.values()),
    resourceTypes,
    student: studentCatalog,
  };
}

function unsupportedInServer<T>(featureName: string): Promise<WorkspaceActionResult<T>> {
  return Promise.resolve(
    failWorkspace<T>(
      "unsupported_in_server_mode",
      `${featureName} database tables are not provisioned yet.`
    )
  );
}

export function createServerWorkspaceAdapter(
  getActor?: () => WorkspaceActorContext | null
): WorkspaceDataProvider {
  const actorOf = () => (getActor ? getActor() : null);
  const retryKeys = new Map<string, string>();

  async function withIdempotentRetry<T>(
    action: string,
    fingerprintPayload: Record<string, unknown>,
    suppliedKey: string | undefined,
    execute: (requestKey: string) => Promise<WorkspaceActionResult<T>>
  ): Promise<WorkspaceActionResult<T>> {
    if (suppliedKey !== undefined) {
      if (!isValidUuid(suppliedKey)) {
        return failWorkspace("invalid_request", "Invalid idempotency key.");
      }
      return execute(suppliedKey);
    }
    const fingerprint = `${action}:${JSON.stringify(fingerprintPayload)}`;
    let key = retryKeys.get(fingerprint);
    if (!key) {
      key = crypto.randomUUID();
      if (retryKeys.size >= 100) {
        const oldest = retryKeys.keys().next().value;
        if (oldest) retryKeys.delete(oldest);
      }
      retryKeys.set(fingerprint, key);
    }
    const res = await execute(key);
    if (res.ok || res.reason === "invalid_request" || res.reason === "forbidden") {
      retryKeys.delete(fingerprint);
    }
    return res;
  }

  return {
    mode: "server",
    capabilities: SERVER_WORKSPACE_CAPABILITIES,

    async readAssignments(params = {}) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      if (actor?.role === "teacher") {
        if (params.studentId !== undefined) return failWorkspace("forbidden");
        if (params.batchId && !isValidUuid(params.batchId)) {
          return failWorkspace("invalid_request");
        }
      }
      if ((actor?.role === "student" || actor?.role === "parent") && params.batchId) {
        return failWorkspace("forbidden");
      }
      const scope = resolveStudentScope(actor, params.studentId, true);
      if (!scope.ok) return scope;

      const qs = new URLSearchParams();
      if (params.batchId) qs.set("batchId", params.batchId);
      if (actor?.role === "parent" && scope.data) qs.set("studentId", scope.data);

      const res = await requestWorkspaceJson<{
        batches: WorkspaceAssignmentsData["batches"];
        students?: WorkspaceAssignmentsData["students"];
        studentId?: string;
        studentProfile?: WorkspaceAssignmentsData["studentProfile"];
      }>(`/api/assignments?${qs}`, { signal: params.signal });
      if (!res.ok) return res;
      if (!Array.isArray(res.data.batches)) {
        return failWorkspace("server_error");
      }
      return {
        ok: true,
        data: {
          batches: res.data.batches,
          students: Array.isArray(res.data.students) ? res.data.students : [],
          studentId: res.data.studentId,
          studentProfile: res.data.studentProfile ?? null,
        },
      };
    },

    async readStudentAttendance(params, signal) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["student", "parent"]);
      if (roleDeny) return roleDeny;
      const scope = resolveStudentScope(actor, params.studentId, true);
      if (!scope.ok) return scope;
      const targetStudentId = scope.data ?? params.studentId;
      if (!targetStudentId) return failWorkspace("incomplete_setup");

      const qs = new URLSearchParams({
        studentId: targetStudentId,
        limit: String(params.limit ?? 20),
      });
      if (params.from) qs.set("from", params.from);
      if (params.to) qs.set("to", params.to);
      if (params.cursor) qs.set("cursor", params.cursor);

      const res = await requestWorkspaceJson<{
        records: WorkspaceAttendancePage["records"];
        summary: WorkspaceAttendancePage["summary"];
        summaryScope: "page" | "all";
        nextCursor: string | null;
      }>(`/api/attendance?${qs}`, { signal });
      if (!res.ok) return res;
      if (res.data.summaryScope !== "page" || !Array.isArray(res.data.records)) {
        return failWorkspace("server_error");
      }
      return {
        ok: true,
        data: {
          records: res.data.records,
          summary: res.data.summary,
          summaryScope: res.data.summaryScope,
          nextCursor: res.data.nextCursor ?? null,
        },
      };
    },

    async markAttendance(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["teacher"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.batchId) || !isValidUuid(input.studentId)) {
        return failWorkspace("invalid_request", "Select a valid batch and student.");
      }
      if (!isValidCalendarDate(input.date) || input.date > kolkataToday()) {
        return failWorkspace("invalid_request", "Attendance date cannot be in the future.");
      }
      if (input.remarks !== undefined && input.remarks.length > 1000) {
        return failWorkspace("invalid_request", "Remarks cannot exceed 1000 characters.");
      }
      if (input.reason !== undefined && input.reason.trim().length > 500) {
        return failWorkspace("invalid_request", "Correction reason cannot exceed 500 characters.");
      }
      const isUnchangedKnownStatus =
        input.existingStatus !== undefined && input.existingStatus === input.status;
      if (!isUnchangedKnownStatus && input.reason !== undefined && !input.reason.trim()) {
        return failWorkspace(
          "invalid_request",
          "Correction reason cannot be empty when updating an existing attendance mark."
        );
      }
      if (
        input.existingStatus !== undefined &&
        input.existingStatus !== input.status &&
        (!input.reason?.trim() || !input.version?.trim())
      ) {
        return failWorkspace(
          "invalid_request",
          "Correction reason and record version are required when changing an existing attendance mark."
        );
      }
      const res = await requestWorkspaceJson<{
        item: { id: string; status: AttendanceStatus; updatedAt?: string; unchanged?: boolean };
      }>("/api/academic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance",
          batchId: input.batchId,
          studentId: input.studentId,
          date: input.date,
          status: input.status,
          version: input.version,
          reason: input.reason?.trim() || undefined,
          remarks: input.remarks,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async readAcademic(params = {}) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const scope =
        actor?.role === "student" || actor?.role === "parent"
          ? resolveStudentScope(actor, params.studentId, actor.role === "parent")
          : { ok: true as const, data: params.studentId };
      if (!scope.ok) return scope;

      const qs = new URLSearchParams();
      if (actor?.role === "parent" && scope.data) qs.set("studentId", scope.data);
      if (params.batchId) qs.set("batchId", params.batchId);
      if (params.date) qs.set("date", params.date);
      if (params.eventsFrom) qs.set("eventsFrom", params.eventsFrom);
      if (params.eventsTo) qs.set("eventsTo", params.eventsTo);
      if (params.eventsCursor) qs.set("eventsCursor", params.eventsCursor);
      if (params.eventsLimit !== undefined) qs.set("eventsLimit", String(params.eventsLimit));
      if (params.postKind) qs.set("postKind", params.postKind);
      if (params.postsCursor) qs.set("postsCursor", params.postsCursor);
      if (params.postsLimit !== undefined) qs.set("postsLimit", String(params.postsLimit));
      if (params.submissionsCursor) qs.set("submissionsCursor", params.submissionsCursor);
      if (params.submissionsLimit !== undefined) qs.set("submissionsLimit", String(params.submissionsLimit));

      const res = await requestWorkspaceJson<WorkspaceAcademicSnapshot>(`/api/academic?${qs}`, {
        signal: params.signal,
      });
      if (!res.ok) return res;
      return {
        ok: true,
        data: {
          ...res.data,
          catalog: buildServerAcademicCatalog(res.data, actor, scope.data),
        },
      };
    },

    async createTimetableEvent(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const cleanTitle = input.title.trim();
      if (
        !isValidUuid(input.batchId) ||
        !cleanTitle ||
        cleanTitle.length > 160 ||
        !isIsoInstant(input.startsAt) ||
        !isIsoInstant(input.endsAt)
      ) {
        return failWorkspace(
          "invalid_request",
          "Valid batch, title (1 to 160 characters), start time, and end time are required."
        );
      }
      const startMs = Date.parse(input.startsAt);
      const endMs = Date.parse(input.endsAt);
      if (endMs <= startMs || endMs - startMs > 6 * 3600000 || startMs < Date.now() - 86400000) {
        return failWorkspace(
          "invalid_request",
          "Session end time must be after start time, at most 6 hours long, and not more than 24 hours in the past."
        );
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "timetable",
          batchId: input.batchId,
          title: cleanTitle,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async cancelTimetableEvent(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const cleanReason = input.reason.trim();
      if (
        !isValidUuid(input.id) ||
        !input.version.trim() ||
        cleanReason.length < 3 ||
        cleanReason.length > 500
      ) {
        return failWorkspace(
          "invalid_request",
          "Valid session ID, record version, and cancellation reason (3 to 500 characters) are required."
        );
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancelTimetable",
          id: input.id,
          version: input.version,
          reason: cleanReason,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async publishNotice(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (!input.title.trim() || !input.body.trim()) {
        return failWorkspace("invalid_request");
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "post",
          kind: "notice",
          title: input.title.trim(),
          body: input.body.trim(),
          audience: input.audience,
          batchId: input.batchId || undefined,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async uploadAcademicPost(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const isAcademyWideTarget = Boolean(input.institutionWide || input.allClassesBatches);
      if (isAcademyWideTarget) {
        if (actor && actor.role !== "academy-admin") {
          return failWorkspace("forbidden");
        }
        if (input.kind !== "material") {
          return failWorkspace("invalid_request", "Homework must be scoped to an active batch.");
        }
      } else if (input.batchIds && input.batchIds.length > 0) {
        if (input.batchIds.some((bid) => !isValidUuid(bid))) {
          return failWorkspace("invalid_request", "Select valid active batches.");
        }
      } else if (!isValidUuid(input.batchId)) {
        return failWorkspace("invalid_request", "Select a valid active batch.");
      }
      if (input.kind === "homework" && input.dueOn && !isValidCalendarDate(input.dueOn)) {
        return failWorkspace("invalid_request", "Invalid homework due date.");
      }
      if (
        input.kind === "homework" &&
        (input.dueTime !== undefined || input.maxMarks !== undefined || input.submissionType !== undefined)
      ) {
        return failWorkspace(
          "unsupported_in_server_mode",
          "Due time, maximum marks, and submission mode require a future server database migration."
        );
      }
      const fileError = validateAcademicAttachment(input.file);
      if (fileError) return failWorkspace("invalid_request", fileError);

      let directRef: UploadedObjectRef | null = null;
      if (input.file) {
        const directRes = await tryPrepareAndPutDirectUpload(input.file, {
          folder: "materials",
          kind: input.kind,
          batchId: input.batchId,
          batchIds: input.batchIds,
          institutionWide: Boolean(input.institutionWide),
          allClassesBatches: Boolean(input.allClassesBatches),
        });
        if (!directRes.ok) return directRes;
        if (directRes.data.mode === "direct") directRef = directRes.data.ref;
      }

      if (directRef) {
        const jsonBody: Record<string, unknown> = {
          kind: input.kind,
          title: input.title.trim(),
          body: input.body.trim(),
          resourceType: input.resourceType,
          status: input.status ?? "published",
          uploadedObject: directRef,
        };
        if (input.institutionWide) jsonBody.institutionWide = true;
        else if (input.allClassesBatches) jsonBody.allClassesBatches = true;
        else if (input.batchIds && input.batchIds.length > 0) {
          jsonBody.batchIds = input.batchIds;
          jsonBody.batchId = input.batchIds[0];
        } else if (input.batchId) {
          jsonBody.batchId = input.batchId;
        }
        if (input.audience) jsonBody.audience = input.audience;
        if (input.kind === "homework" && input.dueOn) jsonBody.dueOn = input.dueOn;
        const res = await requestWorkspaceJson<{
          id?: string;
          createdIds?: string[];
          item?: { id?: string; createdIds?: string[] };
        }>("/api/academic/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(jsonBody),
        });
        if (!res.ok) {
          await cleanupDirectUpload(directRef);
          return res;
        }
        const id = res.data.item?.id ?? res.data.id;
        if (!id) {
          await cleanupDirectUpload(directRef);
          return failWorkspace("server_error");
        }
        return { ok: true, data: { id, createdIds: res.data.item?.createdIds ?? res.data.createdIds } };
      }

      const formData = new FormData();
      formData.set("kind", input.kind);
      if (input.institutionWide) {
        formData.set("institutionWide", "true");
      } else if (input.allClassesBatches) {
        formData.set("allClassesBatches", "true");
      } else if (input.batchIds && input.batchIds.length > 0) {
        formData.set("batchIds", JSON.stringify(input.batchIds));
        formData.set("batchId", input.batchIds[0]);
      } else if (input.batchId) {
        formData.set("batchId", input.batchId);
      }
      formData.set("title", input.title.trim());
      formData.set("body", input.body.trim());
      formData.set("resourceType", input.resourceType);
      formData.set("status", input.status ?? "published");
      if (input.audience) formData.set("audience", input.audience);
      if (input.kind === "homework" && input.dueOn) formData.set("dueOn", input.dueOn);
      if (input.file) formData.set("file", input.file);

      const res = await requestWorkspaceJson<{
        id?: string;
        createdIds?: string[];
        item?: { id?: string; createdIds?: string[] };
      }>(
        "/api/academic/materials",
        {
          method: "POST",
          body: formData,
        }
      );
      if (!res.ok) return res;
      const id = res.data.item?.id ?? res.data.id;
      if (!id) return failWorkspace("server_error");
      return {
        ok: true,
        data: {
          id,
          createdIds: res.data.item?.createdIds ?? res.data.createdIds,
        },
      };
    },

    async updateAcademicPost(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (
        input.dueOn !== undefined &&
        input.dueOn !== null &&
        input.dueOn !== "" &&
        !isValidCalendarDate(input.dueOn)
      ) {
        return failWorkspace("invalid_request", "Invalid homework due date.");
      }
      if ((input.institutionWide || input.allClassesBatches) && actor && actor.role !== "academy-admin") {
        return failWorkspace("forbidden");
      }
      if (
        input.archived !== undefined ||
        input.dueTime !== undefined ||
        input.maxMarks !== undefined ||
        input.submissionType !== undefined
      ) {
        return failWorkspace(
          "unsupported_in_server_mode",
          "Archive, due time, maximum marks, and submission mode require a future server database migration."
        );
      }
      const fileError = validateAcademicAttachment(input.file);
      if (fileError) return failWorkspace("invalid_request", fileError);

      const isStatusOnly =
        !input.file &&
        !input.removeFile &&
        input.title === undefined &&
        input.body === undefined &&
        input.batchId === undefined &&
        input.institutionWide === undefined &&
        input.allClassesBatches === undefined &&
        input.audience === undefined &&
        input.resourceType === undefined &&
        input.dueOn === undefined &&
        input.status !== undefined;

      if (isStatusOnly) {
        const res = await requestWorkspaceJson<{ id?: string; item?: { id?: string } }>(
          "/api/academic/materials",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: input.id, status: input.status, ...(input.version ? { version: input.version } : {}) }),
          }
        );
        return unwrapEntityId(res, input.id);
      }

      let directRef: UploadedObjectRef | null = null;
      if (input.file) {
        const directRes = await tryPrepareAndPutDirectUpload(input.file, {
          folder: "materials",
          kind: "material",
          postId: input.id,
          batchId: input.batchId,
          batchIds: input.batchIds,
          institutionWide: Boolean(input.institutionWide),
          allClassesBatches: Boolean(input.allClassesBatches),
        });
        if (!directRes.ok) return directRes;
        if (directRes.data.mode === "direct") directRef = directRes.data.ref;
      }

      if (directRef) {
        const jsonBody: Record<string, unknown> = {
          id: input.id,
          uploadedObject: directRef,
        };
        if (input.title !== undefined) jsonBody.title = input.title.trim();
        if (input.body !== undefined) jsonBody.body = input.body.trim();
        if (input.institutionWide !== undefined) jsonBody.institutionWide = input.institutionWide;
        if (input.allClassesBatches !== undefined) jsonBody.allClassesBatches = input.allClassesBatches;
        if (input.batchId !== undefined && input.batchId !== null) jsonBody.batchId = input.batchId;
        if (input.resourceType !== undefined) jsonBody.resourceType = input.resourceType;
        if (input.audience !== undefined) jsonBody.audience = input.audience;
        if (input.status !== undefined) jsonBody.status = input.status;
        if (input.dueOn !== undefined) jsonBody.dueOn = input.dueOn ?? "";
        if (input.removeFile) jsonBody.removeFile = true;
        if (input.version) jsonBody.version = input.version;
        const res = await requestWorkspaceJson<{ id?: string; item?: { id?: string } }>(
          "/api/academic/materials",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(jsonBody),
          }
        );
        if (!res.ok) await cleanupDirectUpload(directRef);
        return unwrapEntityId(res, input.id);
      }

      const formData = new FormData();
      formData.set("id", input.id);
      if (input.title !== undefined) formData.set("title", input.title.trim());
      if (input.body !== undefined) formData.set("body", input.body.trim());
      if (input.institutionWide !== undefined) {
        formData.set("institutionWide", input.institutionWide ? "true" : "false");
      }
      if (input.allClassesBatches !== undefined) {
        formData.set("allClassesBatches", input.allClassesBatches ? "true" : "false");
      }
      if (input.batchId !== undefined && input.batchId !== null) formData.set("batchId", input.batchId);
      if (input.resourceType !== undefined) formData.set("resourceType", input.resourceType);
      if (input.audience !== undefined) formData.set("audience", input.audience);
      if (input.status !== undefined) formData.set("status", input.status);
      if (input.dueOn !== undefined) formData.set("dueOn", input.dueOn ?? "");
      if (input.removeFile) formData.set("removeFile", "true");
      if (input.version) formData.set("version", input.version);
      if (input.file) formData.set("file", input.file);

      const res = await requestWorkspaceJson<{ id?: string; item?: { id?: string } }>(
        "/api/academic/materials",
        {
          method: "PATCH",
          body: formData,
        }
      );
      return unwrapEntityId(res, input.id);
    },

    async deleteAcademicPost(id) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      const res = await requestWorkspaceJson<{
        id?: string;
        storageCleanupComplete?: boolean;
        storageCleanupFailedCount?: number;
        item?: {
          id?: string;
          storageCleanupComplete?: boolean;
          storageCleanupFailedCount?: number;
        };
      }>(`/api/academic/materials?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const unwrapped = unwrapEntityId(res, id);
      if (!unwrapped.ok || !res.ok) return unwrapped;
      const cleanupComplete = res.data.item?.storageCleanupComplete ?? res.data.storageCleanupComplete;
      const cleanupFailedCount =
        res.data.item?.storageCleanupFailedCount ?? res.data.storageCleanupFailedCount;
      return {
        ok: true,
        data: {
          id: unwrapped.data.id,
          ...(cleanupComplete !== undefined ? { storageCleanupComplete: cleanupComplete } : {}),
          ...(cleanupFailedCount !== undefined ? { storageCleanupFailedCount: cleanupFailedCount } : {}),
        },
      };
    },

    async downloadAcademicResource(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      if (!input.downloadUrl) {
        return failWorkspace("file_missing", "No downloadable file is attached to this resource.");
      }
      const parsedStudentId =
        input.studentId ??
        (() => {
          try {
            return new URL(input.downloadUrl, "http://localhost").searchParams.get("studentId") ?? undefined;
          } catch {
            return undefined;
          }
        })();
      if (actor?.role === "student" || actor?.role === "parent") {
        const scope = resolveStudentScope(actor, parsedStudentId, actor.role === "parent");
        if (!scope.ok) return scope;
      }
      const sep = input.downloadUrl.includes("?") ? "&" : "?";
      const targetUrl = input.inline
        ? `${input.downloadUrl}${sep}disposition=inline`
        : input.downloadUrl;
      return requestWorkspaceBlob(targetUrl, input.fileName || "study-material");
    },

    async submitHomework(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["student"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.postId)) {
        return failWorkspace("invalid_request", "Select a valid assignment before submitting.");
      }
      const trimmedAnswer = input.answerText.trim();
      if (trimmedAnswer.length > 5000 || (!trimmedAnswer && !input.file)) {
        return failWorkspace(
          "invalid_request",
          input.file ? "Answer text must be 5000 characters or fewer." : "Enter an answer or attach a submission file."
        );
      }
      const fileError = validateAcademicAttachment(input.file);
      if (fileError) return failWorkspace("invalid_request", fileError);

      if (input.file) {
        const directRes = await tryPrepareAndPutDirectUpload(input.file, {
          folder: "submissions",
          postId: input.postId,
        });
        if (!directRes.ok) return directRes;
        if (directRes.data.mode === "direct") {
          const directRef = directRes.data.ref;
          const res = await requestWorkspaceJson<{ id?: string; item?: { id?: string; status?: string } }>(
            "/api/academic/homework",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                postId: input.postId,
                answerText: trimmedAnswer,
                uploadedObject: directRef,
              }),
            }
          );
          if (!res.ok) await cleanupDirectUpload(directRef);
          return unwrapEntityId(res);
        }
      }

      const formData = new FormData();
      formData.set("postId", input.postId);
      formData.set("answerText", trimmedAnswer);
      if (input.file) formData.set("file", input.file);

      const res = await requestWorkspaceJson<{ id?: string; item?: { id?: string; status?: string } }>(
        "/api/academic/homework",
        {
          method: "POST",
          body: formData,
        }
      );
      return unwrapEntityId(res);
    },

    async reviewHomework(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher"]);
      if (roleDeny) return roleDeny;
      if (input.status === "under-review") {
        return failWorkspace(
          "unsupported_in_server_mode",
          "Under-review status transition requires a future server database migration."
        );
      }
      if (input.marksAwarded !== undefined && input.marksAwarded !== null) {
        return failWorkspace(
          "unsupported_in_server_mode",
          "Homework marks persistence requires a future server database migration."
        );
      }
      const cleanFeedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
      if (!cleanFeedback || cleanFeedback.length > 2000) {
        return failWorkspace("invalid_request", "Review feedback must be between 1 and 2000 characters.");
      }
      const res = await requestWorkspaceJson<{
        id?: string;
        item?: { id?: string; status?: string; version?: string };
      }>(
        "/api/academic/homework",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            submissionId: input.submissionId,
            feedback: cleanFeedback,
            ...(input.version ? { version: input.version } : {}),
          }),
        }
      );
      if (!res.ok) return res;
      const idRes = unwrapEntityId(res, input.submissionId);
      if (!idRes.ok) return idRes;
      return {
        ok: true,
        data: {
          id: idRes.data.id,
          status: res.data.item?.status ?? "reviewed",
          ...(res.data.item?.version ? { version: res.data.item.version } : {}),
        },
      };
    },

    async createRemark(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["teacher"]);
      if (roleDeny) return roleDeny;
      if (!input.body.trim()) {
        return failWorkspace("invalid_request", "Remark text is required.");
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "remark",
          batchId: input.batchId,
          studentId: input.studentId,
          body: input.body.trim(),
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async createAssessment(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["teacher"]);
      if (roleDeny) return roleDeny;
      if (!input.title.trim() || !Number.isInteger(input.maxMarks) || input.maxMarks < 1 || input.maxMarks > 1000) {
        return failWorkspace("invalid_request", "Enter a title and integer max marks between 1 and 1000.");
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assessment",
          batchId: input.batchId,
          title: input.title.trim(),
          maxMarks: input.maxMarks,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async saveAssessmentMark(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["teacher"]);
      if (roleDeny) return roleDeny;
      if (!Number.isInteger(input.marks) || input.marks < 0) {
        return failWorkspace("invalid_request", "Marks must be a non-negative integer.");
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark",
          assessmentId: input.assessmentId,
          studentId: input.studentId,
          marks: input.marks,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async publishAssessment(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["teacher"]);
      if (roleDeny) return roleDeny;
      if (input.confirm !== true) {
        return failWorkspace("invalid_request", "Confirm publication before publishing marks.");
      }
      const res = await requestWorkspaceJson<{ item: { id: string } }>("/api/academic", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publishAssessment",
          id: input.id,
          confirm: true,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: res.data.item };
    },

    async readSetup(signal) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      return requestWorkspaceJson<WorkspaceSetupData>("/api/admin/setup", { signal });
    },

    async createSetupItem(payload) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const kind = payload.kind;
      if (kind === "class" || kind === "board" || kind === "subject") {
        const name = typeof payload.name === "string" ? payload.name.trim() : "";
        const code = typeof payload.code === "string" ? payload.code.trim() : "";
        if (name.length < 2 || name.length > 100 || !/^[A-Za-z0-9_-]{2,50}$/.test(code)) {
          return failWorkspace("invalid_request", "Valid name (2-100 chars) and code (2-50 letters, numbers, _ or -) are required.");
        }
      } else if (kind === "teacherSubject") {
        if (!isValidUuid(payload.teacherId) || !isValidUuid(payload.subjectId)) {
          return failWorkspace("invalid_request", "Valid teacher and subject IDs are required.");
        }
      } else if (kind === "batch") {
        const name = typeof payload.name === "string" ? payload.name.trim() : "";
        const cap = payload.capacity;
        const validStatus = payload.status === undefined || payload.status === "active" || payload.status === "upcoming";
        if (
          name.length < 2 ||
          name.length > 255 ||
          !isValidUuid(payload.classId) ||
          !isValidUuid(payload.boardId) ||
          !isValidUuid(payload.subjectId) ||
          !isValidUuid(payload.teacherId) ||
          !validStatus ||
          typeof cap !== "number" ||
          !Number.isInteger(cap) ||
          cap < 1 ||
          cap > 500
        ) {
          return failWorkspace("invalid_request", "Valid batch name, class, board, subject, qualified teacher, status, and capacity (1-500) are required.");
        }
      } else if (kind === "enrollment") {
        if (!isValidUuid(payload.studentId) || !isValidUuid(payload.batchId)) {
          return failWorkspace("invalid_request", "Valid student and batch IDs are required.");
        }
        if (!isValidNonNegativePaise(payload.monthlyFeePaise)) {
          return failWorkspace("invalid_request", "Monthly fee must be a valid integer in paise.");
        }
      }
      const res = await requestWorkspaceJson<Record<string, unknown> & { item?: Record<string, unknown> }>(
        "/api/admin/setup",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) return res;
      return { ok: true, data: res.data.item ?? res.data };
    },

    async updateSetupItem(payload) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (typeof payload.version !== "string" || !payload.version.trim()) {
        return failWorkspace("invalid_request", "Optimistic record version token is required.");
      }
      if (payload.kind === "teacherSubject") {
        if (
          !isValidUuid(payload.teacherId) ||
          !isValidUuid(payload.subjectId) ||
          payload.version !== "present" ||
          payload.status !== "removed"
        ) {
          return failWorkspace("invalid_request", "Valid teacher, subject, and removal payload are required.");
        }
      } else if (payload.kind === "class" || payload.kind === "board" || payload.kind === "subject") {
        if (!isValidUuid(payload.id) || payload.version !== "active" || payload.status !== "inactive") {
          return failWorkspace("invalid_request", "Valid active record ID and inactive target status are required.");
        }
      } else if (payload.kind === "batch") {
        const allowedBatchStatuses = ["active", "upcoming", "archived"];
        const validStatus = payload.status === undefined || (typeof payload.status === "string" && allowedBatchStatuses.includes(payload.status));
        if (
          !isValidUuid(payload.id) ||
          !validStatus ||
          (payload.status === undefined && payload.teacherId === undefined) ||
          (payload.teacherId !== undefined && !isValidUuid(payload.teacherId))
        ) {
          return failWorkspace("invalid_request", "Valid batch ID and teacher reassignment or batch status transition are required.");
        }
      } else if (payload.kind === "student") {
        if (!isValidUuid(payload.id) || !isValidUuid(payload.classId) || !isValidUuid(payload.boardId)) {
          return failWorkspace("invalid_request", "Valid student, class, and board IDs are required.");
        }
        if (payload.status !== undefined && payload.status !== "inactive") {
          return failWorkspace("invalid_request", "Only deactivation is supported for student status updates in server mode.");
        }
      } else if (payload.kind === "teacher") {
        if (
          !isValidUuid(payload.id) ||
          (payload.version !== "active" && payload.version !== "inactive") ||
          (payload.status !== "inactive" && payload.status !== "active") ||
          payload.version === payload.status
        ) {
          return failWorkspace("invalid_request", "Valid teacher ID and active/inactive transition payload are required.");
        }
      } else if (payload.kind === "enrollment") {
        if (!isValidUuid(payload.id) || (payload.status !== "paused" && payload.status !== "completed")) {
          return failWorkspace("invalid_request", "Valid enrollment ID and paused/completed status are required.");
        }
      }
      const res = await requestWorkspaceJson<Record<string, unknown> & { item?: Record<string, unknown> }>(
        "/api/admin/setup",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) return res;
      return { ok: true, data: res.data.item ?? res.data };
    },

    async listRegistrations(signal) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;

      const [regRes, acadRes] = await Promise.all([
        requestWorkspaceJson<{
          registrations: Array<{
            id: string;
            name: string;
            identifier: string;
            role: string;
            class_id: string | null;
            board_id: string | null;
            guardian_name: string | null;
            guardian_identifier: string | null;
            guardian_email: string | null;
            guardian_phone: string | null;
            class_grade: string | null;
            ward_name: string | null;
            status: "pending" | "approved" | "rejected";
            rejection_reason: string | null;
            reviewed_at: string | null;
            submitted_at: string;
          }>;
          parentAccounts?: { id: string; name: string; phone: string }[];
        }>("/api/admin/registrations", { signal }),
        requestWorkspaceJson<{
          classes?: { id: string; name: string }[];
          boards?: { id: string; name: string }[];
        }>("/api/public/academics", { signal }),
      ]);

      if (!regRes.ok) return regRes;
      const rows: WorkspaceRegistrationRow[] = (regRes.data.registrations ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        identifier: row.identifier,
        role: row.role,
        classId: row.class_id,
        boardId: row.board_id,
        classGrade: row.class_grade,
        wardName: row.ward_name,
        guardianName: row.guardian_name,
        guardianIdentifier: row.guardian_identifier,
        guardianEmail: row.guardian_email ?? null,
        guardianPhone: row.guardian_phone,
        status: row.status,
        rejectionReason: row.rejection_reason,
        submittedAt: row.submitted_at,
        reviewedAt: row.reviewed_at,
      }));

      return {
        ok: true,
        data: {
          registrations: rows,
          parentAccounts: regRes.data.parentAccounts ?? [],
          classes: acadRes.ok && Array.isArray(acadRes.data.classes) ? acadRes.data.classes : [],
          boards: acadRes.ok && Array.isArray(acadRes.data.boards) ? acadRes.data.boards : [],
        },
      };
    },

    async approveRegistration(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (input.linkedStudentId || input.linkedStudentIds?.length) {
        return failWorkspace(
          "unsupported_in_server_mode",
          "Server approval creates linked student and guardian records atomically without arbitrary re-linking."
        );
      }
      const res = await requestWorkspaceJson<{
        studentId?: string;
        admissionNumber?: string;
        activationToken?: string;
      }>(`/api/admin/registrations/${encodeURIComponent(input.id)}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentUserId: input.parentUserId || undefined }),
      });
      if (!res.ok) return res;
      return {
        ok: true,
        data: {
          studentId: res.data.studentId,
          admissionNumber: res.data.admissionNumber,
          activationToken: res.data.activationToken,
        },
      };
    },

    async rejectRegistration(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (input.reason.trim().length < 5) {
        return failWorkspace("invalid_request", "Reason must be at least 5 characters.");
      }
      const res = await requestWorkspaceJson<{ ok: boolean }>(
        `/api/admin/registrations/${encodeURIComponent(input.id)}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: input.reason.trim() }),
        }
      );
      if (!res.ok) return res;
      return { ok: true, data: { rejected: true } };
    },

    async readFees(params = {}, signal) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const scope =
        actor?.role === "student" || actor?.role === "parent"
          ? resolveStudentScope(actor, params.studentId, actor.role === "parent")
          : { ok: true as const, data: params.studentId };
      if (!scope.ok) return scope;

      const qs = new URLSearchParams({
        page: String(params.page ?? 0),
        pendingPage: String(params.pendingPage ?? 0),
        enrollmentPage: String(params.enrollmentPage ?? 0),
      });
      if (scope.data) qs.set("studentId", scope.data);

      return requestWorkspaceJson<WorkspaceFeesData>(`/api/fees?${qs}`, { signal });
    },

    async createFeeObligation(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidPaise(input.amountPaise)) {
        return failWorkspace("invalid_request", "Fee obligation amount must be a positive integer in paise.");
      }
      if (!isValidCalendarDate(input.dueOn, "2000-01-01", "2100-12-31")) {
        return failWorkspace("invalid_request", "Enter a valid due date between 2000-01-01 and 2100-12-31.");
      }
      if (!isValidUuid(input.enrollmentId) || input.periodKey.trim().length < 2 || input.periodKey.trim().length > 80) {
        return failWorkspace("invalid_request", "Select a valid enrollment and period label (2-80 characters).");
      }

      const payload = {
        enrollmentId: input.enrollmentId,
        periodKey: input.periodKey.trim(),
        amountPaise: input.amountPaise,
        dueOn: input.dueOn,
      };
      return withIdempotentRetry("obligation", payload, input.requestKey, (requestKey) =>
        requestWorkspaceJson<{ item: Record<string, unknown> }>("/api/fees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "obligation", ...payload, requestKey }),
        })
      );
    },

    async recordCashPayment(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidPaise(input.amountPaise)) {
        return failWorkspace("invalid_request", "Payment amount must be a positive integer in paise.");
      }
      if (!isValidCalendarDate(input.collectedOn, "2000-01-01", "2100-12-31")) {
        return failWorkspace("invalid_request", "Enter a valid collection date between 2000-01-01 and 2100-12-31.");
      }
      if (!isValidUuid(input.obligationId)) {
        return failWorkspace("invalid_request", "Select a valid fee obligation.");
      }

      const payload = {
        obligationId: input.obligationId,
        amountPaise: input.amountPaise,
        collectedOn: input.collectedOn,
      };
      return withIdempotentRetry("cash", payload, input.requestKey, (requestKey) =>
        requestWorkspaceJson<{ receipt: WorkspaceFeeReceipt }>("/api/fees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "cash", ...payload, requestKey }),
        })
      );
    },

    async recordFeeAdjustment(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (
        !isValidPaise(input.amountPaise) ||
        (input.kind !== "discount" && input.kind !== "waiver") ||
        input.reason.trim().length < 2 ||
        input.reason.trim().length > 500
      ) {
        return failWorkspace("invalid_request", "Adjustment kind, amount in paise, and reason (2-500 characters) are required.");
      }
      if (!isValidUuid(input.obligationId)) {
        return failWorkspace("invalid_request", "Select a valid fee obligation.");
      }

      const payload = {
        obligationId: input.obligationId,
        kind: input.kind,
        amountPaise: input.amountPaise,
        reason: input.reason.trim(),
      };
      return withIdempotentRetry("adjustment", payload, input.requestKey, (requestKey) =>
        requestWorkspaceJson<{ item: Record<string, unknown> }>("/api/fees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "adjustment", ...payload, requestKey }),
        })
      );
    },

    async submitUpiPayment(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["student", "parent"]);
      if (roleDeny) return roleDeny;
      const scope = resolveStudentScope(actor, input.studentId, true);
      if (!scope.ok) return scope;
      if (!isValidPaise(input.amountPaise)) {
        return failWorkspace("invalid_request", "Payment amount must be a positive integer in paise.");
      }
      if (!isValidUuid(input.obligationId)) {
        return failWorkspace("invalid_request", "Select a valid fee obligation.");
      }
      const cleanRef = normalizeUpiReference(input.referenceId);
      if (!cleanRef) {
        return failWorkspace("invalid_request", "Enter a valid UPI reference ID.");
      }
      if (!isValidCalendarDate(input.transferOn, "2000-01-01", "2100-12-31")) {
        return failWorkspace("invalid_request", "Enter a valid transfer date.");
      }

      const payload = {
        studentId: scope.data,
        obligationId: input.obligationId,
        amountPaise: input.amountPaise,
        transferOn: input.transferOn,
        referenceId: cleanRef,
      };
      return withIdempotentRetry("submit", payload, input.requestKey, (requestKey) =>
        requestWorkspaceJson<{ item: Record<string, unknown> }>("/api/fees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit", ...payload, requestKey }),
        })
      );
    },

    async reviewUpiSubmission(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.id)) {
        return failWorkspace("invalid_request", "Invalid payment submission ID.");
      }
      if (input.decision === "verify" && input.confirmVerification !== true) {
        return failWorkspace(
          "invalid_request",
          "Confirm independent settlement verification before issuing a receipt."
        );
      }
      if (
        input.decision === "reject" &&
        (!input.reason || input.reason.trim().length < 2 || input.reason.trim().length > 500)
      ) {
        return failWorkspace("invalid_request", "Enter a rejection reason between 2 and 500 characters.");
      }

      return requestWorkspaceJson<{ receipt: WorkspaceFeeReceipt | null; status: string }>(
        "/api/fees",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: input.id,
            decision: input.decision,
            confirmVerification: input.decision === "verify" ? true : undefined,
            reason: input.decision === "reject" ? input.reason?.trim() : undefined,
          }),
        }
      );
    },

    async updatePayee(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (input.name.trim().length < 2 || !input.adminPassword.trim()) {
        return failWorkspace("invalid_request", "Payee name and administrator password are required.");
      }
      const res = await requestWorkspaceJson<{
        ok: boolean;
        value?: WorkspacePayeeConfig;
        version?: string | null;
      }>("/api/fees/payee", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: input.name.trim(),
          upiId: input.upiId?.trim() || "",
          phone: input.phone?.trim() || "",
          adminPassword: input.adminPassword,
          version: input.version,
        }),
      });
      if (!res.ok) return res;
      return {
        ok: true,
        data: {
          updated: true,
          value: res.data.value,
          version: res.data.version ?? null,
        },
      };
    },

    getUpiQrUrl(params) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "student", "parent"]);
      if (roleDeny) return roleDeny;
      const scope =
        actor?.role === "student" || actor?.role === "parent"
          ? resolveStudentScope(actor, params.studentId, true)
          : { ok: true as const, data: params.studentId };
      if (!scope.ok) return scope;
      if (!isValidUuid(params.obligationId)) {
        return failWorkspace("invalid_request", "Select a valid fee obligation.");
      }
      if (!isValidPaise(params.amountPaise)) {
        return failWorkspace("invalid_request", "Amount must be a positive integer in paise.");
      }

      const qs = new URLSearchParams({
        obligationId: params.obligationId,
        amountPaise: String(params.amountPaise),
        page: String(params.page ?? 0),
      });
      if (scope.data) qs.set("studentId", scope.data);
      return { ok: true, data: `/api/fees/qr?${qs}` };
    },

    async readAuditLogs(params = {}, signal) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const qs = new URLSearchParams();
      if (params.category && params.category !== "all") qs.set("category", params.category);
      if (params.search?.trim()) qs.set("search", params.search.trim());
      const res = await requestWorkspaceJson<{ logs: WorkspaceAuditItem[] }>(
        `/api/admin/audit-logs?${qs}`,
        { signal }
      );
      if (!res.ok) return res;
      return { ok: true, data: Array.isArray(res.data.logs) ? res.data.logs : [] };
    },

    async listAccounts(signal) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      const res = await requestWorkspaceJson<{ accounts: WorkspaceAccountSummary[] }>(
        "/api/admin/accounts",
        { signal }
      );
      if (!res.ok) return res;
      return { ok: true, data: Array.isArray(res.data.accounts) ? res.data.accounts : [] };
    },

    async changePassword(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin", "teacher", "student", "parent"]);
      if (roleDeny) return roleDeny;
      if (!input.currentPassword || input.newPassword.length < 12) {
        return failWorkspace("invalid_request", "New password must be at least 12 characters.");
      }
      const res = await requestWorkspaceJson<{ ok: boolean }>("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: { changed: true } };
    },

    async provisionTeacher(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!input.name.trim() || !input.email.trim()) {
        return failWorkspace("invalid_request", "Teacher name and email are required.");
      }
      const res = await requestWorkspaceJson<{
        userId?: string;
        teacherId?: string;
        activationToken?: string;
        alreadyExisted?: boolean;
      }>(
        "/api/admin/teachers",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: input.name.trim(),
            email: input.email.trim(),
            phone: input.phone?.trim() || undefined,
            bio: (input.bio ?? input.specialization)?.trim() || undefined,
            ...(input.subjectIds && input.subjectIds.length > 0 ? { subjectIds: input.subjectIds } : {}),
          }),
        }
      );
      if (!res.ok || !res.data.userId) {
        return res.ok ? failWorkspace("server_error") : res;
      }
      return {
        ok: true,
        data: {
          userId: res.data.userId,
          teacherId: res.data.teacherId,
          activationToken: res.data.activationToken,
          alreadyExisted: res.data.alreadyExisted,
        },
      };
    },

    async updateTeacherProfile(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.teacherId) || !input.name.trim() || !input.email.trim()) {
        return failWorkspace("invalid_request", "Valid teacher ID, name, and email are required.");
      }
      if (input.subjectIds && !input.subjectIds.every(isValidUuid)) {
        return failWorkspace("invalid_request", "Invalid subject selection.");
      }
      const res = await requestWorkspaceJson<{ ok?: boolean }>("/api/admin/teachers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: input.teacherId,
          name: input.name.trim(),
          email: input.email.trim(),
          phone: input.phone?.trim() || null,
          bio: (input.bio ?? input.specialization)?.trim() || null,
          ...(input.subjectIds !== undefined ? { subjectIds: input.subjectIds } : {}),
          ...(input.confirmSubjectRemoval ? { confirmSubjectRemoval: true } : {}),
          ...(input.version ? { version: input.version } : {}),
        }),
      });
      if (!res.ok) return res;
      return { ok: true, data: { updated: true } };
    },

    async toggleTeacherStatus(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.teacherId)) {
        return failWorkspace("invalid_request", "Valid teacher ID is required.");
      }
      const res = await requestWorkspaceJson<{ item?: { id: string; status: "active" | "inactive" } }>(
        "/api/admin/teachers",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teacherId: input.teacherId,
            status: input.nextStatus,
            ...(input.version ? { version: input.version } : {}),
          }),
        }
      );
      if (!res.ok) return res;
      return {
        ok: true,
        data: {
          id: res.data.item?.id ?? input.teacherId,
          status: res.data.item?.status ?? input.nextStatus,
        },
      };
    },

    async deleteTeacherSafely(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.teacherId)) {
        return failWorkspace("invalid_request", "Valid teacher ID is required.");
      }
      const res = await requestWorkspaceJson<{ deleted?: boolean; blockingReasons?: string[] }>(
        "/api/admin/teachers",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teacherId: input.teacherId }),
        }
      );
      if (!res.ok) return res;
      return { ok: true, data: { deleted: Boolean(res.data.deleted), blockingReasons: res.data.blockingReasons } };
    },

    async issueCredentialHandoff(input) {
      const actor = actorOf();
      const roleDeny = checkActorRole(actor, ["academy-admin"]);
      if (roleDeny) return roleDeny;
      if (!isValidUuid(input.userId) || !input.adminPassword.trim()) {
        return failWorkspace("invalid_request", "Account ID and administrator password are required.");
      }
      const res = await requestWorkspaceJson<{ token?: string }>("/api/admin/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: input.userId,
          purpose: input.purpose,
          adminPassword: input.adminPassword,
        }),
      });
      if (!res.ok || !res.data.token) {
        return res.ok ? failWorkspace("server_error") : res;
      }
      return { ok: true, data: { token: res.data.token } };
    },

    listClassroomSessions() {
      return unsupportedInServer("Online Classroom");
    },

    saveClassroomSession() {
      return unsupportedInServer("Online Classroom");
    },

    updateClassroomSessionStatus() {
      return unsupportedInServer("Online Classroom");
    },

    listIdCards() {
      return unsupportedInServer("Digital Student ID");
    },

    saveIdCards() {
      return unsupportedInServer("Digital Student ID");
    },
  };
}
