# G00 protected sleep follow-up

## Natural observation

In Chromium, seed 12345 progressed at 4× to minute 9182 in the bounded search. No active Protected sleep was captured. The terminal frame contained operational SleepingPlace facilities and an Exposed sleeper. [Terminal frame](protected-not-observed.png) · [Core and renderer readback](natural-browser-terminal.json)

The same release WASM was then sampled independently at 120-minute intervals. Seed 6 was sampled through minute 9120. Seeds 8 and 12345 were sampled through minute 12000. The combined 267 samples observed no Shelter facility and no Protected sleep. These sampled intervals do not rule out conditions elsewhere in time or in other worlds. [Seed 6](seed6.jsonl) · [Seed 8](seed8.jsonl) · [Seed 12345](seed12345.jsonl)

## Controlled renderer test

The unchanged native `test_facility_authority` and `test_sleep_environment` passed in a Debug CMake build. The authoritative facility contract defines SleepingPlace as sleep-capable and Shelter as weather-protecting. An unmodified snapshot of the one-character native test setup was rejected by WASM because its runtime still referenced removed characters. The audit exporter keeps the entire roster and object graph and uses the test's controlled placement and setup. It exports only after the target resident reaches Protected sleep. No source file under Core was edited. [CTest output](test.log) · [Fixture provenance](fixture-provenance.json)

The release WASM restored that derived snapshot and itself reported resident 1 in active Protected sleep. The Chromium probe staged the validated snapshot in an isolated profile, opened the normal field observer and paused at minute 38533. Resident 1 occupied operational Shelter 99002 at grid (1012, −945) during both captures. The resident sprite used atlas cell 11 and the shelter sprite used `hut.webp`. The resident transform origin and bottom midpoint of the shelter drawing rectangle were within 0.00002 canvas pixels. The shelter was drawn at alpha 0.52 in both frames. [Draw trace](browser.json) · [Alignment](alignment.json)

The close image shows the sleeping figure in front of the base of the shelter and the neighboring sleeping mat separately. The anchor measurement confirms that the underlying projected point is shared. The picture leaves the sheltered interior and body-to-bed contact visually ambiguous. This is a controlled fixture and cannot satisfy natural-world acceptance. [Wide](protected-fixture.png) · [Close](protected-fixture-close.png)

## Reproduction

- Build the unchanged native Core in Debug and run `test_facility_authority` and `test_sleep_environment`.
- Run `derive-fixture.py` from the repository root and redirect to a temporary C++ file. Compile it with C++17, `-I Source/LifeLensCore/include` and the native build's `liblifelens_core.a`. Run the executable with a temporary binary output path.
- Run `node check-fixture.mjs /tmp/fixture.bin` from the repo root, using this directory's script path and the verified runtime under `web/dist/runtime`. Redirect its output to a temporary JSON file.
- Stage the verified WASM pair under `web/public/runtime` and use the isolated Vite dev server on port 4174. Run the existing `observed-scenes.mjs` probe with the field URL, Chromium, an output file path, `protected-fixture` and the temporary JSON path. The natural-browser run uses `protected` and records a terminal capture if no matching directive is found before its timeout.
