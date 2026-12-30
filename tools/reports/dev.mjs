/* The reports system on your own computer: the map, the form, the guard map and
   a real Postgres in memory. Nothing leaves the machine and nothing is kept.
     npm run dev:reports                        three made up members, codes printed below
     npm run dev:reports -- --codes <file.csv>  the real member list */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { parse } from "csv-parse/sync";
import { localDb, migrate } from "../../server/reports/db.js";
import { createApi } from "../../server/reports/handlers.js";
import { loadMembers } from "../../server/reports/members.js";
import { addSample } from "./sample-data.mjs";
import { option } from "./lib.mjs";

const args = process.argv.slice(2), port = Number(option(args, "--port") || 5175), secret = randomBytes(32).toString("hex");
const web = fileURLToPath(new URL("../../web/", import.meta.url));
const demo = [["Ana Prueba", "AP", "core", "AP10"], ["Beto Prueba", "BP", "guard", "BP20"]].map(([name, initials, role, code]) => ({ name, initials, role, code }));
const list = option(args, "--codes") ? parse(readFileSync(option(args, "--codes")), { columns: true, bom: true, skip_empty_lines: true, trim: true }) : demo;
const db = await localDb();
await migrate(db); await loadMembers(db, secret, list);
if (!args.includes("--empty")) await addSample(db);
const api = createApi({ db, secret });
const CSP = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url))).headers[0].headers[0].value; // the hosted rule, tested here
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const out = await api(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
    res.writeHead(out.status, Object.fromEntries(out.headers)); return res.end(Buffer.from(await out.arrayBuffer()));
  }
  const file = normalize(join(web, decodeURIComponent({ "/": "/index.html", "/reportar": "/report.html", "/guardavidas": "/guard.html" }[url.pathname] || url.pathname)));
  if (!file.startsWith(web.endsWith(sep) ? web : web + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "public, max-age=0, must-revalidate", ...(/(report|guard)\.html$/.test(file) ? { "content-security-policy": CSP } : {}) }); res.end(body); }
  catch { res.writeHead(404); res.end("Not found"); }
}).listen(port, "127.0.0.1", () => {
  console.log(`Map          http://127.0.0.1:${port}/\nReport form  http://127.0.0.1:${port}/reportar?p=12\nGuard map    http://127.0.0.1:${port}/guardavidas`);
  console.log(option(args, "--codes") ? `${list.length} members from your file` : "Codes: " + demo.map(d => `${d.code} (${d.role})`).join(", "));
});
