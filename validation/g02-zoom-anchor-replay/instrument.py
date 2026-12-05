"""Harness only: replay recorded native CameraInput callbacks on both render paths."""
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new)
once('  const cameraInput = new CameraInput(canvas, {','''  let qaReplayChange: (next: {angle:number;elevation:number;zoom:number}, anchor?: {x:number;y:number}) => void;
  const cameraInput = new CameraInput(canvas, {''')
once('    onChange(next, zoomAnchor) {','    onChange: qaReplayChange = (next, zoomAnchor) => {')
once('  function resizeCanvas(): void {','''  if(new URLSearchParams(location.search).has('qaReplayZoom')){
    (globalThis as any).__qaReplayZoom=(expected:number,target:number,x:number,y:number)=>{
      if(![expected,target,x,y].every(Number.isFinite)||Math.abs(zoom-expected)>1e-12)throw new Error('replay zoom precondition: '+zoom+' vs '+expected);
      qaReplayChange({angle,elevation,zoom:target},{x,y});
      return zoom;
    };
  }
  function resizeCanvas(): void {''')
p.write_text(s)
