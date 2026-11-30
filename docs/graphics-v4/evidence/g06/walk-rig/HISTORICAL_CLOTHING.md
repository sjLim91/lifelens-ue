# Historical scope of the field wardrobe

LifeLens observes simulated worlds, including seeded worlds without a historical culture or date. Regional examples below inform particular materials and constructions. They do not define a universal outfit for an era.

| Evidence | Region and period | What can inform the field |
|---|---|---|
| Archaeological analysis of woven oak bast fibres at Çatalhöyük | Southern Anatolia, Neolithic, seventh millennium BCE | A local plant-fibre textile can have visible interlaced threads. The fragments do not establish the cut, colour or sex-specific use of a complete garment. [Antiquity study](https://doi.org/10.15184/aqy.2021.89) · [Context and tabby weave](https://www.cambridge.org/core/journals/antiquity/article/untwisting-beycesultan-hoyuk-the-earliest-evidence-for-nalbinding-and-indigodyed-textiles-in-anatolia/4A00AC3051C50B89F5907F25F03A4B5C) |
| Ötzi's coat, loincloth, two separate leggings and belt | Alps, Copper Age, approximately 3300–3100 BCE | A documented outfit made with particular hides and seams. The leggings are separate pieces. This is a reference for a future matching material and production chain. [South Tyrol Museum of Archaeology](https://www.iceman.it/en/oetzi/clothing) · [Museum dating](https://www.iceman.it/press-kit/MAAA-press-kit-ITA.pdf) |
| Huldremose woman's wool skirt, scarf, skin capes and plant-fibre inner textile | Denmark, Early Iron Age | Evidence for layering with wool, skins and plant fibre in this context. These specific garments and techniques are outside the simulated early fibre wrap. [National Museum of Denmark](https://en.natmus.dk/historical-knowledge/denmark/prehistoric-period-until-1050-ad/the-early-iron-age/the-woman-from-huldremose/the-huldremose-womans-clothes/) |

The existing `PrimitiveWrap` is a Core-issued Fiber item. The knowledge graph requires practiced FiberCordage and the experiment is named WeavePrimitiveWrap. The preview uses the material evidence to render alternating over-under threads on this item when it is actually worn. Its muted tone is an art choice for an unspecified plant fibre. The item does not encode oak as a species, garment cut or documented historical origin. [Core progression](../../../../../Source/LifeLensCore/include/lifelens/CivilizationProgression.h) · [Core material and experiment mapping](../../../../../Source/LifeLensCore/include/lifelens/CivilizationDecision.h)

The base outfit is generic presentation clothing. Both current silhouettes are visual approximations with no assigned archaeological origin. A specific historical cut requires a chosen regional context, available Core materials and production, and a source that documents the construction. Era names alone do not change the outfit.

The two fiber wrap atlases were rebaked with procedural interlacing. All 208 frame alpha bounds matched their prior cells, and the garment outlines and ground pivots were retained. Chromium checked the live preview and the state-selection fixtures with zero page exceptions. Wear-state fixture records exercise garment selection without claiming a natural historical or Core progression occurred in the captured scene. [Wardrobe comparison](wardrobe-bast-weave.png) · [Browser trace](field-bast-weave.json)

## Documented cut reference for the woven wrap

The cut reference is the Tarkhan garment, UC28614B1, from Egypt, dated 3482–3102 BCE at 95% probability. The surviving upper garment documents a V neckline and pleated bodice and sleeves. The lower hem is missing. The sprite adaptation takes the V neckline and bodice pleats from that evidence. It uses a rest-space fabric pattern so the edge and folds follow the resident's torso. The game retains its existing stylized hem, arm clearance and separate male/female lower silhouettes, and does not reproduce the documented sleeves. The simulated fibre item does not assert linen, Egyptian identity or a chronological assignment for the world. [Petrie Museum research](https://www.antiquity.ac.uk/projgall/stevenson349) · [UCL object description](https://www.ucl.ac.uk/news/2016/feb/ucl-petrie-museums-tarkhan-dress-worlds-oldest-woven-garment)

Chromium verification used the product 2.5D field at seed 2 and a read-only wardrobe fixture. The fixture compared default, gathered/researched/owned, equipped, and unequipped states for both adult variants. Each regenerated atlas retained its previous alpha bounds across all 208 cells. The equipped comparison is a fixture capture; the live field sample drew the default sheets.

- [Wardrobe comparison](wardrobe-tarkhan.png)
- [Browser trace](field-tarkhan.json)

## Native 3D clothing

The native 3D body and the 2.5D atlas baker share the neckline, bodice shading and weave functions. In 3D the worn cloth replaces the neutral clothing colour on the skinned surface. This avoids drawing a second torso over the starter outfit. The native renderer retains its existing split-leg coverage at all three detail levels. The Tarkhan reference concerns the upper panel only.

A Chromium fixture passed the same observer facts through the production resident layer for both adults. It covered default, inventory-only, worn and removed states. Only the worn state enabled the native body uniform, and all three detail levels used the same state, retained their skin bindings and rendered without the extra garment mesh. This tests the renderer with supplied observations.

- [Front](native-wardrobe-tarkhan-front.png) · [Side](native-wardrobe-tarkhan-side.png) · [Chromium trace](native-wardrobe-tarkhan.json)

Both 2.5D atlases were rebaked in Chromium to check the shared implementation. Alpha matched every pixel in both shipped atlases. RGB matched exactly for the male atlas and differed by one blue-channel level at one pixel for the female atlas, so the shipped PNGs were retained.

## Default field and Core checkpoint replay

The regional 2.5D field now enables the adult rig atlas without a `residentWalk` parameter. `residentWalk=legacy` retains the previous sprite path for comparison. The field continues to select the wrap from the Core worn-garment observation. This change applies to the regional 2.5D renderer when selected.

The controlled checkpoint generator saves the same seed 2 settlement before and after a successful `WeavePrimitiveWrap` experiment for each founder. It supplies fibre, cordage and practiced cordage knowledge, and chooses a deterministic successful attempt. The existing Core experiment consumes those inputs and its read model reports the output garment as worn. The test does not simulate autonomous gathering or knowledge acquisition. The product app loaded the resulting saves through its normal checkpoint restore path using release WASM `9202520`. The original snapshot bytes were not edited, and no resident DTOs were injected into the app.

Chromium recorded both sexes drawing the base atlas before weaving and the corresponding wrap atlas after weaving on the default 2.5D field. All four observed founders had the expected garment state. The field captures are raw, map-scale browser screenshots.

- [Checkpoint generator](core-wrap-checkpoint.cpp)
- [Before weaving](core-wrap-field-base.png) · [Trace](core-wrap-field-base.json)
- [After weaving](core-wrap-field-worn.png) · [Trace](core-wrap-field-worn.json)

The 3D app loaded the same post-weaving checkpoint. Its four native residents enabled the worn-fibre material at all three detail levels. The observer audit camera provided close views of one woman and one man while the app rendered the normal world scene.

- [3D woman](core-wrap-three-world-female.jpg) · [3D man](core-wrap-three-world-male.jpg) · [3D trace](core-wrap-three-world.json)

A separate unassisted run of the same WASM sampled seeds 2, 77 and 12345 every simulated day for 40 days. No sample contained a worn wrap. The checkpoint replay therefore verifies Core production and rendering under prepared conditions, while autonomous production and wear remain unobserved at this sampling interval. [Unassisted scan](core-wrap-autonomy-scan.json)

## On-demand wrap atlas

The 2.5D field warms the two base rig atlases on startup. It requests the corresponding wrap atlas only when rendering a supported pose for a resident with a Core-observed worn wrap. The existing motion atlas covers the pose while the rig atlas loads. Chromium restored the base and worn checkpoints in fresh profiles. The base field requested neither wrap atlas and drew both base atlases. The worn field requested each wrap atlas once and drew both. The two deferred PNGs total 823,215 bytes. [Chromium request and draw trace](wrap-atlas-requests.json)

The progression probe repeated the 40-day unassisted runs and inspected inventory and knowledge at the initial state and every 1,440 Core minutes. It counted a living resident as having the ingredients when they held at least two units of raw fibre and one unit of fibre cordage. The separate skill check accepted Practiced and Mastered cordage. Seed 2 had no samples meeting both checks. Seeds 77 and 12345 had eight and four simultaneous resident samples respectively. Seed 77 also retained Hypothesized wrap knowledge across nine observations. The three runs yielded zero sampled worn wraps. Daily samples cannot establish which experiment was selected between observations or rule out a short-lived item. [Probe](core-wrap-progression-scan.mjs) · [Results](core-wrap-progression-summary.json)

## Personal garment demand in Core

A shared stockpile wrap previously counted toward the resident's one-wrap production target, even though only a wrap in personal inventory can be worn. The Core craft decision and the observer now share the wearable-item check. The production target is met by a personal fibre wrap with positive durability. The existing recipe still requires reproducible wrap knowledge, two raw fibre units and one cordage unit.

The regression reproduces the missed craft candidate with a stocked warehouse. The corrected decision leaves the warehouse inventory intact, admits replacement of a worn-out personal wrap, consumes the resident's ingredients, and suppresses another craft candidate once the resident has a wearable wrap.

An unassisted native seed 77 replay at generation version 4 observed a successful discovery at minute 31126 and the first worn item at minute 31127. The baseline and candidate both recorded 26,954 living resident-minutes with wearable inventory across 40 days. This seed did not isolate the shared-stock regression. The prepared warehouse test exercises that specific case.

Chromium loaded a fresh Emscripten 3.1.74 build of the candidate Core. The prepared warehouse checkpoint left all four residents in starter clothing. After the candidate native craft decisions ran, Chromium restored the resulting checkpoint and drew both wrap atlases. Chromium also restored the unassisted native seed 77 checkpoint and drew the wrapped male and unwrapped residents together on the 2.5D field. [Browser and native replay record](core-wrap-personal-demand.json) · [Natural checkpoint as seen in Chromium](core-wrap-natural-wear.png)

A separate unassisted run of the candidate WebAssembly used seed 77 and generation version 4. Across 481 snapshots at intervals of 120 simulation minutes, the first wrap hypothesis appeared by minute 45600 and no worn wrap was observed through minute 58080. The native result and the WebAssembly run therefore have different observed outcomes. The shared-stock fix is verified independently of those outcomes.
