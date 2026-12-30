/* Member codes. THE REPOSITORY IS PUBLIC: the list of codes is written outside
   it, and the database keeps only a keyed hash.

     node tools/reports/members.mjs make --out <private.csv>     codes for everyone on the team page
     node tools/reports/members.mjs load --in <private.csv>      put them in the database (needs REPORTS_SECRET)
     node tools/reports/members.mjs off --name "Full Name"       stop a code and sign that phone out        */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse/sync";
import { makeCodes } from "../../server/reports/codes.js";
import { loadMembers, roleFor } from "../../server/reports/members.js";
import { openDb, option } from "./lib.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2), secret = process.env.REPORTS_SECRET || "";

if (args[0] === "make") {
  const out = resolve(option(args, "--out") || "");
  const inside = relative(root, out);
  if (!option(args, "--out") || (!inside.startsWith("..") && !isAbsolute(inside))) throw new Error("Give --out a path outside this public repository.");
  if (existsSync(out)) throw new Error(`${out} exists. Making new codes would lock everyone out; delete it first if you mean to.`);
  const team = readFileSync(new URL("../../site/src/content/team.ts", import.meta.url), "utf8");
  const people = [...team.matchAll(/^    name: "(.+)",\r?\n    role: "(.+)",/gm)].map(m => ({ name: m[1], title: m[2] }));
  if (!people.length) throw new Error("No members found on the team page.");
  const rows = makeCodes(people.map(p => p.name)).map((c, i) => [c.name, c.initials, roleFor(people[i].title), c.code]);
  writeFileSync(out, "\ufeffname,initials,role,code\r\n" + rows.map(r => r.map(v => `"${v.replaceAll('"', '""')}"`).join(",")).join("\r\n") + "\r\n");
  console.log(`${rows.length} codes written to ${out}`);
} else if (args[0] === "load" || args[0] === "off") {
  if (args[0] === "load" && secret.length < 32) throw new Error("Set REPORTS_SECRET (32 characters or more), the same value the website uses.");
  const { db, where } = await openDb(args);
  if (args[0] === "load") {
    const list = parse(readFileSync(option(args, "--in")), { columns: true, bom: true, skip_empty_lines: true, trim: true });
    await loadMembers(db, secret, list);
    console.log(`${where}: ${list.length} members loaded`);
  } else {
    const r = await db.query("update members set active=false, session_epoch=session_epoch+1 where name=$1 returning name", [option(args, "--name")]);
    console.log(r.rows.length ? `${r.rows[0].name}: code stopped` : "Nobody has that name");
  }
  await db.close();
} else console.log("Use make, load or off. See the top of this file.");
