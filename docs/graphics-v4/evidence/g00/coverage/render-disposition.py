"""Map renderer families to retained baseline responsibilities and targeted checks."""
import csv
import json
import re
from pathlib import Path

root = Path('docs/graphics-v4')
ledger = root / 'AUDIT_INVENTORY.csv'
with ledger.open() as source:
    reader = csv.DictReader(source)
    columns = reader.fieldnames
    rows = list(reader)
graph = json.loads((root / 'evidence/g00/import-graph.json').read_text())['modules']
runtime = 'web/tests/presentation/run.mjs'
families = [
    (r'camera-ground-projection|(?:world|isometric|field)-projection',
     'camera transform or floor intersection',
     'Visual and input coordinates can drift over steep surfaces or during zoom',
     'KEEP BASELINE; G01 compare projection and picking', 'web/tests/input/run.mjs; '+runtime),
    (r'field-.*', 'field Canvas painter or appearance helper',
     'Asset and phase/picking contracts vary by layer; preserve the observed Core boundary',
     'KEEP BASELINE; evaluate by corresponding graphics milestone', runtime),
    (r'illustrated-region-map|isometric-.*|legacy-canvas-world-renderer',
     'Canvas region overlay or alternate map renderer',
     'Shared DTOs and transforms can couple region selection to field changes',
     'KEEP ALTERNATE VIEW; G10 validate selection and route continuity', runtime+'; observer routes browser'),
    (r'(?:terrain|water)-(?:geometry(?:-signature)?|presentation|surface|layer)',
     'terrain/water sample, geometry, material layer or refresh signature',
     'Height/shore mismatch, holes, or stale geometry after snapshot change',
     'KEEP BASELINE; G01–G03 evaluate reuse against screenshots and picking', runtime),
    (r'ground-detail-layer|natural-resource-projection|observer-foliage-clarity|plant-reproductive-geometry|procedural-(?:asset-kit|tree-generator|tree-layer)|terrain-dressing-signature|vegetation-.*',
     'ground dressing, plant generation or visibility',
     'Visual coverage can be misread as Core entities; reusable geometry and caches have disposal budgets',
     'KEEP BASELINE; G05 compare truth, visibility, and cost', 'web/tests/procedural-environment/run.mjs'),
    (r'(?:native-)?(?:wildlife|tiger)-.*|native-wildlife|imported-tiger(?:-far)?|procedural-wildlife',
     'wildlife mesh, pose, placement, source manifest or LOD',
     'Species substitution, broken contact, hidden assets or unsupported draw state',
     'KEEP SPECIES MAPPING; G07 evaluate existing native/LOD assets', 'web/tests/procedural-environment/native-wildlife.mjs; web/tests/tiger-observer/camera-visibility.mjs'),
    (r'resident-.*', 'identity, pose, anatomy, physical target, props or resident scene layer',
     'Model/pose changes can shift contact, misreport life state or misalign selection',
     'KEEP BASELINE; G06 audit identity, motion and contact', 'web/tests/procedural-motion/run.mjs; web/tests/resident-motion/run.mjs'),
    (r'facility-.*|artifact-presentation|authoritative-spatial-target-layer|foot-traffic-layer|human-trace-layer|observed-foot-traffic|production-material-presentation|settlement-.*|social-event-.*|stored-goods-presentation',
     'Core-observed facility, settlement, trace, event or production overlay',
     'A presentation cue could imply unsupported structures, routes, inventories or behavior',
     'KEEP BASELINE; G08 preserve actual events and positions', 'web/tests/facility-construction/run.mjs; web/tests/production-logistics/integration.mjs; web/tests/human-traces/run.mjs'),
    (r'atmosphere-layer|environment-surface-presentation|surface-consequence-layer|weather-layer',
     'Core-derived light, precipitation or surface feedback',
     'Readbacks and material effects can desynchronize weather, lighting and scene visibility',
     'KEEP BASELINE; G09 compare actual environment captures', 'web/tests/weather/run.mjs; web/tests/environment-consequences/run.mjs'),
    (r'render-frame-pacer|render-mode|render-performance|world-renderer|world-scene|world-presentation-config|world-visual-style',
     'runtime renderer wiring, style, frame scheduling or performance accounting',
     'Lifecycle, capability and fallback changes can reset view, retain state or hide costs',
     'KEEP BASELINE; G01/G10/G11 verify routes and resource ownership', 'web/tests/runtime-resilience/run.mjs; '+runtime),
]

not_live = {
    'tree-asset-layer': ('instanced GLTF tree path', 'web/tests/procedural-environment/browser-review.mjs; Tools/validate_web_presentation_v2_environment.py'),
    'water-surface-material': ('legacy water shader path', 'web/tests/presentation/map-surface-checks.mjs; web/tests/presentation/water-shader-egl.py'),
}
classified = []
for row in rows:
    path = Path(row['path'])
    if path.parent.as_posix() != 'web/src/render':
        continue
    classified.append(row['path'])
    if path.stem in not_live:
        role, tests = not_live[path.stem]
        row.update(route='No app-entry edge; referenced by QA or tooling', status='RENDER_DISPOSITION',
                   evidence=f'{role}; {row["evidence"]}',
                   provisional_disposition='PRESERVE AS QA DEPENDENCY; exclude from active renderer comparison',
                   test_target=tests, remaining='Risk: deleting the inactive runtime path would break QA or remove historical behavior evidence.')
        continue
    group = next((item for item in families if re.fullmatch(item[0], path.stem)), None)
    assert group, path
    if row['status'] != 'IMPORT_GRAPH_PARTIAL':
        continue
    _, role, risk, handling, tests = group
    entry = graph[row['path']]['entryPath']
    assert entry, path
    source = path.read_text().splitlines()
    signal = next(((index, line.strip()) for index, line in enumerate(source, 1)
                   if re.match(r'export (?:async )?(?:abstract )?(?:class|function|const) ', line)), None)
    if signal:
        line, declaration = signal
        role = f'{role}; executable declaration at L{line} ({declaration[:105]})'
    assert row['route']
    row.update(status='RENDER_DISPOSITION', evidence=f'{role}. {row["evidence"]}',
               provisional_disposition=handling, test_target=tests,
               remaining=f'Risk: {risk}. Validate behavior at named milestone; linked tests are candidates, not per-file coverage proof.')
assert len(classified) == len(list(Path('web/src/render').glob('*.ts')))
with ledger.open('w', newline='') as destination:
    writer = csv.DictWriter(destination, columns, quoting=csv.QUOTE_ALL, lineterminator='\n')
    destination.write(','.join(columns)+'\n')
    writer.writerows(rows)
