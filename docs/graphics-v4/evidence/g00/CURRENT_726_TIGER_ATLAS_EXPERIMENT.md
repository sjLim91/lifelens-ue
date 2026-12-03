# #726: isolated tiger atlas resolution and source-detail comparison

[Verified frame comparison](gfx726-tiger-atlas-verified-crops.jpg): columns are **shipped 80 px / current mid-detail rig re-baked at 112 px / full-detail rig re-baked at 112 px**. Rows are **near / far**. [Machine-readable camera and draw receipt](gfx726-tiger-atlas-verified-summary.json).

- 412×915 software Chromium, real checksum-validated Core seed 58 at minute 600, observed tiger `-5:-7:2821284284969517072`. Three fresh Chrome profiles used the same Core checkpoint `94b956511bf2400cb72783b08d0a3014815bf95575611887306fd91976c034dc`.
- Actual product field painter rendered each variant at the same center, pixel ratio, zoom (3.6 and 0.88), projected ground marker and destination canvas rectangle (135.88 and 87.02 px square). Controlled only the animation time offset for this tiger to sample the same atlas column and row (direction 1, phase 0), independently of browser startup timing. The Core's species, ID, position and behavior were not altered.
- Early screenshots taken after a browser round-trip could be overwritten by an asset-ready redraw; they were discarded. These crops come from the canvas exported in the same JavaScript task as the test paint, with all camera and actual source-frame coordinates asserted equal after normalization.

| Variant | Cell | WebP bytes | Cells / zero-alpha border |
|---|---:|---:|---|
| Shipped, mid rig | 80×80 | 121,190 | 224 nonempty; ≥3 px |
| Experimental, same mid rig | 112×112 | 196,918 | 224 nonempty; ≥5 px |
| Experimental, full rig | 112×112 | 197,244 | 224 nonempty; ≥5 px |

Both higher-resolution versions provide slightly better stripes/edges at close range, but the full rig provides little additional readable detail at the tested size. The geometry/palette still reads similarly at a glance, especially at far zoom. In a 192×170 region with a channel-difference threshold of eight, 112-mid vs shipped differed in 522 near / 439 far pixels; 112-full vs 112-mid differed in 94 near / 156 far pixels. These are image differences, not a realism score. At 112 the compressed file grows by roughly 63% and pixel area almost doubles. No on-device memory/performance was measured. **Keep the 80 px production texture for now; do not merge an atlas or raise the default size based on this result.**

From the existing source rig and bake fixture, next graphics experiment should vary lighting/stripe contrast at **the same pixel budget**, then compare actual lit front and side views and walking/idle rather than spending more pixels for little gain. Continue the resident occlusion/visual-readability audit independently. This report does not close issue #726 or G00, and contains no gameplay or Core changes.
