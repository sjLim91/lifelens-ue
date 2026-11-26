"""Record baseline handling for non-render audit candidates and linked contracts."""
import csv
import json
import re
import subprocess
from pathlib import Path

inventory = Path('docs/graphics-v4/AUDIT_INVENTORY.csv')
with inventory.open() as stream:
    reader = csv.DictReader(stream)
    columns = reader.fieldnames
    rows = list(reader)
rows_by_path = {row['path']: row for row in rows}
entrypoints = set(re.findall(r'^CI Web: (.*?)$', Path('docs/graphics-v4/evidence/g00/regressions.log').read_text(), re.M))
boundaries = {
    'cognition': ('Core decision/readback boundary', 'KEEP OUTSIDE GRAPHICS SCOPE', 'web/tests/cognitive-agent/run.mjs',
                  'Avoid changing inference, action authority or lifecycle as a side effect of rendering.'),
    'runtime': ('Core bridge/session or observer infrastructure', 'PRESERVE CORE CONTRACT; touch graphics-only diagnostics if gated',
                'web/tests/runtime-resilience/run.mjs', 'Validate world identity, clock, capability fallback and save ownership.'),
    'state': ('observer UI and snapshot state', 'KEEP AUTHORITY; G10 verify any presentation binding',
              'web/tests/presentation/run.mjs; web/tests/runtime-resilience/run.mjs', 'Keep selections and derived cues aligned to authoritative snapshots.'),
    'earth': ('Earth coordinate, view data or Core regional boundary', 'KEEP EARTH VIEW; G10 verify handoff', 'web/tests/earth-globe-regions/run.mjs',
              'Do not treat generalized land data as Core terrain, climate or inhabited sites.'),
    'input': ('observer camera or globe input', 'KEEP BASELINE; G10 only after projection contract', 'web/tests/input/run.mjs',
              'Pointer capture, touch drag and transforms can regress across resize and mode changes.'),
    'ui': ('presentation control, readout or stylesheet', 'KEEP BASELINE; G10 evaluate visual deltas', 'web/tests/presentation/run.mjs',
           'Avoid changing Core actions or hiding runtime status while restructuring the observer UI.'),
    'localization': ('observer display language or formatting', 'KEEP BASELINE PRESENTATION CONTRACT', 'Tools/validate_web_korean_ui.py',
                     'Preserve existing Korean UI state and meaningful labels.'),
}
single_files = {
    'web/src/styles.css': ('browser stylesheet', 'KEEP BASELINE', 'Vite build', 'Preserve layout and visibility across observer modes.'),
    'web/src/character-layer.ts': ('optional legacy WebGL avatar layer', 'KEEP LEGACY FALLBACK DEPENDENCY', 'web/tests/characters/export-review.mjs',
                                   'Legacy compatibility can use pure Canvas when this layer fails.'),
    'web/src/main.tsx': ('browser entrypoint and observer root', 'KEEP ENTRYPOINT', 'Tools/probe_lifelens_field_browser.mjs',
                        'Startup/order changes can affect every runtime route.'),
    'web/src/appdeploy-client.d.ts': ('ambient declaration for AppDeploy integration', 'KEEP BUILD DECLARATIONS', 'npm run typecheck',
                                     'Declaration role only; do not treat as active renderer code.'),
    'web/src/vite-env.d.ts': ('ambient declaration for Vite modules and environment', 'KEEP BUILD DECLARATIONS', 'npm run typecheck',
                            'Declaration role only; do not treat as active renderer code.'),
    'web/public/launch.html': ('standalone browser launch page', 'KEEP PUBLIC ENTRYPOINT', 'Vite build; asset browser probes',
                                'Retain routing independently of renderer changes.'),
    'web/public/launch.svg': ('launch/branding image', 'KEEP EXISTING PUBLIC IMAGE', 'Vite build',
                               'Separate from field reuse and morphology.'),
    'web/vite.config.ts': ('Web bundler and asset path config', 'KEEP BASELINE BUILD CONFIG', 'npm run build',
                           'Base URL and chunk changes can break relative runtime/asset loads.'),
    'web/tsconfig.json': ('Web source, JSX and module configuration', 'KEEP BASELINE BUILD CONFIG', 'npm run typecheck',
                          'Compiler coverage changes can mask import regressions.'),
    'web/scripts/generate-core-contract.mjs': ('generated Web/Core contract boundary', 'KEEP PROTECTED CONTRACT GENERATION', 'npm run build',
                                               'Do not change the authoritative source or regenerate semantic changes for visuals.'),
    'AGENTS.md': ('repository authority and execution contract', 'KEEP AUTHORITY', 'G00 change-path and preflight review',
                  'Changes must preserve Core independence and user scope.'),
}
for row in rows:
    if row['provisional_disposition'] != 'UNDECIDED':
        continue
    name = row['path']
    parts = name.split('/')
    if name in single_files:
        role, handling, check, risk = single_files[name]
    elif name.startswith('web/tests/'):
        actual = name.removeprefix('web/') in entrypoints
        if actual:
            role, check = 'baseline regression entrypoint present in executed log', name
        elif '/review/' in name:
            role, check = 'test review fixture, data, or helper outside the app import graph', 'parent suite and its review assets'
        else:
            role, check = 'test helper or standalone QA driver', 'parent suite; separate opt-in browser checks where named'
        handling = 'RETAIN TEST COVERAGE AND EVIDENCE'
        risk = 'Deletion or fixture replacement could hide a regression. Direct execution is established only where logged.'
    elif name.startswith('web/src/'):
        role, handling, check, risk = boundaries[parts[2]]
    elif name.startswith('web/public/vendor/'):
        role, handling, check, risk = ('vendor attribution, receipt or directory rule', 'KEEP SOURCE AND LICENSE RECORDS',
                                      'G00 GLB receipt hashes; vendor attribution page', 'Redistribution may depend on the retained terms and notices.')
    elif name.startswith('Tools/'):
        family = parts[1]
        if family in {'blender', 'assets'} or 'asset' in name or 'pose' in name:
            role, check = 'asset pipeline or offline visual evidence tool', 'relevant asset review and CI workflow'
        elif name.endswith(('.mjs', '.py')) and any(term in name for term in ('validate_', 'ci_', 'probe_', 'verify_')):
            role, check = 'validation, release or review entrypoint', 'existing CI invocation and emitted artifacts'
        else:
            role, check = 'offline tooling or tooling test', 'existing references, preflight and Core diff'
        handling, risk = 'PRESERVE EXISTING TOOLING AND TEST CONTRACTS', 'Changing evidence generation could mask behavior or widen Core scope.'
    else:
        raise RuntimeError(name)
    row.update(status='BASELINE_DISPOSITION', route=f'{row["route"]} | {role}', provisional_disposition=handling,
               test_target=check, remaining=f'{risk} Confirm depth of behavioral coverage in the relevant milestone.')

