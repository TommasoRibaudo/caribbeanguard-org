// Caribbean Guard's standing danger level for each beach, read at build time
// from the map's own source (web/danger.js), never copied by hand. The site
// shows only this base level: today's conditions, including the map's storm
// adjustment, live on the map and are not repeated here.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

export type InstructionKey = "no-swim" | "high-risk" | "conditional" | "lower-risk";

// The map's instruction words (the T table in web/index.html, keys and text).
// tests/levels.test.mjs fails if they drift from the map.
export const INSTRUCTIONS: Record<InstructionKey, { es: string; en: string }> = {
  "no-swim": { es: "NO ENTRES AL AGUA", en: "STAY OUT OF THE WATER" },
  "high-risk": { es: "SOLO CON GUARDAVIDAS", en: "ONLY WITH LIFEGUARDS" },
  conditional: { es: "REVISA ANTES DE ENTRAR", en: "CHECK BEFORE YOU GO IN" },
  "lower-risk": { es: "IGUAL, TEN CUIDADO", en: "TAKE CARE ANYWAY" },
};

// The map's level-to-instruction rule. When web/danger.js exports
// CGDanger.instruction (map branch, 2026-12-16) that function is used instead,
// and the test checks this table agrees with it.
export const LEVEL_INSTRUCTION: Record<number, InstructionKey> = {
  1: "lower-risk", 2: "lower-risk", 3: "conditional", 4: "high-risk", 5: "no-swim",
};

export type Danger = {
  beaches: Record<string, number>;
  colors: string[];
  instruction?: (level: number, featureId?: string) => string | null;
  prohibited?: unknown;
};

export type BaseLevel = {
  level: number; color: string; key: InstructionKey; es: string; en: string;
  /** Caribbean Guard marks the beach as no-swimming: NO ENTRES AL AGUA whatever the level. */
  prohibited: boolean;
  /** Level whose band treatment (colour, pattern, weight) the band uses: 5 when prohibited. */
  treatment: number;
};

// Wording in the map's beach detail copy that means swimming is not allowed.
const PROHIBITION = /prohibido\s+(?:nadar|el\s+ba[ñn]o|ba[ñn]arse)|no\s+se\s+permite\s+nadar|\bno\s+nadar\b|\bno\s+swimming\b|swimming\s+(?:is\s+)?(?:prohibited|not\s+allowed)/i;

/** The map's detail block for one beach in web/index.html, or null if it is not there. */
export function beachCopy(mapHtml: string, featureId: string): string | null {
  const start = mapHtml.indexOf(`id:"${featureId}"`);
  if (start < 0) return null;
  const next = mapHtml.indexOf('id:"cg:', start + 4);
  return mapHtml.slice(start, next < 0 ? start + 6000 : Math.min(next, start + 6000));
}

/** Every signal the map gives that a beach is no-swimming. Any one of them is enough. */
export function isProhibited(danger: Danger, featureId: string, mapHtml?: string): boolean {
  const flag = danger.prohibited;
  // Duck-typed: values made inside the vm sandbox come from another realm.
  if (flag && typeof (flag as Set<string>).has === "function" && (flag as Set<string>).has(featureId)) return true;
  if (Array.isArray(flag) && flag.includes(featureId)) return true;
  if (typeof flag === "function" && flag(featureId)) return true;
  if (flag && typeof flag === "object" && !Array.isArray(flag) && (flag as Record<string, unknown>)[featureId]) return true;
  const level = danger.beaches[featureId];
  if (danger.instruction && Number.isInteger(level) && danger.instruction(level, featureId) === "no-swim" && level < 5) return true;
  // Fail closed on the copy: a no-swim class or prohibition wording wins.
  const copy = mapHtml ? beachCopy(mapHtml, featureId) : null;
  return !!copy && (/class:\s*"no-swim"/.test(copy) || PROHIBITION.test(copy));
}

export function loadDanger(source: string): Danger {
  const sandbox: { CGDanger?: Danger } = {};
  runInNewContext(source, sandbox, { timeout: 1000 });
  if (!sandbox.CGDanger?.beaches || !sandbox.CGDanger.colors) throw new Error("web/danger.js did not define CGDanger");
  return sandbox.CGDanger;
}

export function readDanger(root = resolve(process.cwd(), "..")): Danger {
  return loadDanger(readFileSync(resolve(root, "web/danger.js"), "utf8"));
}

export function readMapCopy(root = resolve(process.cwd(), "..")): string {
  return readFileSync(resolve(root, "web/index.html"), "utf8");
}

export function baseLevel(danger: Danger, featureId: string, mapHtml?: string): BaseLevel | null {
  const level = danger.beaches[featureId];
  if (!Number.isInteger(level) || level < 1 || level > 5) return null;
  const prohibited = isProhibited(danger, featureId, mapHtml);
  const ruled = (danger.instruction?.(level, featureId) ?? LEVEL_INSTRUCTION[level]) as InstructionKey;
  const key: InstructionKey = prohibited ? "no-swim" : ruled;
  const words = INSTRUCTIONS[key];
  if (!words) return null;
  // The loudest mark is the most dangerous: NO ENTRES AL AGUA always takes
  // the level-5 band, so a prohibited level-2 beach never looks mild.
  const treatment = key === "no-swim" ? 5 : level;
  return { level, color: danger.colors[treatment - 1], key, ...words, prohibited, treatment };
}
