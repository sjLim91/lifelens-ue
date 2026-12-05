"""Validation-only pan presentation coalescing at a same-frame chunk refresh."""
from pathlib import Path
f=Path('repo/web/src/observer-engine.ts')
s=f.read_text()
a='  function applyCameraPan(pan: { x: number; z: number }): void {'
assert s.count(a)==1
s=s.replace(a,'''  const qaPanPresent=new URLSearchParams(globalThis.location?.search??'').get('qaPanPresent')==='1';
'''+a)
a='      measureCameraStage("panRefresh",()=>refresh());'
assert s.count(a)==1
s=s.replace(a,'''      const qa=globalThis as any;
      qa.__qaPanCross=(qa.__qaPanCross??0)+1;
      const coalesce=qaPanPresent&&!!fieldRenderer&&!threeWorldRenderer&&!isometricRenderer;
      if(coalesce)qa.__qaPanSkip=(qa.__qaPanSkip??0)+1;
      measureCameraStage("panRefresh",()=>refresh(false,coalesce));''')
a='  function refresh(requireFreshActivity = false): WorldSessionSnapshot | null {'
assert s.count(a)==1
s=s.replace(a,'  function refresh(requireFreshActivity = false, deferPanPresent = false): WorldSessionSnapshot | null {')
i=s.index('  function refresh(');j=s.index('  function createWorld(',i)
region=s[i:j];a='    measureCameraStage("qaRefreshDraw",()=>drawWorld());'
assert region.count(a)==1,(a,region.count(a))
s=s[:i]+region.replace(a,'    if(!deferPanPresent)measureCameraStage("qaRefreshDraw",()=>drawWorld());')+s[j:]
f.write_text(s)
