"""검증 전용: 아직 비어 있는 지형 층에는 픽셀을 바로 기록한다."""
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
edit('field-terrain-compositor.ts',[
 ('  private projectedLayer?: {',"""  private readonly qaBlankLayer=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaBlankLayer')==='1';
  private projectedLayer?: {"""),
 ("    const count=draw(layer);\n    this.adaptive?.qaFlushDryBatch();\n    if(this.blendMixedEdges", """    const active=this.qaBlankLayer?(globalThis as any):null;
    const state={layer,clean:true};
    const names=['drawImage','fill','fillRect','fillText','stroke','strokeRect','strokeText','putImageData','clip','reset','clearRect'] as const;
    const restore:(()=>void)[]=[];
    if(active){
      active.__qaBlankGroundLayer=state;
      const typed=layer as any;
      for(const name of names){
        const prior=Object.getOwnPropertyDescriptor(layer,name),fn=typed[name];
        if(typeof fn!=='function')continue;
        typed[name]=(...args:any[])=>{state.clean=false;return fn.apply(layer,args);};
        restore.push(()=>{if(prior)Object.defineProperty(layer,name,prior);else delete typed[name];});
      }
    }
    let count:number;
    try{count=draw(layer);this.adaptive?.qaFlushDryBatch();}
    finally{if(active){active.__qaBlankGroundLayer=undefined;for(const f of restore)f();}}
    if(this.blendMixedEdges""")
])
edit('field-g02-preview.ts',[
 ("qaCroppedSnapshot(w:number,h:number):ImageBitmap|undefined{", """qaCroppedSnapshot(w:number,h:number,write?:(frame:ImageData)=>void):ImageBitmap|undefined{"""),
 ("   ctx.putImageData(image,0,0);\n   const bmp=surface.transferToImageBitmap();", """   if(write){write(image);return;}
   ctx.putImageData(image,0,0);
   const bmp=surface.transferToImageBitmap();"""),
 ("   let snapshot:ImageBitmap|undefined, failure=false;", """   let snapshot:ImageBitmap|undefined, failure=false;
   let wroteBlank=false;"""),
 ("        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);\n        if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();", """        const blank=(globalThis as any).__qaBlankGroundLayer;
        const first=(globalThis as any).__qaBlankStats;
        const safe=blank?.layer===layer&&blank.clean&&Number.isInteger(l)&&Number.isInteger(t)
          &&layer.getTransform().isIdentity&&layer.globalAlpha===1&&layer.globalCompositeOperation==='source-over'
          &&layer.shadowBlur===0&&layer.shadowOffsetX===0&&layer.shadowOffsetY===0&&layer.filter==='none';
        if(first&&blank?.layer===layer){first.checks++;if(safe)first.eligible++;}
        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h,safe?(frame)=>{
          const w0=performance.now();
          layer.putImageData(frame,l,t);wroteBlank=true;
          if(first){first.direct++;first.bytes+=w*h*4;first.ms+=performance.now()-w0;}
        }:undefined);
        if(!wroteBlank&&!snapshot)snapshot=gpu.canvas.transferToImageBitmap();"""),
 ("    layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);", """    if(!wroteBlank)layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);"""),
 ("   if(q&&!hit)q.push([", "   if(q&&!hit&&!wroteBlank)q.push([")
])
