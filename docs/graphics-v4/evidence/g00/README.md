# G00 baseline evidence

Run commands from the repository root. See [the baseline report](../../BASELINE_2026-11-26.md) for source/runtime SHAs and measurement limits.

1. Download the four `web-runtime-latest` release artifacts. Verify the pair with `sha256sum -c SHA256SUMS.txt`. Place the verified JS/WASM under `web/public/runtime` for the local build.
2. Install Web dependencies with the CI flags and a writable cache. `observed-package-lock.json` records the resolved dependency graph from the baseline run.
3. Run `npm --prefix web run typecheck`, `npm --prefix web run build`, `python3 Tools/ci_web.py regressions` and `bash docs/graphics-v4/evidence/g00/preflight-commands.sh`.
4. In another terminal, run `npm --prefix web run preview -- --host 127.0.0.1 --port 3000`.
5. Run the unchanged smoke with `node Tools/probe_lifelens_field_browser.mjs 'http://127.0.0.1:3000/?view=2.5d' /usr/bin/chromium /tmp/field-smoke.png`.
6. Run each of `fixed-seed.mjs`, `interaction-replay.mjs`, `mode-replay.mjs` and `scene-replay.mjs` with the same URL and browser arguments, using a filename in a separate existing output directory for each probe. These scripts take real Chromium captures and use temporary profiles. The live Core runs from seed creation to the pause action. Checkpoint times can vary between runs.
7. Run `node docs/graphics-v4/evidence/g00/wasm-census.mjs` to read the same pinned WASM separately from the browser session.
8. For static evidence, use `git ls-files -z web/src | node docs/graphics-v4/evidence/g00/import-graph.cjs`. Run `python3 docs/graphics-v4/evidence/g00/inspect-assets.py` after the build to inspect the tracked and staged assets. Pillow is required. `update-audit-ledger.py`, `field-source-audit.py` and `qa-content-audit.py` and `candidate-content-index.py` record the partial ledger from those results. The QA script uses PyYAML.

The Chromium probes forward original Canvas operations and record a bounded, test-only trace. They do not instrument Core execution or change application source.
