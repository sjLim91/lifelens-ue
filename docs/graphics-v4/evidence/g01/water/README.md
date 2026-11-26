# Canvas hydrology experiment

At seed 12345, minute 488, the comparison uses the same 3,200 terrain triangles, 128 standing-water triangles, four observed shore edges and six directed downstream edges. Shore color blends from the observed shallow edge inward across the existing water faces. The rendering keeps the chunk footprint and does not infer a shore at the replay boundary where the neighbor is unknown. The exterior outline still follows Core chunk boundaries.

Each drawn stream or river follows 17 height samples interpolated along the original downstream edge over the shared terrain triangles. The wider drawn reaches distinguish rivers from streams. Widths are rendering parameters. River paint clips out of existing standing-water triangles at a lake or ocean junction while the full observed graph remains available. This prevents the drawn reach from continuing as a stripe across the lake. No extra downstream edges or change to Core classification are involved.

Headless Chromium captured baseline and refined Canvas views at 412×915 and 1440×900 at the same wheel zoom. Across the four trials, all 3,040 coordinate checks passed in the default and transformed views. The browser checked that both variants used the same water face count, confirmed shore edges and directed links. All six reaches had 17 finite samples and matched their recorded start and destination. Measurements are single ordered trials, so observed timing differences do not establish a performance gain. [Raw browser results](metrics.json)

| Viewport | Baseline | Refined |
|---|---|---|
| 412×915 | [Screenshot](412-baseline.png) | [Screenshot](412-refined.png) |
| 1440×900 | [Screenshot](1440-baseline.png) | [Screenshot](1440-refined.png) |

The prototype still shows straight outer lake boundaries and visibly geometric river reaches. It covers a single fixture and leaves production hydrology, natural shore silhouettes and multi-region acceptance open. WebGL remains the original diagnostic comparison, while the refined water is implemented on Canvas.

Run the isolated page at `http://127.0.0.1:4186/docs/graphics-v4/evidence/g01/` from a repository-root Python HTTP server. Add `?water=baseline` to inspect the previous Canvas water. To rerun verification, use `node docs/graphics-v4/evidence/g01/water-browser.mjs URL /usr/bin/chromium /tmp/water-metrics.json`.
