# G01 WebGL and Canvas comparison experiment

This standalone experiment reads the G00 release-WASM terrain replay for seed 12345, minute 488. Both implementations use the same 25 chunks, every second lattice sample, 1,681 shared vertices, 3,200 triangles and six observed downstream links. The WebGL experiment uses a Three.js orthographic camera with a projected heightfield mesh. The Canvas experiment fills projected triangles in the same depth order. Colors and river lines are diagnostic. Both preserve the water classification on Core chunks. The rectangular lake and line-like river remain visible.

The WebGL picking path intersects the actual mesh with a camera ray. The Canvas path checks the projected triangles in reverse paint order. Both interpolate the same Core terrain samples once a face is picked. Default view and a second panned, zoomed view were sampled at known projected face centers. All 88 points at 412×915 and all 102 points at 1440×900 were picked by each method. Maximum 3-coordinate error was below 1.4e-15 in the CPU readback, where x/y are in chunk units and elevation is normalized. This checks projection consistency at face centers. Edge conditions, values between the decimated samples and real app hit targets still need testing.

## Chromium measurements

Headless Chromium 156 on Linux used SwiftShader, DPR 1 and identical camera motion for each path. Eight warm-up frames were excluded and 32 frames recorded per trial. Submission measures CPU time inside the draw call. Frame interval measures requestAnimationFrame cadence and includes scheduling and software rendering effects. Neither measures GPU completion directly.

| Viewport | Path | Submission p95 | rAF interval p95 |
|---|---|---:|---:|
| 412×915 | Canvas | 11.9 ms | 50.0 ms |
| 412×915 | WebGL | 0.6 ms | 49.9 ms |
| 1440×900 | Canvas | 19.8 ms | 50.0 ms |
| 1440×900 | WebGL | 0.6 ms | 83.4 ms |

[Raw measurements](metrics.json) · [Mobile Canvas](412-canvas.png) · [Mobile WebGL](412-webgl.png) · [Desktop Canvas](1440-canvas.png) · [Desktop WebGL](1440-webgl.png)

WebGL reduced CPU submission time in this run. Software-rendered desktop cadence was worse than Canvas and mobile cadence was similar. The subsequent order-balanced runs cover boundary picking, resize and context disposal. Canvas is now the working reference for the next standalone experiment. The production renderer selection remains gated. [Decision and follow-up evidence](DECISION.md). The recording is isolated from the product and leaves the G00 acceptance gate in place.

## Reproduction

From the repository root with the existing Web dependencies installed, serve the repository over HTTP using `python3 -m http.server 4183 --bind 127.0.0.1`. Open `http://127.0.0.1:4183/docs/graphics-v4/evidence/g01/`. The page supports renderer selection, drag and scroll zoom. Run the same URL through `node docs/graphics-v4/evidence/g01/browser.mjs URL /usr/bin/chromium /tmp/g01-metrics.json` to repeat the screenshots and measurements.
