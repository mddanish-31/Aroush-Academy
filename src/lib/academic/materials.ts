import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { academic_posts, homework_submissions } from "@/db/schema/academic";
import { audit_logs } from "@/db/schema/audit";
import { batches, enrollments } from "@/db/schema/cohorts";
import type { ServerIdentity } from "@/lib/auth/profileTypes";
import { AcademicError, calendarDate, forbidden, invalid, notFound, studentFor, textValue, uuid } from "./access";
import { verifyDownloadToken } from "./downloadToken";
import { readPrivateObject, removePrivateObject, savePrivateUpload, validateUploadFile } from "./fileStorage";

export async function createAcademicMaterial(
  fields: Record<string, unknown>,
  file: File | null,
  actor: ServerIdentity
) {
  if (actor.role !== "academy-admin" && actor.role !== "teacher") return forbidden();
  if (actor.role === "teacher" && actor.profileStatus !== "ready") return forbidden();
  const kind = fields.kind === "homework" ? "homework" : "material";
  if (!uuid(fields.batchId) || !textValue(fields.title, 160)) {
    return invalid("Title and active batch are required.");
  }
  const status = fields.status === "draft" ? "draft" : fields.status === "published" || fields.status === undefined ? "published" : null;
  if (!status) return invalid("Invalid publication status.");
  const rawBody = typeof fields.body === "string" ? fields.body.trim() : "";
  if (rawBody.length > 10000 || (!file && rawBody.length === 0)) {
    return invalid(file ? "Description must be 10000 characters or fewer." : "Provide either a file attachment or study text.");
  }
  const resourceType = typeof fields.resourceType === "string" && fields.resourceType.trim().length > 0
    ? fields.resourceType.trim()
    : kind === "homework" ? "Assignment" : "PDF Notes";
  if (resourceType.length > 60) return invalid("Resource type must be 60 characters or fewer.");
  if (fields.dueOn !== undefined && fields.dueOn !== "" && (!calendarDate(fields.dueOn) || kind !== "homework")) {
    return invalid("Invalid homework due date.");
  }
  const dueOn = kind === "homework" && typeof fields.dueOn === "string" && fields.dueOn !== "" ? fields.dueOn : null;

  const validatedFile = file ? await validateUploadFile(file) : null;
  if (file && !validatedFile) {
    return invalid("Unsupported or oversized file. Allowed: PDF, DOCX, PPTX, JPG, JPEG, PNG up to 15 MB.");
  }

  const [batch] = await db
    .select({ id: batches.id, teacherId: batches.teacher_id })
    .from(batches)
    .where(and(eq(batches.id, fields.batchId), eq(batches.status, "active")))
    .limit(1);
  if (!batch || (actor.role === "teacher" && batch.teacherId !== actor.profile?.id)) {
    return forbidden();
  }

  let storageKey: string | null = null;
  if (validatedFile) {
    storageKey = await savePrivateUpload("materials", validatedFile);
  }

  try {
    return await db.transaction(async (tx) => {
      const [post] = await tx
        .insert(academic_posts)
        .values({
          batch_id: batch.id,
          kind,
          title: (fields.title as string).trim(),
          body: rawBody,
          audience: "all",
          status,
          resource_type: resourceType,
          file_name: validatedFile?.fileName ?? null,
          mime_type: validatedFile?.mimeType ?? null,
          file_size_bytes: validatedFile?.sizeBytes ?? null,
          storage_key: storageKey,
          due_on: dueOn,
          author_id: actor.id,
        })
        .returning({ id: academic_posts.id, status: academic_posts.status, fileName: academic_posts.file_name });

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
      return post;
    });
  } catch (error) {
    await removePrivateObject(storageKey);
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

  if (actor.role === "teacher") {
    if (existing.author_id !== actor.id || !existing.batch_id) return forbidden();
    const [ownedBatch] = await db
      .select({ id: batches.id })
      .from(batches)
      .where(and(eq(batches.id, existing.batch_id), eq(batches.teacher_id, actor.profile!.id), eq(batches.status, "active")))
      .limit(1);
    if (!ownedBatch) return forbidden();
  }

  const nextBatchId = fields.batchId !== undefined ? fields.batchId : existing.batch_id;
  if (!uuid(nextBatchId)) return invalid();
  const [targetBatch] = await db
    .select({ id: batches.id, teacherId: batches.teacher_id })
    .from(batches)
    .where(and(eq(batches.id, nextBatchId), eq(batches.status, "active")))
    .limit(1);
  if (!targetBatch || (actor.role === "teacher" && targetBatch.teacherId !== actor.profile?.id)) {
    return forbidden();
  }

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
  const validatedFile = file ? await validateUploadFile(file) : null;
  if (file && !validatedFile) {
    return invalid("Unsupported or oversized file. Allowed: PDF, DOCX, PPTX, JPG, JPEG, PNG up to 15 MB.");
  }

  const willHaveFile = Boolean(validatedFile) || (!removeFile && Boolean(existing.storage_key));
  if (!willHaveFile && nextBody.length === 0) {
    return invalid("Keep a file attachment or enter study text before saving.");
  }

  let newStorageKey: string | null = null;
  if (validatedFile) {
    newStorageKey = await savePrivateUpload("materials", validatedFile);
  }

  const nextFileName = validatedFile ? validatedFile.fileName : removeFile ? null : existing.file_name;
  const nextMimeType = validatedFile ? validatedFile.mimeType : removeFile ? null : existing.mime_type;
  const nextFileSize = validatedFile ? validatedFile.sizeBytes : removeFile ? null : existing.file_size_bytes;
  const nextStorageKey = validatedFile ? newStorageKey : removeFile ? null : existing.storage_key;

  try {
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(academic_posts)
        .set({
          batch_id: nextBatchId,
          title: (nextTitle as string).trim(),
          body: nextBody,
          status: nextStatus as "draft" | "published",
          resource_type: (nextType as string).trim(),
          due_on: nextDueOn,
          file_name: nextFileName,
          mime_type: nextMimeType,
          file_size_bytes: nextFileSize,
          storage_key: nextStorageKey,
          published_at: existing.status !== "published" && nextStatus === "published" ? sql`clock_timestamp()` : existing.published_at,
          updated_at: sql`clock_timestamp()`,
        })
        .where(and(eq(academic_posts.id, postId), isNull(academic_posts.deleted_at)))
        .returning({ id: academic_posts.id, status: academic_posts.status });
      if (!row) return notFound();

      const action = existing.status !== nextStatus
        ? nextStatus === "published" ? `academic_${existing.kind}_published` : `academic_${existing.kind}_unpublished`
        : `academic_${existing.kind}_updated`;

      await tx.insert(audit_logs).values({
        performed_by_id: actor.id,
        performed_by_name: actor.name,
        actor_role: actor.role,
        action,
        action_type: "UPDATE",
        category: "academic",
        target: `post:${postId}`,
        details: `Updated ${existing.kind} (${nextStatus})`,
        entity_type: "academic_post",
        entity_id: postId,
        source_portal: actor.role === "teacher" ? "teacher" : "admin",
      });
      return row;
    });

    if ((newStorageKey || removeFile) && existing.storage_key) {
      await removePrivateObject(existing.storage_key);
    }
    return updated;
  } catch (error) {
    await removePrivateObject(newStorageKey);
    throw error;
  }
}

