# G00 renderer lifecycle and fallback

Chromium used a fresh test profile and the baseline Vite dev app. The served release WASM matched SHA-256 `9d22b3d406f42dd923f74c01004a47b246b4487f8d5ecacae75a3c383af82b9f`. The application code ran unchanged. The probes instrumented browser Canvas or renderer calls and recorded the original behavior.

## Mode transitions

The field → region → field control was exercised twice at 412×915. Each navigation created a document with a distinct time origin. All four outgoing documents reported `pagehide.persisted=true`, which signals that Chromium intended to cache the page. The two outgoing field documents still held 30 terrain texture canvases, 20 sprite images, 12 plant variants, four motion sheets and four tracked resident positions at pagehide. The probe observed zero field `dispose()` calls before pagehide. It does not observe browser eviction or garbage collection. [Round-trip trace](mode-lifecycle.json)

The baseline mode toggle navigates using `location.assign` in `App.tsx`. The engine's pagehide handler suspends resident AI, stops the simulation clock and starts a checkpoint save. The disposals live in the React effect cleanup and field fallback handling, which are separate paths. G11 should account for retained document resources as well as explicit teardown. The earlier rewind remains a separate G10 finding.

A second run used browser history to go back two entries. The returned field view had a new document time origin and no persisted pageshow event, despite the earlier pagehide hints. Chromium reported one held exclusive world-writer lock and zero pending locks when sampled after the return. The sample provides no continuous lock-handoff or memory-release proof. [History trace](mode-lifecycle-history.json)

## Field asset paths

Chromium blocked 25 field WebP requests. The real Core reported a population of four. All 20 SVG fallback URLs loaded. Seven SVG assets were observed on the canvas, including pine, cedar and oak through the generated color variants. This validates fallback loading for the full sprite set and actual rendering for the observed subset. [Trace](field-fallback.json) · [Screenshot](field-fallback.png)

Across four resident motion sheets, the exclusive lower alpha bound of all 96 tiles is row 186, matching the translated baseline in `drawResidentFrame`. The current pose map references all 24 cell indices and stays within the sheet. This checks the atlas coordinate convention. The visible sole-to-terrain contact across poses and the bed anchor remain open. [Motion sheet measurements](resident-sheet-anchors.json)

## Reproduction

Stage the verified runtime under `web/public/runtime/` and run the baseline Vite dev server at port 4173. From the repository root:

- `node docs/graphics-v4/evidence/g00/mode-lifecycle.mjs 'http://127.0.0.1:4173/?view=2.5d' /usr/bin/chromium /tmp/mode-lifecycle.json`
- `node docs/graphics-v4/evidence/g00/field-fallback-browser.mjs 'http://127.0.0.1:4173/?view=2.5d' /usr/bin/chromium /tmp/field-fallback.json`
