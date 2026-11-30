# Graphics V4 integration record — 2026-11-30

The integration candidate is based on main `4b2039780aa39c6bc0580f6519875751bcc74093`. This is a product checkpoint submitted through [PR #1065](https://github.com/sjLim91/lifelens-ue/pull/1065). Milestone acceptance remains tracked in [PROGRESS.md](PROGRESS.md).

## Shipped scope in this candidate

| Area | Included work and evidence |
|---|---|
| G00 baseline and audit | Fixed Core snapshots, browser captures, discovery of rectangular water, runtime lifecycle, save and writer handoff, file classifications, asset checksums and reuse dispositions. [Baseline](BASELINE_2026-11-26.md) · [QA matrix](QA_MATRIX.md) · [705-file ledger](AUDIT_INVENTORY.csv) · [Art and source audit](evidence/g00/coverage/FILE_AND_ART_AUDIT.md) |
| G01 comparison | Canvas and WebGL experiments, picking and resource measurements, narrow-water and rounded coastline experiments. The comparison decision remains experimental. [Comparison](evidence/g01/README.md) · [Performance](evidence/g01/rounded/PERFORMANCE.md) |
| G02 terrain | Shared-elevation triangles and procedural land material in the selected 2.5D field, with matching ground picking. Four viewport sizes and three terrain scenes. 7,533 picking probes and 2,928 shared-vertex observations passed. Software Chromium mobile-sized cadence averaged 35.28 rAF/s over 605 seconds, with p95 66.7 ms against the 50 ms target. [Terrain evidence](evidence/g02/acceptance/README.md) |
| G03 water | Rounded shoreline shading inside observed lake and ocean chunks, and a visual fade where Core links enter open water. In three comparisons, candidate terrain digests matched baseline. 6,463 picking probes passed. [Water evidence](evidence/g03/shore/README.md) |
| G06 residents | Stance-foot and pelvis control, adult directional walk/idle and fibre gathering, four on-demand adult interaction sheets, the woven wrap in 2.5D and 3D, and historical notes on the upper cut and fabric. Browser evidence distinguishes real Core restores, authored fixture directives and unassisted progression. [Motion evidence](evidence/g06/walk-rig/README.md) · [Wardrobe evidence](evidence/g06/walk-rig/HISTORICAL_CLOTHING.md) |
| Core exception authorized during follow-up | Personal wearable inventory determines whether the resident's wrap demand is satisfied. Warehouse count does not fulfil personal demand. The recipe still consumes real inputs. The native and WASM seed-77 autonomous runs produced different observed outcomes. The warehousing bug has its own regression and Chromium checkpoint replay. [Core and browser evidence](evidence/g06/walk-rig/core-wrap-personal-demand.json) |

The selected 2.5D field uses the new terrain and adult rigs by default. Application startup still follows the existing renderer preference and fallback logic. The 45 field images flagged for direct review continue to have an open provenance disposition. The [per-file records](evidence/g00/coverage/asset-origin-decisions.json) identify every asset, introduction source and decision. No flag in this checkpoint grants reuse rights or records visual approval.

G00 outstanding audit, the G01 production renderer decision, G02 p95, G03 wider water acceptance and G06 live action coverage, sleep and non-adult art remain open. Physical GPU measurement was deferred. The PR and main-triggered Runtime Release, Pages build and External Preview Probe provide integration and deployment evidence separately from the milestone evidence above.

## Commit index

The following commits were recorded from the baseline through the last implementation change. This index preserves the working history if the repository uses a squash merge.

```text
6a9d4c10 docs(graphics-v4): register user-supplied canonical rebuild plan
de65b59c docs(graphics-v4): seed G00 tracked-file ledger with partial source evidence
5527ab60 docs(graphics-v4): record G00 evidence and outstanding gates
bfe4cc05 docs(graphics-v4): pin baseline QA commands and acceptance matrix
f9ea97b1 ci(graphics-v4): run existing real-Core field smoke for G00 and record provenance
60556648 docs(graphics-v4): record real Core baseline and G00 audit evidence
309cc893 docs(graphics-v4): capture remaining G00 Core scenes and atlas measurements
6546d931 docs(graphics-v4): audit field mode lifecycle and sprite fallback
05d88ea6 docs(graphics-v4): expand G00 dispositions and verify sustained cache bounds
84f99b43 docs(graphics-v4): recheck G00 storage ownership and actual sleep placement
d450c29d docs(graphics-v4): distinguish protected sleep fixture and natural baseline
596872cb docs(graphics-v4): compare standalone WebGL and Canvas terrain prototypes
8b1c2a96 docs(graphics-v4): validate boundary picking and choose Canvas experiment baseline
65ade77d docs(graphics-v4): validate isolated Canvas shoreline and downstream junctions
3b6b79c1 docs(graphics-v4): validate curved shore transitions across three Core regions
e629f040 docs(graphics-v4): blend shoreline gradients against sampled land
6a09ccd9 docs(graphics-v4): round large shoreline bends in Canvas replay
36001a25 docs(graphics-v4): measure rounded shoreline mobile cadence
1239ec9c docs(graphics-v4): verify retained heap and browser GPU status
274719eb docs(graphics-v4): verify world writer handoff in Chromium
eb1621b6 docs(graphics-v4): tie field files to tests and art provenance
91ab224c docs(graphics-v4): record audit evidence and asset reuse decisions
1d7ecd06 docs(graphics-v4): verify observer contracts and native resident LODs
32d674c6 docs(graphics-v4): verify live native residents and ground clearance
e0f3accfe docs(graphics-v4): measure live resident motion and slope contact
8683ce01 docs(graphics-v4): compare resident slope contact across LODs
70e8caa9 docs(graphics-v4): prototype resident ground contact and foliage clarity
6917c014 docs(graphics-v4): measure resident correction cost during walking
f3201493 feat(graphics-v4): build shared Core terrain mesh adapter
18694244 feat(graphics-v4): connect terrain material and relief to field observer
f05b8ec3 feat(graphics-v4): default to projected terrain mesh in 2.5D field
9725e586 feat(graphics-v4): add gait foot controllers and bake eight-view walk
e8eb0cd0 feat(graphics-v4): compensate gait pelvis and connect 2.5D rig walk
f88ac91e feat(graphics-v4): harmonize rig walk with illustrated field palette
091ad100 fix(graphics-v4): match adult field tunics across walk and idle
c812b68f fix(graphics-v4): restore original male field wardrobe
cd035d0a feat(graphics-v4): match tunics and render Core-worn fiber wraps
9480f056 fix(graphics-v4): fit field clothing as continuous tunics
15d490dc fix(graphics-v4): fit baked upper clothing to the body
d15da667 feat(graphics-v4): preserve field wardrobe through fiber gathering
a76bd3c4 fix(graphics-v4): give male residents split-leg field clothing
f98b528f feat(graphics-v4): ground fiber wrap texture in archaeological evidence
90effd22 Reference the Tarkhan garment in equipped fibre sprites
12737405 Use the Tarkhan fibre bodice in the native resident renderer
7042b35a Enable the adult rig on the default field and verify Core wrap saves
6807b46c Defer woven wrap atlases until equipped residents are visible
771bc608 Measure wearable wrap demand from personal inventory
0b414511 Use directional adult rig art for field interactions
d342b289 Record terrain zoom, streamed seams and sustained field cadence
a646f595 Round observed shorelines in the projected field renderer
```

The remote PR also contains `e67b9adf` and `30ebbf75`, which add a bounded field paint trace to the existing smoke probe and retain it with the workflow artifacts. The integration branch merges those commits to preserve the existing PR evidence.