export async function deleteAcademicMaterial(postId: unknown, actor: ServerIdentity) {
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

  if (actor.role === "teacher") {
    if (existing.author_id !== actor.id || !existing.batch_id) return forbidden();
    const [ownedBatch] = await db
      .select({ id: batches.id })
      .from(batches)
      .where(and(eq(batches.id, existing.batch_id), eq(batches.teacher_id, actor.profile!.id), eq(batches.status, "active")))
      .limit(1);
    if (!ownedBatch) return forbidden();
  }

  await db.transaction(async (tx) => {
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

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: `academic_${existing.kind}_deleted`,
      action_type: "DELETE",
      category: "academic",
      target: `post:${postId}`,
      details: `Removed ${existing.kind} ${existing.title}`,
      entity_type: "academic_post",
      entity_id: postId,
      source_portal: actor.role === "teacher" ? "teacher" : "admin",
    });
  });

  if (existing.storage_key) {
    await removePrivateObject(existing.storage_key);
  }
  return { id: postId, deleted: true };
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
  const answerText = typeof fields.answerText === "string" ? fields.answerText.trim() : "";
  if (answerText.length > 5000 || (!file && answerText.length === 0)) {
    return invalid(file ? "Answer text must be 5000 characters or fewer." : "Enter an answer or attach a submission file.");
  }

  const [post] = await db
    .select()
    .from(academic_posts)
    .where(and(eq(academic_posts.id, fields.postId), isNull(academic_posts.deleted_at)))
    .limit(1);
  if (!post || post.kind !== "homework" || post.status !== "published" || !post.batch_id) {
    return forbidden();
  }

  const [enrollment] = await db
    .select({ id: enrollments.id })
    .from(enrollments)
    .innerJoin(batches, eq(batches.id, enrollments.batch_id))
    .where(and(eq(enrollments.batch_id, post.batch_id), eq(enrollments.student_id, actor.profile.id), eq(enrollments.status, "active"), eq(batches.status, "active")))
    .limit(1);
  if (!enrollment) return forbidden();

  const validatedFile = file ? await validateUploadFile(file) : null;
  if (file && !validatedFile) {
    return invalid("Unsupported or oversized file. Allowed: PDF, DOCX, PPTX, JPG, JPEG, PNG up to 15 MB.");
  }

  const [previous] = await db
    .select({ id: homework_submissions.id, storageKey: homework_submissions.storage_key })
    .from(homework_submissions)
    .where(and(eq(homework_submissions.post_id, post.id), eq(homework_submissions.student_id, actor.profile.id)))
    .limit(1);

  let newStorageKey: string | null = null;
  if (validatedFile) {
    newStorageKey = await savePrivateUpload("submissions", validatedFile);
  }

  try {
    const saved = await db.transaction(async (tx) => {
      const nextFileName = validatedFile ? validatedFile.fileName : previous ? undefined : null;
      const [row] = previous
        ? await tx
            .update(homework_submissions)
            .set({
              answer_text: answerText,
              status: "submitted",
              updated_at: sql`clock_timestamp()`,
              submitted_at: sql`clock_timestamp()`,
              ...(validatedFile ? {
                file_name: validatedFile.fileName,
                mime_type: validatedFile.mimeType,
                file_size_bytes: validatedFile.sizeBytes,
                storage_key: newStorageKey,
              } : {}),
            })
            .where(eq(homework_submissions.id, previous.id))
            .returning({ id: homework_submissions.id, status: homework_submissions.status, fileName: homework_submissions.file_name })
        : await tx
            .insert(homework_submissions)
            .values({
              post_id: post.id,
              student_id: actor.profile!.id,
              answer_text: answerText,
              file_name: nextFileName ?? null,
              mime_type: validatedFile?.mimeType ?? null,
              file_size_bytes: validatedFile?.sizeBytes ?? null,
              storage_key: newStorageKey,
              status: "submitted",
            })
            .returning({ id: homework_submissions.id, status: homework_submissions.status, fileName: homework_submissions.file_name });

      await tx.insert(audit_logs).values({
        performed_by_id: actor.id,
        performed_by_name: actor.name,
        actor_role: "student",
        action: "homework_submitted",
        action_type: previous ? "UPDATE" : "CREATE",
        category: "academic",
        target: `homework:${post.id}`,
        details: validatedFile ? `Submitted homework with ${validatedFile.fileName}` : "Submitted homework response",
        entity_type: "homework_submission",
        entity_id: row.id,
        source_portal: "student",
      });
      return row;
    });

    if (newStorageKey && previous?.storageKey) {
      await removePrivateObject(previous.storageKey);
    }
    return saved;
  } catch (error) {
    await removePrivateObject(newStorageKey);
    throw error;
  }
}

