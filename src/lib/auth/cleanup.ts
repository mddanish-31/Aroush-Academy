import "server-only";
import { inArray, lte, or, and, isNotNull, lt, sql } from "drizzle-orm";
import type { db as defaultAppDb } from "../../db";
import { login_attempts, password_reset_tokens, sessions } from "../../db/schema/identity";

type DbClient = typeof defaultAppDb;

const PRUNE_INTERVAL_MS = 15 * 60 * 1000;
let lastPruneTimestamp = 0;

async function resolveDb(db?: DbClient): Promise<DbClient> {
  if (db) return db;
  const { db: appDb } = await import("../../db");
  return appDb;
}

export async function cleanupExpiredAuthRecords(
  db?: DbClient,
  options?: { batchSize?: number }
): Promise<{ sessionsDeleted: number; loginAttemptsDeleted: number; resetTokensDeleted: number }> {
  const targetDb = await resolveDb(db);
  const limit = Math.max(50, Math.min(5000, options?.batchSize ?? 1000));
  const now = new Date();
  const attemptCutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const expiredTokenCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const usedTokenCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const expiredSessions = await targetDb
    .select({ id: sessions.id })
    .from(sessions)
    .where(lte(sessions.expires_at, now))
    .limit(limit);
  let sessionsDeleted = 0;
  if (expiredSessions.length > 0) {
    const deleted = await targetDb
      .delete(sessions)
      .where(inArray(sessions.id, expiredSessions.map((r) => r.id)))
      .returning({ id: sessions.id });
    sessionsDeleted = deleted.length;
  }

  const staleAttempts = await targetDb
    .select({ id: login_attempts.id })
    .from(login_attempts)
    .where(lt(login_attempts.created_at, attemptCutoff))
    .limit(limit);
  let loginAttemptsDeleted = 0;
  if (staleAttempts.length > 0) {
    const deleted = await targetDb
      .delete(login_attempts)
      .where(inArray(login_attempts.id, staleAttempts.map((r) => r.id)))
      .returning({ id: login_attempts.id });
    loginAttemptsDeleted = deleted.length;
  }

  const staleTokens = await targetDb
    .select({ id: password_reset_tokens.id })
    .from(password_reset_tokens)
    .where(
      or(
        lte(password_reset_tokens.expires_at, expiredTokenCutoff),
        and(
          isNotNull(password_reset_tokens.used_at),
          lt(password_reset_tokens.used_at, usedTokenCutoff)
        )
      )
    )
    .limit(limit);
  let resetTokensDeleted = 0;
  if (staleTokens.length > 0) {
    const deleted = await targetDb
      .delete(password_reset_tokens)
      .where(inArray(password_reset_tokens.id, staleTokens.map((r) => r.id)))
      .returning({ id: password_reset_tokens.id });
    resetTokensDeleted = deleted.length;
  }

  return { sessionsDeleted, loginAttemptsDeleted, resetTokensDeleted };
}

export async function pruneAuthRecordsBestEffort(db?: DbClient): Promise<void> {
  if (process.env.NODE_ENV !== "production") return;
  const now = Date.now();
  if (now - lastPruneTimestamp < PRUNE_INTERVAL_MS) return;
  lastPruneTimestamp = now;
  try {
    const targetDb = await resolveDb(db);
    await targetDb.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(9439)`);
      await cleanupExpiredAuthRecords(tx as unknown as DbClient, { batchSize: 500 });
    });
  } catch (error) {
    console.warn("[auth/cleanup]", error instanceof Error ? error.name : "cleanup_error");
  }
}
