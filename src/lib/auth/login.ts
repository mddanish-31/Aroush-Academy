import "server-only";
import { and, eq, gte, isNull, notLike, or, sql } from "drizzle-orm";
import type { db as defaultAppDb } from "../../db";
import { login_attempts, users } from "../../db/schema/identity";
import { normalizeIdentifier } from "./identifier";
import { verifyPassword } from "./password";

type DbClient = typeof defaultAppDb;

async function resolveDb(db?: DbClient): Promise<DbClient> {
  if (db) {
    return db;
  }
  const { db: appDb } = await import("../../db");
  return appDb;
}

const DUMMY_HASH = "scrypt$131072$8$1$EPiQ9HV/BAIs6IIhNyAK/w==$Kf4DNqI35/2/DuyjYPHcp5yLYVICyZNIO836csRmDac6WRHAD1XCmW4cAVamOy9RNYqffxrNC3bfxo1lHQygRQ==";

export interface LoginResult {
  ok: boolean;
  reason?: "invalid" | "locked";
  userId?: string;
}

export async function loginWithPassword(
  identifier: string,
  password: string,
  ip?: string | null,
  db?: DbClient
): Promise<LoginResult> {
  const targetDb = await resolveDb(db);
  const normalized = normalizeIdentifier(identifier || "");
  const lookupIdentifier = normalized || identifier || "unknown";

  const safeIdentifier = lookupIdentifier.slice(0, 255);
  const safeIp = ip && ip.trim() !== "" && ip.trim() !== "unknown" ? ip.trim().slice(0, 45) : null;
  const lockKeys = [
    `login:id:${safeIdentifier}`,
    safeIp ? `login:ip:${safeIp}` : "login:ip:unknown",
  ].sort();

  const reservation = await targetDb.transaction(async (tx) => {
    for (const key of lockKeys) {
      await tx.execute(sql`select pg_advisory_xact_lock(9423, hashtext(${key}))`);
    }

    const fifteenMinutesAgo = sql`now() - interval '15 minutes'`;

    const identifierCountResult = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(login_attempts)
      .where(
        and(
          eq(login_attempts.identifier, safeIdentifier),
          eq(login_attempts.success, false),
          gte(login_attempts.created_at, fifteenMinutesAgo)
        )
      );
    const identifierFailures = identifierCountResult[0]?.count ?? 0;

    let ipFailures = 0;
    const ipLimit = safeIp ? 20 : 40;
    const ipCountResult = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(login_attempts)
      .where(
        and(
          safeIp ? eq(login_attempts.ip_address, safeIp) : isNull(login_attempts.ip_address),
          eq(login_attempts.success, false),
          notLike(login_attempts.identifier, "redeem:%"),
          notLike(login_attempts.identifier, "handoff:%"),
          notLike(login_attempts.identifier, "change:%"),
          notLike(login_attempts.identifier, "register:%"),
          notLike(login_attempts.identifier, "payee:%"),
          notLike(login_attempts.identifier, "enquiry:%"),
          gte(login_attempts.created_at, fifteenMinutesAgo)
        )
      );
    ipFailures = ipCountResult[0]?.count ?? 0;

    if (identifierFailures >= 5 || ipFailures >= ipLimit) {
      return { locked: true as const, attemptId: null };
    }

    const [inserted] = await tx
      .insert(login_attempts)
      .values({
        identifier: safeIdentifier,
        ip_address: safeIp,
        success: false,
      })
      .returning({ id: login_attempts.id });

    return { locked: false as const, attemptId: inserted?.id ?? null };
  });

  if (reservation.locked) {
    return { ok: false, reason: "locked" };
  }

  let user = null;
  if (normalized) {
    const rows = await targetDb
      .select()
      .from(users)
      .where(or(
        eq(users.identifier, normalized),
        and(eq(users.email, normalized), sql`${users.email_verified_at} IS NOT NULL`),
        and(eq(users.phone, normalized), sql`${users.phone_verified_at} IS NOT NULL`),
      ))
      .limit(2);
    if (rows.length === 1) {
      user = rows[0];
    }
  }

  const storedHash = user?.password_hash ?? DUMMY_HASH;
  const isMatch = await verifyPassword(password || "", storedHash);

  if (!user || !isMatch || user.status !== "active") {
    return { ok: false, reason: "invalid" };
  }

  await targetDb.transaction(async (tx) => {
    for (const key of lockKeys) {
      await tx.execute(sql`select pg_advisory_xact_lock(9423, hashtext(${key}))`);
    }

    if (reservation.attemptId) {
      await tx
        .update(login_attempts)
        .set({ success: true })
        .where(eq(login_attempts.id, reservation.attemptId));
    } else {
      await tx.insert(login_attempts).values({
        identifier: safeIdentifier,
        ip_address: safeIp,
        success: true,
      });
    }

    const staleCondition = safeIp
      ? or(
          eq(login_attempts.ip_address, safeIp),
          sql`${login_attempts.created_at} < now() - interval '15 minutes'`
        )
      : or(
          sql`${login_attempts.ip_address} IS NULL`,
          sql`${login_attempts.created_at} < now() - interval '15 minutes'`
        );

    await tx
      .delete(login_attempts)
      .where(
        and(
          eq(login_attempts.identifier, safeIdentifier),
          eq(login_attempts.success, false),
          staleCondition
        )
      );

    await tx
      .update(users)
      .set({ last_login_at: new Date() })
      .where(eq(users.id, user.id));
  });

  return { ok: true, userId: user.id };
}
