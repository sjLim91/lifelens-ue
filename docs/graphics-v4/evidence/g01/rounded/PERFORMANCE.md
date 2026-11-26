# Rounded shoreline performance

The plan proposes at least 30 average FPS, p95 frame interval at most 50 ms and at least ten minutes of observation with lifecycle checks. The comparison below measures the standalone Canvas replay during scripted pan and zoom. The Linux executor exposed no GPU render device, and Chromium 156 reported ANGLE SwiftShader when queried for its WebGL renderer. The x86-64 executor had a two-CPU cgroup quota. The browser emulated a 412×915 mobile viewport at DPR 1. These results apply to this software-rendered replay.

| Replay | Gradient average FPS | Rounded average FPS | Gradient p95 (ms) | Rounded p95 (ms) |
|---|---:|---:|---:|---:|
| Lake | 59.0 | 59.5 | 16.8 | 16.8 |
| Coast | 48.6 | 46.2 | 33.4 | 33.4 |
| Coastal plains | 42.4 | 36.7 | 33.4 | 33.4 |

Both styles meet the two cadence targets in all six short trials with 120 intervals per trial after eight warm-up frames. Rounded coastal plains has the smallest measured margin and runs 5.7 FPS below the prior gradient. Chromium reported zero page exceptions. [Short trial data](performance-mobile.json)

## Ten-minute coast replay

The rounded coast recorded 32,190 intervals over 600.009 seconds, averaging 53.6 FPS with p95 at 33.3 ms. All 693 picking probes passed and Chromium reported zero page exceptions. Raw JavaScript heap usage fluctuated between 6.7 and 29.4 MiB. Heap capacity increased from 14.8 to 68.8 MiB. The probe retained frame samples and did not collect a post-GC retained-heap profile or native Canvas resource counts. The run passes the cadence targets. Memory stability, GPU-accelerated product behavior and real-device performance remain open. [Sustained measurements](performance-sustained.json)

A separate Chromium replay exercised wheel zoom, pointer drag, a landscape-sized resize and three WebGL-to-Canvas transitions. Each transition retained the camera state and released the outgoing WebGL context explicitly. Across eight paired viewport/backend measurements, all 5,972 picking probes passed with zero page exceptions. [Interaction and lifecycle trace](performance-lifecycle.json)

## Narrow water connectivity

A geometry check sampled the rounded rings at 1/16-chunk intervals between cardinally adjacent standing-water chunk centers. The rings contained all 68 coast samples and all 85 coastal-plains samples. The lake fixture had no adjacent standing-water chunk pair. This checks centerline preservation at shared edges. It does not measure the retained visual width or confirm each stream inlet.

## Reproduction

Serve the repository root over HTTP. Run the browser driver with a writable output directory. The `performance` mode runs the short six-trial comparison. The `sustained` mode observes the rounded coast for at least ten minutes and samples the JavaScript heap once per minute.

```sh
node docs/graphics-v4/evidence/g01/water-browser.mjs \
  http://127.0.0.1:4190/docs/graphics-v4/evidence/g01/ \
  /usr/bin/chromium /tmp/metrics.json performance
```
