"""Extract file-specific content from candidates still awaiting manual classification."""
import ast
import csv
import json
import re
import sys
from pathlib import Path

inventory = Path('docs/graphics-v4/AUDIT_INVENTORY.csv')
evidence = Path(sys.argv[1])
regression_log = (evidence / 'regressions.log').read_text()
regressions = set(re.findall(r'^CI Web: (.*?)$', regression_log, re.M))
with inventory.open() as stream:
    reader = csv.DictReader(stream)
    fields = reader.fieldnames
    rows = list(reader)

for row in rows:
    if row['status'] != 'TREE_ONLY_PENDING':
        continue
    path = Path(row['path'])
    source = path.read_text()
    info = {'lines': len(source.splitlines())}
    role = 'candidate content indexed; activation undetermined'
    if path.suffix == '.py':
        module = ast.parse(source)
        info['description'] = (ast.get_docstring(module) or '').split('\n')[0]
        info['topLevelDefinitions'] = [entry.name for entry in module.body
                                       if isinstance(entry, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))]
        if path.parts[0] == 'Tools':
            role = 'Python tooling or test; outside browser entry'
    elif path.suffix in {'.json', '.geojson'}:
        document = json.loads(source)
        if isinstance(document, dict):
            info['keys'] = list(document)[:24]
            if isinstance(document.get('features'), list):
                info['featureCount'] = len(document['features'])
        elif isinstance(document, list):
            info['entries'] = len(document)
        else:
            info['rootType'] = type(document).__name__
    elif path.suffix in {'.mjs', '.cjs', '.ts', '.tsx'}:
        info['literalImports'] = re.findall(r'(?:\bfrom\s+|\bimport\(\s*|\brequire\(\s*)[\'"]([^\'"]+)[\'"]', source)[:24]
        info['namedChecks'] = re.findall(r'\b(?:test|it)\s*\(\s*[\'"]([^\'"\n]+)', source)[:16]
        if path.parts[:2] == ('web', 'tests'):
            relative_test = str(path.relative_to('web'))
            role = 'CI regression entrypoint' if relative_test in regressions else 'Web test/helper/review script'
            info['seenInBaselineRegressionLog'] = relative_test in regressions
    elif path.suffix == '.css':
        info['selectors'] = list(dict.fromkeys(re.findall(r'\.[a-z][\w-]+', source)))[:20]
        info['mediaRules'] = re.findall(r'@media([^\{]+)', source)[:10]
        role = 'CSS stylesheet; exact import and responsive use review pending'
    elif path.suffix == '.html':
        info['titles'] = re.findall(r'<(?:title|h1)[^>]*>([^<]+)', source, re.I)[:8]
        info['scripts'] = re.findall(r'<script[^>]*src=["\']([^"\']+)', source, re.I)[:8]
        role = 'HTML page; determine whether preview asset or product entry'
    else:
        info['head'] = [line[:120] for line in source.splitlines() if line.strip()][:4]
    row.update(route=role, status='CONTENT_INDEX_PARTIAL', evidence=json.dumps(info, ensure_ascii=False, separators=(',', ':')),
               provisional_disposition='UNDECIDED',
               test_target='See evidence and follow the actual consumer',
               remaining='Review implementation or document in context; determine role, activation, risks and disposition')

with inventory.open('w', newline='') as stream:
    writer = csv.DictWriter(stream, fields, quoting=csv.QUOTE_ALL, lineterminator='\n')
    stream.write(','.join(fields) + '\n')
    writer.writerows(rows)
