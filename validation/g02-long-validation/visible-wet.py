"""검증 전용: 물가 삼각형의 원래 보간을 유지하고 보이는 주변까지만 기록한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('cropped-transfer.py')))
def edit(file,changes):
 p=Path('repo/web/src/render')/file
 s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-g02-raster.worker.ts',[
 ("export function qaRasterScalar(job:Job){","""type Crop={x:number;y:number;w:number;h:number};
export function qaRasterScalar(job:Job,crop?:Crop){"""),
 (" const out=new Uint8ClampedArray(w*h*4),stride=n*4;", """ if(crop&&(!Number.isInteger(originX)||!Number.isInteger(originY)))throw Error('invalid field raster crop origin');
 const xMin=crop?.x??0,yMin=crop?.y??0,outW=crop?.w??w,outH=crop?.h??h;
 if(![xMin,yMin,outW,outH].every(Number.isSafeInteger)||xMin<0||yMin<0||outW<=0||outH<=0||xMin+outW>w||yMin+outH>h)throw Error('invalid field raster crop');
 const out=new Uint8ClampedArray(outW*outH*4),stride=n*4;
 const X=originX+xMin,Y=originY+yMin;"""),
 ("  for(let y=top;y<=bot;y++){\n   const x0=l+.5,y0=y+.5;\n   let u=((bx-x0)*(cy-y0)-(by-y0)*(cx-x0))/area,v=((x0-ax)*(cy-ay)-(y0-ay)*(cx-ax))/area;\n   for(let x=l;x<=r;x++,u+=du,v+=dv){\n    const ww=1-u-v;if(u< -1e-8||v< -1e-8||ww< -1e-8)continue;\n    const TU=clamp((au*u+bu*v+cu*ww)*n-.5,0,n-1),TV=clamp((av*u+bv*v+cv*ww)*k-.5,0,k-1);","""  const cutR=Math.min(r,X+outW-1),cutBottom=Math.min(bot,Y+outH-1);
  for(let y=Math.max(top,Y);y<=cutBottom;y++){
   const x0=l+.5,y0=y+.5;
   let u=((bx-x0)*(cy-y0)-(by-y0)*(cx-x0))/area,v=((x0-ax)*(cy-ay)-(y0-ay)*(cx-ax))/area;
   for(let x=l;x<=cutR;x++,u+=du,v+=dv){
    if(x<X)continue;
    const ww=1-u-v;if(u< -1e-8||v< -1e-8||ww< -1e-8)continue;
    const TU=clamp((au*u+bu*v+cu*ww)*n-.5,0,n-1),TV=clamp((av*u+bv*v+cv*ww)*k-.5,0,k-1);"""),
 ("    const input=(ty*n+tx)*4,output=((y-originY)*w+x-originX)*4;\n    const down=input+stride;","""    const input=(ty*n+tx)*4,output=((y-Y)*outW+x-X)*4;
    const down=input+stride;"""),
 ("export function rasterizeGround(job:Job){","export function rasterizeGround(job:Job,crop?:Crop){"),
 (" const rgba=qaRenderScalar?qaRasterScalar(job):qaRasterReference(job);"," const rgba=crop||qaRenderScalar?qaRasterScalar(job,crop):qaRasterReference(job);"),
 ("  const other=qaRenderScalar?qaRasterReference(job):qaRasterScalar(job);","""  let other=crop||qaRenderScalar?qaRasterReference(job):qaRasterScalar(job);
  if(crop){
   const cut=new Uint8ClampedArray(crop.w*crop.h*4);
   for(let y=0;y<crop.h;y++){
    const i=((crop.y+y)*job.w+crop.x)*4;
    cut.set(other.subarray(i,i+crop.w*4),y*crop.w*4);
   }
   other=cut;
  }""")
])
edit('field-g02-preview.ts',[
 (" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';",""" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';
 private readonly qaWetVisible=new URLSearchParams(location.search).get('qaWetVisible')==='1';"""),
 ("    const scratch=document.createElement('canvas');scratch.width=w;scratch.height=h;\n    const layer=scratch.getContext('2d');", """    const p=this.qaWetVisible?24:96;
    const ox=Math.max(x0,-p),oy=Math.max(y0,-p),r=Math.min(x0+w,ctx.canvas.width+p),b=Math.min(y0+h,ctx.canvas.height+p);
    const clipped=this.qaWetVisible&&[ox,oy,r,b,x0,y0].every(Number.isInteger)&&r>ox&&b>oy&&(r-ox!==w||b-oy!==h);
    const cw=clipped?r-ox:w,ch=clipped?b-oy:h,px=clipped?ox:x0,py=clipped?oy:y0;
    const crop=clipped?{x:px-x0,y:py-y0,w:cw,h:ch}:undefined;
    const scratch=document.createElement('canvas');scratch.width=cw;scratch.height=ch;
    const layer=scratch.getContext('2d');"""),
 ("const rgba=qaRasterWet({id:0,w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,faces,texture:texture.data});\n     const frame=layer.createImageData(w,h);frame.data.set(rgba);layer.putImageData(frame,0,0);\n     ctx.drawImage(scratch,x0,y0);", """const rgba=qaRasterWet({id:0,w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,faces,texture:texture.data},crop);
     const frame=layer.createImageData(cw,ch);frame.data.set(rgba);layer.putImageData(frame,0,0);
     ctx.drawImage(scratch,px,py);
     const stats=(globalThis as any).__qaVisibleWetStats;
     if(stats){stats.rasters++;stats.original+=w*h;stats.actual+=cw*ch;if(crop)stats.clipped++;}"""),
 ("      const bytes=w*h*4;\n      this.forget(id);","      const bytes=cw*ch*4;\n      this.forget(id);"),
 ("canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});this.bytes+=bytes;","canvas:scratch,x:px,y:py,pixel,axes,image,mesh:mesh.list});this.bytes+=bytes;")
])
