"""Prepare only a disposable copy for the in-app G02 parity run."""
from pathlib import Path
import os
import subprocess

root=Path.cwd()
if not (root/'.g02-test-copy').is_file():
    raise SystemExit('Use a disposable checkout with a local .g02-test-copy marker.')
evidence=Path(os.environ['G02_EVIDENCE_ROOT'])
for file in (
    evidence/'g04/g04-contact-study-instrument.py',
    evidence/'g02/g02-projected-ridge-probe.py',
):
    instrument=file.read_text().replace('repo/web/src','web/src')
    subprocess.run(['python3','-'],input=instrument,text=True,check=True)
p=root/'web/src/observer-engine.ts'
s=p.read_text()
k='      mappedGround:()=>'
assert s.count(k)==1
s=s.replace(k,"""      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,
      canvasImage:()=>canvas.toDataURL('image/png'),
      allAtlasReady:()=>{
        const a=(fieldRenderer as any)?.atlas;
        return !!a&&[a.images,a.rigSheets,a.motionSheets,a.wildlifeSheets].flatMap(m=>[...m.values()])
          .every(i=>i.complete&&i.naturalWidth>0);
      },
      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],
"""+k)
k="      pose:(z:number,x:number,q:number)=>{zoom=z;localPanX=x;localPanZ=q;drawWorld();},"
assert s.count(k)==1
s=s.replace(k,"""      pose:(z:number,x:number,q:number)=>{
        zoom=z;localPanX=x;localPanZ=q;
        if(fieldRenderer){
          fieldRenderer.resetMotion();fieldRenderer.resetWildlife();
          (fieldRenderer as any).motionTime=0;
        }
        drawWorld();
      },""")
p.write_text(s)
(root/'web/public/gesture-setup.html').write_text('<!doctype html><meta charset=utf-8><title>Local G02 parity setup</title>\n')
