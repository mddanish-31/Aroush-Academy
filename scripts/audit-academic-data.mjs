import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL_UNPOOLED);

try {
  const result = await sql`
    SELECT
      COUNT(*) AS total_posts,
      COUNT(*) FILTER (WHERE kind = 'homework') AS homework_posts,
      COUNT(*) FILTER (WHERE kind = 'note') AS note_posts
    FROM public.academic_posts
  `;

  console.log("Academic data:", result);

  const students = await sql`
    SELECT COUNT(*) AS total_students FROM public.students
  `;

  console.log("Student data:", students);
} catch (error) {
  console.error("Audit failed:", error.message);
  process.exitCode = 1;
}
