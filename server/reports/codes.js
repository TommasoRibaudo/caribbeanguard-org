/* Personal codes: initials plus random digits. CODE_DIGITS is the one place to
   change their length. The limits on wrong codes are in handlers.js. */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const CODE_DIGITS = 2;
const plain = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/* "Andrés “Tapas” Hernández" is AH, "AJ Smith" is AJS. */
export function initials(name) {
  return plain(name).replace(/["“”«»][^"“”«»]*["“”«»]/g, " ").split(/[\s-]+/).filter(Boolean)
    .map(w => /^[A-Z]{2,3}$/.test(w) ? w : w[0]).join("").toUpperCase().replace(/[^A-Z]/g, "");
}
export function makeCodes(names, digits = CODE_DIGITS) {
  const used = new Set();
  return names.map(name => {
    const start = initials(name);
    if (!start) throw new Error(`No initials in "${name}"`);
    for (let i = 0; i < 1000; i++) {
      const code = start + randomInt(10 ** (digits - 1), 10 ** digits);
      if (!used.has(code)) { used.add(code); return { name, initials: start, code }; }
    }
    throw new Error(`No free code left for ${start}`);
  });
}
/* Accepts "gdp 42", "GDP-42". */
export const cleanCode = s => plain(s).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
export const keyed = (secret, scope, value) => createHmac("sha256", secret).update(scope + ":" + value).digest("base64url");
export const hashCode = (secret, code) => keyed(secret, "code", cleanCode(code));

const DAYS = 30;
export const COOKIE = "cg_guard";
export function signSession(secret, member, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ m: Number(member.id), e: member.session_epoch, x: now + DAYS * 864e5 })).toString("base64url");
  return body + "." + keyed(secret, "session", body);
}
export function readSession(secret, token, now = Date.now()) {
  const [body, mac] = String(token || "").split(".");
  if (!body || !mac) return null;
  const good = Buffer.from(keyed(secret, "session", body)), got = Buffer.from(mac);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  try { const s = JSON.parse(Buffer.from(body, "base64url").toString()); return s.x > now ? s : null; } catch { return null; }
}
export const sessionCookie = (token, secure) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? DAYS * 86400 : 0}${secure ? "; Secure" : ""}`;
