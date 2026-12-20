import "server-only";
import { and, eq, gte, or, sql } from "drizzle-orm";
import type { db as defaultAppDb } from "../../db";
import { registrations } from "../../db/schema/admissions";
import { academic_boards, academic_classes } from "../../db/schema/taxonomy";
import { login_attempts, users } from "../../db/schema/identity";
import { normalizeIdentifier } from "../auth/identifier";
import { hashPassword } from "../auth/password";

type DbClient = typeof defaultAppDb;

async function resolveDb(db?: DbClient): Promise<DbClient> {
  if (db) {
    return db;
  }
  const { db: appDb } = await import("../../db");
  return appDb;
}

export interface RegisterStudentInput {
  name: string;
  identifier: string;
  password: string;
  class_id: string;
  board_id: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email?: string | null;
}

export interface RegisterResult {
  ok: boolean;
  registrationId?: string;
  error?: string;
}

export async function registerStudent(
  input: RegisterStudentInput,
  ip?: string | null,
  db?: DbClient
): Promise<RegisterResult> {
  const targetDb = await resolveDb(db);

  if (
    !input ||
    typeof input !== "object" ||
    typeof input.name !== "string" ||
    typeof input.guardian_name !== "string" ||
    typeof input.password !== "string" ||
    typeof input.guardian_phone !== "string" ||
    typeof input.class_id !== "string" ||
    typeof input.board_id !== "string"
  ) {
    return { ok: false, error: "Invalid registration payload" };
  }

  const trimmedStudentName = input.name.trim();
  const trimmedGuardianName = input.guardian_name.trim();

  if (trimmedStudentName.length < 2 || trimmedStudentName.length > 100) {
    return { ok: false, error: "Invalid registration details" };
  }

  if (trimmedGuardianName.length < 2 || trimmedGuardianName.length > 100) {
    return { ok: false, error: "Invalid registration details" };
  }

  if (input.password.length < 12 || input.password.length > 200) {
    return { ok: false, error: "Invalid registration details" };
  }

  const studentIdentifier = normalizeIdentifier(input.identifier || "");
  const guardianIdentifier = normalizeIdentifier(input.guardian_phone);

  if (!studentIdentifier || (studentIdentifier.includes("@") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentIdentifier)) ||
      !guardianIdentifier?.startsWith("+91") || input.guardian_phone.length > 20) {
    return { ok: false, error: "Invalid registration details" };
  }

  if (studentIdentifier === guardianIdentifier) {
    return { ok: false, error: "Invalid registration details" };
  }

  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(input.class_id) || !uuidPattern.test(input.board_id)) {
    return { ok: false, error: "Invalid registration details" };
  }

  const clientIp = ip && ip.trim() !== "" && ip.trim() !== "unknown" ? ip.trim().slice(0, 45) : "unknown";
  const hasKnownIp = clientIp !== "unknown";
  const ipRateKey = `register:${clientIp}`;
  const studentRateKey = `register:id:${studentIdentifier}`.slice(0, 255);
  const guardianRateKey = `register:guardian:${guardianIdentifier}`.slice(0, 255);
  const oneHourAgo = sql`now() - interval '1 hour'`;

  const guardianEmail = input.guardian_email ? normalizeIdentifier(input.guardian_email) : null;
  if (input.guardian_email != null && (typeof input.guardian_email !== "string" || !guardianEmail?.includes("@") ||
    guardianEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail))) {
    return { ok: false, error: "Invalid registration details" };
  }

  const hasRateLimitRoom = async (client: Pick<DbClient, "select">) => {
    if (hasKnownIp) {
      const [row] = await client
        .select({ count: sql<number>`count(*)::int` })
        .from(login_attempts)
        .where(and(eq(login_attempts.identifier, ipRateKey), gte(login_attempts.created_at, oneHourAgo)));
      return (row?.count ?? 0) < 5;
    }
    const [studentRow] = await client
      .select({ count: sql<number>`count(*)::int` })
      .from(login_attempts)
      .where(and(eq(login_attempts.identifier, studentRateKey), gte(login_attempts.created_at, oneHourAgo)));
    if ((studentRow?.count ?? 0) >= 5) return false;
    const [guardianRow] = await client
      .select({ count: sql<number>`count(*)::int` })
      .from(login_attempts)
      .where(and(eq(login_attempts.identifier, guardianRateKey), gte(login_attempts.created_at, oneHourAgo)));
    return (guardianRow?.count ?? 0) < 5;
  };

  if (!await hasRateLimitRoom(targetDb)) {
    return { ok: false, error: "Too many registration attempts. Please try again later." };
  }

  const classRows = await targetDb
    .select({ id: academic_classes.id, name: academic_classes.name })
    .from(academic_classes)
    .where(and(eq(academic_classes.id, input.class_id), eq(academic_classes.is_active, true)))
    .limit(1);

  if (classRows.length === 0) {
    return { ok: false, error: "Invalid registration details" };
  }

  const boardRows = await targetDb
    .select({ id: academic_boards.id })
    .from(academic_boards)
    .where(and(eq(academic_boards.id, input.board_id), eq(academic_boards.is_active, true)))
    .limit(1);

  if (boardRows.length === 0) {
    return { ok: false, error: "Invalid registration details" };
  }

  const hasIdentityConflict = async (client: Pick<DbClient, "select">) => {
    const existingUsers = await client
      .select({ identifier: users.identifier, email: users.email, phone: users.phone, role: users.role })
      .from(users)
      .where(or(
        eq(users.identifier, studentIdentifier),
        eq(users.email, studentIdentifier),
        eq(users.phone, studentIdentifier),
        eq(users.identifier, guardianIdentifier),
        eq(users.phone, guardianIdentifier)
      ));

    for (const existingUser of existingUsers) {
      if ([existingUser.identifier, existingUser.email, existingUser.phone].includes(studentIdentifier)) {
        return true;
      }
      if (existingUser.role !== "parent" && [existingUser.identifier, existingUser.phone].includes(guardianIdentifier)) {
        return true;
      }
    }

    const pendingRegistrations = await client
      .select({ id: registrations.id })
      .from(registrations)
      .where(
        and(
          eq(registrations.status, "pending"),
          or(
            eq(registrations.identifier, studentIdentifier),
            eq(registrations.identifier, guardianIdentifier),
            eq(registrations.guardian_identifier, studentIdentifier),
            eq(registrations.guardian_phone, studentIdentifier)
          )
        )
      )
      .limit(1);

    return pendingRegistrations.length > 0;
  };

  if (await hasIdentityConflict(targetDb)) {
    return { ok: false, error: "Registration request could not be processed" };
  }

  const lockKeys = [
    `reg:id:${studentIdentifier}`,
    `reg:id:${guardianIdentifier}`,
    ...(hasKnownIp ? [`reg:ip:${clientIp}`] : []),
  ].sort();

  const reservation = await targetDb.transaction(async (tx) => {
    for (const key of lockKeys) {
      await tx.execute(sql`select pg_advisory_xact_lock(9424, hashtext(${key}))`);
    }

    if (!await hasRateLimitRoom(tx)) {
      return { ok: false as const, error: "Too many registration attempts. Please try again later." };
    }

    if (await hasIdentityConflict(tx)) {
      return { ok: false as const, error: "Registration request could not be processed" };
    }

    if (hasKnownIp) {
      await tx.insert(login_attempts).values({
        identifier: ipRateKey,
        ip_address: clientIp,
        success: true,
      });
    } else {
      await tx.insert(login_attempts).values({
        identifier: studentRateKey,
        ip_address: null,
        success: true,
      });
      if (guardianRateKey !== studentRateKey) {
        await tx.insert(login_attempts).values({
          identifier: guardianRateKey,
          ip_address: null,
          success: true,
        });
      }
    }

    return { ok: true as const };
  });

  if (!reservation.ok) {
    return reservation;
  }

  const studentPasswordHash = await hashPassword(input.password);

  return targetDb.transaction(async (tx) => {
    for (const key of lockKeys) {
      await tx.execute(sql`select pg_advisory_xact_lock(9424, hashtext(${key}))`);
    }

    if (await hasIdentityConflict(tx)) {
      return { ok: false, error: "Registration request could not be processed" };
    }

    const [row] = await tx.insert(registrations).values({
      name: trimmedStudentName,
      identifier: studentIdentifier,
      password_hash: studentPasswordHash,
      role: "student",
      class_id: input.class_id,
      board_id: input.board_id,
      guardian_name: trimmedGuardianName,
      guardian_identifier: guardianIdentifier,
      guardian_email: guardianEmail,
      guardian_phone: guardianIdentifier,
      class_grade: classRows[0].name,
      ward_name: trimmedStudentName,
      status: "pending",
    }).returning({ id: registrations.id });

    return { ok: true, registrationId: row.id };
  });
}
