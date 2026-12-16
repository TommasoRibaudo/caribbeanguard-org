// Splits the organisation's own /donar copy into an introduction and labelled
// payment details, so the page can show each method as its own card without
// retyping (and drifting from) the source text. Unknown shapes return null and
// the page falls back to rendering the original HTML untouched.

export type DonationGroup = { label: string; lines: string[] };
export type DonationCopy = { title: string; intro: string[]; heading: string; groups: DonationGroup[] };

const LABELS = ["Banco Nacional de Costa Rica", "Cuenta en US dólar", "Cuenta en Colones", "Paypal", "Sinpe Móvil"];

function text(fragment: string): string {
  return fragment
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function tagged(html: string, tag: string): string[] {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].map(match => text(match[1])).filter(Boolean);
}

export function parseDonationCopy(html: string): DonationCopy | null {
  const split = html.search(/<h2\b/);
  if (split < 0) return null;
  const [title] = tagged(html.slice(0, split), "h1");
  const intro = tagged(html.slice(0, split), "p");
  const [heading] = tagged(html.slice(split), "h2");
  const lines = tagged(html.slice(split), "p");
  if (!title || !heading || !lines.length || !LABELS.includes(lines[0])) return null;
  const groups: DonationGroup[] = [];
  for (const line of lines) {
    if (LABELS.includes(line)) groups.push({ label: line, lines: [] });
    else groups[groups.length - 1].lines.push(line);
  }
  if (groups.some(group => !group.lines.length)) return null;
  return { title, intro, heading, groups };
}
