# Rounded shoreline at large coastal bends

The standalone Canvas comparison derives the inner water contour from a circular weighted sample of the standing-water mask. It clips the threshold contour to recorded water chunks, removes shared triangle edges and projects the resulting closed rings onto the existing terrain. A feathered fill softens the inner edge. The exposed bank fades from the neighboring land color, and the same contour clips downstream reaches where they meet standing water.

The replay data, water classification, downstream endpoints and picking geometry are preserved. The rendering is limited to the comparison page. The inset can make one-chunk water features look narrower, and the shape is inferred from the recorded classes. Production shoreline acceptance remains open.

## Chromium captures

The previous gradient and the rounded contour are rendered from the same WASM terrain snapshots. Viewports are 412×915 and 1440×900. Across 12 trials, all 9,000 picking probes passed and Chromium reported zero page exceptions. The harness verified finite contour points within the recorded water footprint and matching downstream endpoints. Software Chromium frame interval p95 was 66.7–133.3 ms for rounded and 50.0–150.1 ms for the prior gradient. These samples were collected while other local browser trials were running and are insufficient to assess production performance. [Raw browser measurements](metrics.json)

| Replay | Desktop before | Desktop after | Mobile after |
|---|---|---|---|
| Lake, seed 12345 | [Gradient](lake-1440-smooth.png) | [Rounded](lake-1440-rounded.png) | [Rounded](lake-412-rounded.png) |
| Coast, seed 6 | [Gradient](coast-1440-smooth.png) | [Rounded](coast-1440-rounded.png) | [Rounded](coast-412-rounded.png) |
| Coastal plains, seed 8 | [Gradient](plains-1440-smooth.png) | [Rounded](plains-1440-rounded.png) | [Rounded](plains-412-rounded.png) |

Serve the repository root over HTTP and open the comparison page at `docs/graphics-v4/evidence/g01/`. Select the replay with `site=lake`, `site=coast` or `site=plains`. The default is `water=rounded`. Use `water=smooth` for the previous gradient. Run the [browser driver](../water-browser.mjs) with the comparison URL, the Chromium binary and a writable JSON output path to reproduce the captures.

[Mobile cadence and sustained performance verification](PERFORMANCE.md)
