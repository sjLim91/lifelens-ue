# G00 file and art source audit

The [705-row inventory](../../../AUDIT_INVENTORY.csv) now links 12 rendering modules to specific passing baseline contracts. The links cover atlas allocation, habitat decoration, actor placement, projection, field rivers, occlusion, facility placement, terrain compositing, weather, terrain seams and water geometry. The Node presentation suite passed 159 checks. The linked assertions combine source-level and executable fixture checks. Browser activation and scene-specific visual risks remain recorded per file. [Test output](presentation-regression-audit.log)

For the 45 shipped field images, the [per-file source record](asset-origin-decisions.json) records the earliest commit observed at the current path, the latest file revision, Git blob, SHA-256 and Chromium-decoded dimensions. The bytes in the working tree match the latest recorded blobs. A fresh Chromium decode and Canvas rasterization reproduced the existing measurements byte for byte, including alpha bounds and atlas crop metrics. [Chromium asset measurements](../follow-up/field-alpha.json)

| Shipped set | Files | Source evidence | Open evidence |
|---|---:|---|---|
| SVG fallbacks | 20 | Editable vector files in Git. PR 1059 describes the replacements as original local vectors. The current XML has no external SVG references or attribution elements. | Authorship and terms for V4 reuse |
| Primary WebP sprites | 20 | Deployed files introduced by PR 1060. | Editable upstream source or generation receipt, authorship and reuse terms |
| Resident motion WebPs | 4 | Added by PR 1062 and updated by PR 1063. | Editable upstream source or generation receipt, authorship and reuse terms |
| Meadow texture | 1 | Deployed WebP introduced by PR 1063. | Editable upstream source or generation receipt, authorship and reuse terms |

The 25 WebP containers contain image and optional alpha chunks. None contain EXIF, XMP or ICC chunks. The reviewed repository, archived PR payloads and available attachment directories supplied no original reference images or field-art rights grant. The V4 reuse decision stays on hold for these assets. The art files retain their baseline disposition. [Archived PR records](field-origin-prs.jsonl)

The 24 GLBs recorded separately in the source ledger matched their provided receipt SHA-256 values. The receipts identify Quaternius and MakeHuman-derived CC0 character assets and credited CC BY 4.0 wildlife. Hash verification ties the local copies to those receipts. Visual suitability, dynamic alignment and attribution on reuse are tracked separately. [Wildlife credits](../../../../../web/public/vendor/wildlife/CREDITS.md)

## Reproduction

Run `node web/tests/presentation/run.mjs` from the repository root. For the Chromium image check, serve `web/public` as the HTTP root and run `node docs/graphics-v4/evidence/g00/field-alpha-browser.mjs http://127.0.0.1:4198/ /usr/bin/chromium /tmp/field-alpha.json`. Compare its output with the linked measurements.

## Follow-up disposition

All 705 inventory entries match the baseline Git tree by path and blob. In the working tree, 704 match byte for byte. The only delta is the existing field visual QA workflow revision from `f9ea97b1`. This verifies file identity across the ledger. A further 13 priority rows now link local regression output or Chromium evidence to the particular behavior reviewed. The runtime resilience suite passed all 19 checks. Hosted workflow results and unavailable device coverage were skipped and remain explicitly recorded in the respective rows. [Fingerprint summary](inventory-fingerprints.json) · [Runtime resilience results](runtime-resilience-audit.log)

The per-file rights review records 9 CC0 character/animation GLBs, 15 CC BY 4.0 wildlife GLBs and the public-domain Natural Earth mask as eligible under their recorded terms. Keep the source receipts and preserve the wildlife attribution, license link and modification notice when distributing derivatives. The 45 field images have no documented reuse grant in the available material. Their V4 reuse is skipped for this pass. This disposition applies to asset selection and leaves their existing baseline use in place. [Per-file rights dispositions](asset-origin-decisions.json)

## Observer contracts and resident LOD follow-up

Eleven local Node suites exited successfully. They cover camera input, weather, facility construction, globe projection and region picking, Core-authorized Earth location, solar observation, observation feed, human traces, action context and resident motion. The audit inventory links 39 rows to the relevant suites or browser fixture. The Node motion runner uses a stub loader and logs a native-template fallback warning. Its 22 assertions cover the motion contracts exercised by that harness. [Suite output](observer-contract-audit.log)

A separate Chromium run loaded the actual shipped MakeHuman adult meshes through the existing native resident fixture. Both adult models used their native skinned UV bodies with textures and the shared skeleton. The fixture selected near, mid and far LODs at distances 4, 12 and 25, with no page exceptions. This confirms fixture behavior on SwiftShader. Live product motion, other life stages and physical device coverage remain separate. [Browser results](native-resident-audit.json)

