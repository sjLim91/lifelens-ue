"""QA: collect the actual ground draw commands for an out-of-band WebGL comparison."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a="import {createFieldProjection,type FieldView} from './field-projection';"
assert s.count(a)==1
s=s.replace(a,a+"\nimport {captureQaResidentWorld} from './field-g02-world-residency-qa';")
a=' setFrame(pose:string,revision:object){this.pipe?.setFrame(pose,revision);}'
assert s.count(a)==1
s=s.replace(a,' private qaWorldFrame="";\n setFrame(pose:string,revision:object){this.qaWorldFrame=pose;this.pipe?.setFrame(pose,revision);}')
a='  const present=()=>{for(const f of projected)add(f);this.rendered.add(id);};'
assert s.count(a)==1
s=s.replace(a,'''  const qa=(globalThis as any).__qaResidentMeshPose;
  const frame=qa&&this.qaWorldFrame?JSON.parse(this.qaWorldFrame):null;
  if(qa&&frame&&Math.abs(frame[3]-qa.zoom)<1e-6&&frame[4]===qa.x&&frame[5]===qa.y&&Math.abs(chunk.x-qa.x)<=1&&Math.abs(chunk.y-qa.y)<=1&&complete.length===mesh.list.length){
   let dry=true;
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    const c=lookup(chunk.x+x,chunk.y+y);
    if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)dry=false;
   }
   if(dry){
    const high=project(chunk.x-.5,chunk.y-.5,1);
    captureQaResidentWorld(qa.tag,id,ctx.canvas.width,ctx.canvas.height,mesh.list,complete,image,
      [pixel.x,pixel.y,axes[0],axes[3],2*(pixel.y-high.y)]);
   }
  }
'''+a)
p.write_text(s)
dst=Path('repo/web/src/render/field-g02-world-residency-qa.ts')
dst.write_text(Path(__file__).with_name('probe.ts').read_text())
