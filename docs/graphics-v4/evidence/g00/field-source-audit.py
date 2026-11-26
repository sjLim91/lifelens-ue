"""Record the reviewed field modules and add baseline graphics contracts to the ledger."""
import csv
import subprocess
from pathlib import Path

ledger = Path('docs/graphics-v4/AUDIT_INVENTORY.csv')
with ledger.open() as stream:
    reader = csv.DictReader(stream)
    fields = reader.fieldnames
    rows = {row['path']: row for row in reader}

field = {
    'asset-atlas': ('Loads 20 primary sprites, 20 SVG fallbacks and four WebP motion sheets; caches three variants for each plant. Motion sheets lack error handlers.',
                    'Keep V3 loader; G04 audit crops, fallback and error telemetry', 'field smoke; assets.jsonl; V3 checks'),
    'natural-art': ('Reads Core coverage and relief; caches seeded forest and ground layouts (384 each). Layouts represent coverage and cannot be interpreted as object positions.',
                     'G05 reuse seed/coverage contracts; instrument culling, clearance, budget and occlusion', 'field-f2f-habitat-checks.mjs'),
    'observer-renderer': ('Paints cached terrain then shore and props, sorts object depth in screen space; only Deer/Hare have field sprites. Ground picking iterates the elevation sampler four times.',
                           'Keep baseline; split geometry/actor/weather based on G01 ADR', 'presentation/run.mjs; fixed-seed/paint/interaction traces'),
    'projection': ('Axis-aligned projection with depth .77, elevation scale 1.3× tile and zoom .6–3.6. Inverse assumes supplied elevation and is not a heightfield intersection.',
                   'G01 prototype and evaluate terrain/picking consistency before deciding', 'field-quarter-view-f2c-checks.mjs; interaction-replay.mjs'),
    'resident-actions': ('Maps actual resident actions and life stage to pose/scale, with action-specific tool rendering. Motion frames cover a subset of the actionable state graph.',
                         'G06 map action-specific coverage and verify grounded poses', 'field-resident-f2b-checks.mjs'),
    'resident-presentation': ('Tracks interpolated positions, heading and short action pulses. Bitmap path crops by garment/sex/frame then returns early; vector path handles richer heading.',
                               'G06 compare motion/pose embodiments and ID/anchor continuity', 'field-resident-f2a-checks.mjs; field-resident-f2b-checks.mjs'),
    'river-presentation': ('Uses Core-derived endpoints with two quadratic curves and three capped strokes. Uses no river surface or join geometry.',
                           'G03 replace presentation geometry; preserve observed endpoints', 'field-observer-f0-f1-checks.mjs; G03 browser river census'),
    'scene-clarity': ('Maps observed facility types and non-operational construction to distinct art; seeded decor clearance and alpha occlusion affect visibility only.',
                      'G05/G08 retain truth constraints and verify displayed footprint', 'field-clarity-f1b-checks.mjs'),
    'settlement-illustration': ('Blends ground around observed clustered facility anchors. Requires enough corroborating anchors and lacks reliable QA coverage for real advanced settlements.',
                                'G08 compare with real facility/production observation', 'field-visual-rebuild-v3-checks.mjs'),
    'terrain-compositor': ('Caches 112 terrain textures (80×80); all cached tiles painted as rectangles at .5 elevation. Shore samples elevation but current caller drops it.',
                            'G02/G03 replace the bitmap/shore path after G01; keep baseline renderer', 'field-visual-rebuild-v3-checks.mjs; interaction-trace.json'),
    'weather-presentation': ('Uses Core daylight/cloud/weather for tint and capped screen-space particles. Lacks local light, shadows and surface response.',
                             'G09 use Core condition gates and verify surface/local brightness', 'field-visual-rebuild-v3-checks.mjs; actual rain capture'),
}
for slug, (finding, disposition, target) in field.items():
    path = 'web/src/render/field-' + slug + '.ts'
    rows[path].update(route='field-canvas from observer-engine', status='SOURCE_REVIEW_PARTIAL',
                      evidence=finding, provisional_disposition=disposition, test_target=target,
                      remaining='Independent runtime validation of the milestone-specific behavior')

baseline = '4b2039780aa39c6bc0580f6519875751bcc74093'
for path in sorted(Path('docs').glob('FIELD*.md')):
    name = path.as_posix()
    mode, kind, sha, size, _ = subprocess.check_output(
        ['git', 'ls-tree', '-l', baseline, '--', name], text=True).split()
    title = next(line.lstrip('# ') for line in path.read_text().splitlines() if line.startswith('# '))
    rows[name] = dict(path=name, blob_sha=sha, bytes=size, route='documentation only',
                      status='DOC_INDEX_PARTIAL', evidence=title,
                      provisional_disposition='PRESERVE; consult during relevant checkpoint',
                      test_target='presentation/run.mjs and G00 visual QA',
                      remaining='Reconcile visual acceptance claims with G00 browser evidence and newer canonical plan')

with ledger.open('w', newline='') as stream:
    writer = csv.DictWriter(stream, fields, quoting=csv.QUOTE_ALL, lineterminator='\n')
    stream.write(','.join(fields) + '\n')
    writer.writerows(rows[key] for key in sorted(rows))
