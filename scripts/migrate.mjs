import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { getMigrations } from "better-auth/db/migration";
if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL first");
const database = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  const { runMigrations } = await getMigrations({
    database,
    rateLimit: { storage: "database", enabled: true },
  });
  await runMigrations();
  await database.query(
    await readFile(new URL("../server/schema.sql", import.meta.url), "utf8"),
  );
  console.log("Auth and app tables ready");
} finally {
  await database.end();
}
