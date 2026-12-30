/* Old reports into the database.
     node tools/reports/import.mjs <file.csv> <mapping.json>             shows what would happen, writes nothing
     node tools/reports/import.mjs <file.csv> <mapping.json> --commit    writes it
   Running it again updates the same reports. From Excel: Save as, CSV UTF-8. */
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { importRows } from "../../server/reports/importer.js";
import { openDb } from "./lib.mjs";
const args = process.argv.slice(2), [file, map] = args, commit = args.includes("--commit");
if (!file || !map) { console.log("Use: import.mjs <file.csv> <mapping.json> [--commit]"); process.exit(1); }
const mapping = JSON.parse(readFileSync(map, "utf8"));
const rows = parse(readFileSync(file), { columns: true, bom: true, skip_empty_lines: true, trim: true, delimiter: mapping.delimiter || "," });
const target = commit ? await openDb(args) : null;
const r = await importRows(target?.db, rows, mapping, { commit });
console.log(`${r.rows} rows: ${r.events} event records, ${r.shifts} shifts`);
console.log("Totals:", Object.entries(r.totals).map(([k, n]) => `${k} ${n}`).join(", ") || "none");
if (r.kept.length) console.log("Kept as extra, no column yet:", r.kept.join(", "));
for (const p of r.problems.slice(0, 40)) console.log(`  line ${p.line}: ${p.problems.join("; ")}`);
if (r.problems.length > 40) console.log(`  and ${r.problems.length - 40} more lines`);
console.log(commit ? `Written to ${target.where}` : "Nothing written. Add --commit when this looks right.");
await target?.db.close();
