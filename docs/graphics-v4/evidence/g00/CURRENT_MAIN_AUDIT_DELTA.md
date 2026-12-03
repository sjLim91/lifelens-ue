# G00 current-main audit delta, 2026-12-03

- Frozen inventory: [AUDIT_INVENTORY.csv](../../AUDIT_INVENTORY.csv), 705 rows, originating at `4b2039780aa39c6bc0580f6519875751bcc74093`. Preserve it as the historical record.
- Comparison: main `d3fd7b405e75674f17a6191fa5d68458cdf6d765` (PR #1078). Render and field asset trees are identical to `13cd6ff7`, where the scans ran.
- Compared Git blob identities under `web/src/render/` and `web/public/field/`. There are 86 unchanged, 14 modified and 5 new render files. The field folder has 45 unchanged and 42 added image files. The [changed-renderer audit](CURRENT_CHANGED_RENDERERS.md) maps the 14 modified files to current checks and explicit coverage gaps.

## New renderer modules: route and next check

| Source | Blob prefix | Current route and disposition | Evidence and open check |
|---|---|---|---|
| `field-rig-actions.ts` | `d1232aab35` | Active atlas reader shared with authoring fixtures. Keep: ten visible pose keys select nine distinct sheet clips; eating and drinking share a clip. | [Rig evidence](../g06/walk-rig/README.md) and current atlas dimension verification. Keep actual live action coverage separate. |
| `field-surface-mesh.mjs` | `9223c61e49` | No caller found in Web source, tests, Tools or CI from the module/export search. Preserve as an unreferenced experiment; do not use this file to claim production coverage. The active projected terrain mesh is in `field-terrain-compositor.ts`. | [Production terrain browser evidence](../g02/acceptance/README.md). Do not remove the unreferenced module before full reachability and ownership review. |
| `field-wildlife-motion.ts` | `0b9827dfd7` | Active 2.5D motion and atlas plumbing. Keep: uses observed animal tracks and clears presentation state on world reset. | `field-observer-f0-f1-checks.mjs` checks track continuity/reset; `native-wildlife-observer/field-atlas.mjs` is an authoring fixture, not live all-species acceptance. |
| `resident-fiber-cloth.ts` | `316cac9b88` | Active 3D wardrobe material, imported by `resident-basic-clothing.ts`. Keep; rendering only. | [Wardrobe evidence](../g06/walk-rig/README.md). Current live material rendering and broader device coverage remain open. |
| `resident-worn-garment.ts` | `93477c6e5c` | Active in both 2.5D residents and 3D authored garment code. Retain the validator as an observed-wearable presentation contract. | `web/tests/resident-motion/run.mjs` and [worn garment evidence](../g06/walk-rig/README.md). Neither this audit nor the test grants an item or changes Core. |

## Added field art

[Per-file hashes, sizes, decoded dimensions and alpha bounds](CURRENT_FIELD_ASSET_DELTA.csv) for 4 action, 4 gathering, 24 sleep, 4 walk and 6 wildlife atlases. All 42 matched the active reader's sheet dimensions and contained both transparent pixels and content. This is whole-atlas metadata only: per-cell clipping and pivots, authoring/reuse rights, and live scene coverage are not cleared by this scan. It does not approve reuse of the 45 unchanged field images.

## Fresh continuity evidence

[PR #1078](https://github.com/sjLim91/lifelens-ue/pull/1078) addresses field ↔ region mode switching. The pre-fix live deployed browser showed 09:51 → 08:36 after the field-to-region click (4 residents before and after). [Candidate trace](field-region-continuity-2026-12-03.json) uses fixed seed 12345 with real, checksum-matched public WASM revision `bd272a4021204c6e47f418e84a9fd26f5c252342`, Chromium 158, a 412×915 emulated viewport, and the source-side PR head `c143340051763044d3f788076e65fa77de229ee4`. Both directions kept the seed, advanced the persisted checkpoint to at least the pre-click observed minute, and kept one exclusive writer after restoration. It does not address arbitrary reloads, WebGL auto-save errors, 3D/legacy transitions, or physical-device performance.

G00 is still open. Next: add current, file-level evidence for changed production render files, starting with `field-terrain-compositor.ts`, `field-observer-renderer.ts`, and `field-asset-atlas.ts`, and keep the unresolved provenance and browser transition cases explicit.