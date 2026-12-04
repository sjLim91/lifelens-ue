from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
opening='  const cameraInput = new CameraInput(canvas, {'
assert s.count(opening)==1
helper="""  const measureCameraStage=<T>(stage:string,fn:()=>T):T=>{
    const probe=(globalThis as any).__llCameraStages;
    if(!probe) return fn();
    const t0=performance.now();
    try{return fn();}
    finally{probe.push([stage,t0,performance.now()-t0]);}
  };
"""
idx=s.index('  function applyCameraPan(')
s=s[:idx]+helper+s[idx:]
idx=s.index('  function applyCameraPan(')
end=s.index('  const cameraInput',idx)
pan=s[idx:end]
for a,b in [
 ('      refresh();','      measureCameraStage("panRefresh",()=>refresh());'),
 ('    drawWorld();','    measureCameraStage("panDraw",()=>drawWorld());'),
]:
 assert pan.count(a)==1,a
 pan=pan.replace(a,b,1)
s=s[:idx]+pan+s[end:]
idx=s.index('    onChange(next, zoomAnchor) {')
end=s.index('    onTap(clientX, clientY)',idx)
cam=s[idx:end]
for a,b in [
 ('groundPointAtClient(zoomAnchor.x, zoomAnchor.y) : null','measureCameraStage("zoomPickBefore",()=>groundPointAtClient(zoomAnchor.x, zoomAnchor.y)) : null'),
 ('      drawWorld();','      measureCameraStage("zoomDraw",()=>drawWorld());'),
 ('const after = groundPointAtClient(zoomAnchor.x, zoomAnchor.y);','const after = measureCameraStage("zoomPickAfter",()=>groundPointAtClient(zoomAnchor.x, zoomAnchor.y));'),
 ('if (after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });','if (after) measureCameraStage("zoomCorrectPan",()=>applyCameraPan({ x: before.x - after.x, z: before.z - after.z }));'),
 ('let before = groundPointAtClient(x, y), after = groundPointAtClient(x + deltaX, y + deltaY);','let before = measureCameraStage("panPick",()=>groundPointAtClient(x,y)), after = measureCameraStage("panPick",()=>groundPointAtClient(x+deltaX,y+deltaY));'),
 ('if (before && after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });','if (before && after) { const px=before.x-after.x,pz=before.z-after.z; measureCameraStage("panMove",()=>applyCameraPan({x:px,z:pz})); }'),
]:
 assert cam.count(a)==1,a
 cam=cam.replace(a,b,1)
p.write_text(s[:idx]+cam+s[end:])
