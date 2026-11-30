# Resident gait controllers

The actual 3D resident renderer now retains a presentation-only world-space target for each detected stance foot. The existing thigh/calf inverse kinematics follows the target as the actor moves. The controller blends in and out, releases on authored swing or excessive stretch, and clears state on sleep, distant animation, terrain recentering or rebasing. Existing sole penetration correction remains active and the actor's Core motion is unchanged.

The Chromium fixture ran the native MakeHuman model on a controlled slope for 150 updates at 1/60 s. The resident spent 77 updates walking. Left and right feet each entered and left stance, capturing six and seven distinct support targets. The rebase test cleared both controls. Page exceptions were zero. A fully weighted ankle could still differ horizontally from its target by approximately 0.14 world units when the existing two-bone solver was reach-limited. This is bounded stance assistance. Exact slide-free gait, pelvis compensation and live multi-seed slope acceptance remain open. [Trace](walk.json) · [Fixture capture](walk.png)

The same corrected rig produced an eight-direction, eight-phase transparent atlas. Each cell is 96×112 px. Rows start facing the actor and rotate in π/4 increments around its heading. Columns follow animation phase. All 64 alpha bounds were nonempty and inside the cells. The atlas covers one adult appearance and is stored as G06 evidence. The 2.5D renderer still needs a complete asset set with tested foot pivots and style correspondence before replacement. [Atlas](walk-atlas.png)

The TypeScript check and all 22 existing resident motion checks passed. The browser evidence uses the existing native resident fixture and is separate from the running Core scenes.

## Pelvis support and 2.5D connection

The 3D renderer now lowers the pelvis bone only when the stance target exceeds the leg's usable reach. Lowering is damped and limited to 7.5% of actor height. The overlay restores the mixer-authored pelvis translation before the next pose and preserves the actor root. In a repeat of the same fixed-step slope fixture, maximum horizontal ankle error among stance samples above 0.8 weight fell from 0.1408 to 0.0904 world units. The largest pelvis drop was 0.1234 world units. Residual slide remains measurable. [Updated trace](pelvis.json)

The updated rig was baked again and connected to the actual 2.5D field with `?view=2.5d&residentWalk=rig`. It covers observed walking for unwrapped adult female residents. Other poses and appearances keep their existing sprites. The 8×8 atlas uses cells of 96×112 px with a camera-projected ground pivot of (48, 95.4). The new asset derives from the documented CC0 MakeHuman body and Quaternius motion sources with a slope-adjusted gait. [Connected atlas](../../../../../web/public/field/walk-rig-adult-female.png)

With the real release WASM and seed 2, Chromium recorded 16 atlas draws across four phase columns and three heading rows, with zero page exceptions. All 64 cells passed transparency and crop checks. The screenshot retains a visible style difference between the rig-derived and older illustrated art. TypeScript and all 159 presentation and 22 resident-motion checks passed. [Product trace](field-rig-walk.json) · [Product capture](field-rig-walk.png)

## Illustrated field palette

The sprite baker now uses warm diffuse lighting, earth-brown cloth, UV-anchored fine cloth grain and a soft dark edge treatment on the body material. The controlled bake overrides and restores its material callbacks and does not install this palette in the live 3D renderer. The 2.5D draw size was increased to bring visible body height closer to the existing painted resident sheet. The ground pivot, heading order and gait samples are preserved.

All 64 cell alpha bounds matched the prior bake exactly and remained inside their cells. The screenshot from the real seed 2 2.5D product route captured the new artwork alongside the existing illustrated actors. Chromium counted 16 new sheet draws across three heading rows and recorded zero page exceptions. TypeScript and 159 presentation checks passed. The new palette reduces the blue-gray contrast. Cloth silhouette, model shape and the painted figure's brushwork remain visually distinct. [Current atlas](../../../../../web/public/field/walk-rig-adult-female.png) · [Product capture](field-style-live.png) · [Trace](field-style-live.json)

## Consistent field wardrobe

The field preview previously mixed one rig-derived female walking outfit with illustrated male and idle outfits. The baker now fits the same earth-brown tunic design to the male and female rigs, including the posed thighs and the uneven hem. Each atlas contains eight headings, eight walking phases and an idle pose for each heading. This keeps the same outfit through walk/idle transitions. Both sheets must decode before the preview draws either one, avoiding a mixed wardrobe caused by partial loading.

