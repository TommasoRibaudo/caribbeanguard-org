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
  instruction?: (level: number) => string | null;
};

export type BaseLevel = { level: number; color: string; key: InstructionKey; es: string; en: string };

export function loadDanger(source: string): Danger {
  const sandbox: { CGDanger?: Danger } = {};
  runInNewContext(source, sandbox, { timeout: 1000 });
  if (!sandbox.CGDanger?.beaches || !sandbox.CGDanger.colors) throw new Error("web/danger.js did not define CGDanger");
  return sandbox.CGDanger;
}

export function readDanger(root = resolve(process.cwd(), "..")): Danger {
  return loadDanger(readFileSync(resolve(root, "web/danger.js"), "utf8"));
}

export function baseLevel(danger: Danger, featureId: string): BaseLevel | null {
  const level = danger.beaches[featureId];
  if (!Number.isInteger(level) || level < 1 || level > 5) return null;
  const key = (danger.instruction?.(level) ?? LEVEL_INSTRUCTION[level]) as InstructionKey;
  const words = INSTRUCTIONS[key];
  if (!words) return null;
  return { level, color: danger.colors[level - 1], key, ...words };
}
