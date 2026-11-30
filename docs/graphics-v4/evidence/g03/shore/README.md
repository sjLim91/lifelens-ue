# Production 2.5D shoreline update

The elevation-mesh renderer shades a rounded shoreline inside Core lake and ocean chunks. Convex corners recede into a shallow bank and diagonal land notches feather across neighboring water chunks. The bank shading is baked into the existing cached ground raster. The hand-off into a lake or ocean fades along the recorded downstream curve. The previous straight shore highlight remains on the legacy raster path.

The renderer retains Core elevations, tile classifications, downstream endpoints and selection geometry. Unknown chunks do not create a shoreline. The distance test covers convex corners, shared texture edges and the center of a one-chunk channel.

Chromium restored the same Core terrain for seeds 2, 8 and 12345. Baseline and candidate terrain digests matched for all three cases. The captures span lake and river mouths, coast and ocean, and a forest lake network. Pan, wide and close tests passed 6,463 picking probes. Measured shared vertices had zero screen offset and page exceptions were zero. The comparison uses the same saved scenes and viewport layouts. The live clock and weather can differ between captures.

- [Before and after](comparison.jpg)
- [Lake and highland](lifelens-shore-final-2.json)
- [Coast and ocean](lifelens-shore-final-8.json)
- [Forest and river](lifelens-shore-final-12345.json)

TypeScript and 160 presentation regressions passed. This checkpoint covers the main 2.5D field shoreline and river mouths. It does not complete the G03 water milestone or replace the G02 sustained performance test.
