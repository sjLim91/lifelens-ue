# Production 2.5D terrain acceptance, 2026-11-30

Chromium restored real Core snapshots in the production observer with the default elevation mesh. The scenarios cover seed 8 coast and ocean, seed 12345 river and meadow, and seed 2 lake and highland. Wide, initial and close captures were taken at 360×800, 412×915, 915×412 and 1440×900 across the test matrix. Wheel input changed zoom. In the compact coastal and landscape river cases, the actual observer action moved the viewport one chunk east before a second mesh test. [Visual comparison](zoom-overview.jpg) · [Driver](../field-terrain-browser.mjs)

All 7,533 close, wide and streamed picking probes matched the projected triangle coordinates to within 6.36e-14 world units. Across 2,928 shared-vertex observations, neighboring chunks had zero observed screen offset in both streamed cases. This measures projected geometry. The screenshots still show angular water edges and thin channel artifacts. Pan coverage consists of one streamed move in each of two viewports, not continuous tracking through arbitrary terrain.

| Run | Duration | Mean rAF/s | Frame interval p95 | Canvas draw p95 | Texture cache |
|---|---:|---:|---:|---:|---:|
| Seed 2, 412×915, close, 1× | 605.12 s | 35.28 | 66.7 ms | 55.2 ms | 55 |
| Seed 8, 360×800, wide after streaming, 1× | 60.05 s | 54.05 | 33.3 ms | 17.7 ms | 66 |

The sustained run advanced Core from minute 490 to 7750 and recorded zero page exceptions. Its 41 samples retained 185 visible triangles and 55 texture-cache entries. Sampled JS heap was 27.0–62.5 MB and finished at 28.8 MB. This metric excludes some native and decoded-image allocations. Software Chromium on a desktop host emulated the viewport sizes. Physical-device and GPU measurements are outside this evidence.

The sustained test met the suggested average cadence and exceeded the 50 ms p95 limit. G02 final acceptance remains open. The coast short run is a separate workload and does not replace the prolonged result. Visual acceptance remains open for water boundaries, snow/night coverage and broader streaming.

- [Coast 412×915](seed-8-mobile.json) · [Coast 360×800](seed-8-compact.json)
- [River 1440×900](seed-12345-desktop.json) · [River 915×412](seed-12345-landscape.json)
- [Lake and highland 1440×900](seed-2-desktop.json) · [Sustained mobile measurement](seed-2-mobile-sustained.json)

## Projected ground cache follow-up

The 412×915 software Chromium run on seed 2 recorded 29,258 rAF callbacks in 605.17 s (48.35/s). Frame interval p95 was 33.4 ms and Canvas draw p95 was 47.1 ms. Both cadence targets passed for this sampled workload. Core advanced from minute 483 to 7744 with zero browser exceptions. All 41 samples held 185 visible triangles and 55 cached textures. Sampled JS heap ranged from 24.7 to 63.6 MB and finished at 43.5 MB. Retained heap and native Canvas memory were outside this measurement. Both the projected ground cache and the water footprint fix were present relative to the baseline above. [Sustained run](static-ground-mobile-605s.json)

Coast seed 8 and river seed 12345 completed wide, initial, close, and streamed views. The close and wide tests ran at effective zoom 3.6 and 0.88 respectively. Shared mesh vertices stayed at zero observed screen offset. Physical-device performance and broader environmental coverage remain open. [Zoom and stream captures](static-ground-zoom.jpg) · [Coast geometry](static-ground-coast.json) · [River geometry](static-ground-river.json)

The same run sampled 433 live Core snapshots between world minutes 2419 and 7615. The field motion selector returned idle, sleep, craft, wash, gather, work and build. The census measures Core directives and selector output. Remaining action families still need live scene captures. [Action census](../../g00/coverage/field-live-action-census.json)
