
import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing");
}

const pool = new Pool({ connectionString });

function printError(error: unknown, depth = 0): void {
  if (depth > 4) return;

  if (error instanceof Error) {
    console.error("Error:", error.name);
    console.error("Message:", error.message);

    const extended = error as Error & {
      code?: string;
      detail?: string;
      hint?: string;
      cause?: unknown;
    };

    if (extended.code) console.error("Code:", extended.code);
    if (extended.detail) console.error("Detail:", extended.detail);
    if (extended.hint) console.error("Hint:", extended.hint);

    if (extended.cause) {
      console.error("Cause:");
      printError(extended.cause, depth + 1);
    }

    return;
  }

  if (typeof error === "object" && error !== null) {
    console.error(
      "Error details:",
      JSON.stringify(error, Object.getOwnPropertyNames(error), 2)
    );
    return;
  }

  console.error("Error:", String(error));
}

async function ping() {
  try {
    const result = await pool.query("SELECT 1");

    console.log("Database connection successful.");
    console.log("SELECT 1 result:", result.rows[0]);
  } catch (error) {
    console.error("Database connection failed.");
    printError(error);
    process.exitCode = 1;
  } finally {
    await pool.end().catch((error) => {
      console.error("Pool cleanup failed:");
      printError(error);
    });
  }
}

ping();
