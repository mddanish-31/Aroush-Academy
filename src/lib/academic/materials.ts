import "server-only";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { academic_posts, homework_submissions } from "@/db/schema/academic";
import { audit_logs } from "@/db/schema/audit";
import { batches, enrollments } from "@/db/schema/cohorts";
import type { ServerIdentity } from "@/lib/auth/profileTypes";
import { AcademicError, calendarDate, forbidden, invalid, notFound, studentFor, textValue, uuid } from "./access";
import { verifyDownloadToken } from "./downloadToken";
import {
  readPrivateObject,
  savePrivateUpload,
  tryRemovePrivateObject,
  validateUploadFile,
  verifyAndConsumeDirectUpload,
  type ValidatedUpload,
} from "./fileStorage";

type MaterialAudience = "all" | "students" | "parents" | "teachers";
type BatchQueryExecutor = Pick<typeof db, "select">;

const UPCOMING_BATCH_WRITE_MESSAGE =
  "Upcoming batches must be activated before managing materials or homework.";
const UPCOMING_BATCH_LEARNER_MESSAGE =
  "Submissions and downloads are closed while this batch is marked Upcoming.";

export async function assertBatchesActiveForManager(
  executor: BatchQueryExecutor,
  batchIds: string[],
  actor: ServerIdentity,
  lockShare = false
) {
  const uniqueIds = Array.from(new Set(batchIds));
  if (uniqueIds.length === 0) return [];
  const baseQuery = executor
    .select({ id: batches.id, teacherId: batches.teacher_id, status: batches.status })
    .from(batches)
    .where(inArray(batches.id, uniqueIds));
  const rows = lockShare ? await baseQuery.for("share") : await baseQuery;
  if (rows.length !== uniqueIds.length) {
    return forbidden();
  }
  if (actor.role === "teacher" && rows.some((row) => row.teacherId !== actor.profile?.id)) {
    return forbidden();
  }
  if (rows.some((row) => row.status === "upcoming")) {
    return invalid(UPCOMING_BATCH_WRITE_MESSAGE);
  }
  if (rows.some((row) => row.status !== "active")) {
    return forbidden("Archived batches cannot be accessed or modified for materials and homework.");
  }
  return rows;
}

export async function assertBatchActiveForManager(
  executor: BatchQueryExecutor,
  batchId: string,
  actor: ServerIdentity,
  lockShare = false
) {
  const [batch] = await assertBatchesActiveForManager(executor, [batchId], actor, lockShare);
  return batch;
}

export async function assertStudentEnrolledBatchActive(
  executor: BatchQueryExecutor,
  batchId: string,
  studentId: string,
  lockShare = false
) {
  const baseQuery = executor
    .select({ id: enrollments.id, batchStatus: batches.status })
    .from(enrollments)
    .innerJoin(batches, eq(batches.id, enrollments.batch_id))
    .where(and(eq(enrollments.batch_id, batchId), eq(enrollments.student_id, studentId), eq(enrollments.status, "active")))
    .limit(1);
  const [enrollment] = lockShare ? await baseQuery.for("share") : await baseQuery;
  if (!enrollment) return forbidden();
  if (enrollment.batchStatus === "upcoming") {
    return invalid(UPCOMING_BATCH_LEARNER_MESSAGE);
  }
  if (enrollment.batchStatus !== "active") {
    return forbidden();
  }
  return enrollment;
}

function normalizeAudience(raw: unknown): MaterialAudience | null {
  if (raw === undefined || raw === null || raw === "") return "all";
  if (raw === "all" || raw === "students" || raw === "parents" || raw === "teachers") return raw;
  return null;
}

function parseBatchIds(rawBatchId: unknown, rawBatchIds: unknown): { valid: boolean; ids: string[] } {
  const candidates: unknown[] = [];
  if (Array.isArray(rawBatchIds)) {
    candidates.push(...rawBatchIds);
  } else if (typeof rawBatchIds === "string" && rawBatchIds.trim().length > 0) {
    const trimmed = rawBatchIds.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (!Array.isArray(parsed)) return { valid: false, ids: [] };
        candidates.push(...parsed);
      } catch {
        return { valid: false, ids: [] };
      }
    } else {
      candidates.push(...trimmed.split(",").map((v) => v.trim()).filter(Boolean));
    }
  }
  if (rawBatchId !== undefined && rawBatchId !== null && rawBatchId !== "") {
    candidates.push(rawBatchId);
  }
  const unique: string[] = [];
  for (const entry of candidates) {
    if (!uuid(entry)) return { valid: false, ids: [] };
    if (!unique.includes(entry)) unique.push(entry);
  }
  return { valid: true, ids: unique };
}

