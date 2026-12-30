import { hostedDb, localDb, migrate } from "../../server/reports/db.js";
/* A tool writes to DATABASE_URL, or to a local folder with --local <dir>. Never both. */
export async function openDb(args) {
  const dir = option(args, "--local");
  const db = dir ? await localDb(dir) : await hostedDb();
  if (!db) throw new Error("Set DATABASE_URL, or pass --local <folder> to try this on your own computer.");
  return { db, where: dir ? `local folder ${dir}` : new URL(process.env.DATABASE_URL).host };
}
export const option = (args, name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
export { migrate };
