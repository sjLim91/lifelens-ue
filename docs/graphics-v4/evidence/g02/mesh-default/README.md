# Default projected field mesh

The 2.5D field now draws its cached terrain raster onto two triangles per quarter-chunk cell. The vertices sample Core elevation and the affine mappings retain the texture coordinates. Neighboring triangles overlap by a subpixel to cover Canvas antialias cracks. The water raster and shore highlights use the same projected elevation topology. Field markers sample the displayed triangles, and ground selection inverts the actual painted triangles in draw order.

The 2.5D path uses the mesh when the URL has no terrain override. Select `?view=2.5d&terrain=legacy` to compare with the previous flat raster. This change is local to the field terrain path.

Chromium booted the actual observer with the verified release WASM and seed 2 on desktop and mobile-sized viewports. The driver checks that the default route omits the old meadow image, the legacy route still loads it and the terrain digest and center match. It uses a browser wheel event to zoom in before testing exact triangle selection.

The 1440×900 and 412×915 captures cover one rain scene. Longer mobile frame cadence, continuous pan through streamed chunks and visual behavior on more extreme terrain remain open. The wider G02 milestone remains in development.

Both viewport runs reported zero page exceptions. Across 129 zoomed triangle-centroid probes the maximum picking error was 4.02e-14 world units. Each capture pair was one simulation minute apart. The TypeScript check and all 159 presentation regressions passed, including the fallback grounding path.

| Viewport | Legacy | New default | Zoomed mesh |
|---|---|---|---|
| 1440×900 | [Capture](desktop-legacy.png) | [Capture](desktop-mesh-default.png) | [Capture](desktop-mesh-zoom.png) |
| 412×915 | [Capture](mobile-legacy.png) | [Capture](mobile-mesh-default.png) | [Capture](mobile-mesh-zoom.png) |

The application-level initial renderer selection is separate. Browser preferences and explicit region, 3D, and safe renderer routes keep their existing behavior.
