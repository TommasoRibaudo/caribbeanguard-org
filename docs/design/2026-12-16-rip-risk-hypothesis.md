# 2026-12-16 · Rip-risk hypothesis for this coast (NOT LIVE)

**Status: hypothesis.** Nothing here runs in the map. Swell and wind do not change any danger level or instruction. The beach sheet shows them as raw context only ("Mar y viento"). This file records what a model-driven raise could look like and what has to happen before it can ship.

Sources: the BeachLens teardown and the weather criteria review of 2026-12-16 (`scratch/2026-12-16/caribbean-guard/beachlens/beachlens-teardown.md`, `.../weather/weather-criteria-and-sources.md`). The structure comes from the published Florida checklist (Lascody 1998, after Lushine 1991). The cut points are Florida's, converted to metres. They are starting values only.

## The rule that never changes

The model can only **raise** a beach above the guards' baseline. It can never lower it and never create a calm reading. Stale or missing inputs mean `unknown`, as `CGDanger.outlook()` does today, never baseline.

## Formula

Inputs come from the marine and weather requests the map already makes: swell height H (m), swell period T (s), swell direction, wind speed and direction. Per beach: `shoreNormal` (the bearing the beach faces, now recorded in `web/seastate.js`), `reefFactor` (0 to 1, set by guards, not yet measured) and the existing `base` level.

```
dir       = max(0, cos(swellFrom - shoreNormal))            // 1 = head-on, 0 = 90 deg off or more
Hf        = 0 if H<0.3 | 0.5 if <0.6 | 1.0 if <0.9 | 2.0 if <1.5 | 3.0 if <2.5 | 4.0 above
Tf        = 0 if T<7   | 0.5 if <9   | 1.0 if <11  | 2.0 if <13  | 3.0 above
swellTerm = (Hf + Tf) * (0.5 + 0.5*dir) * (1 + reefFactor)
windTerm  = 0.5 if onshore wind component > 25 km/h else 0  // trades blow most days: low weight
score     = swellTerm + windTerm
raise     = 0 if score < 2 | 1 if score < 4 | 2 if score >= 4
level     = min(5, base + raise + stormRaise)               // never below base
```

The instruction would follow the raised level, as it already does for the storm step (`CGDanger.instruction`).

## Why the Florida numbers may be wrong here

- This is a trade-wind coast that faces north-east, so the wind is onshore most days. A strong wind term would almost always be on.
- These are reef breaks. Rip channels sit where the reef puts them, not on moving sandbars, so direction and reef geometry probably matter more than height.
- The coast is microtidal, so the tide term is dropped.
- The model cells are 8 to 25 km across and about 16 km offshore. They cannot see reef-scale refraction.
- On 2026-12-16 the models disagreed by about 2 s on swell period (MFWAM 7.6 s, GFS-Wave 9.8 s). That alone moves `Tf` by a step.

## Calibration plan

1. Guards log every day for each beach: rescues, the number of rip channels they saw, and a four-step rating in their own words.
2. Keep the log for **8 to 12 weeks**, with the model inputs stored beside each day (both wave models, wind, storm codes).
3. Score the formula against the log the way Lascody did. **Hit rate** (Probability of Detection) is the share of rescue days the formula raised. **False-alarm rate** (False Alarm Ratio) is the share of raised days with no rescue and no rip seen.
4. Move the cut points until the guards accept both numbers. Record the accepted numbers and who accepted them.
5. Nothing model-driven reaches the public until the guards sign off. Until then the map shows raw values only.

## What would ship, once calibrated

- A raise shows on the level band with the model and data time on the provenance line. The band also says "Los guardavidas en la playa deciden".
- A current guard report in "Hoy en la playa" still outranks it.