export async function createAcademicMaterial(
  fields: Record<string, unknown>,
  file: File | null,
  actor: ServerIdentity
) {
  if (actor.role !== "academy-admin" && actor.role !== "teacher") return forbidden();
  if (actor.role === "teacher" && actor.profileStatus !== "ready") return forbidden();
  const kind = fields.kind === "homework" ? "homework" : "material";
  const audience = normalizeAudience(fields.audience);
  if (!audience) return invalid("Invalid target audience.");
  const institutionWide =
    fields.institutionWide === true || fields.institutionWide === "true";
  const allClassesBatches =
    fields.allClassesBatches === true || fields.allClassesBatches === "true";
  const isAcademyWideTarget = institutionWide || allClassesBatches;
  const parsedBatches = parseBatchIds(fields.batchId, fields.batchIds);
  if (!parsedBatches.valid) {
    return invalid("Title and active batch are required.");
  }
  if (isAcademyWideTarget) {
    if (actor.role !== "academy-admin" || kind !== "material") {
      return forbidden();
    }
  } else if (parsedBatches.ids.length === 0) {
    return invalid("Title and active batch are required.");
  }
  if (!textValue(fields.title, 160)) {
    return invalid("Title and active batch are required.");
  }
  const status = fields.status === "draft" ? "draft" : fields.status === "published" || fields.status === undefined ? "published" : null;
  if (!status) return invalid("Invalid publication status.");
  const rawBody = typeof fields.body === "string" ? fields.body.trim() : "";
  const hasUploadedObject =
    !file && Boolean(fields.uploadedObject && typeof fields.uploadedObject === "object" && !Array.isArray(fields.uploadedObject));
  if (rawBody.length > 10000 || (!file && !hasUploadedObject && rawBody.length === 0)) {
    return invalid(file || hasUploadedObject ? "Description must be 10000 characters or fewer." : "Provide either a file attachment or study text.");
  }
  const resourceType = typeof fields.resourceType === "string" && fields.resourceType.trim().length > 0
    ? fields.resourceType.trim()
    : kind === "homework" ? "Assignment" : "PDF Notes";
  if (resourceType.length > 60) return invalid("Resource type must be 60 characters or fewer.");
  if (fields.dueOn !== undefined && fields.dueOn !== "" && (!calendarDate(fields.dueOn) || kind !== "homework")) {
    return invalid("Invalid homework due date.");
  }
  const dueOn = kind === "homework" && typeof fields.dueOn === "string" && fields.dueOn !== "" ? fields.dueOn : null;

  let targetBatchIds: (string | null)[] = [null];
  if (!isAcademyWideTarget) {
    await assertBatchesActiveForManager(db, parsedBatches.ids, actor);
    targetBatchIds = parsedBatches.ids;
  }

  let validatedFile: ValidatedUpload | null = null;
  const uploadedKeys: string[] = [];
  if (file) {
    validatedFile = await validateUploadFile(file);
    if (!validatedFile) {
      return invalid("Unsupported or oversized file. Allowed: PDF, DOCX, PPTX, JPG, JPEG, PNG up to 15 MB.");
    }
    for (let i = 0; i < targetBatchIds.length; i++) {
      uploadedKeys.push(await savePrivateUpload("materials", validatedFile));
    }
  } else if (hasUploadedObject) {
    const consumed = await verifyAndConsumeDirectUpload(
      "materials",
      actor.id,
      fields.uploadedObject as {
        storageKey: unknown;
        fileName: unknown;
        mimeType: unknown;
        sizeBytes: unknown;
        uploadToken: unknown;
      }
    );
    if (!consumed) {
      return invalid("Uploaded attachment could not be verified or failed file signature validation.");
    }
    validatedFile = consumed.validated;
    uploadedKeys.push(consumed.storageKey);
    for (let i = 1; i < targetBatchIds.length; i++) {
      uploadedKeys.push(await savePrivateUpload("materials", validatedFile));
    }
  }

  try {
    return await db.transaction(async (tx) => {
      if (!isAcademyWideTarget) {
        await assertBatchesActiveForManager(tx, parsedBatches.ids, actor, true);
      }
      const createdPosts: { id: string; status: string; fileName: string | null; version: string }[] = [];
      for (let i = 0; i < targetBatchIds.length; i++) {
        const targetBatchId = targetBatchIds[i];
        const storageKey = uploadedKeys[i] ?? null;
        const [post] = await tx
          .insert(academic_posts)
          .values({
            batch_id: targetBatchId,
            kind,
            title: (fields.title as string).trim(),
            body: rawBody,
            audience,
            status,
            resource_type: resourceType,
            file_name: validatedFile?.fileName ?? null,
            mime_type: validatedFile?.mimeType ?? null,
            file_size_bytes: validatedFile?.sizeBytes ?? null,
            storage_key: storageKey,
            due_on: dueOn,
            author_id: actor.id,
          })
          .returning({
            id: academic_posts.id,
            status: academic_posts.status,
            fileName: academic_posts.file_name,
            version: sql<string>`${academic_posts.updated_at}::text`,
          });
        createdPosts.push(post);

        await tx.insert(audit_logs).values({
          performed_by_id: actor.id,
          performed_by_name: actor.name,
          actor_role: actor.role,
          action: `academic_${kind}_${status === "draft" ? "drafted" : "published"}`,
          action_type: "CREATE",
          category: "academic",
          target: `post:${post.id}`,
          details: validatedFile ? `Uploaded ${validatedFile.fileName} (${status})` : `Created ${kind} (${status})`,
          entity_type: "academic_post",
          entity_id: post.id,
          source_portal: actor.role === "teacher" ? "teacher" : "admin",
        });
      }
      const primary = createdPosts[0];
      return {
        ...primary,
        createdIds: createdPosts.map((p) => p.id),
      };
    });
  } catch (error) {
    await Promise.all(uploadedKeys.map((key) => tryRemovePrivateObject(key, "rollback_create_material")));
    throw error;
  }
}

