/* One small interface over Postgres: query(sql, params) and tx(fn). The hosted
   site uses `pg`; tests and local work use PGlite, the same engine in Node. */
import { readdirSync, readFileSync } from "node:fs";

let pool;
export async function hostedDb(url = process.env.DATABASE_URL) {
  if (!url) return null;
  if (!pool) {
    const { default: pg } = await import("pg");
    pool = new pg.Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000, query_timeout: 8000 });
    pool.on("error", e => console.error("reports: idle database connection failed", e.code));
  }
  return {
    query: (sql, params) => pool.query(sql, params),
    exec: sql => pool.query(sql),
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const out = await fn({ query: (s, p) => c.query(s, p), exec: s => c.query(s) });
        await c.query("commit");
        return out;
      } catch (e) { await c.query("rollback").catch(() => {}); throw e; }
      finally { c.release(); }
    },
    close: () => { const p = pool; pool = null; return p.end(); }
  };
}

export async function localDb(dir) {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = await PGlite.create(dir);
  return { query: (s, p) => db.query(s, p), exec: s => db.exec(s), tx: fn => db.transaction(t => fn(t)), close: () => db.close() };
}

export async function migrate(db) {
  const dir = new URL("../../db/migrations/", import.meta.url);
  await db.exec("create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security");
  const done = new Set((await db.query("select version from schema_migrations")).rows.map(r => r.version));
  const applied = [];
  for (const file of readdirSync(dir).filter(f => /^\d+_.*\.sql$/.test(f)).sort()) {
    if (done.has(file)) continue;
    await db.tx(async t => {
      await t.exec(readFileSync(new URL(file, dir), "utf8"));
      await t.query("insert into schema_migrations (version) values ($1)", [file]);
    });
    applied.push(file);
  }
  return applied;
}