The new tunic is the preview's neutral presentation clothing. Actual Core-observed wraps and unsupported actions keep their existing illustrations. Chromium on the seed 2 observer recorded female/male walking draws (8/5) and idle draws (16/7), with zero page exceptions. All 144 sprites were nonempty and inside their cells. TypeScript and 159 presentation checks passed. [Product capture](field-tunic.png) · [Draw trace](field-tunic.json)

## Original male wardrobe restored

At the user's request the 2.5D preview now routes male residents through the existing motion sheets, so they retain the original clothing in both walking and idle. The female rig-derived walk and idle sheet remains active in the preview for eligible residents. The original male asset is used directly, and the rejected male tunic bake remains recoverable from its earlier repository revision.

On the release-WASM seed 2 observer, Chromium recorded 26 draws from the original male sheet, including walking and idle, plus 24 female rig sheet draws. There was no request for the male rig sheet and no page exception. TypeScript and 159 presentation checks passed. [Capture](field-male-original.png) · [Draw trace](field-male-original.json)

## Shared tunic and Core-driven clothing

The later wardrobe decision uses the female rig's brown tunic design for both adult base rigs. The opt-in 2.5D route selects the matching female or male sheet, with a separate lighter and longer fiber wrap sheet. Both garment families include walking and idle in eight headings. Unsupported ages and actions use the existing field artwork.

The 2.5D and 3D paths share the worn-wrap validator. It uses the Core-provided item kind, material, positive quantity, quality and durability in the resident's worn slot. Fiber materials, inventory ownership, era labels and research counts never assign clothing in presentation. Core already defines PrimitiveWrap under protection technology with practiced FiberCordage as a prerequisite. No additional garment types or technology rules were introduced.

Chromium recorded 27 rig draws from the two base sheets on the live seed 2 observer. A separate renderer check on cloned read-only inputs tested eight combinations: base, ownership/knowledge without wear, valid worn fiber wrap and removed wear for both sexes. All selected the expected sheets. The isolated inputs exercise presentation only, so a natural research-to-wear transition in this seed remains outside the capture. All 144 new wrap cells passed crop and alpha checks. TypeScript and 159 presentation checks passed. [Live field](field-wardrobe.png) · [Wardrobe comparison](wardrobe-states.png) · [Trace](field-wardrobe.json)

## One-piece clothing silhouette

The bake replaces the short lower shell with a continuous cloth surface from shoulder to hem. Its diagonal neckline, closer waist, soft vertical folds and irregular hem give the outfit a single silhouette. Hip and thigh landmarks drive the drape during walking. Both base tunics and both fiber wraps were rebaked. The wrap retains its lighter fiber palette and longer hem. The baked male and female pivots were measured separately and applied to the Canvas draw.

Chromium drew both revised base sheets in the real seed 2 field. The eight wardrobe fixture cases still selected the appropriate worn state. All 288 atlas cells had visible pixels and inset alpha bounds. TypeScript and 159 presentation regressions passed. The change is limited to the opt-in rig wardrobe's walking and idle art. [Live field](field-drape.png) · [Wardrobe comparison](wardrobe-drape.png) · [Trace](field-drape.json)

## Close-fitting shoulder and chest

The bake now uses the skinned body surface for fabric over the shoulders and chest. The loose outer cloth mesh begins at the waist, where both surfaces use the same fabric color. The upper opening no longer uses a separate raised ring. The lower cloth still follows the hips and thighs. This treatment applies to both base tunics and both fiber wraps.

All 288 frame bounds remain inside their cells, and the four ground pivots match the previous bake. The clothing state selection and pose timing stay the same. [Wardrobe close-up](wardrobe-fitted.png) · [Live field](field-fitted.png) · [Draw trace](field-fitted.json)

## Fiber-gather clothing continuity

The 2.5D rig atlas adds four fiber-gather phases in each heading, sampled from the existing 3D low-harvest clip. Each of the four sheet variants uses its own same basic or worn-wrap outfit in walking, idle and fiber gathering. The renderer uses the additional frames only when the normal FieldResidentMotion path reports gathering Fiber at the observed target. Other materials retain their current artwork and the change adds no represented tools or Core actions.

