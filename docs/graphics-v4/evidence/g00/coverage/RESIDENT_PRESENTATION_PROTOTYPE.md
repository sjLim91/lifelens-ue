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
