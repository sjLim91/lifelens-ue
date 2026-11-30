# G00 QA matrix — baseline
Baseline `4b2039780aa39c6bc0580f6519875751bcc74093`. No lockfile at baseline; existing CI install command is authoritative.
| Check | Actual command or requirement | Status |
|---|---|---|
| Install | cd web && npm install --ignore-scripts --no-audit --no-fund | PASS with writable npm cache |
| Types | cd web && npm run typecheck | PASS |
| Regression | python3 Tools/ci_web.py regressions | PASS (36 entrypoints) |
| Build | cd web && npm run build | PASS (Vite chunk-size warning) |
| Preflight | .github/workflows/preflight.yml full job | PASS (local workflow Python commands) |
| Runtime | download web-runtime-latest release lifelens_core.js + .wasm; record release ID, actual SHA256 hashes and ABI/version | PASS provenance and checksums; browser real Core boot recorded |
| Smoke | existing Tools/probe_lifelens_field_browser.mjs on preview /?view=2.5d with Chromium; existing 390×844 thresholds | PASS (headless Chromium, 390×844) |
| Fixed seed | use real seed replay UI; initial seed 12345 from existing web/tests/tests.json; confirm UI reports seed; record exact minute and camera | CONFIRMED 12345 in UI; pauses at minute 491 and 488; renderer view, including local pan, captured in the follow-up for seed 12345 and snow |
| Baseline scene capture | real Core snapshots for land/forest/lake or coast/river/relief/settlement/day/night/rain/snow; report absent states as unverified | CAPTURED — woodland, lake, river, relief, settlement, plains, day/night rain and snowy coast; reference comparison pending |
| Viewport/zoom | 360×800, 412×915, 915×412, 1440×900; wide/mid/close, pan/zoom; record state, mode and actual CSS/DPR | PARTIAL — 16 fixed-minute mouse/zoom/pan captures plus four default captures; touch pinch/pan captured separately; renderer view, including local pan, captured in the follow-up for seed 12345 and snow |
| Paint trace | instrument field drawImage destination and projected geometry without changing rendering; compare land/water and sampled shore; record causal screenshot | REPRODUCED — 412×915 screenshot edge matches axis-aligned water draw rectangle; four lake-boundary pairs matched shared Core samples; analytical flat-projection bias 19.47–28.16 px for the wide capture |
| Frame and lifecycle | ≥10 min; average FPS, p95 frame interval, cache/memory/resource counts, exceptions, mode/resize/zoom; distinguish CI vs real device | PARTIAL — 601.8 s headless; 15.1 rAF/s, 9.6 Canvas redraws/s, per-minute p95 83.4–400.0 ms (target missed); 56 short-run cache samples recorded separately; field/region transitions use document navigation and showed no field dispose before pagehide; WebGL fault teardown observed; 600.6s separate cache run sampled canopy 384, ground 0, terrain 109–109; browser eviction remains open; separate mode replay rewound 3 min |
| Core immutability | compare complete changed paths and protected Core/WASM/simulation boundaries; snapshot identity replay/mode switch | PARTIAL — app/Core path diff clean; same-WASM deterministic readback passed; browser rewind reproduced; second-tab writer rejected; owner closure and successor reload traced with distinct exclusive lock holders; history-navigation and pending-save timing open; prior auto-save error not reproduced in one repeat; same saved bytes restored at minute 1489 after live minute 1620 |
| Visual review | inspect actual captures independently of automated pass | PARTIAL — rectangular lake and real Core sleep pivots observed; controlled Protected-sleep Canvas anchors matched; natural Protected capture, interior/body contact and original visual reference remain open |

Existing `web/tests/tests.json` and workflows remain intact. No npm test script exists at this baseline. No fixture can satisfy actual Core acceptance. No default-mode switch. G00 remains incomplete until evidence is stored and reviewed. For missing scene states, report unverified; do not fabricate.
