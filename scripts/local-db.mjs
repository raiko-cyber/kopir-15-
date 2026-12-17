// Локальный PostgreSQL без Docker (только для разработки на своём компьютере).
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: process.env.PG_USER || "kopir",
  password: process.env.PG_PASSWORD,
  port: Number(process.env.PG_PORT || 5433),
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C", "--lc-messages=C"],
});
const fresh = !fs.existsSync(path.join(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
try { await pg.createDatabase("kopir15"); } catch { /* уже есть */ }
console.log("PostgreSQL запущен на порту", process.env.PG_PORT || 5433);
const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
