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

## Second pass: whole site and beach level bands

- **Route sweep.** Every route under `site/src/app` was shot at 390 and 1440 and audited in the browser for horizontal overflow, broken images, text contrast below AA, text under 13 px and borders inside `main`. Fixes: accordion items are cards (no divider hairlines), CMS `theme-light` sections sit on Arena, hero overlays and video frames use Noche, section images use the 6 px radius, the "Cómo apoyar" link on the /organizacion Noche band was 1.0:1 and is now white, the search hint is 14 px.
- **Beach level band.** There are no per-beach routes; the seven beach cards on `/playas` are the site's beach entries, and each now carries the map's Direction B band: numeral, instruction, pattern edge whose weight grows with the level. The level is read at build time from `web/danger.js` (`site/src/lib/levels.ts`), the instruction follows the level (1 and 2 IGUAL, TEN CUIDADO; 3 REVISA ANTES DE ENTRAR; 4 SOLO CON GUARDAVIDAS; 5 NO ENTRES AL AGUA) and uses `CGDanger.instruction` when the map exports it (the map branch does; checked to agree level by level). Each card says **Nivel base, no las condiciones de hoy** and links "Revisa el mapa para hoy" to that beach (`/mapa?z=cocles`, `?b=playa-grande`). No weather on the site.
- **Business content stays off safety pages** (BeachLens Avoid list): `/playas` has no ally or business content, enforced by a test in `site-export.test.mjs` that goes red when an ally line is injected.

Tests added: `npm --prefix site run test:levels` (levels come from the map source, words match the map's T table in Spanish and English, links point to the same feature id). The export link check covers 578 links (523 internal) across the static export.

Screenshots of every route at 390 and 1440, plus presses: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\v2\`.

Worth a look: Puerto Viejo (Salsa Brava) is base level 2, so its card reads IGUAL, TEN CUIDADO; the older map build at `cca4c96` showed NO ENTRES AL AGUA for it from its zone character. The site follows the level rule the map branch now uses.

Remote images: most program and team photos are hotlinked from `lh3.googleusercontent.com`; under rapid automated loading Google throttles them and they render as broken until reload. Self-hosting them would remove the dependency.

## How to verify

```powershell
npm --prefix site ci
# web/tiles is git-ignored; this worktree reused the identical tiles from the cca4c96 checkout.
npm --prefix site run build
npm --prefix site run lint
npm --prefix site run test:search
npm --prefix site run test:export
npm --prefix site run test:donation
npm --prefix site run test:levels
```

Screenshots (390 and 1440) and button presses: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\`. Contrast: muted on Arena 6.8:1, on Tint 6.0:1; Foco on Arena 4.8:1; on-night text 12.2:1.

## What's left

- Caribbean Guard to confirm the ally tiers, the rules lines and who approves listings before the Aliados section is published.
- `/mapa` itself is the map app in `web/` (another worktree); only its loading state changed here.
- The existing title template still uses an em dash (`%s — Caribbean Guard`); left as it was.

## Files touched

`site/src/app/globals.css`, `site/src/app/layout.tsx`, `site/src/app/fonts/*`, `site/src/app/donar/page.tsx`, `site/src/app/alianzas/page.tsx`, `site/src/components/AlliesSection.tsx`, `site/src/lib/donation.ts`, `site/tests/donation.test.mjs`, `site/package.json`, `site/public/mapa/overview.html`, `site/public/mapa/fonts/*`, `site/src/lib/levels.ts`, `site/src/lib/directory.ts`, `site/src/app/playas/page.tsx`, `site/src/components/sections/*`, `site/tests/levels.test.mjs`, `site/tests/site-export.test.mjs`, `docs/design/2026-10-26-website-type-system.md` (superseded note).