export async function updateAcademicMaterial(
  postId: unknown,
  fields: Record<string, unknown>,
  file: File | null,
  actor: ServerIdentity
) {
  if (!uuid(postId)) return invalid();
  if (actor.role !== "academy-admin" && (actor.role !== "teacher" || actor.profileStatus !== "ready")) {
    return forbidden();
  }

  const [existing] = await db
    .select()
    .from(academic_posts)
    .where(and(eq(academic_posts.id, postId), isNull(academic_posts.deleted_at)))
    .limit(1);
  if (!existing) return notFound();
  if (existing.kind !== "material" && existing.kind !== "homework") return invalid();

  if (!existing.batch_id) {
    if (actor.role === "teacher") return forbidden();
  } else {
    await assertBatchActiveForManager(db, existing.batch_id, actor);
  }

  const nextAllClassesBatches =
    fields.allClassesBatches === true || fields.allClassesBatches === "true";
  const nextInstitutionWide =
    nextAllClassesBatches ||
    (fields.institutionWide !== undefined
      ? fields.institutionWide === true || fields.institutionWide === "true"
      : existing.batch_id === null && fields.batchId === undefined);
  let nextBatchId: string | null = null;
  if (nextInstitutionWide) {
    if (actor.role !== "academy-admin" || existing.kind !== "material") return forbidden();
  } else {
    const candidateBatchId = fields.batchId !== undefined ? fields.batchId : existing.batch_id;
    if (!uuid(candidateBatchId)) return invalid();
    await assertBatchActiveForManager(db, candidateBatchId, actor);
    nextBatchId = candidateBatchId;
  }
  const nextAudience =
    fields.audience !== undefined
      ? normalizeAudience(fields.audience)
      : (existing.audience as MaterialAudience);
  if (!nextAudience) return invalid("Invalid target audience.");

  const nextTitle = fields.title !== undefined ? fields.title : existing.title;
  if (!textValue(nextTitle, 160)) return invalid("Title must be between 1 and 160 characters.");
  const nextBody = fields.body !== undefined
    ? (typeof fields.body === "string" ? fields.body.trim() : null)
    : existing.body;
  if (nextBody === null || nextBody.length > 10000) return invalid("Description must be 10000 characters or fewer.");
  const nextStatus = fields.status !== undefined ? fields.status : existing.status;
  if (nextStatus !== "draft" && nextStatus !== "published") return invalid();
  const nextType = fields.resourceType !== undefined ? fields.resourceType : existing.resource_type;
  if (!textValue(nextType, 60)) return invalid();
  let nextDueOn = existing.due_on;
  if (fields.dueOn !== undefined) {
    if (fields.dueOn === "" || fields.dueOn === null) nextDueOn = null;
    else if (existing.kind === "homework" && calendarDate(fields.dueOn)) nextDueOn = fields.dueOn;
    else return invalid();
  }

  const removeFile = fields.removeFile === true || fields.removeFile === "true";
  const hasUploadedObject =
    !file && Boolean(fields.uploadedObject && typeof fields.uploadedObject === "object" && !Array.isArray(fields.uploadedObject));
  const versionToken = typeof fields.version === "string" && fields.version.trim().length > 0 ? fields.version.trim() : null;

  let validatedFile: ValidatedUpload | null = null;
  let newStorageKey: string | null = null;
  if (file) {
    validatedFile = await validateUploadFile(file);
    if (!validatedFile) {
      return invalid("Unsupported or oversized file. Allowed: PDF, DOCX, PPTX, JPG, JPEG, PNG up to 15 MB.");
    }
    newStorageKey = await savePrivateUpload("materials", validatedFile);
  } else if (hasUploadedObject) {
    const consumed = await verifyAndConsumeDirectUpload(
      "materials",
      actor.id,
      fields.uploadedObject as {
        storageKey: unknown;
        fileName: unknown;
        mimeType: unknown;
        sizeBytes: unknown;
        uploadToken: unknown;
      }
    );
    if (!consumed) {
      return invalid("Uploaded attachment could not be verified or failed file signature validation.");
    }
    validatedFile = consumed.validated;
    newStorageKey = consumed.storageKey;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(academic_posts)
        .where(and(eq(academic_posts.id, postId), isNull(academic_posts.deleted_at)))
        .for("update");
      if (!locked) return notFound();
      if (locked.kind !== "material" && locked.kind !== "homework") return invalid();

      if (!locked.batch_id) {
        if (actor.role === "teacher") return forbidden();
      } else {
        await assertBatchActiveForManager(tx, locked.batch_id, actor, true);
      }
      if (nextBatchId && nextBatchId !== locked.batch_id) {
        await assertBatchActiveForManager(tx, nextBatchId, actor, true);
      }

      const willHaveFile = Boolean(validatedFile) || (!removeFile && Boolean(locked.storage_key));
      if (!willHaveFile && nextBody.length === 0) {
        return invalid("Keep a file attachment or enter study text before saving.");
      }

      const nextFileName = validatedFile ? validatedFile.fileName : removeFile ? null : locked.file_name;
      const nextMimeType = validatedFile ? validatedFile.mimeType : removeFile ? null : locked.mime_type;
      const nextFileSize = validatedFile ? validatedFile.sizeBytes : removeFile ? null : locked.file_size_bytes;
      const nextStorageKey = validatedFile ? newStorageKey : removeFile ? null : locked.storage_key;
      const replacedStorageKey =
        (newStorageKey || removeFile) && locked.storage_key && locked.storage_key !== nextStorageKey
          ? locked.storage_key
          : null;

      const updateConditions = [eq(academic_posts.id, postId), isNull(academic_posts.deleted_at)];
      if (versionToken) {
        updateConditions.push(sql`${academic_posts.updated_at}::text = ${versionToken}`);
      }

      const [row] = await tx
        .update(academic_posts)
        .set({
          batch_id: nextBatchId,
          title: (nextTitle as string).trim(),
          body: nextBody,
          audience: nextAudience,
          status: nextStatus as "draft" | "published",
          resource_type: (nextType as string).trim(),
          due_on: nextDueOn,
          file_name: nextFileName,
          mime_type: nextMimeType,
          file_size_bytes: nextFileSize,
          storage_key: nextStorageKey,
          published_at: locked.status !== "published" && nextStatus === "published" ? sql`clock_timestamp()` : locked.published_at,
          updated_at: sql`clock_timestamp()`,
        })
        .where(and(...updateConditions))
        .returning({
          id: academic_posts.id,
          status: academic_posts.status,
          version: sql<string>`${academic_posts.updated_at}::text`,
        });
      if (!row) {
        throw new AcademicError("conflict", 409, "Resource was modified by another session. Refresh and retry.");
      }

      const action = locked.status !== nextStatus
        ? nextStatus === "published" ? `academic_${locked.kind}_published` : `academic_${locked.kind}_unpublished`
        : `academic_${locked.kind}_updated`;

      await tx.insert(audit_logs).values({
        performed_by_id: actor.id,
        performed_by_name: actor.name,
        actor_role: actor.role,
        action,
        action_type: "UPDATE",
        category: "academic",
        target: `post:${postId}`,
        details: `Updated ${locked.kind} (${nextStatus})`,
        entity_type: "academic_post",
        entity_id: postId,
        source_portal: actor.role === "teacher" ? "teacher" : "admin",
      });
      return { row, replacedStorageKey };
    });

    if (result.replacedStorageKey) {
      await tryRemovePrivateObject(result.replacedStorageKey, "cleanup_replaced_material");
    }
    return result.row;
  } catch (error) {
    await tryRemovePrivateObject(newStorageKey, "rollback_update_material");
    throw error;
  }
}

