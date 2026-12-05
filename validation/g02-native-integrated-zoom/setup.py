"""Keep a fresh Chrome probe's renderer pose and CameraInput zoom synchronized."""
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='      zoomProfile:()=>zoomProfiles.splice(0),'
assert s.count(a)==1 and 'primeGestureZoom:' not in s
p.write_text(s.replace(a,a+'\n      primeGestureZoom:(z:number)=>{(cameraInput as any).zoom=z;},'))
