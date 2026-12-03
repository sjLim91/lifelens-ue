# #726: current 2.5D resident and tiger readability baseline

This is a G00 review, not #726 acceptance. Tested product renderer and artwork from main after the durable harness merge, with the local #1084 label-only candidate; #1084 is now merged at `09c5c270cd0f51c70744bf65602b38df02df132c`. No new models were loaded. [Issue #726](https://github.com/sjLim91/lifelens-ue/issues/726) also asks for anatomy, topology, rig/LOD and natural motion checks, which are out of scope for these static shots.

## Evidence

[Same-minute storyboard: tiger near, tiger far, residents near](gfx726-mobile-same-minute.jpg) · [Six capture receipts](gfx726-field-compare.json)

- Real published, checksum-validated Core WASM revision `bd272a4021204c6e47f418e84a9fd26f5c252342`. Seed 12, minute 480, Korean field UI, 412×915 browser viewport. Core created the tiger naturally; the renderer did not inject actors, pose orders, paths, or resources. World playback was frozen in this browser test and the observer camera alone was adjusted per subject.
- Target tiger ID `-30:-1:5561816785272963089`, grid `(-933,-6)`, center chunk `(-30,-1)`. Current atlas `wildlife-tiger.webp`; the measured cell is 80×80 and the actual centered destination was **135.9×135.9 px** at zoom 3.6 and **87.0×87.0 px** at zoom 0.88. These are the transparent destination rectangles, not the size of the opaque silhouette.
- At the sampled rear view, the near tiger has low leg/stripe/face definition; at the wide view, orange coat and body shape still distinguish it from the nearby deer by eye. Face readability is **not** established by the rear-facing sample. The outcome is a visual observation, not a claim that a particular GPU path or species identity failed.
- One adult male and one adult female were drawn from the current directional sheets. Their approximate near destinations were 80×103 and 78×105 px. Clothing outline distinguishes them in the captured raised, rear-facing camera, but facial individuality cannot be judged at this angle. Foliage occlusion remains a separate real-world preview issue.
- No uncaught page errors during these six views. No physical phone rendering claim. The <strong>next isolated comparison</strong> is a 112 px-per-cell tiger re-bake from the existing credited model and animation, with the same projected size, pose, light, palette, and camera. It is not a production default or an excuse to replace topology prior to plan gates. Review side/front headings separately rather than extrapolating from rear.

A smaller defect reproduced during the visible browser preview was addressed separately in [#1084](https://github.com/sjLim91/lifelens-ue/pull/1084): the selected resident map label now uses the same Korean formatter as the details panel. That correction is not completion of graphics issue #726.