To repeat, start the Web Vite dev server on port 4199 and run `node docs/graphics-v4/evidence/g00/coverage/native-resident-audit-browser.mjs http://127.0.0.1:4199/tests/native-resident/fixture.html /usr/bin/chromium /tmp/native-resident-audit.json` from the repository root.

## Live Core residents and life-stage ground clearance

The real React observer ran in 3D with the checksum-verified release WASM and the repository's existing test-only observer bridge. Seed 77 started with two women and two men. At simulation minutes 480 and 491, all four Core IDs resolved to visible native MakeHuman model objects. All four authoritative grid positions changed. Both sampled endpoints reported an idle pose, leaving the intervening animation unverified. The default-view capture is heavily occluded by foliage, so the capture does not establish visible body silhouettes at that camera position. Chromium reported zero page exceptions. [Observer probe](native-resident-live.json) · [Default-view capture](native-resident-live.png)

The flat-ground fixture recorded the minimum world-space vertex Y of the posed native body. Relative to the fixture floor at −0.012, the observed subject cleared the floor by 0.0203 units at Baby, 0.0195 at Child, 0.0267 at Teen and 0.0227 at Elderly. In each stage entry the subject is the fixture actor with ID `female`, which is retained even when the fixture switches the model to male. The other actor remains the adult comparison. These samples showed no floor penetration. The measured clearances do not establish exact sole contact or alignment on live sloped terrain. [Life-stage measurements](native-resident-stages.json)

For live replay, run Vite with `--config tests/native-resident/vite.config.mjs` from `web`, with the verified release WASM staged under `web/public/runtime/`. Pass the application URL ending in `/?view=3d` to the audit driver above. Pass the existing fixture URL to collect the life-stage measurements.

## Live walking, slope contact and silhouette visibility

Chromium ran the actual 3D observer on release WASM seed 77. The expanded 1× sample captured 13 browser frames spanning Core minutes 502–874. The four native actors contributed 50 walking and two carrying observations. Every measured body used the far LOD. This is a bounded sample of observed frames, with gaps between Core minutes.

For each foot, the probe evaluated posed vertices of the selected skinned body with at least half their weight on the foot/toe bones. It compared those vertices to the observer's Core-derived ground sampler at matching world coordinates and retained the lowest clearance. Terrain heights under the two feet differed by up to 0.2011 world units. In 104 foot observations, eight had negative clearance, with a worst result of −0.0039 world units. The slope-contact check therefore has measurable shallow penetration in this replay. The samples do not establish near/mid LOD contact or results for other seeds. [Expanded frame trace](native-resident-motion-1x.json)

The default-camera resident-layer toggle changed 994 pixels in the 1× replay. The projected heights were approximately 37–41 pixels per actor. The capture shows substantial foliage occlusion, so pixel contribution alone cannot establish readable gestures. The earlier 4× pilot had only two sampled frames, 16 foot observations with positive clearance, and 908 changed pixels. Both runs reported zero page exceptions. [Default-camera capture](native-resident-motion-1x.jpg) · [Pilot trace](native-resident-motion-4x.json) · [Pilot capture](native-resident-motion-4x.jpg)

### Matched near, mid and far slope samples

The follow-up kept each sampled Core frame and skeletal pose fixed while invoking the production resident LOD selector at distance inputs 4, 12 and 25. The audit restored the live visibility flags synchronously after each comparison. The test varied LOD selection without moving the default camera or advancing the simulation between a frame's three measurements.

Six browser frames across Core minutes 518, 568 and 632 provided 48 matched foot observations per LOD. All 24 actor-frame samples were walking. Ground-height differences between feet reached approximately 0.204 world units.

| LOD | Negative clearances | Deepest penetration (world units) |
|---|---:|---:|
| Near | 6 / 48 | 0.00211 |
| Mid | 6 / 48 | 0.00229 |
| Far | 3 / 48 | 0.00235 |

Shallow penetration appeared at all three LODs in the matched sample. Chromium reported zero page exceptions. The default-camera resident-layer toggle changed 1,055 pixels and the image still shows dense foliage. The matched contact sample covers walking on seed 77 and leaves the broader motion and camera readability checks open. [Matched frame trace](native-resident-lod-contact.json) · [Default-camera capture](native-resident-lod-contact.jpg)

## Reuse review recheck

All 45 baseline field images match their individually recorded bytes. The public descriptions and conversation comments of PRs 1059, 1060, 1062 and 1063 were reread. PR 1059 describes the SVG set as original work. The available descriptions supply no file-level reuse terms or upstream receipts for the raster set. The 45 dispositions remain open for owner documentation or rights-holder confirmation. [Recheck record](field-rights-recheck-2026-11-30.json) · [Per-image ledger](asset-origin-decisions.json)
