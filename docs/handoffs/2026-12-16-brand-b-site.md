# Brand Direction B on the website

Branch `feat/brand-b-site`, based on `cca4c96` (draft PR #7). Local commits only; nothing pushed or deployed.

## What changed

- **Type.** Barlow (400, 500, 600) for reading and actions, Barlow Condensed (700, 800) for titles and figures. Self-hosted through `next/font/local`; SIL OFL in `site/src/app/fonts/OFL-barlow.txt`. Zilla Slab and Source Sans 3 are removed from the website (the map in `web/` still ships its own copies).
- **Colour tokens** at the top of `site/src/app/globals.css`: `--cg-night #0D1F2D` (text, bands, main button), `--cg-page #FFFFFF` (page and header; was `--cg-sand #F3EBDC` before the third pass), `--cg-card #EEF6FA` (cards and tiles), `--cg-surface #FFFFFF` (a card inside a tinted block), `--cg-muted #46525C`, `--cg-tint #EEF6FA` (grouped sections), `--cg-tint-deep #DCEBF2` (pills on the tint), `--cg-action #1E3A4F` (buttons), `--cg-focus #0B6E99` (focus and selection only), `--cg-on-night #D6DDE3`. The legacy `--background`, `--foreground`, `--accent`, `--panel-blue` and pill radius now resolve to these, and 52 hardcoded pale blues and grey blues in the older layers were rewritten to the tokens.
- **Components.** Noche header and footer with the unchanged logo on a white square plate; condensed capital titles; 4 px buttons (Noche, or Arena on a Noche band); 6 px cards on Arena with a low lift; Noche support band. One layer at the end of `globals.css` holds all of it, using `:root :is(...)` so it outranks the older per-section heading rules without editing each.
- **Pages.** Home and `/playas` restyle through the tokens; `/playas` beaches are signage cards with a large index figure. `/donar` shows each payment method as a card (`parseDonationCopy` in `site/src/lib/donation.ts` splits the organisation's own copy; any unexpected shape falls back to the old rich text). `/alianzas` gains the **Aliados** section (`site/src/components/AlliesSection.tsx`). The home map overview (`site/public/mapa/overview.html`) uses Noche square pins and condensed labels.

## Third pass: white, not beige (Daniel's review, 2026-12-16)

Daniel kept Direction B but rejected the beige: white is "part of the Caribbean".

- **Tokens.** `--cg-sand` is renamed `--cg-page` and is `#FFFFFF`; `--cg-card` is `#FFFFFF`; `--cg-tint` is cool grey `#F3F5F6` and is the only section fill besides Noche bands. CMS `theme-light` sections use Tint. The home map overview follows. A test fails if `#F3EBDC`, `#E8DDC8` or `#FFFDF8` reappear in built CSS, the overview or inline styles.
- **Header.** White with Noche type. The logo PNG already has an alpha background (77% transparent pixels, checked), so it shows with no plate; the artwork is unchanged. A soft shade fades in over the first 48 px of scroll (`animation-timeline: scroll()`, no script; browsers without it show no shade). The open mobile menu fills the screen so its items never mix with page content.
- **Footer** stays Noche. Its logo keeps the white plate, because the mark's black lettering disappears on Noche.
- **Actions.** Buttons weight 500, 10 px corners; pills (search suggestions, ally links, "ver más") fully round; underlined links 1.5 px. Every button, pill, summary and nav link is at least 44 px tall (the desktop nav links were 41 px and were fixed).
- **Less text.** On `/playas` each card has one line under the band: "Nivel base" and "Revisa el mapa para hoy"; "Prohibido nadar" moved to the card head next to the area. `site/src/components/Fold.tsx` is a quiet disclosure (native `<details>`, one chevron row, no border) that folds the `/donar` intro ("Qué hace tu donación") and the `/alianzas` callout paragraph. All of CG's copy is still in the page. Safety text is never folded, and a test enforces it. Home had no long paragraph to fold.
- Contrast on white: Noche 16.8:1, muted 8.0:1 (7.3:1 on Tint), Foco 5.7:1. A browser check of all 20 routes at 390 and 1440 found no text below AA.

Screenshots, header close-ups and presses (folds opened by keyboard, mobile menu): `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\v3\`.

## Fourth pass: beige blocks on a white page (Daniel, 2026-12-16)

Daniel disliked beige as the page but liked the beige blocks for depth. The page and header stay white. Cards, tiles, grouped sections and open fold panels use the board's Arena `#F3EBDC` (`--cg-card` and `--cg-tint`). A card inside a beige block (the Aliados template card, a fold in the /alianzas callout) lifts to Tarjeta `#FFFDF8` (`--cg-surface`). Pills and the photo placeholder on beige cards use `--cg-tint-deep #E8DDC8`. The search field and results stay white. Navy bands are unchanged. The test now checks only page and header surfaces (`html`, `body`, `.site-header`, `.mobile-nav` and `--cg-page`). It goes red on a beige body, header or menu, or on a beige page token.

Contrast: muted 6.8:1 on Arena and 7.9:1 on Tarjeta; Noche 14.2:1 on Arena and 12.5:1 on the deep pills; Foco 4.8:1 on Arena. A browser check of all 20 routes at both widths found no text below AA. Shots: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\v4\`.

## Fifth pass: logo-blue tint, no beige (Daniel, 2026-12-16)

Daniel dropped the beige blocks too. Page and header stay white; every block (cards, tiles, grouped sections, fold panels) is Bruma `#EEF6FA`, a near-white tint of the logo's sky blue, the same value proposed to the map lane (edward-map) so both match. A card inside a Bruma block is white; pills and the photo placeholder on Bruma use `#DCEBF2`. Accents are softer: buttons and the featured tier use Acción `#1E3A4F` (white text 11.8:1), link underlines are 40% Noche until hover, the card lift is lighter. Noche text, bands and footer are unchanged. The danger band colours come from `web/danger.js` and were not touched here.

The beige test now fails on any beige token or colour (warm hue 20 to 60 degrees, saturation 15% or more, lightness 70% or more) in built CSS, the home map overview and inline styles; checked red with an unlisted beige `#F5ECD9`. Contrast: muted 7.3:1 on Bruma, Noche 15.4:1, Foco 5.2:1; no AA failures across 20 routes at both widths. Shots: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\v5\`.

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

**No-swimming override (Daniel, 2026-12-16).** A beach Caribbean Guard marks as no-swimming shows NO ENTRES AL AGUA whatever its level, with the level-5 band (colour, pattern, weight); the numeral stays the true base level and the card adds "Prohibido nadar." `isProhibited()` in `site/src/lib/levels.ts` takes any of: a `prohibited` export from `web/danger.js` (object, array, Set or function), `CGDanger.instruction(level, id)` returning `no-swim`, or, failing closed when the map exports neither, the beach's detail block in `web/index.html` having `class:"no-swim"` or prohibition wording ("Prohibido nadar", "No swimming"). Puerto Viejo (Salsa Brava, base level 2) is the one beach it changes. Tests: `test:levels` (also run with `CG_MAP_DANGER_JS=../../caribbean-guard--brand-b-map/web/danger.js`, both pass) and `test:export`; removing the copy check or the override turns them red.

Remote images: not self-hosted yet (on hold). The static export hotlinks **48 unique photos** from `lh3.googleusercontent.com` (Google Drive), **80 placements across 14 pages**. Google throttles them under rapid loading and they render broken until reload.

| Page | Photos |
|---|---:|
| /organizacion | 23 |
| /team | 17 |
| /programa-playa-organizada | 8 |
| /involcrate | 6 |
| /lifesaving-club | 5 |
| / (home) | 4 |
| /alianzas, /programas, /proyectos, /swim-club | 3 each |
| /nuestro-trabajo | 2 |
| /donar, /freediving-club, /vision | 1 each |

Drive file IDs, with the pages that use each:

- `1aQ2FQmon84aptRPO9YSZCdsGwpxkNfn8` (alianzas, programa-playa-organizada)
- `15UWj_wxkj-Hzbt9xzI8gkENayDAwc6h_` (alianzas, lifesaving-club)
- `1GIzctCTWsOK2__RQv_3G6NJkMH7zW5u7` (alianzas, programa-playa-organizada)
- `1XN6J8lE3ZpcIMY1KjkbtuiDrflQwhm03` (donar)
- `1WVvW79pf7R_ykyeS9h788AfM7C844DkV` (freediving-club, home, programas)
- `11gUlrttl4nI2TMLWqff9ijljksfANGy7` (home, organizacion, programas, swim-club)
- `1p1pWGKu6GgP_BKFaAL6UmYxvpzYaTwPk` (home, lifesaving-club, programas)
- `1Aj-tHA9_LlbWY5RdS0B0Xh3yChTjQXpk` (home)
- `1TW9lDnqospqvtAXjrrN7K-MCNR7o2XRe` (involcrate)
- `1pAUnTZBWGdFL84-fvBo1AoQEpHzWFCq9` (involcrate)
- `1FjUU3Xn55JdZ_Vzfbt3aPGhrlcR1VKBf` (involcrate)
- `1tFXdL88Z6Ri0ny7p-QMXO3NBimDwEjrf` (involcrate)
- `1QrJn6zvkbHbu6AVaWyqrOI_Cffzodf6q` (involcrate)
- `1e9dHcXl1uhz01e4Vfd7Yv9qZjFbDJG-g` (involcrate)
- `1UcBVlQzEGdVL17NLc9FPmJHCeaWogUdm` (lifesaving-club)
- `11d-LezrAv0kV7Evk6RQ44UzorpqhT59E` (lifesaving-club)
- `1MLg72IBLViHVX15kwaiDipt_AArs7Uh4` (lifesaving-club)
- `1NcU5IolZBHXdjysPfbpO9sHm8AeqID1s` (nuestro-trabajo, organizacion)
- `1Q7arbHmUmN8qLCO_6EzbVA5XjtTOvD2L` (nuestro-trabajo, organizacion)
- `1UAyvPo9V4ufQK3mlUsmTuN2YTLmYCbcZ` (organizacion, team)
- `1ZZ1g4-cmeIAFBMHGZ4ViR3_TAmWMRy6e` (organizacion, team)
- `1Nd3rQXkaUJs4D0qB8b4fTdOecv_HX1wV` (organizacion, team)
- `1-eGwStYsIvdahngn6h23-4nXvLZS1MdW` (organizacion, team)
- `1w6hG8_-JvsO6Md9mfdkKBect16scTjnx` (organizacion, team)
- `1f2WyawJ6X2eaP-NM4dd699qyzHiyrnaT` (organizacion, team)
- `1YpQ5d_dtvr4nls8RGJR0xzXo2L2ztXg1` (organizacion, team)
- `1T_8qT3CcWVOw8ysfLiMcLT-YeCycFzso` (organizacion, team)
- `1PZ2hUrpQSajVE4wWhmeyrtLS1lFc0w1a` (organizacion, team)
- `1Esjp6pKaKT6NvBi-H7veKHtoN_KPAcud` (organizacion, team)
- `1wF6ym34HGbsi1QDlBiSyoOUV6aHFW6sn` (organizacion, team)
- `1dKcojFJo6cyqwi9e9I38k8KJxoYv6t4c` (organizacion, team)
- `1XQZD8GuR-f82V4oS-sXhFSDNwP0dKSnS` (organizacion, team)
- `1wSv8Chv3yRe_E3HHezeNW7NvOsNTl6g6` (organizacion, team)
- `1mgzzyLpCmswTOK61jlfTrhDHPAtrzaWK` (organizacion, team)
- `1RvBLBt5PEGgTUVv8CXz8CIXtKwCXJLh2` (organizacion, team)
- `1atBj9wFRsNcXyFlSucPlC_O7OiSH-ARk` (organizacion, team)
- `1JBS1W9RWayWMmkJHuxVe-Urj92BpV36N` (organizacion, proyectos)
- `1n7jsY9irAFhh0Dh0UlgufbqLSgm9TWV9` (organizacion, proyectos)
- `1UQ8grWMbHewmkESoffq_zVfkK81sGMTR` (organizacion, proyectos)
- `1VH9QI5RXZCBPaadZIhht5lDjB936oYNq` (programa-playa-organizada)
- `1YSAMeYTwucueIpraYSs2bBnkwKFMqAw9` (programa-playa-organizada)
- `1xzTD5tgxhEOfWYDwtSn41Ncy7Ljaj1mU` (programa-playa-organizada)
- `12BU5SWqaVkMbrmTr7r0rzPzX8d_pOXTs` (programa-playa-organizada)
- `1NSEcKhzLHu_FuCXhog9SFYxpLsIzrFDM` (programa-playa-organizada)
- `15__XRaXHC0txIj3gwclsBjv7VkdmccwF` (programa-playa-organizada)
- `1gBTU-V44Zenb7NF_hUkjOhxlNwl2GjAl` (swim-club)
- `1ZXpJrrdMP6Clgi8t2uKoMWZGB0JswNye` (swim-club)
- `1mGYzwcGMJ-b231ZyLOZaLwdLmoyWIGl_` (vision)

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
# with the map branch rule as well:
# CG_MAP_DANGER_JS=../../caribbean-guard--brand-b-map/web/danger.js npm --prefix site run test:levels
```

Screenshots (390 and 1440) and button presses: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\site\`. Contrast (third pass, on white): muted 8.0:1, on Tint 7.3:1; Foco 5.7:1; on-night text 12.2:1. Latest shots: `build\site\v3\`.

## What's left

- Caribbean Guard to confirm the ally tiers, the rules lines and who approves listings before the Aliados section is published.
- `/mapa` itself is the map app in `web/` (another worktree); only its loading state changed here.
- The existing title template still uses an em dash (`%s — Caribbean Guard`); left as it was.

## Files touched

`site/src/app/globals.css`, `site/src/app/layout.tsx`, `site/src/app/fonts/*`, `site/src/app/donar/page.tsx`, `site/src/app/alianzas/page.tsx`, `site/src/components/AlliesSection.tsx`, `site/src/lib/donation.ts`, `site/tests/donation.test.mjs`, `site/package.json`, `site/public/mapa/overview.html`, `site/public/mapa/fonts/*`, `site/src/lib/levels.ts`, `site/src/lib/directory.ts`, `site/src/app/playas/page.tsx`, `site/src/components/sections/*`, `site/tests/levels.test.mjs`, `site/tests/site-export.test.mjs`, `docs/design/2026-10-26-website-type-system.md` (superseded note), `site/src/components/Fold.tsx`.
