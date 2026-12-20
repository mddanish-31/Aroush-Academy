import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const sql = neon(process.env.DATABASE_URL_UNPOOLED);
const journal = JSON.parse(
  readFileSync("./drizzle/meta/_journal.json", "utf8")
);

try {
  const applied = await sql`
    SELECT id, hash, created_at
    FROM drizzle.__drizzle_migrations
    ORDER BY id ASC
  `;

  const local = journal.entries.map((entry) => {
    const contents = readFileSync(`./drizzle/${entry.tag}.sql`, "utf8");
    return {
      tag: entry.tag,
      hash: createHash("sha256").update(contents).digest("hex")
    };
  });

  console.log("\nLOCAL MIGRATIONS:");
  console.table(local);

  console.log("\nDATABASE MIGRATIONS:");
  console.table(applied);

  console.log("\nCOMPARISON:");
  for (let i = 0; i < local.length; i++) {
    const db = applied.find((row) => Number(row.id) === i + 1);
    console.log(
      `${local[i].tag}: ${
        !db ? "NOT RECORDED" :
        db.hash === local[i].hash ? "MATCH" : "HASH MISMATCH"
      }`
    );
  }

  console.log("\nLocal files:", local.length);
  console.log("Database records:", applied.length);
} catch (error) {
  console.error("Comparison failed:", error.message);
  process.exitCode = 1;
}
