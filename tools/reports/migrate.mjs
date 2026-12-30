// node tools/reports/migrate.mjs            applies new files in db/migrations
import { migrate, openDb } from "./lib.mjs";
const { db, where } = await openDb(process.argv.slice(2));
const applied = await migrate(db);
console.log(`${where}: ${applied.length ? "applied " + applied.join(", ") : "already up to date"}`);
await db.close();
