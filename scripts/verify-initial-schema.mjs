import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL_UNPOOLED);

try {
  const columns = await sql`
    SELECT column_name, is_nullable, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'registrations'
    ORDER BY ordinal_position
  `;

  const auditTriggers = await sql`
    SELECT
      tgname,
      pg_get_triggerdef(oid) AS definition
    FROM pg_trigger
    WHERE tgrelid = 'public.audit_logs'::regclass
      AND NOT tgisinternal
    ORDER BY tgname
  `;

  const functions = await sql`
    SELECT proname
    FROM pg_proc
    JOIN pg_namespace ON pg_namespace.oid = pg_proc.pronamespace
    WHERE nspname = 'public'
      AND proname = 'prevent_audit_logs_mutation'
  `;

  console.log("REGISTRATION COLUMNS:");
  console.table(columns);

  console.log("AUDIT TRIGGER DEFINITIONS:");
  console.table(auditTriggers);

  console.log("AUDIT FUNCTIONS:");
  console.table(functions);
} catch (error) {
  console.error("Verification failed:", error.message);
  process.exitCode = 1;
}
