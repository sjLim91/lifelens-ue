# G00 sustained field and WebGL storage evidence, 2026-12-03

[Run and durable logs](https://github.com/sjLim91/lifelens-ue/actions/runs/47030115428) · [Browser screenshots, JSON and runner provenance](https://github.com/sjLim91/lifelens-ue/actions/runs/47030115428/artifacts/15684176864) (Actions retention 30 days). PR [#1082](https://github.com/sjLim91/lifelens-ue/pull/1082) added the harness. Evidence below comes from that run, not from the earlier local run whose measurements were unavailable.

- Tested PR head: `52f1b2df708ab67fb476e2fc33f4840bd22a0e41`. Harness merged at `9b6285e0324bf70b9467ac49465e9484c891b3cc`, with no product renderer or Core changes in that merge.
- Ubuntu GitHub Actions, Chrome 158.0.8127.88, software-rendered browser. Published Core revision `bd272a4021204c6e47f418e84a9fd26f5c252342` validated against the published JS and WASM SHA-256 manifest.
- Actual Core seed 2, 4 founders, browser restored an unmodified Core-authored checkpoint (minute 480), 412×915 emulated viewport. At speed 1× and the measured effective camera zoom ~1.42, the sampled world progressed from minute 484 to 7745. This is not a physical phone or a guarantee at maximum zoom.

| Metric | Result |
|---|---:|
| Duration | 605.12 s |
| Mean requestAnimationFrame callbacks | 54.82/s |
| Mean actual Canvas redraws | 11.98/s |
| Frame interval p95 | 33.3 ms |
| Canvas redraw p95 | 34.2 ms |
| Sampled visible triangles, texture cache | 185 triangles, 55 textures (all 41 samples) |
| Sampled JavaScript heap | 18.75–55.36 MB; last 43.60 MB |
| Close and wide mesh-picking probes | 23 close + 437 wide |
| Maximum observed wide shared-edge seam | 0 px |
| Reported browser exceptions | 0 |

The proposed frame callback/timing values (30/s proxy and p95 ≤ 50 ms) were met for this one workload. The lower actual redraw rate is reported separately; neither metric proves 55 rendered frames/s. Sampled JS usage is not whole-browser retained memory or GPU memory. This run does not close other viewports, repeated resize/history, or physical-device performance.

## Separate WebGL/context loss and storage run

The other Chrome profile ran the actual Core in the 3D observer and intentionally lost the WebGL context using the browser testing extension. It recovered into 2D with the same seed and one exclusive writer in each observation. Periodic committed saves advanced (480 → 654 → 834 → 1014). No storage banner failures or uncaught browser errors were observed in this attempt. A direct safe-mode **browser navigation** restored committed minute 1014, while the pre-navigation live read was 1032. The observed rewind was **18 simulation minutes**. This did not exercise the explicit field↔region product button that waits for a checkpoint. It also does not establish that the earlier intermittent failure is eliminated.

Next: distinguish app-controlled navigation from browser reload/history exits and verify cache, fresh checkpoint and writer handoff semantics separately. Keep G00 open; do not mark a stage complete merely because the evidence-collection workflow succeeded.

## Machine-readable summary and continuing evidence

```json
{
  "performance": {
    "viewport": {
      "width": 412,
      "height": 915
    },
    "seed": "2",
    "durationMs": 605123.6,
    "zoom": 1.4232018011541239,
    "callbackHz": 54.82185788159642,
    "canvasDrawHz": 11.981023381008443,
    "frameIntervalP95": 33.30000000000109,
    "drawP95": 34.199999999953434,
    "firstMinute": 484,
    "lastMinute": 7745,
    "geometryProbes": 23,
    "wideGeometryProbes": 437,
    "maxWideSeamPixels": 0,
    "proposedCadenceTargetsMet": true,
    "samples": 41,
    "first": {
      "elapsedMs": 15102,
      "minute": 661,
      "triangles": 185,
      "maps": {
        "textures": 55
      },
      "jsHeapBytes": 55362929,
      "frameCount": 691,
      "drawCount": 179
    },
    "last": {
      "elapsedMs": 605091.2000000001,
      "minute": 7741,
      "triangles": 185,
      "maps": {
        "textures": 55
      },
      "jsHeapBytes": 43599155,
      "frameCount": 33173,
      "drawCount": 7249
    }
  },
  "webgl": {
    "rows": [
      {
        "phase": "three-before-loss",
        "seed": "10007228052658476317",
        "liveMinute": 557,
        "savedMinute": 480,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-after-loss",
        "seed": "10007228052658476317",
        "liveMinute": 630,
        "savedMinute": 480,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-checkpoint-1",
        "seed": "10007228052658476317",
        "liveMinute": 768,
        "savedMinute": 654,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-checkpoint-2",
        "seed": "10007228052658476317",
        "liveMinute": 900,
        "savedMinute": 834,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "two-checkpoint-3",
        "seed": "10007228052658476317",
        "liveMinute": 1032,
        "savedMinute": 1014,
        "storageFailures": [],
        "oneWriter": true
      },
      {
        "phase": "safe-reload",
        "seed": "10007228052658476317",
        "liveMinute": 1014,
        "savedMinute": 1014,
        "storageFailures": [],
        "oneWriter": true
      }
    ],
    "errors": []
  }
}
```
