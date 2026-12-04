from pathlib import Path
import os
q=os.environ['QA_CANOPY']
assert q in ('normal','canopy-diagnostic')
if q=='normal':
    raise SystemExit(0)
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='      for(const tree of canopy) {'
assert s.count(a)==1
s=s.replace(a,"      // Diagnostic-only: inspect the exact same ground without canopy pixels.\n      for(const tree of []) {")
# Preserve loop type checks rather than inferring an empty never array.
s=s.replace("for(const tree of []) {","for(const tree of canopy.slice(0,0)) {")
p.write_text(s)
