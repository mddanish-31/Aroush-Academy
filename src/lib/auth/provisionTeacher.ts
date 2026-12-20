import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { db as AppDb } from "../../db";
import {
  academic_posts,
  academic_remarks,
  assessment_marks,
  assessments,
  attendance_corrections,
  homework_submissions,
  timetable_events,
} from "../../db/schema/academic";
import { attendance } from "../../db/schema/attendance";
import { audit_logs } from "../../db/schema/audit";
import { batches, enrollments } from "../../db/schema/cohorts";
import {
  fee_adjustments,
  fee_obligations,
  fee_payments,
  fee_receipts,
  payment_submissions,
} from "../../db/schema/finance";
import { password_reset_tokens, sessions, users } from "../../db/schema/identity";
import { parents, students, teacher_subjects, teachers } from "../../db/schema/people";
import { academic_subjects } from "../../db/schema/taxonomy";
import { normalizeIdentifier } from "./identifier";
import { hashPassword } from "./password";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

function parseBio(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (trimmed.length > 500) return undefined;
  return trimmed || null;
}

export async function provisionTeacher(
  db: typeof AppDb,
  adminId: string,
  name: unknown,
  email: unknown,
  phone: unknown,
  options?: { bio?: unknown; subjectIds?: unknown },
) {
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.length > 100 ||
    typeof email !== "string" ||
    email.length > 255 ||
    !email.includes("@") ||
    (phone != null && typeof phone !== "string")
  ) {
    return null;
  }
  const normalizedEmail = normalizeIdentifier(email);
  const rawPhone = typeof phone === "string" ? phone.trim() : "";
  const normalizedPhone = rawPhone ? normalizeIdentifier(rawPhone) : null;
  if (
    !normalizedEmail ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    (rawPhone && !normalizedPhone?.startsWith("+91")) ||
    normalizedPhone === normalizedEmail
  ) {
    return null;
  }
  const bio = parseBio(options?.bio);
  if (options?.bio !== undefined && options.bio !== null && typeof options.bio === "string" && bio === undefined) {
    return null;
  }
  let subjectIds: string[] = [];
  if (options?.subjectIds !== undefined) {
    if (!Array.isArray(options.subjectIds) || !options.subjectIds.every(isUuid)) {
      return null;
    }
    subjectIds = Array.from(new Set(options.subjectIds));
  }

  const raw = randomBytes(32).toString("hex");
  const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select({ name: users.name, role: users.role })
      .from(users)
      .where(eq(users.id, adminId))
      .limit(1);
    if (!admin || admin.role !== "academy-admin") return null;

    if (subjectIds.length > 0) {
      const validSubs = await tx
        .select({ id: academic_subjects.id })
        .from(academic_subjects)
        .where(and(inArray(academic_subjects.id, subjectIds), eq(academic_subjects.is_active, true)));
      if (validSubs.length !== subjectIds.length) return null;
    }

    const existingTeacherByEmail = await tx
      .select({ id: teachers.id })
      .from(teachers)
      .where(sql`lower(${teachers.email}) = ${normalizedEmail}`)
      .limit(1);
    if (existingTeacherByEmail.length > 0) return null;

    const collision = await tx
      .select({
        id: users.id,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(
        or(
          eq(users.identifier, normalizedEmail),
          eq(users.email, normalizedEmail),
          eq(users.phone, normalizedEmail),
          normalizedPhone ? eq(users.identifier, normalizedPhone) : undefined,
          normalizedPhone ? eq(users.phone, normalizedPhone) : undefined,
        ),
      )
      .limit(2);

    if (collision.length > 1) return null;
    if (collision.length === 1) {
      const existingUser = collision[0];
      if (existingUser.role !== "teacher") return null;
      const [alreadyLinked] = await tx
        .select({ id: teachers.id })
        .from(teachers)
        .where(eq(teachers.user_id, existingUser.id))
        .limit(1);
      if (alreadyLinked) return null;

      const [linkedTeacher] = await tx
        .insert(teachers)
        .values({
          user_id: existingUser.id,
          name: name.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
          ...(bio !== undefined ? { bio } : {}),
        })
        .returning({ id: teachers.id });

      if (subjectIds.length > 0) {
        await tx
          .insert(teacher_subjects)
          .values(subjectIds.map((subjectId) => ({ teacher_id: linkedTeacher.id, subject_id: subjectId })));
      }

      let activationToken: string | undefined;
      if (existingUser.status === "inactive") {
        await tx
          .update(password_reset_tokens)
          .set({ used_at: new Date() })
          .where(
            and(
              eq(password_reset_tokens.user_id, existingUser.id),
              eq(password_reset_tokens.purpose, "activation"),
              isNull(password_reset_tokens.used_at),
            ),
          );
        await tx.insert(password_reset_tokens).values({
          user_id: existingUser.id,
          token_hash: createHash("sha256").update(raw).digest("hex"),
          purpose: "activation",
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        activationToken = raw;
      }

      await tx.insert(audit_logs).values({
        performed_by_id: adminId,
        performed_by_name: admin.name,
        actor_role: admin.role,
        action: "teacher_linked_existing_account",
        action_type: "CREATE",
        category: "auth",
        target: `teacher:${linkedTeacher.id}`,
        details: "Linked existing teacher account without creating a duplicate user",
        entity_type: "teacher",
        entity_id: linkedTeacher.id,
        source_portal: "admin",
      });
      return {
        userId: existingUser.id,
        teacherId: linkedTeacher.id,
        ...(activationToken ? { activationToken } : {}),
        alreadyExisted: true,
      };
    }

    const [account] = await tx
      .insert(users)
      .values({
        identifier: normalizedEmail,
        email: normalizedEmail,
        phone: normalizedPhone,
        password_hash: passwordHash,
        role: "teacher",
        name: name.trim(),
        status: "inactive",
      })
      .returning({ id: users.id });

    const [createdTeacher] = await tx
      .insert(teachers)
      .values({
        user_id: account.id,
        name: name.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        ...(bio !== undefined ? { bio } : {}),
      })
      .returning({ id: teachers.id });

    if (subjectIds.length > 0) {
      await tx
        .insert(teacher_subjects)
        .values(subjectIds.map((subjectId) => ({ teacher_id: createdTeacher.id, subject_id: subjectId })));
    }

    await tx.insert(password_reset_tokens).values({
      user_id: account.id,
      token_hash: createHash("sha256").update(raw).digest("hex"),
      purpose: "activation",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await tx.insert(audit_logs).values({
      performed_by_id: adminId,
      performed_by_name: admin.name,
      actor_role: admin.role,
      action: "teacher_provisioned",
      action_type: "CREATE",
      category: "auth",
      target: `user:${account.id}`,
      details: "Teacher account created inactive; 24-hour activation handoff issued",
      entity_type: "teacher",
      entity_id: createdTeacher.id,
      source_portal: "admin",
    });

    return {
      userId: account.id,
      teacherId: createdTeacher.id,
      activationToken: raw,
      alreadyExisted: false,
    };
  });
}

export type TeacherUpdateResult =
  | { ok: true; id: string; status: "active" | "inactive"; updatedAt: string }
  | { ok: false; reason: "invalid_request" | "not_found" | "conflict" | "duplicate_email" | "subject_in_use"; message?: string };

export async function updateTeacherServer(
  db: typeof AppDb,
  adminId: string,
  input: Record<string, unknown>,
): Promise<TeacherUpdateResult> {
  if (!isUuid(input.teacherId)) return { ok: false, reason: "invalid_request" };
  const teacherId = input.teacherId;

  const hasStatusOnly =
    input.status !== undefined &&
    input.name === undefined &&
    input.email === undefined &&
    input.phone === undefined &&
    input.bio === undefined &&
    input.subjectIds === undefined;

  if (input.status !== undefined && input.status !== "active" && input.status !== "inactive") {
    return { ok: false, reason: "invalid_request" };
  }

  let cleanName: string | undefined;
  let normalizedEmail: string | undefined;
  let normalizedPhone: string | null | undefined;
  let bio: string | null | undefined;
  let subjectIds: string[] | undefined;

  if (!hasStatusOnly) {
    if (typeof input.name !== "string" || input.name.trim().length < 2 || input.name.trim().length > 100) {
      return { ok: false, reason: "invalid_request", message: "Valid teacher name (2-100 chars) is required." };
    }
    cleanName = input.name.trim();
    if (typeof input.email !== "string" || input.email.length > 255 || !input.email.includes("@")) {
      return { ok: false, reason: "invalid_request", message: "Valid official email is required." };
    }
    normalizedEmail = normalizeIdentifier(input.email) ?? undefined;
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return { ok: false, reason: "invalid_request", message: "Valid official email is required." };
    }
    if (input.phone !== undefined) {
      if (input.phone === null || input.phone === "") {
        normalizedPhone = null;
      } else if (typeof input.phone === "string") {
        const parsed = normalizeIdentifier(input.phone.trim());
        if (!parsed || !parsed.startsWith("+91")) {
          return { ok: false, reason: "invalid_request", message: "Phone number must be a valid 10-digit Indian phone number." };
        }
        normalizedPhone = parsed;
      } else {
        return { ok: false, reason: "invalid_request" };
      }
    }
    if (input.bio !== undefined) {
      bio = parseBio(input.bio);
      if (typeof input.bio === "string" && bio === undefined) {
        return { ok: false, reason: "invalid_request", message: "Bio/specialization must be under 500 characters." };
      }
    }
    if (input.subjectIds !== undefined) {
      if (!Array.isArray(input.subjectIds) || !input.subjectIds.every(isUuid)) {
        return { ok: false, reason: "invalid_request" };
      }
      subjectIds = Array.from(new Set(input.subjectIds));
    }
  }

  const versionToken = typeof input.version === "string" && input.version.trim() ? input.version.trim() : undefined;

  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select({ name: users.name, role: users.role })
      .from(users)
      .where(eq(users.id, adminId))
      .limit(1);
    if (!admin || admin.role !== "academy-admin") return { ok: false, reason: "invalid_request" };

    const [current] = await tx
      .select({
        id: teachers.id,
        user_id: teachers.user_id,
        name: teachers.name,
        email: teachers.email,
        phone: teachers.phone,
        bio: teachers.bio,
        status: teachers.status,
        updated_at: sql<string>`${teachers.updated_at}::text`,
      })
      .from(teachers)
      .where(eq(teachers.id, teacherId))
      .for("update")
      .limit(1);

    if (!current) return { ok: false, reason: "not_found" };
    if (versionToken && versionToken !== current.updated_at && versionToken !== current.status) {
      return { ok: false, reason: "conflict" };
    }

    if (normalizedEmail && normalizedEmail !== current.email.trim().toLowerCase()) {
      const [dupTeacher] = await tx
        .select({ id: teachers.id })
        .from(teachers)
        .where(and(ne(teachers.id, teacherId), sql`lower(${teachers.email}) = ${normalizedEmail}`))
        .limit(1);
      if (dupTeacher) {
        return { ok: false, reason: "duplicate_email", message: "Another teacher profile already uses this email." };
      }
      const [dupUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            current.user_id ? ne(users.id, current.user_id) : sql`true`,
            or(eq(users.identifier, normalizedEmail), eq(users.email, normalizedEmail)),
          ),
        )
        .limit(1);
      if (dupUser) {
        return { ok: false, reason: "duplicate_email", message: "Another account already uses this email." };
      }
    }

    if (subjectIds !== undefined) {
      if (subjectIds.length > 0) {
        const activeSubs = await tx
          .select({ id: academic_subjects.id })
          .from(academic_subjects)
          .where(and(inArray(academic_subjects.id, subjectIds), eq(academic_subjects.is_active, true)));
        if (activeSubs.length !== subjectIds.length) {
          return { ok: false, reason: "invalid_request", message: "One or more selected subjects are invalid or inactive." };
        }
      }
      const existingQuals = await tx
        .select({ subject_id: teacher_subjects.subject_id })
        .from(teacher_subjects)
        .where(eq(teacher_subjects.teacher_id, teacherId));
      const existingSet = new Set(existingQuals.map((q) => q.subject_id));
      const nextSet = new Set(subjectIds);
      const removed = existingQuals.map((q) => q.subject_id).filter((id) => !nextSet.has(id));
      const added = subjectIds.filter((id) => !existingSet.has(id));

      if (removed.length > 0) {
        const dependentBatches = await tx
          .select({ id: batches.id, name: batches.name })
          .from(batches)
          .where(
            and(
              eq(batches.teacher_id, teacherId),
              inArray(batches.subject_id, removed),
              inArray(batches.status, ["active", "upcoming"]),
            ),
          )
          .limit(5);
        if (dependentBatches.length > 0) {
          return {
            ok: false,
            reason: "subject_in_use",
            message: `Reassign or archive active/upcoming batch (${dependentBatches.map((b) => b.name).join(", ")}) before removing that subject qualification.`,
          };
        }
        await tx
          .delete(teacher_subjects)
          .where(and(eq(teacher_subjects.teacher_id, teacherId), inArray(teacher_subjects.subject_id, removed)));
      }
      if (added.length > 0) {
        await tx
          .insert(teacher_subjects)
          .values(added.map((subjectId) => ({ teacher_id: teacherId, subject_id: subjectId })));
      }
    }

    const nextStatus = (input.status as "active" | "inactive" | undefined) ?? current.status;
    const [updated] = await tx
      .update(teachers)
      .set({
        name: cleanName ?? current.name,
        email: normalizedEmail ?? current.email,
        phone: normalizedPhone !== undefined ? normalizedPhone : current.phone,
        bio: bio !== undefined ? bio : current.bio,
        status: nextStatus,
        updated_at: sql`clock_timestamp()`,
      })
      .where(eq(teachers.id, teacherId))
      .returning({
        id: teachers.id,
        status: teachers.status,
        updatedAt: sql<string>`${teachers.updated_at}::text`,
      });

    if (current.user_id) {
      const userPatch: Record<string, unknown> = {
        updated_at: new Date(),
      };
      if (cleanName) userPatch.name = cleanName;
      if (normalizedEmail && normalizedEmail !== current.email.trim().toLowerCase()) {
        userPatch.email = normalizedEmail;
        userPatch.identifier = normalizedEmail;
      }
      if (normalizedPhone !== undefined) {
        userPatch.phone = normalizedPhone;
      }
      if (nextStatus === "inactive") {
        userPatch.status = "inactive";
        await tx.delete(sessions).where(eq(sessions.user_id, current.user_id));
      } else if (nextStatus === "active" && current.status === "inactive") {
        const [pendingToken] = await tx
          .select({ id: password_reset_tokens.id })
          .from(password_reset_tokens)
          .where(
            and(
              eq(password_reset_tokens.user_id, current.user_id),
              eq(password_reset_tokens.purpose, "activation"),
              isNull(password_reset_tokens.used_at),
            ),
          )
          .limit(1);
        if (!pendingToken) {
          userPatch.status = "active";
        }
      }
      await tx.update(users).set(userPatch).where(eq(users.id, current.user_id));
    }

    const actionName =
      nextStatus !== current.status
        ? nextStatus === "inactive"
          ? "setup_teacher_deactivated"
          : "setup_teacher_reactivated"
        : "teacher_profile_updated";

    await tx.insert(audit_logs).values({
      performed_by_id: adminId,
      performed_by_name: admin.name,
      actor_role: admin.role,
      action: actionName,
      action_type: "UPDATE",
      category: "academic",
      target: `teacher:${updated.id}`,
      details:
        nextStatus !== current.status
          ? `Teacher status set to ${nextStatus}; linked login ${nextStatus === "inactive" ? "disabled and sessions revoked" : "restored"}`
          : "Teacher profile and qualifications updated",
      entity_type: "teacher",
      entity_id: updated.id,
      source_portal: "admin",
    });

    return { ok: true, id: updated.id, status: updated.status, updatedAt: updated.updatedAt };
  });
}

