import { cleanupExpiredAuthRecords } from "../src/lib/auth/cleanup";

async function main() {
  const result = await cleanupExpiredAuthRecords(undefined, { batchSize: 2000 });
  console.log(JSON.stringify({ ok: true, ...result }));
}

main().catch((error) => {
  console.error("[auth-cleanup]", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
