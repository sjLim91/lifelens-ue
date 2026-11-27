# Resident gait controllers

The actual 3D resident renderer now retains a presentation-only world-space target for each detected stance foot. The existing thigh/calf inverse kinematics follows the target as the actor moves. The controller blends in and out, releases on authored swing or excessive stretch, and clears state on sleep, distant animation, terrain recentering or rebasing. Existing sole penetration correction remains active and the actor's Core motion is unchanged.

The Chromium fixture ran the native MakeHuman model on a controlled slope for 150 updates at 1/60 s. The resident spent 77 updates walking. Left and right feet each entered and left stance, capturing six and seven distinct support targets. The rebase test cleared both controls. Page exceptions were zero. A fully weighted ankle could still differ horizontally from its target by approximately 0.14 world units when the existing two-bone solver was reach-limited. This is bounded stance assistance. Exact slide-free gait, pelvis compensation and live multi-seed slope acceptance remain open. [Trace](walk.json) · [Fixture capture](walk.png)

The same corrected rig produced an eight-direction, eight-phase transparent atlas. Each cell is 96×112 px. Rows start facing the actor and rotate in π/4 increments around its heading. Columns follow animation phase. All 64 alpha bounds were nonempty and inside the cells. The atlas covers one adult appearance and is stored as G06 evidence. The 2.5D renderer still needs a complete asset set with tested foot pivots and style correspondence before replacement. [Atlas](walk-atlas.png)

The TypeScript check and all 22 existing resident motion checks passed. The browser evidence uses the existing native resident fixture and is separate from the running Core scenes.
