# Graphics V4 progress — 2026-11-25
Canonical plan: [MASTER_PLAN.md](MASTER_PLAN.md).
Baseline main: `4b2039780aa39c6bc0580f6519875751bcc74093`; GitHub compare base...main identical (0 commits, 0 files) at start.
Working branch: `graphics-v4/g00-baseline-audit`. No default mode change, simulation source changes or production deployment authorized by this checkpoint.

| Milestone | State | Evidence / blocker |
|---|---|---|
| G00 | IN_PROGRESS | Baseline matched current main. Real Chromium smoke and fixed-seed captures passed. Rectangular water reproduced and correlated with a Canvas paint trace. Follow-up scenes include Core-confirmed river, relief, settlement, plains and snowfall. SVG fallback and motion sheet coordinates verified; field/region lifecycle measured. The ledger and [browser evidence](BASELINE_2026-11-26.md) record what remains before acceptance. |
| G01 | NOT_STARTED | Required predecessor gates not accepted. |
| G02 | NOT_STARTED | Required predecessor gates not accepted. |
| G03 | NOT_STARTED | Required predecessor gates not accepted. |
| G04 | NOT_STARTED | Required predecessor gates not accepted. |
| G05 | NOT_STARTED | Required predecessor gates not accepted. |
| G06 | NOT_STARTED | Required predecessor gates not accepted. |
| G07 | NOT_STARTED | Required predecessor gates not accepted. |
| G08 | NOT_STARTED | Required predecessor gates not accepted. |
| G09 | NOT_STARTED | Required predecessor gates not accepted. |
| G10 | NOT_STARTED | Required predecessor gates not accepted. |
| G11 | NOT_STARTED | Required predecessor gates not accepted. |
| G12 | NOT_STARTED | Required predecessor gates not accepted. |

## Evidence

- Initial GitHub audit branch was `f9ea97b14a8499189014d33a5f975306a2dc364d`. Its Web, test, Core and WASM source trees match the baseline; only documentation and field QA workflow differ.
- The previous GitHub DNS block was cleared for this session. The release WASM pair verified against its published checksums.
- [Baseline evidence](BASELINE_2026-11-26.md) records real Core captures, the rectangle reproduction, test boundaries and measured gaps. [Audit ledger](AUDIT_INVENTORY.csv) records the file-level evidence and remaining review.

## Continuation

1. Finish source-level reachability and test/asset dispositions for all relevant paths, including the historical and generated review files in the broad ledger.
2. Close the scene, asset provenance, lifecycle and measurement gaps listed in the QA matrix.
3. Require G00 acceptance before G01 prototype comparison and ADR.