The four atlases have 128 added inset cells. All 288 old cells were pixel-identical after the rebake. Chromium checked eight read-only renderer cases for two sexes, including pre-arrival, valid gathering in both outfits and an actor outside the target. The idle frame was used for the pre-arrival input without observed displacement. The seed 2 live check exercised both rig variants and recorded no page exceptions. A live fiber harvest did not occur during this capture, so the added action itself was exercised through the renderer fixture. TypeScript and 159 presentation checks passed. [State comparison](fiber-gather-states.png) · [Trace](field-fiber-gather.json)

## Split-leg male outfit

The male atlas now uses the fitted, separately skinned knee-length lower clothing with the same fabric palette, leaving the loose skirt mesh to the female bake. This applies to both male wardrobe states and all three included actions. The fiber wrap retains its lighter fabric tone. The female atlases are unchanged.

Both male sheets were rebaked. All 208 cells passed alpha bounds checks with the existing ground pivots. Chromium exercised the real field preview plus the wardrobe and fiber-gather fixtures without page exceptions. [Wardrobe](male-split-wardrobe.png) · [Gather poses](male-split-gather.png) · [Draw trace](male-split.json)

See the [archaeological clothing references](HISTORICAL_CLOTHING.md) for the revised fiber material and the limits of the current silhouette.

## Adult action art review

The production 2.5D field now uses on-demand directional rig art for eating, drinking, washing, construction, craft, tending, facility work, conversation, care and teaching. It retains the same field palette, camera, skinning and garment silhouettes used by the walking atlases. The four WebP assets cover both adult body variants with and without the worn fibre garment. Each atlas has 288 directional cells with a verified transparent margin, four distinct front poses per clip and a matching projected ground pivot. Sources are the recorded MakeHuman bodies and Quaternius animation clips. The recipes do not draw extra utensils or assign new simulation activities. [Asset and clip evidence](action-atlas-proof.json) · [Source audit](../../g00/coverage/FILE_AND_ART_AUDIT.md)

Conversation, teaching and care require a nearby Core target resident and turn the displayed character toward that target. The Chromium matrix tested 22 actor/action combinations including the existing sleep fallback, and checked that targetless conversation, education and caregiving resolve to idle. Data for the action matrix were supplied to the product painter as a renderer fixture. The separately restored Core field scene confirmed the production route and dressed gait. [Action matrix](action-review.json) · [Visual sheet](action-review.png)

Review remains open for native live coverage of all actions, non-adult and non-fibre gathering art, sleep matching the new palette, unique silhouettes for gestures that share clips, and life-stage, bedding and occlusion acceptance. TypeScript, 159 presentation checks and 22 resident-motion checks passed. The unresolved source rights on historic field images remain recorded under G00.

## Adult side-lying sleep and ground contact

The field sleep bake now rolls the same adult rig onto its side with bent knees. It places one hand by the cheek and the other near the chest, solves both elbows and relaxes the fingers. Support sampling distinguishes the hips and trunk from arms and legs. The pose levels the trunk and clears low limbs before aligning to the unchanged Core root. The atlas uses four readable profiles across the eight headings so an end-on sleeping sprite cannot resemble standing. The field uses a wider ground shadow for the sleeping silhouette.

All four body and garment variants passed the skinned surface check on the bake plane. The lowest measured surface was 0.004 world units above the plane and the hips and trunk were within 0.031 world units. All shipped cells fit without clipping. Chromium restored a real sleeping resident and sampled the new sleep atlas in the product field. This checks the flat bake plane and the supported field view; other 3D sleep poses use the existing implementation. TypeScript and 162 presentation tests passed. [Visual comparison](sleep-contact-comparison.png) · [Contact measurements](sleep-contact-atlases.json) · [Actual field trace](sleep-contact-browser.json)

### Native 3D sleep support

Chromium exercised the production native rig on sloped ground and an operational sleeping place using adult, child, teen and elderly variants. The settled lowest skinned vertex was 0.012 world units above the support in all eight cases. The actor root stayed at the same coordinates. The correction lowers the body near rest and blends out as the wake motion starts. These are 3D fixture results. Age-specific 2.5D sleep art and live 3D sleep/wake captures remain open. [Contact samples](native-sleep-support.json)
