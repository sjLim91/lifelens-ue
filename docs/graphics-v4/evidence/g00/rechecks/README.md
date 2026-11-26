# G00 targeted rechecks

Remote main still resolves to `4b2039780aa39c6bc0580f6519875751bcc74093`. The app ran from the same source tree using Chromium and the verified release WASM. These checks record baseline outcomes.

## WebGL loss and saved world

The [checkpoint trace](failover-checkpoint.json) samples the existing IndexedDB record before and after an actual `WEBGL_lose_context` loss. In this fresh browser profile, the same Core seed remained active throughout. The saved minute advanced from **800 → 1088 → 1268 → 1489**. Each of the six samples recorded one held world-writer lock. The sampled banner history contained zero auto-save errors, so this run did not reproduce the previous screenshot's save error.

The active 2D world reached minute **1620**, then an explicit navigation to legacy safe mode restored minute **1489**. The saved seed, byte count and SHA-256 were identical before and after navigation. Restore used the committed snapshot successfully, but continuity of the live state across navigation still failed by 131 simulation minutes. This reproduces the checkpoint rewind pattern at a different transition. Exact ordering of final asynchronous writes remains unverified. A single clean repeat does not resolve the earlier intermittent save error.

The recorded arrows report committed IndexedDB points. Live Core minutes and sampled lock counts are separate fields.

## Concurrent writer rejection

A same-origin Chromium tab tried to boot while the original field tab held the exclusive world-writer lock. The original tab held exactly one exclusive lock at each sampled boundary, and the second tab showed the existing duplicate-world error before it could connect to Core. The first tab retained the lock after the second closed. This test covers concurrent boot rejection. It does not trace every lock transition during history navigation. [Writer contention trace](writer-contention.json)

## Owner closure and writer handoff

A separate Chromium run used seed 12345 and the checksum-verified release WASM. The second tab was initially rejected while the first retained the only exclusive lock. Closing the original browser target released that lock. Reloading the same second tab then acquired the sole exclusive lock under a different browser client ID and connected to the same saved world. The IndexedDB checkpoint advanced from minute 494 before closure to 499 after release. The successor started at minute 499, and its checkpoint SHA-256 matched the post-release record. Chromium reported zero page exceptions. Browser history transitions and exact asynchronous save ordering remain outside this run. [Writer handoff trace](writer-handoff.json)

## Actual sleep-frame placement

In the [ground-sleep capture](sleep.png), three residents on seed 12345 were actively sleeping at minute 923 while the nearby SleepingPlace was only planned. At minute 1369, one active sleep directive targeted the same grid coordinate as an operational SleepingPlace. A second sleeper in that frame had no matching facility coordinate. Both cases remained `Exposed` according to Core. The bed-coordinate case establishes a matching position, while protected sleep and mattress/body alignment remain unverified. [Bed-coordinate capture](bed.png)

Across the five observed sleepers, the actual Canvas draw used atlas cell 11. The maximum difference between its transform origin and the renderer's resident ground marker was under 0.00002 canvas pixels. The marker uses the same source coordinate as the draw and subtracts six pixels in the renderer, which the check accounts for. This tests renderer consistency at those observed targets. [Ground-sleep measurements](sleep-anchor.json) · [Bed-coordinate measurements](bed-anchor.json)

## Historical water material

The [existing EGL check](water-shader-egl.json) compiled, linked and rendered six day/night, tone mapping and fog combinations under llvmpipe. The shader dimmed at night and the fog paths converged to the scene fog color. This material remains a QA-only dependency in the app-entry audit, so its passing result does not validate the current Core-driven field shoreline.

## Reproduce

With the verified release staged under `web/public/runtime/` and the Vite dev server on port 4173:

- `node docs/graphics-v4/evidence/g00/failover-checkpoint-browser.mjs 'http://127.0.0.1:4173/?view=3d' /usr/bin/chromium /tmp/failover-checkpoint.json`
- `python3 web/tests/presentation/water-shader-egl.py --output /tmp/water-shader-egl.json`

For sleep or bed-coordinate captures, use the dev server with HMR disabled on port 4174 as described in the [coverage instructions](../coverage/README.md). Run `observed-scenes.mjs` with the field URL, Chromium, a separate output filename and final argument `sleep` or `bed`. Run `python3 docs/graphics-v4/evidence/g00/rechecks/sleep-anchor-check.py /path/to/observed-scenes.json` to derive the pivot comparison.

Run `node docs/graphics-v4/evidence/g00/writer-contention-browser.mjs 'http://127.0.0.1:4174/?view=2.5d' /usr/bin/chromium /tmp/writer-contention.json` to reproduce concurrent boot rejection and lock transfer after closing the first tab.
