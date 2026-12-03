# Graphics V4 progress — 2026-11-30
Canonical plan: [MASTER_PLAN.md](MASTER_PLAN.md).

## 2026-12-03 current checkpoint

G00 remains **IN_PROGRESS**. Current [renderer and atlas audit](evidence/g00/CURRENT_MAIN_AUDIT_DELTA.md), [605-second run and WebGL storage results](evidence/g00/CURRENT_BROWSER_2026-12-03.md), and [real Core #726 baseline](evidence/g00/CURRENT_726_FIELD_BASELINE.md) extend the historical evidence below. Explicit field/region controls now wait for storage and were verified in production; arbitrary safe mode browser navigation still recovered a checkpoint 18 simulation minutes behind. The [controlled tiger atlas comparison](evidence/g00/CURRENT_726_TIGER_ATLAS_EXPERIMENT.md) is an experiment only; the current product texture is unchanged.

## 2026-11-30 historical checkpoint

Baseline main: `4b2039780aa39c6bc0580f6519875751bcc74093`; GitHub compare base...main identical (0 commits, 0 files) at start.
Working branch: `graphics-v4/g00-baseline-audit`. See the [integration record](INTEGRATION_2026-11-30.md) for the candidate scope, evidence, Core change authorization and open acceptance conditions.

| Milestone | State | Evidence / blocker |
|---|---|---|
| G00 | IN_PROGRESS | Baseline matched current main. Real Chromium smoke and fixed-seed captures passed. Rectangular water reproduced and correlated with a Canvas paint trace. Follow-up scenes include Core-confirmed river, relief, settlement, plains and snowfall. SVG fallback and motion sheet coordinates verified; field/region lifecycle measured. The inventory records baseline handling for 705 files. A Core terrain replay, GLB rest bounds, overlay and WebGL failover evidence are indexed in the [coverage report](evidence/g00/coverage/README.md). Targeted rechecks reproduced save rewind, traced exclusive writer release and reacquisition across tabs, and measured actual sleep sprite pivots. Controlled Protected-sleep evidence and bounded natural-search results are recorded separately. The ledger and [browser evidence](BASELINE_2026-11-26.md) record what remains before acceptance. |
| G01 | EXPERIMENT ONLY | Canvas selected as the working reference for the next isolated experiment after order-balanced Chromium, boundary picking and lifecycle checks. The Canvas water follow-up preserves the observed footprint and links. Production integration and ADR remain gated. [Evidence](evidence/g01/README.md) · [Water comparison](evidence/g01/water/README.md) · [Rounded shoreline and performance](evidence/g01/rounded/PERFORMANCE.md). The user deferred hardware GPU measurement for this checkpoint. |
| G02 | IN_PROGRESS | Shared-elevation mesh and procedural material are default in the selected 2.5D field. Three terrain scenarios, four viewport sizes and two streamed movements passed mesh picking and boundary checks. The projected ground cache follow-up averaged 48.35 rAF/s with p95 33.4 ms over 605 seconds in software Chromium. Physical-device and broader environmental coverage remain open. [Acceptance evidence](evidence/g02/acceptance/README.md) |
| G03 | IN_PROGRESS | Rounded shore shading and open-water river fades are active in the 2.5D terrain mesh. Three real Core scenes passed terrain identity, picking and seam checks. Additional coast, river, wetland and lake windows passed geometry checks across zoom and streaming. Snow, rain, storm and night were captured in Chromium. The tracked angular shore and clipped channel endpoints now use a curved bank transition and taper within Core footprints. Matching screenshots and five follow-up browser observations are recorded. [Shore and channel fix](evidence/g03/shore-channel/README.md) [Expanded checks](evidence/g06/field-scene-coverage/README.md) [Evidence](evidence/g03/shore/README.md) |
| G04 | NOT_STARTED | Required predecessor gates not accepted. |
| G05 | NOT_STARTED | Required predecessor gates not accepted. |
| G06 | IN_PROGRESS | The selected 2.5D field uses adult directional rig art by default. Walking, standing and fibre gathering are joined by ten interaction poses, including care and teaching. Four new on-demand sheets share the existing rig palette and garment variants. Browser fixture and live-route scope are documented. The adult side-lying sheet is used in live 2.5D sleep. Native 3D contact checks passed across four age groups on slope and bedding fixtures. Six 2.5D sleep appearance groups passed 192 painter checks. Core scenes verified adult and three non-adult sleep groups plus the remaining interaction pose families across natural and prepared starting states. Baby and Toddler sleep remain painter-only evidence. [Expanded checks](evidence/g06/field-scene-coverage/README.md) [Evidence](evidence/g06/walk-rig/README.md) |
| G07 | NOT_STARTED | Required predecessor gates not accepted. |
| G08 | NOT_STARTED | Required predecessor gates not accepted. |
| G09 | NOT_STARTED | Required predecessor gates not accepted. |
| G10 | NOT_STARTED | Required predecessor gates not accepted. |
| G11 | NOT_STARTED | Required predecessor gates not accepted. |
| G12 | NOT_STARTED | Required predecessor gates not accepted. |

## Evidence

- Initial GitHub audit branch was `f9ea97b14a8499189014d33a5f975306a2dc364d`. Its Web, test, Core and WASM source trees match the baseline; only documentation and field QA workflow differ.
- The previous GitHub DNS block was cleared for this session. The release WASM pair verified against its published checksums.
- [Baseline evidence](BASELINE_2026-11-26.md) records real Core captures, the rectangle reproduction, test boundaries and measured gaps. [Audit ledger](AUDIT_INVENTORY.csv) records the file-level evidence and remaining review.

- [File and art audit follow-up](evidence/g00/coverage/FILE_AND_ART_AUDIT.md) links 12 render modules to specific regression checks and verifies file-level history and SHA-256 for all 45 field assets. The 25 raster exports lack upstream authoring evidence in the reviewed records. The follow-up matched all 705 baseline fingerprints and linked 13 additional priority rows to local evidence. V4 reuse is skipped for 45 field images without documented rights. The other 25 recorded assets have terms and reuse dispositions.

- Eleven observer contract suites passed. Adult native resident UV, skeleton and all three LODs were checked in Chromium. The 39 linked inventory rows record the scope. [Audit follow-up](evidence/g00/coverage/FILE_AND_ART_AUDIT.md#observer-contracts-and-resident-lod-follow-up)

- Live Chromium seed 77 linked four Core residents to native models at two checkpoints. A separate flat-floor fixture measured four life stages. The product view remains foliage-occluded at the sampled camera. [Resident evidence](evidence/g00/coverage/FILE_AND_ART_AUDIT.md#live-core-residents-and-life-stage-ground-clearance)

- The live seed 77 movement trace captured walk/carry and measured shallow foot penetration, reproduced in matched near/mid/far LOD samples. The default 3D camera still has foliage occlusion. [Motion and slope findings](evidence/g00/coverage/FILE_AND_ART_AUDIT.md#live-walking-slope-contact-and-silhouette-visibility)

- An independent resident rendering prototype removed sampled foot penetration and increased visible resident pixels in a matched Chromium comparison. Follow-up measured 120 walking foot samples and a CPU diagnostic p95 of 3.9 ms for four actors. Sparse browser callbacks leave full-stride continuity open. Product integration remains subject to the planned milestones. [Prototype evidence](evidence/g00/coverage/RESIDENT_PRESENTATION_PROTOTYPE.md)

- Implemented a shared Core-backed surface mesh in the Web renderer source and connected it to the G01 comparison. Six mobile Chromium runs verified preserved geometry, water bounds and picking. [Mesh evidence](evidence/g01/terrain-adapter/README.md)

## Continuation

1. Review remaining file-specific behavior and tests with the recorded route, role and baseline disposition. Keep historical and generated review files as evidence.
2. Original field reference comparison and undocumented reuse rights were skipped for this pass. Revisit if the source materials become available. Keep the WebGL loss auto-save error and mode-rewind results visible in the QA matrix.
3. Complete G00 acceptance before locking the production G01 ADR and before downstream milestone integration. The field terrain default was switched at the user’s request. Isolated G01 measurements remain available for review.