export async function deleteAcademicMaterial(postId: unknown, actor: ServerIdentity) {
  if (!uuid(postId)) return invalid();
  if (actor.role !== "academy-admin" && (actor.role !== "teacher" || actor.profileStatus !== "ready")) {
    return forbidden();
  }

  const { deletedPostStorageKey, deletedSubmissionStorageKeys } = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(academic_posts)
      .where(and(eq(academic_posts.id, postId), isNull(academic_posts.deleted_at)))
      .for("update");
    if (!locked) return notFound();
    if (locked.kind !== "material" && locked.kind !== "homework") return invalid();

    if (!locked.batch_id) {
      if (actor.role === "teacher") return forbidden();
    } else {
      await assertBatchActiveForManager(tx, locked.batch_id, actor, true);
    }

    const [row] = await tx
      .update(academic_posts)
      .set({
        deleted_at: sql`clock_timestamp()`,
        updated_at: sql`clock_timestamp()`,
        storage_key: null,
      })
      .where(and(eq(academic_posts.id, postId), isNull(academic_posts.deleted_at)))
      .returning({ id: academic_posts.id });
    if (!row) return notFound();

    const submissionStorageRows =
      locked.kind === "homework"
        ? await tx
            .select({ storageKey: homework_submissions.storage_key })
            .from(homework_submissions)
            .where(and(eq(homework_submissions.post_id, postId), isNotNull(homework_submissions.storage_key)))
            .for("update")
        : [];
    if (submissionStorageRows.length > 0) {
      await tx
        .update(homework_submissions)
        .set({
          storage_key: null,
          updated_at: sql`clock_timestamp()`,
        })
        .where(and(eq(homework_submissions.post_id, postId), isNotNull(homework_submissions.storage_key)));
    }

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: `academic_${locked.kind}_deleted`,
      action_type: "DELETE",
      category: "academic",
      target: `post:${postId}`,
      details: `Removed ${locked.kind} ${locked.title}`,
      entity_type: "academic_post",
      entity_id: postId,
      source_portal: actor.role === "teacher" ? "teacher" : "admin",
    });
    return {
      deletedPostStorageKey: locked.storage_key,
      deletedSubmissionStorageKeys: submissionStorageRows
        .map((entry) => entry.storageKey)
        .filter((key): key is string => Boolean(key)),
    };
  });

  let storageCleanupFailedCount = 0;
  if (deletedPostStorageKey) {
    const removed = await tryRemovePrivateObject(deletedPostStorageKey, "cleanup_deleted_material");
    if (!removed) storageCleanupFailedCount++;
  }
  const uniqueSubmissionKeys = Array.from(new Set(deletedSubmissionStorageKeys));
  if (uniqueSubmissionKeys.length > 0) {
    const results = await Promise.all(
      uniqueSubmissionKeys.map((key) => tryRemovePrivateObject(key, "cleanup_deleted_homework_submission"))
    );
    storageCleanupFailedCount += results.filter((ok) => !ok).length;
  }
  return {
    id: postId,
    deleted: true,
    storageCleanupComplete: storageCleanupFailedCount === 0,
    storageCleanupFailedCount,
  };
}

