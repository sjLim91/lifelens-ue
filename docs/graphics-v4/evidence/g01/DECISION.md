# Renderer choice for the next standalone experiment

Use the Canvas triangle renderer as the working reference for the next standalone terrain and water experiment. Keep the WebGL implementation available for measurement on an accelerated browser. This choice applies to the experiment. G00 acceptance, production renderer selection and integration remain separate gates.

## Evidence and trade-offs

The first comparison was repeated in Canvas→WebGL and WebGL→Canvas order at 412×915 and 1440×900. Chromium identified its renderer as ANGLE SwiftShader. The executor had no /dev/dri device. Two software trials per viewport reduce order bias without establishing performance on an accelerated device.

In the order-balanced run, desktop Canvas p95 frame intervals ranged from 50.1 to 66.6 ms and both WebGL trials were 83.4 ms. Mobile Canvas ranged from 33.4 to 50.0 ms and both WebGL trials were 50.0 ms. WebGL CPU command submission was faster in every paired trial. Canvas provided the better measured desktop cadence and avoids fallback for exact boundaries. Neither result establishes the product frame-rate target. [Order-balanced measurements](repeat/metrics.json)

Each implementation passed 693 projected points per mobile trial and 827 per desktop trial, including 605 and 725 shared-boundary points respectively. WebGL used the Canvas geometry picker for 70 and 115 points per trial after the Float32 ray picked no usable face. Both implementations returned coordinates within 1e-6 in the 3-coordinate readback for these samples. The sample covers a single real Core replay, including coincident chunk edges and zoom/pan variants. [Raw evidence](optimized/metrics.json)

The Canvas path now transforms each shared vertex once per draw and skips wholly offscreen triangles. Chromium exercised wheel zoom, pointer drag, orientation-sized resize and three WebGL-to-Canvas switches with camera state preserved. The tested zoom and resize reduced submitted Canvas triangles from 3,200 to 1,172. All 6,080 coordinate probes passed in the optimized run. Each outgoing WebGL context reported context loss after disposal. This checks explicit context teardown in the prototype and does not establish a memory-reclamation profile.

The measured terrain is an asset-free projection test. The isolated [Canvas water follow-up](water/README.md) preserves the Core footprint while rendering inset shore color, terrain-following river widths and clipped lake junctions. The standalone [shore follow-up](shore/README.md) validates the visible inner contour across three Core terrain windows. The [continuous-gradient follow-up](smooth/README.md) smooths that visual transition while keeping the same Core geometry. The [rounded shoreline follow-up](rounded/README.md) replaces the inner edge with a shared contour around larger coastal bends. Production shoreline acceptance remains open. The existing app and simulation continue using their unchanged paths.
