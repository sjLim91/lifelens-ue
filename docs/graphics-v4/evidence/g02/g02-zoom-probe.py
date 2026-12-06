# This only adds observers to a disposable test copy.
from pathlib import Path
assert Path('.g02-test-copy').exists()
p=Path('web/src/observer-engine.ts')
s=p.read_text()
anchor='  const cameraInput = new CameraInput(canvas, {'
assert s.count(anchor)==1
s=s.replace(anchor,"""  type ZoomProfile={before:number;start:number;afterFirst:number;anchor:boolean;draws:number;ms:number;firstMs:number;panAfter:number;dx:number;dz:number};
  let activeZoom:ZoomProfile|null=null;
  const zoomProfiles:ZoomProfile[]=[];
"""+anchor)
anchor='      const before = zoomAnchor ? groundPointAtClient(zoomAnchor.x, zoomAnchor.y) : null;'
assert s.count(anchor)==1
s=s.replace(anchor,"""      const beforeTime=performance.now();
      const sample:ZoomProfile|null=zoomAnchor&&fieldRenderer?{before:zoom,start:beforeTime,afterFirst:0,anchor:false,draws:0,ms:0,firstMs:0,panAfter:0,dx:0,dz:0}:null;
      activeZoom=sample;
"""+anchor)
q="""      drawWorld();
      if (before && zoomAnchor) {
        const after = groundPointAtClient(zoomAnchor.x, zoomAnchor.y);
        if (after) applyCameraPan({ x: before.x - after.x, z: before.z - after.z });
      }
"""
assert s.count(q)==1
s=s.replace(q,"""      const first=performance.now();
      drawWorld();
      if(sample){sample.firstMs=performance.now()-first;sample.afterFirst=sample.draws;}
      if (before && zoomAnchor) {
        const after = groundPointAtClient(zoomAnchor.x, zoomAnchor.y);
        if (after) {
          if(sample){sample.anchor=true;sample.dx=before.x-after.x;sample.dz=before.z-after.z;}
          applyCameraPan({ x: before.x - after.x, z: before.z - after.z });
        }
      }
      if(sample){sample.ms=performance.now()-sample.start;sample.panAfter=sample.draws-sample.afterFirst;zoomProfiles.push(sample);}
      activeZoom=null;
""")
q='        fieldRenderer.draw({'
assert s.count(q)==1
s=s.replace(q,'        if(activeZoom)activeZoom.draws++;\n'+q)
q='      workerInfo:()=>'
assert s.count(q)==1
s=s.replace(q,'      zoomProfile:()=>zoomProfiles.splice(0),\n'+q)
p.write_text(s)
