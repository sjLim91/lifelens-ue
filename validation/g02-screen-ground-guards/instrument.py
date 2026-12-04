from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a="import {fieldRadialGroundPigment}"
assert a in s
s="import {QAScreenGround} from './field-g02-qa-screen-ground';\n"+s
a="  private previewDirty=false;"
assert s.count(a)==1
s=s.replace(a,a+"\n  private qaScreenGround?:QAScreenGround;\n  private qaScreenGroundFailed=false;")
a="    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};"
assert s.count(a)==1
s=s.replace(a,"""    if(this.adaptive&&view.zoom>=2.3&&!this.qaScreenGroundFailed&&this.triangles.length
        &&new URLSearchParams(location.search).get('qaworldground')==='1'){
      try {
        const t=performance.now();
        (this.qaScreenGround??=new QAScreenGround()).paint(layer,canvas.width,canvas.height,this.triangles,terrain.chunks);
        const sample=window as unknown as {__qaSurfaceCosts?:number[]};
        (sample.__qaSurfaceCosts??=[]).push(performance.now()-t);
      } catch(error) {
        this.qaScreenGroundFailed=true;
        console.error('G02 검토용 화면 재질을 그릴 수 없음',error);
      }
    }
"""+a)
p.write_text(s)
