"""Index actual QA definitions and review-image metadata; manual coverage review stays open."""
import csv
import json
import re
from pathlib import Path
from PIL import Image
import yaml

inventory = Path('docs/graphics-v4/AUDIT_INVENTORY.csv')
with inventory.open() as stream:
    reader = csv.DictReader(stream)
    fields = reader.fieldnames
    rows = list(reader)

preflight = Path('.github/workflows/preflight.yml')
presentation = Path('web/tests/presentation/run.mjs')
presentation_source = presentation.read_text()
test_names = re.compile(r'(?:\btest|\bit)\s*\(\s*[\'"]([^\'"\n]+)[\'"]')
workflow_matches = re.compile(r'\b(?:graphics|field|observer|presentation|web|wasm|runtime|deploy|asset)\b', re.I)
for row in rows:
    if row['status'] != 'TREE_ONLY_PENDING':
        continue
    path = Path(row['path'])
    if str(path).startswith('.github/workflows/') and path.suffix in ('.yml', '.yaml'):
        raw = path.read_text()
        workflow = yaml.load(raw, Loader=yaml.BaseLoader)
        triggers = workflow.get('on', [])
        jobs = workflow.get('jobs', {})
        steps = [step for job in jobs.values() for step in job.get('steps', [])]
        commands = [step.get('name', step.get('uses', 'unnamed shell step')) for step in steps]
        is_graphics_candidate = bool(workflow_matches.search(str(path) + '\n' + str(workflow.get('name', '')) + '\n' + '\n'.join(commands)))
        row.update(route='GitHub Actions; ' + ('graphics/runtime gate candidate' if is_graphics_candidate else 'indirect gate candidate'),
                   status='QA_CONTENT_PARTIAL',
                   evidence=json.dumps({'name': workflow.get('name'), 'triggers': list(triggers) if not isinstance(triggers, str) else [triggers],
                                        'jobs': list(jobs), 'steps': commands}, separators=(',', ':')),
                   provisional_disposition='PRESERVE CI',
                   test_target='workflow job status and artifacts',
                   remaining='Confirm active triggers, dependencies and platform/scope by workflow run')
    elif str(path).startswith('web/tests/presentation/') and path.suffix == '.mjs':
        source = path.read_text()
        checks = test_names.findall(source)
        imported_by_runner = path.name in presentation_source
        row.update(route='presentation regression runner' if imported_by_runner else 'presentation check; direct runner or independent helper',
                   status='QA_CONTENT_PARTIAL',
                   evidence=json.dumps({'runnerImportsFile': imported_by_runner, 'literalTestNames': checks}, ensure_ascii=False),
                   provisional_disposition='PRESERVE ASSERTIONS',
                   test_target='Tools/ci_web.py regressions',
                   remaining='Review fixtures, branch coverage and equivalent real-world scenes')
    elif str(path).startswith('web/tests/') and path.suffix.lower() in ('.png', '.jpg', '.jpeg'):
        with Image.open(path) as image:
            image.verify()
        with Image.open(path) as image:
            metadata = {'size': image.size, 'format': image.format, 'mode': image.mode}
        row.update(route='test review image; no app-entry import',
                   status='QA_CONTENT_PARTIAL',
                   evidence=json.dumps(metadata, separators=(',', ':')),
                   provisional_disposition='PRESERVE REVIEW EVIDENCE',
                   test_target='source visual review and fixture provenance',
                   remaining='Identify the producing check, generated revision and whether it depicts real Core or a fixture')

with inventory.open('w', newline='') as stream:
    writer = csv.DictWriter(stream, fields, quoting=csv.QUOTE_ALL, lineterminator='\n')
    stream.write(','.join(fields) + '\n')
    writer.writerows(rows)