export async function reviewHomeworkSubmission(input: Record<string, unknown>, actor: ServerIdentity) {
  if (actor.role !== "teacher" && actor.role !== "academy-admin") return forbidden();
  if (actor.role === "teacher" && actor.profileStatus !== "ready") return forbidden();
  if (!uuid(input.submissionId)) return invalid();
  const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
  if (feedback.length === 0 || feedback.length > 2000) {
    return invalid("Review feedback must be between 1 and 2000 characters.");
  }

  return db.transaction(async (tx) => {
    const [sub] = await tx
      .select({ id: homework_submissions.id, postId: homework_submissions.post_id, studentId: homework_submissions.student_id })
      .from(homework_submissions)
      .where(eq(homework_submissions.id, input.submissionId as string))
      .for("update")
      .limit(1);
    if (!sub) return notFound();

    const [post] = await tx
      .select({ id: academic_posts.id, batchId: academic_posts.batch_id })
      .from(academic_posts)
      .where(and(eq(academic_posts.id, sub.postId), isNull(academic_posts.deleted_at)))
      .limit(1);
    if (!post || !post.batchId) return notFound();

    if (actor.role === "teacher") {
      const [batch] = await tx
        .select({ id: batches.id })
        .from(batches)
        .where(and(eq(batches.id, post.batchId), eq(batches.teacher_id, actor.profile!.id), eq(batches.status, "active")))
        .limit(1);
      if (!batch) return forbidden();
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
      .where(eq(homework_submissions.id, sub.id))
      .returning({ id: homework_submissions.id, status: homework_submissions.status, feedback: homework_submissions.feedback });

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
      .select({ batchId: academic_posts.batch_id })
      .from(academic_posts)
      .where(and(eq(academic_posts.id, sub.post_id), isNull(academic_posts.deleted_at)))
      .limit(1);
    if (!post || !post.batchId) return notFound();

    if (actor.role === "student") {
      if (actor.profileStatus !== "ready" || sub.student_id !== actor.profile?.id) return forbidden();
    } else if (actor.role === "parent") {
      const verifiedStudentId = studentFor(actor, studentIdParam ?? sub.student_id);
      if (verifiedStudentId !== sub.student_id) return forbidden();
    } else if (actor.role === "teacher") {
      if (actor.profileStatus !== "ready" || !actor.profile) return forbidden();
      const [batch] = await db
        .select({ id: batches.id })
        .from(batches)
        .where(and(eq(batches.id, post.batchId), eq(batches.teacher_id, actor.profile.id), eq(batches.status, "active")))
        .limit(1);
      if (!batch) return forbidden();
    } else if (actor.role !== "academy-admin") {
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
    if (actor.role === "teacher") {
      if (actor.profileStatus !== "ready" || !actor.profile) return forbidden();
      if (post.author_id !== actor.id) {
        if (!post.batch_id) return forbidden();
        const [batch] = await db
          .select({ id: batches.id })
          .from(batches)
          .where(and(eq(batches.id, post.batch_id), eq(batches.teacher_id, actor.profile.id), eq(batches.status, "active")))
          .limit(1);
        if (!batch) return forbidden();
      }
    }
  } else {
    if (actor.role === "teacher") {
      if (actor.profileStatus !== "ready" || !actor.profile) return forbidden();
      if (post.author_id !== actor.id && post.batch_id) {
        const [batch] = await db
          .select({ id: batches.id })
          .from(batches)
          .where(and(eq(batches.id, post.batch_id), eq(batches.teacher_id, actor.profile.id), eq(batches.status, "active")))
          .limit(1);
        if (!batch) return forbidden();
      } else if (post.author_id !== actor.id && !post.batch_id) {
        return forbidden();
      }
    } else if (actor.role === "student" || actor.role === "parent") {
      const targetStudentId = studentFor(actor, actor.role === "parent" ? studentIdParam : undefined);
      if (!post.batch_id) return forbidden();
      const [enrollment] = await db
        .select({ id: enrollments.id })
        .from(enrollments)
        .innerJoin(batches, eq(batches.id, enrollments.batch_id))
        .where(and(eq(enrollments.batch_id, post.batch_id), eq(enrollments.student_id, targetStudentId), eq(enrollments.status, "active"), eq(batches.status, "active")))
        .limit(1);
      if (!enrollment) return forbidden();
    } else if (actor.role !== "academy-admin") {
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
