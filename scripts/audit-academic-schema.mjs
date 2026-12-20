import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL_UNPOOLED);

try {
  const columns = await sql`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'academic_posts'
    ORDER BY ordinal_position
  `;

  const homework = await sql`
    SELECT to_regclass('public.homework_submissions') AS table_name
  `;

  const constraints = await sql`
    SELECT conname, contype
    FROM pg_constraint
    WHERE conrelid = 'public.academic_posts'::regclass
    ORDER BY conname
  `;

  const indexes = await sql`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename IN ('academic_posts', 'homework_submissions')
    ORDER BY tablename, indexname
  `;

  console.log("ACADEMIC_POSTS COLUMNS:");
  console.table(columns);

  console.log("HOMEWORK TABLE:");
  console.table(homework);

  console.log("ACADEMIC_POSTS CONSTRAINTS:");
  console.table(constraints);

  console.log("RELATED INDEXES:");
  console.table(indexes);
} catch (error) {
  console.error("Audit failed:", error.message);
  process.exitCode = 1;
}
