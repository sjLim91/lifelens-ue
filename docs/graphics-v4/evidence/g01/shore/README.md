# Shore silhouettes across Core terrain windows

The Canvas experiment draws a variable-width transition between the observed water edge and the visible deep-water contour. It uses 17 projected sections per observed shore edge and four color bands entirely on the water side. The inner contour curves and narrows or widens inside the Core footprint. Unknown neighboring chunks do not generate a shore. Inlets can cross the transition band and are clipped at the deep-water paint, while their underlying Core links remain intact.

The contour is a rendering decision applied to the observed chunk footprint. Core remains the source for water territory, height, downstream endpoints and picking. At close zoom the color bands, coarse shore corners and river bends remain visible. The product renderer has not been switched.

## Browser check

Chromium ran previous refined and new contour styles at 412×915 and 1440×900 for each of three real Core replay windows. Across the 12 trials, all 9,000 coordinate queries passed, with zero recorded page exceptions. For every pair the water face count, confirmed shore edges and directed link endpoints matched exactly. The check also covered finite shore geometry within the existing standing-water footprint. The two added replay windows each matched a second independent WASM replay, with zero elevation difference on the shared chunk boundaries.

| Scene | Seed | Standing-water triangles | Known shore edges | Downstream links | Desktop comparison |
|---|---:|---:|---:|---:|---|
| Inland lake | 12345 | 128 | 4 | 6 | [Before](lake-1440-refined.png) · [After](lake-1440-natural.png) |
| Coast | 6 | 640 | 9 | 5 | [Before](coast-1440-refined.png) · [After](coast-1440-natural.png) |
| Coastal plains | 8 | 1,024 | 11 | 3 | [Before](plains-1440-refined.png) · [After](plains-1440-natural.png) |

[Browser trace](metrics.json) · [Mobile lake](lake-412-natural.png) · [Mobile coast](coast-412-natural.png) · [Mobile plains](plains-412-natural.png)

From the repository root, start `python3 -m http.server 4188 --bind 127.0.0.1`. Open `http://127.0.0.1:4188/docs/graphics-v4/evidence/g01/?site=coast&water=natural`. Use `site=lake` or `site=plains` for the other windows, or `water=refined` for comparison. Run `node docs/graphics-v4/evidence/g01/water-browser.mjs URL /usr/bin/chromium /tmp/shore-metrics.json` for all 12 trials.
