# Brand Direction B on the website

Branch `feat/brand-b-site`, based on `cca4c96` (draft PR #7). Local commits only; nothing pushed or deployed.

## What changed

- **Type.** Barlow (400, 500, 600) for reading and actions, Barlow Condensed (700, 800) for titles and figures. Self-hosted through `next/font/local`; SIL OFL in `site/src/app/fonts/OFL-barlow.txt`. Zilla Slab and Source Sans 3 are removed from the website (the map in `web/` still ships its own copies).
- **Colour tokens** at the top of `site/src/app/globals.css`: `--cg-night #0D1F2D` (text, bands, main button), `--cg-sand #F3EBDC` (page), `--cg-card #FFFDF8` (raised surfaces), `--cg-muted #46525C`, `--cg-tint #E8DDC8`, `--cg-focus #0B6E99` (focus and selection only), `--cg-on-night #D6DDE3`. The legacy `--background`, `--foreground`, `--accent`, `--panel-blue` and pill radius now resolve to these, and 52 hardcoded pale blues and grey blues in the older layers were rewritten to the tokens.
- **Components.** Noche header and footer with the unchanged logo on a white square plate; condensed capital titles; 4 px buttons (Noche, or Arena on a Noche band); 6 px cards on Arena with a low lift; Noche support band. One layer at the end of `globals.css` holds all of it, using `:root :is(...)` so it outranks the older per-section heading rules without editing each.
- **Pages.** Home and `/playas` restyle through the tokens; `/playas` beaches are signage cards with a large index figure. `/donar` shows each payment method as a card (`parseDonationCopy` in `site/src/lib/donation.ts` splits the organisation's own copy; any unexpected shape falls back to the old rich text). `/alianzas` gains the **Aliados** section (`site/src/components/AlliesSection.tsx`). The home map overview (`site/public/mapa/overview.html`) uses Noche square pins and condensed labels.

## Why

Daniel chose Direction B "Cartel de playa" on 2026-12-16: size and weight survive glare better than hue. The danger scale is untouched and appears nowhere on the website; logo orange and sky blue stay inside the logo artwork.

## Aliados: what is and is not on the page

- Tier names (Amigo, Aliado, Aliado Destacado) and what each unlocks on the website, from `scratch/2026-12-16/caribbean-guard/numbering/ally-tiers.md`.
- **No amounts** (unconfirmed), no businesses, no testimonials, no results. The ally list is an empty array; the page shows an empty state and one card with placeholder fields ("Nombre del negocio", "Categoría · Playa").
- Map-card and poster benefits from the proposal are left out because the map has no ally features yet.

## How to verify

```powershell
npm --prefix site ci
# web/tiles is git-ignored; this worktree reused the identical tiles from the cca4c96 checkout.
npm --prefix site run build
npm --prefix site run lint
npm --prefix site run test:search
npm --prefix site run test:export
npm --prefix site run test:donation
```

Screenshots (390 and 1440) and button presses: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\`. Contrast: muted on Arena 6.8:1, on Tint 6.0:1; Foco on Arena 4.8:1; on-night text 12.2:1.

## What's left

- Caribbean Guard to confirm the ally tiers, the rules lines and who approves listings before the Aliados section is published.
- `/mapa` itself is the map app in `web/` (another worktree); only its loading state changed here.
- Long-form CMS pages (team, vision, programs) inherit the tokens but were not reviewed page by page.
- The existing title template still uses an em dash (`%s — Caribbean Guard`); left as it was.

## Files touched

`site/src/app/globals.css`, `site/src/app/layout.tsx`, `site/src/app/fonts/*`, `site/src/app/donar/page.tsx`, `site/src/app/alianzas/page.tsx`, `site/src/components/AlliesSection.tsx`, `site/src/lib/donation.ts`, `site/tests/donation.test.mjs`, `site/package.json`, `site/public/mapa/overview.html`, `site/public/mapa/fonts/*`, `docs/design/2026-10-26-website-type-system.md` (superseded note).