contract_paths = [
    'docs/CHARACTER_CONTEXT_MOTION_v1.md',
    'docs/OBSERVER_CAMERA_CONTROL_v1.md',
    'docs/RESIDENT_MOTION_PASS.md',
    'docs/RESIDENT_PROCEDURAL_MOTION_2026-10-12.md',
    'docs/TERRAIN_GROUNDING_WILDLIFE_VISUALS_2026-10-13.md',
    'docs/VISUAL_SOURCE_QUALITY_STANDARD.md',
    'docs/WEB_CHARACTER_PRESENTATION_20261002.md',
    'docs/WORLD_ENVIRONMENTAL_VISUAL_FEEDBACK_v1.md',
    'docs/WORLD_VISUAL_ENVIRONMENT_v1.md',
    'docs/web/EARTH_GLOBE_TO_ACTUAL_LIFE_2026-10-12.md',
    'docs/web/EARTH_GLOBE_TWO_REGION_SELECTION_2026-10-12.md',
    'docs/web/NATURAL_EARTH_GLOBE_PREVIEW_2026-10-12.md',
]
for name in contract_paths:
    if name in rows_by_path:
        continue
    revision = subprocess.check_output(['git','ls-tree','-l','4b203978','--',name], text=True).split()
    assert len(revision) >= 5, name
    title = next(line.lstrip('# ') for line in Path(name).read_text().splitlines() if line.startswith('# '))
    rows_by_path[name] = dict(path=name, blob_sha=revision[2], bytes=revision[3], route='design/provenance document',
                              status='DOC_INDEX_PARTIAL', evidence=title, provisional_disposition='PRESERVE; verify current applicability',
                              test_target='relevant milestone gate; consultation only',
                              remaining='Check older design claims against the canonical V4 plan and actual observer.')

assert all(row['provisional_disposition'] not in {'', 'UNDECIDED'} for row in rows_by_path.values())
with inventory.open('w', newline='') as stream:
    writer = csv.DictWriter(stream, columns, quoting=csv.QUOTE_ALL, lineterminator='\n')
    stream.write(','.join(columns)+'\n')
    writer.writerows(rows_by_path[name] for name in sorted(rows_by_path))