export type TeacherDeleteResult =
  | { ok: true; deleted: true }
  | { ok: false; reason: "invalid_request" | "not_found" | "has_dependencies"; blockingReasons?: string[] };

export async function deleteTeacherSafelyServer(
  db: typeof AppDb,
  adminId: string,
  teacherId: unknown,
): Promise<TeacherDeleteResult> {
  if (!isUuid(teacherId)) return { ok: false, reason: "invalid_request" };

  return db.transaction(async (tx) => {
    const [admin] = await tx
      .select({ name: users.name, role: users.role })
      .from(users)
      .where(eq(users.id, adminId))
      .limit(1);
    if (!admin || admin.role !== "academy-admin") return { ok: false, reason: "invalid_request" };

    const [teacher] = await tx
      .select({ id: teachers.id, user_id: teachers.user_id, name: teachers.name })
      .from(teachers)
      .where(eq(teachers.id, teacherId))
      .for("update")
      .limit(1);
    if (!teacher) return { ok: false, reason: "not_found" };

    const teacherBatches = await tx
      .select({ id: batches.id, status: batches.status })
      .from(batches)
      .where(eq(batches.teacher_id, teacherId));
    const batchIds = teacherBatches.map((b) => b.id);

    const blockingReasons: string[] = [];
    if (teacherBatches.length > 0) {
      blockingReasons.push(`${teacherBatches.length} assigned batch${teacherBatches.length === 1 ? "" : "es"}`);
    }

    if (batchIds.length > 0) {
      const [enrCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(enrollments)
        .where(inArray(enrollments.batch_id, batchIds));
      if ((enrCount?.count ?? 0) > 0) {
        blockingReasons.push(`${enrCount.count} student enrollment record${enrCount.count === 1 ? "" : "s"}`);
      }
      const [attBatchCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(attendance)
        .where(inArray(attendance.batch_id, batchIds));
      if ((attBatchCount?.count ?? 0) > 0) {
        blockingReasons.push(`${attBatchCount.count} attendance record${attBatchCount.count === 1 ? "" : "s"}`);
      }
    }

    const [ttCount] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(timetable_events)
      .where(eq(timetable_events.teacher_id, teacherId));
    if ((ttCount?.count ?? 0) > 0) {
      blockingReasons.push(`${ttCount.count} timetable event${ttCount.count === 1 ? "" : "s"}`);
    }

    if (teacher.user_id) {
      const uid = teacher.user_id;
      const [
        attRec,
        attCorr,
        postsCount,
        hwReviews,
        assessCount,
        marksCount,
        remarksCount,
        feeObCount,
        feeAdjCount,
        paySubCount,
        feePayCount,
        feeRecCount,
        auditCount,
      ] = await Promise.all([
        tx.select({ count: sql<number>`count(*)::int` }).from(attendance).where(eq(attendance.recorded_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(attendance_corrections).where(eq(attendance_corrections.corrected_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(academic_posts).where(eq(academic_posts.author_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(homework_submissions).where(eq(homework_submissions.reviewed_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(assessments).where(eq(assessments.created_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(assessment_marks).where(eq(assessment_marks.entered_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(academic_remarks).where(eq(academic_remarks.author_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(fee_obligations).where(eq(fee_obligations.created_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(fee_adjustments).where(eq(fee_adjustments.authorized_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(payment_submissions).where(or(eq(payment_submissions.submitted_by_id, uid), eq(payment_submissions.reviewed_by_id, uid))),
        tx.select({ count: sql<number>`count(*)::int` }).from(fee_payments).where(eq(fee_payments.collected_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(fee_receipts).where(eq(fee_receipts.issued_by_id, uid)),
        tx.select({ count: sql<number>`count(*)::int` }).from(audit_logs).where(eq(audit_logs.performed_by_id, uid)),
      ]);

      const totalAtt = (attRec[0]?.count ?? 0) + (attCorr[0]?.count ?? 0);
      if (totalAtt > 0) blockingReasons.push(`${totalAtt} teacher-recorded attendance entries`);

      const totalAcademic =
        (postsCount[0]?.count ?? 0) +
        (hwReviews[0]?.count ?? 0) +
        (assessCount[0]?.count ?? 0) +
        (marksCount[0]?.count ?? 0) +
        (remarksCount[0]?.count ?? 0);
      if (totalAcademic > 0) blockingReasons.push(`${totalAcademic} assessment, post, homework, or remark records`);

      const totalFinance =
        (feeObCount[0]?.count ?? 0) +
        (feeAdjCount[0]?.count ?? 0) +
        (paySubCount[0]?.count ?? 0) +
        (feePayCount[0]?.count ?? 0) +
        (feeRecCount[0]?.count ?? 0);
      if (totalFinance > 0) blockingReasons.push(`${totalFinance} fee, receipt, or payment records`);

      if ((auditCount[0]?.count ?? 0) > 0) {
        blockingReasons.push(`${auditCount[0].count} audit log entries authored by this teacher`);
      }
    }

    if (blockingReasons.length > 0) {
      return { ok: false, reason: "has_dependencies", blockingReasons };
    }

    await tx.delete(teacher_subjects).where(eq(teacher_subjects.teacher_id, teacherId));
    await tx.delete(teachers).where(eq(teachers.id, teacherId));

    if (teacher.user_id) {
      const [stuLinks, parLinks] = await Promise.all([
        tx.select({ id: students.id }).from(students).where(eq(students.user_id, teacher.user_id)).limit(1),
        tx.select({ id: parents.id }).from(parents).where(eq(parents.user_id, teacher.user_id)).limit(1),
      ]);
      const hasOtherProfile = stuLinks.length > 0 || parLinks.length > 0;
      if (!hasOtherProfile) {
        await tx.delete(sessions).where(eq(sessions.user_id, teacher.user_id));
        await tx.delete(password_reset_tokens).where(eq(password_reset_tokens.user_id, teacher.user_id));
        await tx.delete(users).where(and(eq(users.id, teacher.user_id), eq(users.role, "teacher")));
      }
    }

    await tx.insert(audit_logs).values({
      performed_by_id: adminId,
      performed_by_name: admin.name,
      actor_role: admin.role,
      action: "teacher_removed",
      action_type: "DELETE",
      category: "academic",
      target: `teacher:${teacherId}`,
      details: `Removed unused teacher profile (${teacher.name}) after dependency check`,
      entity_type: "teacher",
      entity_id: teacherId,
      source_portal: "admin",
    });

    return { ok: true, deleted: true };
  });
}