export async function submitHomework(
  fields: Record<string, unknown>,
  file: File | null,
  actor: ServerIdentity
) {
  if (actor.role !== "student" || actor.profileStatus !== "ready" || !actor.profile) {
    return forbidden();
  }
  if (!uuid(fields.postId)) return invalid();
  const hasUploadedObject =
    !file && Boolean(fields.uploadedObject && typeof fields.uploadedObject === "object" && !Array.isArray(fields.uploadedObject));
  const answerText = typeof fields.answerText === "string" ? fields.answerText.trim() : "";
  if (answerText.length > 5000 || (!file && !hasUploadedObject && answerText.length === 0)) {
    return invalid(file || hasUploadedObject ? "Answer text must be 5000 characters or fewer." : "Enter an answer or attach a submission file.");
  }

  const [post] = await db
    .select()
    .from(academic_posts)
    .where(and(eq(academic_posts.id, fields.postId), isNull(academic_posts.deleted_at)))
    .limit(1);
  if (!post || post.kind !== "homework" || post.status !== "published" || !post.batch_id) {
    return forbidden();
  }

  await assertStudentEnrolledBatchActive(db, post.batch_id, actor.profile.id);

  let validatedFile: ValidatedUpload | null = null;
  let newStorageKey: string | null = null;
  if (file) {
    validatedFile = await validateUploadFile(file);
    if (!validatedFile) {
      return invalid("Unsupported or oversized file. Allowed: PDF, DOCX, PPTX, JPG, JPEG, PNG up to 15 MB.");
    }
    newStorageKey = await savePrivateUpload("submissions", validatedFile);
  } else if (hasUploadedObject) {
    const consumed = await verifyAndConsumeDirectUpload(
      "submissions",
      actor.id,
      fields.uploadedObject as {
        storageKey: unknown;
        fileName: unknown;
        mimeType: unknown;
        sizeBytes: unknown;
        uploadToken: unknown;
      }
    );
    if (!consumed) {
      return invalid("Uploaded submission could not be verified or failed file signature validation.");
    }
    validatedFile = consumed.validated;
    newStorageKey = consumed.storageKey;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [lockedPost] = await tx
        .select()
        .from(academic_posts)
        .where(and(eq(academic_posts.id, post.id), isNull(academic_posts.deleted_at)))
        .for("share");
      if (!lockedPost || lockedPost.kind !== "homework" || lockedPost.status !== "published" || !lockedPost.batch_id) {
        return forbidden();
      }

      await assertStudentEnrolledBatchActive(tx, lockedPost.batch_id, actor.profile!.id, true);

      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${lockedPost.id}), hashtext(${actor.profile!.id}))`
      );

      const [previous] = await tx
        .select({ id: homework_submissions.id, storageKey: homework_submissions.storage_key })
        .from(homework_submissions)
        .where(and(eq(homework_submissions.post_id, lockedPost.id), eq(homework_submissions.student_id, actor.profile!.id)))
        .for("update");

      const nextFileName = validatedFile ? validatedFile.fileName : previous ? undefined : null;
      const updateSet = {
        answer_text: answerText,
        status: "submitted" as const,
        feedback: null,
        reviewed_by_id: null,
        reviewed_at: null,
        updated_at: sql`clock_timestamp()`,
        submitted_at: sql`clock_timestamp()`,
        ...(validatedFile ? {
          file_name: validatedFile.fileName,
          mime_type: validatedFile.mimeType,
          file_size_bytes: validatedFile.sizeBytes,
          storage_key: newStorageKey,
        } : {}),
      };
      const [row] = previous
        ? await tx
            .update(homework_submissions)
            .set(updateSet)
            .where(eq(homework_submissions.id, previous.id))
            .returning({
              id: homework_submissions.id,
              status: homework_submissions.status,
              fileName: homework_submissions.file_name,
              version: sql<string>`${homework_submissions.updated_at}::text`,
            })
        : await tx
            .insert(homework_submissions)
            .values({
              post_id: lockedPost.id,
              student_id: actor.profile!.id,
              answer_text: answerText,
              file_name: nextFileName ?? null,
              mime_type: validatedFile?.mimeType ?? null,
              file_size_bytes: validatedFile?.sizeBytes ?? null,
              storage_key: newStorageKey,
              status: "submitted",
            })
            .onConflictDoUpdate({
              target: [homework_submissions.post_id, homework_submissions.student_id],
              set: updateSet,
            })
            .returning({
              id: homework_submissions.id,
              status: homework_submissions.status,
              fileName: homework_submissions.file_name,
              version: sql<string>`${homework_submissions.updated_at}::text`,
            });

      await tx.insert(audit_logs).values({
        performed_by_id: actor.id,
        performed_by_name: actor.name,
        actor_role: "student",
        action: "homework_submitted",
        action_type: previous ? "UPDATE" : "CREATE",
        category: "academic",
        target: `homework:${lockedPost.id}`,
        details: validatedFile ? `Submitted homework with ${validatedFile.fileName}` : "Submitted homework response",
        entity_type: "homework_submission",
        entity_id: row.id,
        source_portal: "student",
      });
      const replacedStorageKey =
        newStorageKey && previous?.storageKey && previous.storageKey !== newStorageKey
          ? previous.storageKey
          : null;
      return { row, replacedStorageKey };
    });

    if (result.replacedStorageKey) {
      await tryRemovePrivateObject(result.replacedStorageKey, "cleanup_replaced_submission");
    }
    return result.row;
  } catch (error) {
    await tryRemovePrivateObject(newStorageKey, "rollback_submit_homework");
    throw error;
  }
}

export async function reviewHomeworkSubmission(input: Record<string, unknown>, actor: ServerIdentity) {
  if (actor.role !== "teacher" && actor.role !== "academy-admin") return forbidden();
  if (actor.role === "teacher" && actor.profileStatus !== "ready") return forbidden();
  if (!uuid(input.submissionId)) return invalid();
  if (input.status === "under-review") {
    return invalid("Under-review status transition is not yet supported by the server database schema.");
  }
  if (input.marksAwarded !== undefined && input.marksAwarded !== null) {
    return invalid("Homework marks persistence is not yet supported by the server database schema.");
  }
  const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
  if (feedback.length === 0 || feedback.length > 2000) {
    return invalid("Review feedback must be between 1 and 2000 characters.");
  }
  const versionToken =
    typeof input.version === "string" && input.version.trim().length > 0 ? input.version.trim() : null;

  return db.transaction(async (tx) => {
    const [sub] = await tx
      .select({
        id: homework_submissions.id,
        postId: homework_submissions.post_id,
        studentId: homework_submissions.student_id,
        status: homework_submissions.status,
        version: sql<string>`${homework_submissions.updated_at}::text`,
      })
      .from(homework_submissions)
      .where(eq(homework_submissions.id, input.submissionId as string))
      .for("update")
      .limit(1);
    if (!sub) return notFound();

    const [post] = await tx
      .select({ id: academic_posts.id, batchId: academic_posts.batch_id, kind: academic_posts.kind })
      .from(academic_posts)
      .where(and(eq(academic_posts.id, sub.postId), isNull(academic_posts.deleted_at)))
      .for("share")
      .limit(1);
    if (!post || !post.batchId || post.kind !== "homework") return notFound();

    await assertBatchActiveForManager(tx, post.batchId, actor, true);

    if (versionToken !== null && sub.version !== versionToken) {
      throw new AcademicError(
        "conflict",
        409,
        "Submission was modified or reviewed in another session. Refresh and retry."
      );
    }
    if (versionToken === null && sub.status === "reviewed") {
      throw new AcademicError(
        "conflict",
        409,
        "Submission was already reviewed in another session. Refresh and retry."
      );
    }

    const [updated] = await tx
      .update(homework_submissions)
      .set({
        status: "reviewed",
        feedback,
        reviewed_by_id: actor.id,
        reviewed_at: sql`clock_timestamp()`,
        updated_at: sql`clock_timestamp()`,
      })
      .where(
        and(
          eq(homework_submissions.id, sub.id),
          sql`${homework_submissions.updated_at}::text = ${sub.version}`,
          versionToken === null ? eq(homework_submissions.status, "submitted") : undefined
        )
      )
      .returning({
        id: homework_submissions.id,
        status: homework_submissions.status,
        feedback: homework_submissions.feedback,
        version: sql<string>`${homework_submissions.updated_at}::text`,
      });
    if (!updated) {
      throw new AcademicError(
        "conflict",
        409,
        "Submission was modified or reviewed in another session. Refresh and retry."
      );
    }

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "homework_reviewed",
      action_type: "UPDATE",
      category: "academic",
      target: `submission:${sub.id}`,
      details: `Homework submission reviewed for student ${sub.studentId}`,
      entity_type: "homework_submission",
      entity_id: sub.id,
      source_portal: actor.role === "teacher" ? "teacher" : "admin",
    });
    return updated;
  });
}

export async function authorizeAndReadDownload(
  resourceId: string,
  actor: ServerIdentity,
  token: string | null,
  scope: "material" | "submission",
  studentIdParam: string | null
) {
  if (!uuid(resourceId)) return invalid();
  const tokenCheck = verifyDownloadToken(token, actor.id, resourceId, scope);
  if (!tokenCheck.ok) {
    throw new AcademicError(
      tokenCheck.reason === "expired" ? "token_expired" : "forbidden",
      403,
      tokenCheck.reason === "expired" ? "Download link expired. Refresh the page and try again." : "Invalid download token."
    );
  }

  if (scope === "submission") {
    const [sub] = await db
      .select()
      .from(homework_submissions)
      .where(eq(homework_submissions.id, resourceId))
      .limit(1);
    if (!sub) return notFound();
    const [post] = await db
      .select({ batchId: academic_posts.batch_id, kind: academic_posts.kind, status: academic_posts.status })
      .from(academic_posts)
      .where(and(eq(academic_posts.id, sub.post_id), isNull(academic_posts.deleted_at)))
      .limit(1);
    if (!post || !post.batchId || post.kind !== "homework") return notFound();

    if (actor.role === "student") {
      if (actor.profileStatus !== "ready" || sub.student_id !== actor.profile?.id || post.status !== "published") return forbidden();
      await assertStudentEnrolledBatchActive(db, post.batchId, sub.student_id);
    } else if (actor.role === "parent") {
      const verifiedStudentId = studentFor(actor, studentIdParam ?? sub.student_id);
      if (verifiedStudentId !== sub.student_id || post.status !== "published") return forbidden();
      await assertStudentEnrolledBatchActive(db, post.batchId, verifiedStudentId);
    } else if (actor.role === "teacher" || actor.role === "academy-admin") {
      if (actor.role === "teacher" && (actor.profileStatus !== "ready" || !actor.profile)) return forbidden();
      await assertBatchActiveForManager(db, post.batchId, actor);
    } else {
      return forbidden();
    }

    if (!sub.storage_key || !sub.file_name || !sub.mime_type) {
      throw new AcademicError("file_missing", 404, "No file attached to this submission.");
    }
    const buffer = await readPrivateObject(sub.storage_key);
    if (!buffer) {
      throw new AcademicError("file_missing", 404, "The attached file is missing or was removed from storage.");
    }
    return { buffer, fileName: sub.file_name, mimeType: sub.mime_type };
  }

  const [post] = await db
    .select()
    .from(academic_posts)
    .where(and(eq(academic_posts.id, resourceId), isNull(academic_posts.deleted_at)))
    .limit(1);
  if (!post) return notFound("Resource does not exist or has been removed.");

  if (post.status === "draft") {
    if (actor.role === "student" || actor.role === "parent") return forbidden();
    if (actor.role !== "teacher" && actor.role !== "academy-admin") return forbidden();
    if (actor.role === "teacher" && (actor.profileStatus !== "ready" || !actor.profile)) return forbidden();
    if (!post.batch_id) {
      if (actor.role !== "academy-admin") return forbidden();
    } else {
      await assertBatchActiveForManager(db, post.batch_id, actor);
    }
  } else {
    if (actor.role === "academy-admin") {
      if (post.batch_id) {
        await assertBatchActiveForManager(db, post.batch_id, actor);
      }
    } else if (actor.role === "teacher") {
      if (actor.profileStatus !== "ready" || !actor.profile) return forbidden();
      if (!post.batch_id) {
        if (post.kind !== "material") return forbidden();
        if (post.audience !== "all" && post.audience !== "teachers") return forbidden();
      } else {
        await assertBatchActiveForManager(db, post.batch_id, actor);
      }
    } else if (actor.role === "student" || actor.role === "parent") {
      const targetStudentId = studentFor(actor, actor.role === "parent" ? studentIdParam : undefined);
      const roleAudience = actor.role === "parent" ? "parents" : "students";
      if (post.audience !== "all" && post.audience !== roleAudience) return forbidden();
      if (!post.batch_id) {
        if (post.kind !== "material" || post.status !== "published") return forbidden();
        if (actor.profileStatus !== "ready") return forbidden();
      } else {
        await assertStudentEnrolledBatchActive(db, post.batch_id, targetStudentId);
      }
    } else {
      return forbidden();
    }
  }

  if (!post.storage_key || !post.file_name || !post.mime_type) {
    throw new AcademicError("file_missing", 404, "No file is attached to this resource.");
  }
  const buffer = await readPrivateObject(post.storage_key);
  if (!buffer) {
    throw new AcademicError("file_missing", 404, "The attached file is missing or was removed from storage.");
  }
  return { buffer, fileName: post.file_name, mimeType: post.mime_type };
}
