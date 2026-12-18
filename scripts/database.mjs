import EmbeddedPostgres from "embedded-postgres";
import { existsSync, mkdirSync } from "node:fs";
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== "127.0.0.1" || url.port !== "55437")
  throw Error("Only for local testing");
mkdirSync(".local", { recursive: true });
const db = new EmbeddedPostgres({
  databaseDir: ".local/pg",
  user: url.username,
  password: url.password,
  port: 55437,
  persistent: true,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
if (!existsSync(".local/pg/PG_VERSION")) await db.initialise();
await db.start();
const client = db.getPgClient("postgres", "127.0.0.1");
await client.connect();
if (
  !(await client.query("select 1 from pg_database where datname='mymuslim'"))
    .rowCount
)
  await client.query("CREATE DATABASE mymuslim");
await client.end();
console.log("Local database ready");
for (const sig of ["SIGINT", "SIGTERM"])
  process.once(sig, async () => {
    await db.stop();
    process.exit(0);
  });
