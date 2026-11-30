"""Add measured asset and static import evidence without marking rows accepted."""
import csv
import json
import sys
from pathlib import Path

evidence = Path(sys.argv[1])
modules = json.loads((evidence / 'import-graph.json').read_text())['modules']
assets = {row['path']: row for row in map(json.loads, (evidence / 'assets.jsonl').read_text().splitlines())}
ledger = Path('docs/graphics-v4/AUDIT_INVENTORY.csv')
with ledger.open() as stream:
    reader = csv.DictReader(stream)
    fields = reader.fieldnames
    rows = list(reader)

roots = {
    'field': 'web/src/render/field-observer-renderer.ts',
    'region': 'web/src/render/isometric-canvas-world-renderer.ts',
    'legacy': 'web/src/render/legacy-canvas-world-renderer.ts',
    'three': 'web/src/render/world-renderer.ts',
    'legacy-optional-avatars': 'web/src/character-layer.ts',
    'region-overlay': 'web/src/ui/region-map-preview.tsx',
    'globe-overlay': 'web/src/ui/earth-globe-preview.tsx',
}
routes = {}
for route, root in roots.items():
    pending = [root]
    seen = set()
    while pending:
        file = pending.pop()
        if file in seen or file not in modules:
            continue
        seen.add(file)
        routes.setdefault(file, []).append(route)
        pending.extend(edge['target'] for edge in modules[file]['edges'] if edge['kind'] != 'type')

for row in rows:
    file = row['path']
    if file in assets:
        measured = assets[file]
        if '/field/' in file:
            if 'motion-' in file:
                role = 'resident motion sheet, runtime selected by sex/garment'
            elif 'meadow-floor' in file:
                role = 'land-only floor overlay'
            else:
                role = 'SVG load fallback' if file.endswith('.svg') else 'primary WebP sprite'
            row.update(route='field: ' + role, provisional_disposition='KEEP_BASELINE; G04 reuse pending provenance',
                       test_target='field browser, atlas crop/alpha and asset failure',
                       remaining='Confirm source/license and actual usage/fallback; verify anchors and rasterized SVG alpha as applicable')
        elif '/wildlife/' in file:
            row.update(route='three wildlife; model selected by species and LOD',
                       provisional_disposition='KEEP_BASELINE; G07 reuse candidate',
                       test_target='tests/procedural-environment/native-wildlife.mjs',
                       remaining='Match derived GLB to credit and receipt; confirm visible animation and LOD in browser')
        else:
            row.update(route='three residents; selected by sex and LOD',
                       provisional_disposition='KEEP_BASELINE; G06 reuse candidate',
                       test_target='tests/characters/export-review.mjs; tests/procedural-motion/run.mjs',
                       remaining='Confirm source receipt, pivot, textures and in-browser use by LOD')
        row['status'] = 'BINARY_METADATA_PARTIAL'
        summary = {k: v for k, v in measured.items() if k not in {'path', 'images', 'frameAlphaBounds', 'animations'}}
        if 'animations' in measured:
            summary['animationCount'] = len(measured['animations'])
        if 'frameAlphaBounds' in measured:
            summary['frameCount'] = len(measured['frameAlphaBounds'])
        row['evidence'] = json.dumps(summary, separators=(',', ':'))
    elif file in modules:
        module = modules[file]
        if row["status"] in {"TREE_ONLY_PENDING", "IMPORT_GRAPH_PARTIAL"}:
            row['status'] = 'IMPORT_GRAPH_PARTIAL'
            row['route'] = ' / '.join(routes.get(file, [])) or (
                'web entry reachable' if module['entryPath'] else 'no non-type edge from web entry found')
            row['evidence'] = 'Exports: ' + ', '.join(module['exports']) + '; importers: ' + ', '.join(
                f"{edge['file']}:{edge['line']} ({edge['kind']})" for edge in module['incoming'])
            row['remaining'] = 'Read implementation and test coverage; confirm dynamic/conditional activation, risk and disposition'

with ledger.open('w', newline='') as stream:
    writer = csv.DictWriter(stream, fields, quoting=csv.QUOTE_ALL, lineterminator='\n')
    stream.write(','.join(fields) + '\n')
    writer.writerows(rows)
