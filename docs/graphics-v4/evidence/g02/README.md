# G02 product field terrain preview

This records the earlier opt-in shading checkpoint. See the [default mesh follow-up](mesh-default/README.md) for the current field route.

The live 2.5D observer activates this path with `?view=2.5d&terrain=v4`. The preview draws land from interpolated Core habitat colors, three scales of world-coordinate pigment, directional illumination and curvature from the existing Core elevation lattice. Border samples read observed neighboring chunks. Cached land rasters depend on the neighboring elevation samples as well as the biome inputs. Existing water rendering and field projection are shared with the baseline. The preview is opt-in.

The preview removes the repeated meadow image from this path. The captured land has a smoother, lower-detail appearance than the previous meadow image, especially under rain. This release does not project the raster over the V4 triangle mesh. Full relief geometry, streamed zoom/pan acceptance and the final visual gate are still open.

Chromium exercised the actual observer with release WASM and staged the same seed 2 checkpoint for each load. Each desktop and mobile pair had identical Core terrain hashes and chunk centers. The clock advanced by two or three simulated minutes between the paired captures, which can affect residents and weather particles. The baseline requested the meadow WebP and V4 did not. No page exceptions were recorded. TypeScript checking and all 159 presentation regression checks passed. The relief sampler was additionally checked on a flat surface, ramp, shared edge and missing terrain.

| Viewport | Baseline | V4 preview | Trace |
|---|---|---|---|
| 1440×900 | [Capture](desktop-baseline.png) | [Capture](desktop-v4.png) | [JSON](desktop.json) |
| 412×915 | [Capture](mobile-baseline.png) | [Capture](mobile-v4.png) | [JSON](mobile.json) |

Run [the browser driver](field-terrain-browser.mjs) with the dev URL, Chromium executable, output JSON and the verified seed 2 checkpoint JSON used in the G00 protected sleep fixture. Pass `mobile` as the final argument for the mobile capture.
