import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL_UNPOOLED);

try {
  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;

  const types = await sql`
    SELECT typname
    FROM pg_type
    JOIN pg_namespace ON pg_namespace.oid = pg_type.typnamespace
    WHERE nspname = 'public'
      AND typtype = 'e'
    ORDER BY typname
  `;

  const triggers = await sql`
    SELECT event_object_table, trigger_name, action_timing, event_manipulation
    FROM information_schema.triggers
    WHERE trigger_schema = 'public'
    ORDER BY event_object_table, trigger_name
  `;

  console.log("PUBLIC TABLES:");
  console.table(tables);

  console.log("ENUM TYPES:");
  console.table(types);

  console.log("TRIGGERS:");
  console.table(triggers);
} catch (error) {
  console.error("Schema audit failed:", error.message);
  process.exitCode = 1;
}
