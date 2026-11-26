# G00 scene and asset follow-up

The follow-up used Chromium 156 and the unchanged app source on the local Vite dev server. The runtime came from the checksum-verified release already used in the production baseline. The test used the normal seed-replay, pause, speed, recenter, and camera controls. The adapter observed the live store and called the original field draw before sampling its view and cache sizes. Capture times reflect the frame that was actually observed.

| Scene | Core evidence | Capture |
|---|---|---|
| River and relief | Seed 12345, minute 488, center (-26, -18). Six downstream links in the local five-by-five chunk window. Detailed elevation range 0.112782. | [PNG](river-and-relief.png) |
| Settlement | Seed 12345, minute 1487, center (-24, -18). One operational SleepingPlace and one WorkSurface under construction at Core grid coordinates in the trace. | [PNG](settlement.png) |
| Plains | Seed 8, minute 483, center (-14, -13). Plains biome at the camera center with 27.2% Core forest coverage and 43.6% grass coverage. The neighborhood includes water and other biomes. | [PNG](plains.png) |
| Snow and coast | Seed 6, minute 483, center (32, -28). Core reports Snow at 0.88°C. The observer reached the coast by panning from the normal seeded spawn. The HUD displays snow and flakes are visible over the water. | [PNG](snow.png) |

The river trace shows the colored stroke extending into the rectangular lake, with abrupt gaps where foreground canopy covers some stretches. The settlement screenshot shows the worksite separately from the usable sleeping place. The coastal capture shows multiple right-angle shoreline steps. These are baseline defects and observations for later milestones.

[Hydrology and settlement trace](observed-scenes.json) · [Plains trace](plains-observer.json) · [Snow trace](snow-observer.json) · [Core snow-site search](snow-regions.jsonl)

The hydrology/settlement trace records 56 instrumented draws, including zoom-out, progression and recenter. The sampled cache sizes were constant at 112 terrain canvases, 20 sprites, 12 plant variants, four motion sheets and four tracked resident positions. The raw view includes chunk center, local pan, buffer dimensions and requested zoom. The field projection clamps the requested .55 zoom to .6. These short cache observations complement the earlier 601.8-second timing run. Long-run layout-cache accounting, memory stability and disposal across renderer switches are still open.

Chromium decoded and rasterized all 45 shipped field images, including the 20 SVG fallbacks. Every image had visible pixels. The 20 WebP crops excluded zero fully opaque pixels, with a maximum discarded alpha mass of approximately 0.00501% per image. Actual fallback activation and visual anchor fit remain separate checks. [Per-asset measurements](field-alpha.json)

## Reproduction

From the repository root, stage the verified release JS/WASM under `web/public/runtime/`, then start `npm --prefix web run dev -- --host 127.0.0.1 --port 4173`.

- `node docs/graphics-v4/evidence/g00/observed-scenes.mjs 'http://127.0.0.1:4173/?view=2.5d' /usr/bin/chromium /tmp/lifelens-hydrology/unused.png`
- Run the same command with output `/tmp/lifelens-plains/unused.png` and final argument `plains`, or output `/tmp/lifelens-snow/unused.png` and final argument `snow`.
- `node docs/graphics-v4/evidence/g00/field-alpha-browser.mjs http://127.0.0.1:4173/launch.html /usr/bin/chromium /tmp/lifelens-field-alpha.json`
- With the verified runtime in the production build's `web/dist/runtime/` folder, run `node docs/graphics-v4/evidence/g00/follow-up/snow-region-search.mjs` for the separate real-Core site search.
