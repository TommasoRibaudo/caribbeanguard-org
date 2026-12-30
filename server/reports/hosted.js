/* What the files in /api call. Until the two settings exist every route answers
   503, the map hides its report button, and nothing else changes. */
import { hostedDb } from "./db.js";
import { createApi } from "./handlers.js";

let api;
export async function handle(req) {
  const secret = process.env.REPORTS_SECRET || "";
  if (!process.env.DATABASE_URL || secret.length < 32)
    return new Response(JSON.stringify({ error: "not_configured" }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  api ||= createApi({ db: await hostedDb(), secret });
  return api(req);
}
