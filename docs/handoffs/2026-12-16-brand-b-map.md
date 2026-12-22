# 2026-12-16 · Brand Direction B on the map, public station numbers, unknown weather

Branch `feat/brand-b-map`, based on `cca4c96` (draft PR #7 redlines). Local commits only; nothing pushed or deployed.

## What changed

- **Direction B, "Cartel de playa"** (Daniel's pick, 2026-12-16), from the Direction B half of the brand board.
  - Type: Barlow (reading) and Barlow Condensed 700/800 (instructions, numerals, station numbers), vendored in `web/fonts/` with `OFL-barlow.txt`. They replace Source Sans 3 and Zilla Slab on the map. Poppins was already unused by the map; its files are untouched.
  - Tokens: night `#0D1F2D`, sand `#F3EBDC`, surface `#FFFDF8`, muted `#46525C`, focus `#0B6E99`, 4 to 6 px corners. They live in `web/brand-b.css`, loaded last, which re-points the older `--ink/--paper/--muted` tokens.
  - Beach status card: full-width level band (numeral, "de 5", instruction in condensed capitals, other-language line), then a pattern edge that thickens with level (4/6/9/14/20 px, plain/dots/rules/diagonal/cross-hatch). Under it are the beach name and who and when ("Guía de Caribbean Guard · sin revisión en la playa" / "clima revisado HH:MM hora de Costa Rica (Open-Meteo)"). The old statuscard and its "Guía local" eyebrow are gone from the beach sheet.
  - Station marker: a numbered night pennant with a sand halo. It shows the number from zoom 15; farther out, or with no public number, it shows the lifebuoy.
  - Station card: a night head with a white pennant, "Estación 19 / Chiquita" and a kind line. The "Estado de la estación" eyebrow is removed. The 911 button is the night primary.
  - Legend: the five-pill scale is replaced by the weighted ladder (numeral, pattern, bar). It also shows the dashed "clima sin confirmar" swatch and the pennant.
  - Dock: B headings ("Playas" is a heading now, not an eyebrow), sand forecast box, square pills.
- **Public station numbering.** `docs/data/station-registry.csv` is the partner registry (40 rows). `node tools/build_station_registry.mjs` generates `web/stations.js` (`CGStations`). Pins, sheet titles, marker labels and share links show "Estación NN · Beach" for `installed_reported` and `shown_existing` only. Proposed and unconfirmed places keep their number in the registry and show none. Both `?p=` routers go through `openStationLink()`: `?p=13`, `?p=7`, `?p=est1..est4` all open. Medical pins carry their station's number (medical 1 is 05, medical 2 is 18). The old 1 to 4 medical series is no longer displayed.
- **Bug fix: unknown weather drew as baseline.** When `CGDanger.outlook()` returns `unknown` (stale over 3 h, incomplete, or not yet loaded), the map now shows it:
  - Bands get a pale dashed edge and a lighter fill.
  - The card reads "4 o más", with a dashed frame and a night "CLIMA SIN CONFIRMAR" strip.
  - Map and list pills are dashed with "?".
  - The dock shows a map-wide notice.
  - Unknown keeps the baseline colour as its floor and never a calmer one.
- Asset version 83 to 84, cache `cg-map-v84-brand-b`. The service worker precaches the new CSS, JS and five fonts.

## Changed by Daniel 2026-12-16: the instruction follows the level

The beach instruction is no longer stored per beach. `CGDanger.instruction(level)` picks it from the effective level (baseline plus the storm step; base level on an unknown day, with "o más" and the dashed edge kept). 5 NO ENTRES AL AGUA, 4 SOLO CON GUARDAVIDAS, 3 REVISA ANTES DE ENTRAR, 1 and 2 IGUAL, TEN CUIDADO. The lifeguard clock still turns SOLO CON GUARDAVIDAS into the off-duty line while a post is closed. The `class` field is gone from `ZONES`.

| Beach | Level | Old instruction (stored) | New instruction (from level) |
|---|---|---|---|
| Puerto Viejo (salsa-brava) | 2 | NO ENTRES AL AGUA | IGUAL, TEN CUIDADO, then restored to NO ENTRES AL AGUA by the no-swimming override (part 4) |
| Chiquita | 5 | REVISA ANTES DE ENTRAR | NO ENTRES AL AGUA |
| Playa Negra | 3 | IGUAL, TEN CUIDADO | REVISA ANTES DE ENTRAR |
| Playa Grande, Manzanillo (unassessed) | 4, 3 | Sin guía local revisada | SOLO CON GUARDAVIDAS, REVISA ANTES DE ENTRAR |
| Cocles, Punta Uva | 4, 2 | unchanged | unchanged |

Knock-on effects for CG to review:
- In a storm every beach also moves up one instruction (Cocles 4 to 5 now reads NO ENTRES AL AGUA, guard or not).
- Superseded by part 4: Puerto Viejo's "Prohibido nadar" copy now drives a no-swimming override.
- The swim advisory (`CGAdvisory`) reads the derived class, so Puerto Viejo no longer triggers "standing no-swim" and Chiquita now does.
- The legend ladder now labels every row with its instruction; the note reads "El número es el nivel y la instrucción lo sigue."
- Asset version 84 to 85, cache `cg-map-v85-level-instruction`.

## One marker system (Daniel, 2026-12-16, part 10)

Every point marker is one rounded shield from `CGSymbols.marker(type)` (web/symbols.js). Types differ by size, fill and icon only. Every icon is Phosphor duotone on the 256 grid, so strokes match. Medical moved from a hand-drawn kit to the pinned `first-aid-kit` duotone.

Audit, before and after (widths in px; height is 1.15 x width; overview is below zoom 15):

| Marker | Before | After |
|---|---|---|
| Rescue station (registry and source map) | Square-cut pennant 40 (32 overview), night fill, public number from zoom 15, lifebuoy below | Shield 40 (32), night fill, white outline, white lifebuoy, never a number |
| Station group | Same pennant plus a red 20 px count badge | Same shield, stacked one step behind; count only in the spoken label |
| Proposed station | Pennant, solid grey `#5E6B72` | Shield 40, white fill, dashed night outline, muted lifebuoy. None drawn on the map today, so not in the legend |
| Medical | White disc 40 (32), hand-drawn kit, navy number pill | Shield 34 (28), pale red `#FBE9E7`, red outline and first-aid kit, no number |
| Places: stay, eat, shop, landmark, other | White disc 26, teal icon | Shield 26, white fill, grey outline, ink icon; from zoom 15.5 |
| Trail access | Solid blue disc 24 to 27, white walker | Shield 26, as places; from zoom 14.5 |
| Reference image | White disc 32, image icon | Shield 26, as places; from zoom 15 |
| Your location | White disc 34, location icon | Unchanged: a dot, not a place. Now stacks above everything |
| Beach name pills | Name plus level chip | Unchanged: labels, not markers |
| Signposts | No marker of their own; open through their access point | Unchanged |
| Review pin | Review mode only | Unchanged |

- Station numbers stay in text only: the card title, the beach station list, deep links (`?p=`) and the registry.
- Stacking: Leaflet orders markers by screen y plus an offset, so a place lower on screen used to sit over a station. Rescue now has +20000, medical +19000, places about 0, and your location +30000.
- Legend: the rescue, medical, place and reference rows draw the map's own marker. The access row shows the road swatch plus the access marker. The ladder note reads "Estación de rescate. Su número está en la ficha."
- On the dev navy ground, the night shield reads mostly by its white outline. On satellite imagery it reads as a solid shield. Check it on a phone outdoors.
- Tests:
  - `marker-system.test.mjs`: every point divIcon uses the factory; one shape; no digits; duotone on the 256 grid; proposed dashed and not solid; the legend covers every type.
  - `test_markers.py`: browser checks at zoom 13, 15.4 and 17.2 for one shield per marker, no digits on station pins, safety above places, no places at overview, the size order, proposed not solid, medical distinct, and every drawn type in the legend.
  - `conftest.py` now holds the shared browser fixtures.
  - Mutations: 6 of 6 went red.
- Asset version v94. Screenshots in `build\map\v7\`.

## Quiet back (Daniel, 2026-12-16, part 9)

- Phones (bottom-sheet layout, under 820 px): no visible Volver row. The sheet already owns one history entry, so the system Back gesture closes it; swipe-down, the handle and Escape do too. The handle is now 44 x 5 at 3:1 on white (`#7F97A1`, was `#b7c7cf` at 1.7:1). The back button stays in the DOM, icon only with `aria-label`, visually hidden until keyboard focus, then a 44 px chip top-left.
- Desktop (820 px and up): a 32 px icon-only chevron, top-left, no text. A wide coarse-pointer tablet keeps it too, since the side panel has no handle.
- Space reclaimed: the level band starts 56 px higher on phones and 28 px higher on desktop.
- Tests: `tools/tests/test_sheet_back.py` (pytest plus Playwright, serves `web/` on a local port, refuses outside requests): phone hidden, desktop visible, focused back appears at 44 px and closes, Back gesture and Escape close on both layouts. Mutations: 5 of 5 went red. Asset version v93. Screenshots in `build\map\v6\`.

## Icon tiles, blue tint, softer colours (Daniel, 2026-12-16, part 8)

- Mar y viento tiles are basic iconography: one Phosphor duotone icon (ink), the label, the big number, at most one short word. Oleaje `waves`, Período `timer`, Dirección `arrow-up` turned to the true angle with the shore at the bottom (180 = straight at the beach), Viento `wind` plus a small turned arrow and Hacia la costa / Paralelo / Desde tierra, Ráfagas `wind`, Tormenta `cloud` or `cloud-lightning`. `wind`, `cloud`, `cloud-lightning` were vendored from the same pinned Phosphor revision, with sha256 in the manifest.
- Charts, beach diagrams and the gust bar are gone from the tiles (`seaChart`, `beachDiagram`, `gustMeter`, `stormIcon`, `WIND_STEPS`, `SEA_REL` and their CSS). The 24 h detail stays behind "Pronóstico costero · 24 horas".
- Disagreement is a range ("1.9 a 2.5 m"). Stale shows dashes, muted icons, no arrow angle and the one "Sin datos recientes" line.
- Blocks: beige `#F3EBDC` became `#EEF6FA`, and pills on it `#DCEBF2`, the same two values as the site (hue 229, near the logo's 223). The tint is 1.09:1 against white. Text on the tint: ink 13.6:1, muted 7.3:1, link 5.2:1; on the pill: 12.2, 6.6, 4.7. Its hue is 54 degrees from level 1 (175) and 95 from level 2 (134).
- Chrome, softened: ink `#0D1F2D` to `#192935` (16.8 to 14.9:1 on white), focus/link `#0B6E99` to `#276D92` (5.67 to 5.69:1), 911 `#b3261e` to `#A9372C` (6.54 to 6.42:1).
- Danger palette, 15% less OKLab chroma with lightness held, patterns unchanged:

| Level | Before | White text | After | White text | OKLab L before / after | Chroma before / after |
|---|---|---|---|---|---|---|
| 1 | `#247462` | 5.60 | `#347262` | 5.63 | .506 / .506 | .082 / .070 |
| 2 | `#497329` | 5.57 | `#4E7135` | 5.62 | .508 / .507 | .114 / .096 |
| 3 | `#875900` | 6.07 | `#825B1F` | 6.06 | .502 / .501 | .106 / .091 |
| 4 | `#b14b1d` | 5.39 | `#A8532F` | 5.33 | .540 / .540 | .145 / .122 |
| 5 | `#ad2439` | 6.80 | `#A33440` | 6.73 | .492 / .492 | .172 / .146 |

  The ladder's lightness order is the same before and after. The ladder was never ordered by lightness (all five sit near L .5, so white text reads on each); the numeral and the pattern carry the order, as before.
- Tests: `sea-tiles.test.mjs` rewritten for the icon tiles (icons present per tile, range on disagreement, stale dashes plus one line, arrow angle, lightning icon), `palette-and-tint.test.mjs` (new: white on every level 4.5:1 or more, lightness order, hue held, chroma not raised, patterns present, tint near-white, logo hue, far from levels 1 and 2, text contrast on it), `symbols.test.mjs` (42 kinds, the three new icons path for path). Mutations: 5 of 5 tile guards and 2 of 2 colour guards went red. Asset version v92. Screenshots in `build\map\v5\`.

## Graphics polish (v4 review, 2026-12-16, part 7b)

- **Beach diagrams** now have white crest lines square to the swell's travel (spacing grows with period) or dashed stream lines along the wind. They also have a darker sand band, a 2.5 px shoreline, and a 5 px arrow with a solid head. Onshore, the head lands on the shoreline; offshore, the arrow leaves from it; along the shore, it runs mid-sea. A small north arrow sits top right. Wind arrow length steps with speed: 16, 24, 32 or 40 (cut at 10, 20 and 30 km/h). With no data, only a dashed grey shoreline shows, no sea.
- **Charts**: a 2.25 px line over an 8% fill, a 5 px "ahora" dot, the peak label in bold ink, and a left gutter scale ("0" and the top value) with a faint top gridline, so a flat Período reads as steady.
- **Ráfagas**: an 18 px bar labelled with plain numbers: the gust with its unit above its end, the steady wind under its end.
- Tests cover each of these. All 6 deliberate breaks I tried were caught: sea on stale, fixed wind length, crests ignoring period, floating arrow, no scale, the word on the bar. Asset version 91. Screenshots: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\v4b\`.

## Mar y viento graphics, one Fuentes y datos, beige blocks (Daniel, 2026-12-16, part 7)

- **Tiles carry meaning in the graphic, no captions.** Every tile is label, big number, graphic. Oleaje and Período: a 24 h chart (2 px ink line, zero-based), a dashed "ahora" marker, and the next peak labelled with value and time when it beats now. Dirección del oleaje and Viento: a top-down beach (sea, shoreline, sand) with an arrow at its true angle to this shore; the one-word label stays on Dirección. Ráfagas: a meter on a fixed 0 to 50 km/h track, dark bar the steady wind, lighter run the gust reach. Tormenta: a cloud with a bolt, a plain cloud, or a dashed cloud when unknown.
- **Uncertainty without words.** Models disagree: the number becomes a range and the chart draws a band from the lower model to the higher; split directions draw a wedge. Stale: dashes, empty graphics and one visible line, "Sin datos recientes". That is the only text the block shows besides "Cargando" while loading.
- **One sources disclosure.** "Fuentes y datos" (was "Fuentes y revisión") at the bottom of both beach sheets holds `renderSourcesData`: verdict source, base level (and storm/unconfirmed effect), each wave model with its update time or "sin datos recientes", wind source, agree/disagree with the margins and per-model values, swell bearing vs the beach, guard-report validity, and the offshore/rip caveat. It re-renders with the tiles. Its Detalles and the Mar y viento Detalles are gone.
- **Beside the verdict: only the time** (Daniel's decision, same round). `verdictProv` renders "Actualizado HH:MM" / "Updated HH:MM", small and muted, from the last weather fetch; "Sin actualizar" if nothing was fetched, never an invented time. "Sin revisión en la playa" or "Revisado por X · fecha", the source and the base level are the first items of Fuentes y datos. A current guard report keeps its own signer and times inside Hoy en la playa (`m390-report-1-top`). `verdictWho` is gone.
- **Beige blocks.** `--b-sand` is the board beige `#F3EBDC` again, used only for tiles, cards and grouped blocks; pages and sheets stay white. The ES/EN pill keeps `#F3F5F6`.
- **Tests**: `sea-tiles` rewritten to properties (anatomy, range plus band, peak label, stale dashes plus exactly one line, true-angle arrow, wedge, gust scale, storm states, every source named in Fuentes y datos). `quiet-provenance` became `verdict-line-and-sources`. 8 of 9 mutations went red; the ninth was a no-op mutation, not a gap.
- Decimals stay "1.9" to match the rest of the map (the brief's example used "1,9"; changing it is app-wide). Asset version 90, cache `cg-map-v90-sea-graphics`. Screenshots: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\v4\`.

## Softer, less text at once (Daniel, 2026-12-16, part 6)

- **Top bar is white.** The logo sits on it with no box (the PNG's own alpha). ES/EN is one small grey segmented pill (32 px, the pressed side white). 911 is a compact red pill (`#b3261e`, white text, 6.5:1), still "911 Emergencia" on desktop. Every top-bar control keeps a 44 px hit area through an invisible `::after` box centred on it; checked with `elementFromPoint` 21 px above and below each centre. The bar's padding still adds `--safe-top`: with 47 px simulated the controls sit below it and the bar grows white (`m390-9-topbar-safe-area-47`).
- **No beige.** `--b-sand` is now the cool grey `#F3F5F6`, `--b-surface` and the old `--paper` are `#FFFFFF`, `--b-tint` and `--b-rule` are cool greys. The safety card, sea card, warm `#fffefa` sheets and the unknown-weather swatch went with them. The basemap tiles are untouched.
- **No hairlines** in the sheet, dock or legend: the region-label rule, the beach-help and zone-lower rules, the safety card outline, the list row dividers, the dock row rule and the legend `key-data`/layer rules are gone. Controls keep their own outlines (Cómo llegar, scroll cue). A DOM sweep of visible borders in `#sheet` and `.dock` now lists only those.
- **Who and when, one line.** `verdictProv` renders `verdictWho` plus the weather-check time ("Sin revisión en la playa · 13:08", "Revisado por X, fecha", storm and unconfirmed said in the same line). Source, base level, model and time zone sit in a "Detalles" disclosure (`quietDetails`: native `<details>`, chevron row, no border, only the chevron rotates). An open Detalles survives the minute re-render.
- **Tiles say only what matters.** A tile caption shows only for "Los modelos no coinciden", "Solo 1 modelo respondió", or a missing value. Agreement, per-model numbers, bearings, gust peak, the line legend and "calculado mar adentro" moved into the Mar y viento Detalles. When the whole group is stale, one visible warning replaces six per-tile captions, and the short line says "sin datos recientes".
- **Tests**: `tools/tests/quiet-provenance.test.mjs` (new, 5) tests the markup a reader sees with every disclosure body removed. `sea-tiles` now asserts properties: agreement adds no caption but keeps per-model numbers in Detalles; disagreement and one-model stay visible; no stale number anywhere. 6 of 6 mutations (who folded, time dropped, disagree folded, stale warning removed, one-model silenced, agree caption back) go red. Writing them caught a real bug: tile notes were collected after Detalles was assembled.
- **Full-height corners** (v3 review): the sheet and the beach list square their top corners at full, where they meet the white bar; rounded corners there showed the dark map as two wedges. Peek and half stay round. `tools/tests/full-stop-corners.test.mjs` (new) goes red with the rule removed.
- Asset version 89, cache `cg-map-v89-softer`. Screenshots: `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\v3\`.

## One shown status for every surface, guard raise, "No prevista" (2026-12-16, part 5)

- **`shownStatus(id, status)`** in `web/index.html` is the one function every status surface calls. It returns the instruction `key`, the level number, and a `tone`: the level whose colour, pattern and weight draw the status, never milder than the instruction (NO ENTRES draws as 5). Surfaces that read the tone: the map band (`bandStyle`), the dock pill and the pin label (`ratingBadge`), the beach list row, the safety block (`ratingColor`) and the sheet band (`ratingDetail`). The zone stroke and the advisory read the key through `beachClass`. The legend ladder is a fixed 1 to 5 scale and shows no beach status.
- **Puerto Viejo** is now red on the map band, the pin label, the dock pill and the list. The pill keeps "2/5" with a stop mark (a ring with a bar), so a red 2 cannot be misread as a 5. The mark sits on the corner in the list and beside the pill on the map label.
- **Guard reports raise, never lower.** A signed, current report with `notice:"no-swim"` raises the instruction to NO ENTRES AL AGUA with the same treatment as the no-swimming override. The number stays, labelled "nivel base N de 5", with "Reporte de guardavidas de hoy" as the reason. `care` and `normal` never change the instruction, and an expired report changes nothing. `refreshBeachRatings` now keys on every beach's shown instruction, so a report expiring re-renders every surface on the next minute tick.
- **Storm tile**: a bare "NO" read as an all-clear. It now says "No prevista" / "Not forecast" at the same size, with the caveat line under it.
- **Tests**: `tools/tests/status-surfaces.test.mjs` walks every surface for every beach, in baseline, storm and unknown weather, with and without a guard report. It fails if any surface is milder than the instruction shown. It fails 3 of 5 on `e546484` (Puerto Viejo's pill, list row, map band, pin label and safety block were all drawn at 2). With the guard clause removed, the raise test fails. The band test in `legend-map-continuity` used to assert Puerto Viejo's storm colour was level 3; that was the inversion, and it now asserts 5.
- Screenshots retaken in `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\v2\`: all normal, disagree, stale and report sets (the report fixture is now `no-swim` with a red flag, to show the raise), plus `m390-puerto-viejo-peek`, `m390-dock-list` and `d1440-puerto-viejo`. Asset version 88.

## No-swimming override (Daniel, 2026-12-16, part 4)

A beach Caribbean Guard marks as no swimming always shows NO ENTRES AL AGUA, whatever its level, and always triggers the standing "no swimming" swim advisory. The level still drives the instruction on every other beach.

- Data: `CGDanger.prohibited` in `web/danger.js`, next to the levels. Each entry carries `source` and `on`. `CGDanger.instruction(level, id)` returns `no-swim` for a flagged beach.
- Band: the level number stays (Puerto Viejo still shows **2**). The band switches to level-5 colour, pattern and weight, and adds a line: "Prohibido nadar en esta playa · nivel 2 de 5".
- Copy checked, every beach's why, facts and caveats in both languages, for "prohibido", "no nadar", "no apto" and their English equivalents:

| Beach | Wording found | Flagged |
|---|---|---|
| Puerto Viejo (salsa-brava) | facts: "Prohibido nadar. Solo surfistas con experiencia" / "No swimming. Experienced surfers only" | **Yes** |
| Punta Uva | caveat: "No entres al agua en esa punta" (the east channel only) | No: one channel, not the whole beach |
| Chiquita | caveat: "Con marea baja esta playa no es un lugar para entrar al agua" | No: low tide only, and already level 5 |
| Playa Negra, Cocles, Playa Grande, Manzanillo | none | No |

- The dock pill and map band were still level-coloured here; fixed in part 5.
- Test: `tools/tests/prohibited-override.test.mjs` finds prohibited beaches from their own whole-beach copy, not from the flag. Under baseline, storm and unknown weather, each one must show no-swim in the band and on the dock card, a level-5 band, its level number, and the standing advisory. It fails 2 of 4 tests on `5f90da6` (12 findings: instruction, band, card and advisory). `instruction-follows-level` now expects no-swim for flagged beaches.
- Screenshots: `m390-26` (peek), `m390-27` (full) and `m390-28` (advisory open) in `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\`. Asset version 87.

## Beach sheet rebuilt after the BeachLens review (2026-12-16, part 3)

New order under the level band: **Hoy en la playa**, **Mar y viento**, **Estaciones en esta playa**, then the existing safety details, rip escape copy and Llamar al 911. The 24 h regional instrument left the beach sheet; a "Pronóstico costero · 24 horas" link opens it.

- **Hoy en la playa** uses the existing `today{notice,by,org,at}` schema, plus optional `flag` (red, yellow, green, purple) and `note{es,en}`. It sits above the model data with who signed it, when, and when it stops being valid. A flag gets its own line. A report lasts 12 h (`TODAY_VALID_HOURS`). An expired, future-dated, unsigned or unknown-notice report never renders as current. **No reports ship**: all five `today` fields are still `null`. How CG adds one: `docs/guard-report-how-to.md`.
- **Mar y viento** is a 2-column grid of six tiles that all share one layout. The tiles are Oleaje, Período, Dirección del oleaje, Viento, Ráfagas and Tormenta eléctrica próximas 3 h. Each has a 24 h trace that leaves gaps where data is missing. Swell and wind direction are read against each beach's shore normal ("de frente / de lado / desde tierra", "hacia la costa / paralelo a la costa / desde tierra", cut at 60 and 120 degrees). The tiles carry no level words and no danger colours. One provenance line sits on the group. When data is stale the tiles show dashes and "sin datos recientes", never old numbers.
- **Shore normals**: derived by `tools/shore_normals.mjs` from each beach's shoreline (principal axis) and oriented toward its offshore line in `coast-bands.geojson`. Recorded in `web/seastate.js`: Playa Negra 12, Puerto Viejo 329, Cocles 38, Chiquita 15, Punta Uva 351, Playa Grande 35, Manzanillo 338. The test recomputes them.
- **Model spread**: MFWAM (`meteofrance_wave`) and GFS-Wave (`ncep_gfswave025`) each have their own request inside the existing `allSettled`, on the same 15 min cadence. Both ids were verified live on 2026-12-16. ECMWF WAM (`ecmwf_wam025`) is left out because it returned null for every swell field at this point. Tolerances are 0.5 m, 2 s and 45 degrees. Past them the tile shows a range and "Los modelos no coinciden". If one model fails, the tile shows the other with "Solo 1 modelo respondió". On 2026-12-16 the live period already disagreed: 7.6 s against 9.8 s.
- **Stations**: the public registry numbers for that beach, each opening its station sheet. Hours come from `POSTS` where known; every other station says "Horario sin confirmar".
- **Levels are unchanged.** Swell and wind move no level. The formula, the calibration plan (8 to 12 weeks of guard logs, scored on hit and false-alarm rates) and the raise-only rule are in `docs/design/2026-12-16-rip-risk-hypothesis.md`.
- Asset version 86, cache `cg-map-v86-beach-sheet`; `seastate.js` is precached.
- Screenshots (390x844 and 1440x900; normal, disagree, stale, report; plus EN and one-model-failed) are in `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\v2\`. The report state uses an injected fixture, and the model states use saved Open-Meteo answers served by Playwright. Neither ships.
- Tests: `tools/tests/sea-tiles.test.mjs` (18). Seven mutations of the guards (expiry, future date, single-model agreement, shore-relative cut, two freshness checks, storm gap) each turn it red.
- Settled in part 5: a current guard report can raise the band, never lower it. Open for CG: the 12 h validity is still a placeholder for the real shift length; station hours other than Estaciones 19, 23 and 24.

## Why

- Daniel approved **public station numbers today (2026-12-16). This supersedes AJ's 2026-11-04 request** for no public numbering. The code comment beside `POSTS` records it.
- Daniel's rule: stale defaults to unknown, never safe, and a missing state is a visible warning, not a blank. Before this, an unknown day was pixel-identical to a checked one.

## How to verify

- `npm run check:map`: PASS.
- `node --test tools/tests/`: 118/118 pass, including `instruction-follows-level.test.mjs` (every beach x baseline/storm/unknown: rendered instruction equals tier(level); it fails 4 of 5 on `b8caad9`).
- It also includes `station-numbering.test.mjs` (every old alias resolves and opens something on the map, every registry id exists in the data, and stations.js matches the CSV) and `unknown-weather.test.mjs`.
- Mutation proof: run against `cca4c96`'s `index.html`, `unknown-weather` fails with "unknown must not render as baseline".
- `npm run dev:map`, then http://127.0.0.1:5174/. Try `?z=cocles`, `?p=13`, `?p=est2`, and the Leyenda.
- To see unknown, block `api.open-meteo.com` and `marine-api.open-meteo.com` in devtools.
- Screenshots at 390x844 and 1440x900 are in `C:\Users\danie\scratch\2026-12-16\caribbean-guard\build\map\`. They were taken with the service worker blocked and the cache busted.

## What's left

- Level and instruction disagreement: settled by Daniel 2026-12-16, see above.
- The board writes "TEN CUIDADO IGUAL"; the map keeps "IGUAL, TEN CUIDADO", the 2026-09-17 local-word-order fix (hat 2). Confirm which one wins.
- The sheet has two stops (peek, full) by design (`sheetStop` folds `half` into `full`). The dock has min, rest and full. No third sheet stop was added.
- Registry beach names are used verbatim ("Salsa Brava", "Chiquita"), while the map calls the zone "Puerto Viejo". Align them in the CSV if wanted.
- Satellite tiles do not load in local dev (navy ground in the screenshots), so pennant and dash legibility on real imagery is unverified. Check it on a phone in sun.
- The top bar is only re-cornered and re-typed. The B app bar (night bar, white logo plate) was not built.
- `site/` was not touched. The website still uses Direction A type.
- Pre-existing and unrelated: `python -m pytest tools/tests` has 2 failures in `test_coastline.py` (`osm_coastline.remove_offset_loops` is missing at `cca4c96`).

## Files touched

`web/index.html`, `web/brand-b.css` (new), `web/stations.js` (new, generated), `web/sw.js`, `web/coastal.css`, `web/coastal-panels.css`, `web/fonts/Barlow*.woff2` + `OFL-barlow.txt` (new), `docs/data/station-registry.csv` (new), `web/symbols.js`, `web/icons/phosphor-duotone/` (wind, cloud, cloud-lightning), `tools/tests/palette-and-tint.test.mjs` (new), `tools/tests/symbols.test.mjs`, `tools/build_station_registry.mjs` (new), `tools/tests/station-numbering.test.mjs` (new), `tools/tests/unknown-weather.test.mjs` (new), `tools/tests/beach-labels.test.mjs` and `tools/tests/legend-map-continuity.test.mjs` (harness stubs for the new helpers). Beach sheet: `web/seastate.js` (new), `web/forecast.js`, `tools/shore_normals.mjs` (new), `tools/tests/sea-tiles.test.mjs` (new), `docs/design/2026-12-16-rip-risk-hypothesis.md` (new), `docs/guard-report-how-to.md` (new), `tools/tests/motion-review.test.mjs` (stub). Level rule: `web/danger.js`, `tools/tests/instruction-follows-level.test.mjs` (new). Softening: `tools/tests/quiet-provenance.test.mjs` (new). Screenshots `m390-20` to `m390-25`.
