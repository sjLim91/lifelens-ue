# G00 field atlas cell and source audit, 2026-12-03

Inspected the 42 added field images identified in [CURRENT_FIELD_ASSET_DELTA.csv](CURRENT_FIELD_ASSET_DELTA.csv), on the unchanged field asset tree from main `7e4ff1eb`. These are input files used by the game, not temporary substitute art.

## Frame geometry

[Per-file alpha receipt](CURRENT_FIELD_ATLAS_CELLS.csv). Decode each shipped image with Pillow, divide into the actual reader's cells (residents 96×112, wildlife 80×80, deer 112×112), and inspect the bounding box of pixels whose alpha is nonzero. Empty cells and any contact with a cell edge are recorded separately. This catches edge contact, not pose quality, and does not prove foot pivots.

| Family | Files | Cells | Empty or touching an edge | Minimum transparent inset |
|---|---:|---:|---:|---:|
| Adult action | 4 | 1152 | 0 | 2 px |
| Adult gathering | 4 | 256 | 0 | 2 px |
| Life-stage sleep | 24 | 192 | 0 | 2 px |
| Adult walk/idle | 4 | 416 | 0 | 4 px |
| Wildlife | 6 | 1184 | 0 | 3 px |
| **Total** | **42** | **3200** | **0** | **2 px** |

## Source chain on record

These are repository attribution records, not new legal clearance. Match paths in the receipts by family and preserve attribution on any later packaging.

| Outputs | Derivation and evidence | Disposition |
|---|---|---|
| `walk-rig-adult-*.png`, `action-rig-adult-*.webp` | The [rig bake record](../g06/walk-rig/README.md) names MakeHuman bodies and Quaternius clips, with LifeLens gait adjustments and garment/lighting treatment. [Origin ledger](coverage/asset-origin-decisions.json) has pinned hashes/terms for the upstream character and animation inputs; [action atlas proof](../g06/walk-rig/action-atlas-proof.json) connects the adult source families and bake. | Keep existing sheets. Per-output reproducible receipts for the full resident set and natural all-action visual coverage remain separate. |
| `gather-rig-adult-*.webp` | [PR #1074](https://github.com/sjLim91/lifelens-ue/pull/1074) records authoring from the existing resident rig/outfits, using `Farm_Harvest` and `Fixing_Kneeling`. Fibre remains in the existing `LifeLens_LowHarvest` portion of the walk sheets. | Keep existing sheets and pinned input receipts. Do not infer a different garment or action from art alone. |
| `sleep-rig-*.webp` | The [side-lying bake record](../g06/walk-rig/README.md#adult-side-lying-sleep-and-ground-contact) covers adult garment variants and [older/newer life-stage field evidence](../g06/field-scene-coverage/README.md) distinguishes actual observed from fixture-only positions. | Keep existing sheets; retain open tags for per-variant authoring trace/pivots and natural baby/toddler sleep. Do not turn a valid cell into a claim about bedding. |
| `wildlife-*.webp` | [Bundled wildlife credits](../../../../web/public/vendor/wildlife/CREDITS.md) record source authors and modifications; [PR #1075](https://github.com/sjLim91/lifelens-ue/pull/1075) records the eight-direction bake and [PR #1076](https://github.com/sjLim91/lifelens-ue/pull/1076) the full-detail deer re-bake. Browser bake uses `web/tests/native-wildlife-observer/field-atlas.html`. | Keep existing sheets with the source/attribution link intact. Current all-species live behavior is a different acceptance check. |

The 45 unchanged pre-V4 images still lack a documented reuse grant in the audited material. Preserve existing behavior for compatibility, but keep them out of new reuse selections. If provenance cannot be established, the V4 replacement pipeline needs an independently sourced or original substitute, not an assumption. No old asset, model, or renderer was removed by this audit.
