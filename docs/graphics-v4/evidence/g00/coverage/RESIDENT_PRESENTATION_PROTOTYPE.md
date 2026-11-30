# Independent resident presentation improvements

This experiment applies two reversible rendering changes inside the Chromium audit driver. It uses the existing 3D observer, release WASM and seed 77. The experiment lives under the audit evidence directory and requires no production integration.

## Foot clearance

The prototype lifts the visible rig only when the lowest measured foot vertex penetrates the Core-derived terrain. The lift is converted from world space to the model's local parent coordinates and bounded at 0.02 world units. The driver rereads both feet on the same frame and restores the model transform after the comparison. This is an offset experiment. Continuous attachment, foot planting across a stride, and performance at production frame rates remain open.

Among 144 paired foot observations across near, mid and far LODs, 15 baseline observations had negative clearance. The correction eliminated all measured penetrations within the 0.00001 numerical tolerance. The largest applied lift was 0.00333 world units. [Frame-by-frame evidence](resident-presentation-prototype.json)

## Foreground foliage

The prototype widens the resident sightline cutout in the existing foliage shader. The cutout still uses bounded camera-to-resident rays and the original world-space dither. The experiment leaves tree trunks and unrelated materials out of the change. It restores the original shader hooks after capture.

At the same camera, pose and simulation point, the resident-layer visibility toggle changed 990 pixels with the baseline shader and 1,085 pixels with the candidate, an increase of 9.6%. This measures the residents' contribution to the rendered scene. The two captures show clearer body silhouettes in the center, with remaining branches crossing the actors. Chromium reported zero page exceptions. [Baseline](resident-foliage-baseline.jpg) · [Candidate](resident-foliage-candidate.jpg)

## Reproduction

Serve the existing native-resident Vite test config with the verified release WASM staged. Run [the Chromium audit driver](native-resident-audit-browser.mjs) against the application's `/?view=3d` route with a Chromium executable and writable JSON output path. The driver saves separate foliage captures next to the JSON.

## Walking samples and rendering cost

The follow-up measured the active LOD before and after correction on each of 15 successive sampled Chromium animation callbacks. Four walking actors provided 120 foot observations across Core minutes 500–854. Nine baseline clearances were below −0.00001 world units and none were below that tolerance after correction. The largest change in lift between two observations of the same actor was 0.00480 world units. Callback intervals varied from 16.8 to 3,649.8 ms, so this run leaves full-stride planting and continuous visual stability unverified.

After excluding the first sample, measuring and correcting all four actors with rechecks took 1.4 ms at p50 and 3.9 ms at p95 on this computer. The measurement includes the diagnostic reread of any adjusted foot and excludes the extra matched-LOD comparison. It measures the prototype CPU work, separately from renderer throughput. [Frame and timing trace](resident-presentation-continuity.json)

The candidate rendered 1,172 resident-contribution pixels against 1,092 for baseline in the repeated same-state comparison. Six synchronous scene renders with WebGL completion waits were recorded for each variant. Baseline ranged from 5.5 to 14.9 ms and the candidate from 1.6 to 2.4 ms. Baseline ran first and the browser used SwiftShader. The trial is too small and order-sensitive to establish a rendering speedup or a product frame budget.
