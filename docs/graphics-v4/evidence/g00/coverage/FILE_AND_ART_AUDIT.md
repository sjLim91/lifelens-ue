# G00 file and art source audit

The [705-row inventory](../../../AUDIT_INVENTORY.csv) now links 12 rendering modules to specific passing baseline contracts. The links cover atlas allocation, habitat decoration, actor placement, projection, field rivers, occlusion, facility placement, terrain compositing, weather, terrain seams and water geometry. The Node presentation suite passed 159 checks. The linked assertions combine source-level and executable fixture checks. Browser activation and scene-specific visual risks remain recorded per file. [Test output](presentation-regression-audit.log)

For the 45 shipped field images, the [per-file source record](asset-origin-decisions.json) records the earliest commit observed at the current path, the latest file revision, Git blob, SHA-256 and Chromium-decoded dimensions. The bytes in the working tree match the latest recorded blobs. A fresh Chromium decode and Canvas rasterization reproduced the existing measurements byte for byte, including alpha bounds and atlas crop metrics. [Chromium asset measurements](../follow-up/field-alpha.json)

| Shipped set | Files | Source evidence | Open evidence |
|---|---:|---|---|
| SVG fallbacks | 20 | Editable vector files in Git. PR 1059 describes the replacements as original local vectors. The current XML has no external SVG references or attribution elements. | Authorship and terms for V4 reuse |
| Primary WebP sprites | 20 | Deployed files introduced by PR 1060. | Editable upstream source or generation receipt, authorship and reuse terms |
| Resident motion WebPs | 4 | Added by PR 1062 and updated by PR 1063. | Editable upstream source or generation receipt, authorship and reuse terms |
| Meadow texture | 1 | Deployed WebP introduced by PR 1063. | Editable upstream source or generation receipt, authorship and reuse terms |

The 25 WebP containers contain image and optional alpha chunks. None contain EXIF, XMP or ICC chunks. The reviewed repository, archived PR payloads and available attachment directories supplied no original reference images or field-art rights grant. The V4 reuse decision stays on hold for these assets. The art files retain their baseline disposition. [Archived PR records](field-origin-prs.jsonl)

The 24 GLBs recorded separately in the source ledger matched their provided receipt SHA-256 values. The receipts identify Quaternius and MakeHuman-derived CC0 character assets and credited CC BY 4.0 wildlife. Hash verification ties the local copies to those receipts. Visual suitability, dynamic alignment and attribution on reuse are tracked separately. [Wildlife credits](../../../../../web/public/vendor/wildlife/CREDITS.md)

## Reproduction

Run `node web/tests/presentation/run.mjs` from the repository root. For the Chromium image check, serve `web/public` as the HTTP root and run `node docs/graphics-v4/evidence/g00/field-alpha-browser.mjs http://127.0.0.1:4198/ /usr/bin/chromium /tmp/field-alpha.json`. Compare its output with the linked measurements.
