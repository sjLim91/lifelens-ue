# Inland water footprint and adult sleep rendering

The production 2.5D elevation-mesh renderer previously painted a full-chunk lake and drew illustrative water corridors over the terrain. Core's inland ground-traversal contract uses substantially smaller footprints. The Web bridge now exposes the same footprint used by traversal. Lake and standing-water pigment follows observed circles, and channel pigment follows the observed local capsule. Ocean remains a chunk classification. Saved coordinates, navigation, hydrology and sleeping decisions are unchanged. Older runtime payloads lack the inland footprint fields and therefore omit that paint on the mesh.

In seed 2 at minute 750, resident 2 was 6.403 cells from the center of a lake-labelled chunk whose water radius was 6.276. At minute 840, resident 3 was asleep in the same lake-labelled chunk, 7.616 cells from its center. The resident was therefore outside the water footprint in both observations. The original user save was unavailable. These are independently reproduced Core cases. Chromium restored both checkpoints with a rebuilt WASM, validated projected picking through zoom and streaming, and recorded a real female sleep sprite draw. [Core observations](core-observations.json) · [Field capture](field.png) · [Terrain trace](terrain.json) · [Sleep trace](sleep-render.json)

Adult sleep now draws a distinct resting frame from the same native rig and garment palette as locomotion. The four atlases cover eight directions each and preserve the projected footpoint used by the field. Female resting cloth uses the skinned surface for clearance. Browser pose fixtures confirmed the base female and wrapped male draw routes. [Pose comparison](pose-comparison.png)

TypeScript and 162 Web presentation checks passed.
