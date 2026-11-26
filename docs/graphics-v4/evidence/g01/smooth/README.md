# Continuous shoreline gradients

The smooth Canvas style replaces the four fixed color bands with a continuous gradient across the same inset shoreline strip. Its outside color comes from the adjacent land triangle. The inner end fades into one consistent standing-water color, removing the face-by-face shading variation that gave the water a triangular pattern. The shoreline pass draws 16 gradient strips per observed edge, compared with 64 flat quads for the previous style. The river clip uses those same strip outlines, keeping the observed inlet connected to the water.

The buffer retains the Core water footprint and original picking surface. This change affects the displayed transition only. Strip boundaries can still show differences where neighboring land triangle colors change. Large-scale coastal corners and the thin geometry of stream reaches remain constrained by the sampled chunk representation.

## Chromium verification

The browser compared the prior four-band style with the smooth style using seed 12345 (lake), 6 (coast), and 8 (coastal plains), at 412×915 and 1440×900. All 9,000 coordinate checks passed with zero page exceptions. Each of the 12 trials verified the same water faces and downstream endpoints, finite shore geometry inside the recorded footprint, and exact picking at sampled terrain coordinates. The final zoomed comparison is stored below. [Raw measurements](metrics.json)

| Scene | Desktop before | Desktop after | Mobile after |
|---|---|---|---|
| Lake | [Four bands](lake-1440-natural.png) | [Gradient](lake-1440-smooth.png) | [Gradient](lake-412-smooth.png) |
| Coast | [Four bands](coast-1440-natural.png) | [Gradient](coast-1440-smooth.png) | [Gradient](coast-412-smooth.png) |
| Coastal plains | [Four bands](plains-1440-natural.png) | [Gradient](plains-1440-smooth.png) | [Gradient](plains-412-smooth.png) |

Serve the repository root using a local Python HTTP server. Open the isolated page with `site=lake`, `site=coast`, or `site=plains`. Use `water=smooth` for the gradient and `water=natural` for the prior four-band rendering. The current default is the [rounded follow-up](../rounded/README.md). Run the [browser driver](../water-browser.mjs) with the isolated page URL, Chromium binary and a writable JSON output path to reproduce the trials.

Changes are limited to the standalone comparison. No product terrain, water or simulation implementation was changed.
