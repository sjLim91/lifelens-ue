# G00 baseline coverage and outstanding decisions

Verified remote `main` is still `4b2039780aa39c6bc0580f6519875751bcc74093`. The [inventory](../../../AUDIT_INVENTORY.csv) now contains 705 baseline blob identities and a baseline handling decision for each row. Renderer families record the route, named callable where available, risk and targeted existing regression. The inventory explicitly preserves the two renderer modules absent from the application-entry graph because QA still references them. The broad test/tool inventory distinguishes an observed baseline regression entrypoint from a fixture or separate review helper. These dispositions preserve existing behavior and do not constitute per-file behavioral acceptance.

## Provenance and GLB origin

The [asset decision ledger](asset-origin-decisions.json) records the shipped field sources by blob history and PR, the GLB receipt terms and the Natural Earth land-mask revision. The restored [PR descriptions](field-origin-prs.jsonl) establish the 20 SVG replacements, 20 primary WebPs and resident-sheet introduction history. They supply no explicit reuse terms for the field images. The existing field remains usable as the baseline, with new V4 reuse pending an owner-provided source or license record. The Natural Earth file exactly matched the pinned public-domain upstream bytes.

The [rest bounds](glb-rest-bounds.json) use decoded positions, node transforms, bind matrices and skin weights in the default scene for all 24 staged or tracked GLBs. The scene origin lies between 0.005912 asset units below and 0.056054 units above each model's rest minimum Y. A targeted browser run reproduced the offline bounds for `character.glb` to within 1.4×10⁻⁸ per coordinate. The initial all-model browser pass hit an evaluation timeout after the first model. The numeric bounds are independent of runtime scale, ground correction, animation and IK. Dynamic foot/paw contacts and bed anchoring still require visual review. [Browser cross-check](glb-browser-crosscheck.json)

## Baseline geometry

[Real Core replay sample](terrain-12345-488.json) contains the actual 17×17 elevation lattices in the five-by-five observation window for seed 12345 at minute 488. Two independent replays produced byte-identical save hashes and identical terrain data. Read-only inspection left the saves unchanged. All 40 adjacent boundary pairs matched at all 17 shared samples. Four pairs span a textured lake-to-land boundary.

Using the actual wide-view camera from the prior Chromium capture, the sampled shoreline projection would lift those points about 19.47–28.16 pixels relative to the flat .5-elevation projection. This is an analytical comparison using the same Core window and field projection, with the renderer's .002 shore offset. Actual browser evidence remains the rectangular bitmap and flat shore placement. The replay sample and seam comparison can feed identical input to the G01 candidates once the gate is cleared.

## Preserved observer paths

Chromium with SwiftShader opened the region and globe overlays, then returned to the field. The globe issued WebGL draws. [Trace](observer-overlays.json) · [Region](region-overlay.png) · [Globe](globe-overlay.png) · [Field return](field-return.png)

A separate run booted integrated 3D and recorded WebGL scene draws. Forcing the actual `WEBGL_lose_context` extension to lose that context triggered the 2D emergency renderer and called the original Three.js disposal. Three reported 41→0 geometries, with zero textures both times. The live Core seed and population matched across the immediately sampled transition. The later capture showed an auto-save error reporting an unavailable or invalid world overview. This is a baseline defect and the capture does not establish persistence continuity. The initial non-fallback 3D screenshot attempts timed out under software rendering. [Failover trace](webgl-failover.json) · [Later emergency view](webgl-context-loss-fallback.png)

## Sustained cache measurements

The restarted Chromium run sampled seed 12345 for 600.6 seconds, alternating 412×915 and 915×412 and issuing a wheel zoom at each interval. Core minute advanced 549→7758. Sampled terrain canvases ranged from 109 to 109, canopy layouts from 384 to 384, and ground layouts from 0 to 0. The sampled ground-layout cache stayed unused on the textured route. Chromium estimated JS heap at 35.1–75.4 MB. The probe recorded no page or interception exceptions. These are sampled developer-server cache counts. GPU memory, eviction across documents and retention across longer sessions remain open. The separate production preview remains the FPS baseline.

The browser appended a read-only size accessor to the served natural-art module and wrapped the existing field draw for instrumentation. The initial attempt was interrupted by a document reload after two samples. The completed run used a separate Vite server with HMR and file watching disabled. [Raw samples](long-cache.json)

## Reproduce from the repository root

- `node docs/graphics-v4/evidence/g00/coverage/terrain-replay.mjs` with the verified release pair under `web/dist/runtime/`.
- `python3 docs/graphics-v4/evidence/g00/coverage/glb-rest-bounds.py` with NumPy installed and the regular build-staged GLBs present.
- Run `node docs/graphics-v4/evidence/g00/observer-routes-browser.mjs 'http://127.0.0.1:4173/?view=3d' /usr/bin/chromium /tmp/lifelens-three/routes.json` with the baseline Vite dev server. Repeat with `view=2.5d` and a separate output folder for the overlays.
- `node docs/graphics-v4/evidence/g00/glb-origin-browser.mjs http://127.0.0.1:4173/launch.html /usr/bin/chromium /tmp/glb-origins.json character.glb` for the browser rest-bounds cross-check.

For the sustained run, make a temporary Vite config that imports the repository's existing `web/vite.config.ts` by absolute path and overrides only `server.hmr=false` and `server.watch=null`. Serve it on 4174 with the verified runtime staged under `web/public/runtime/`. Run `node docs/graphics-v4/evidence/g00/long-cache-browser.mjs 'http://127.0.0.1:4174/?view=2.5d' /usr/bin/chromium /tmp/long-cache.json`.
