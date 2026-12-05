"""QA: preserve the original GL physical backing and Canvas crop; compare direct handoff."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change(' private readonly qaDryWorkerOn=', ''' private qaHandoffGroups=0;
 private readonly qaDirectGroundCanvas=new URLSearchParams(typeof location==='undefined'?'':location.search).get('qaDirectGroundCanvas')==='1';
 private readonly qaHandoffFence=new URLSearchParams(typeof location==='undefined'?'':location.search).get('qaHandoffFence')==='1';
 private readonly qaDryWorkerOn=''')
change('''   const t0=performance.now();
   if(this.qaBitmapSurface){''','''   const gl=gpu.gl,global=globalThis as any;
   const sample=this.qaHandoffFence&&(++this.qaHandoffGroups%12===0)&&(global.__qaHandoffFenceLog?.length??0)<200;
   let fence:WebGLSync|null=null,readyBefore:number|null=null,readyAfter:number|null=null;
   const status=()=>fence?Number(gl.getSyncParameter(fence,gl.SYNC_STATUS)):null;
   const startProbe=performance.now();
   if(sample){
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    readyBefore=status();
   }
   const probeMs=performance.now()-startProbe;
   const t0=performance.now();
   if(this.qaBitmapSurface&&!this.qaDirectGroundCanvas){''')
change('''   finally{snapshot?.close();}
   if(q)q.push([w*h,pieces.length,t1-t0,performance.now()-t1,!!snapshot,failure]);''','''   finally{snapshot?.close();}
   const ended=performance.now();
   if(fence){
    const postProbe=performance.now();
    try{readyAfter=status();}
    finally{gl.deleteSync(fence);}
    (global.__qaHandoffFenceLog??=[]).push({width:w,height:h,faces:pieces.reduce((n,p)=>n+p.faces.length,0),
      snapshotMs:t1-t0,drawMs:ended-t1,probeMs:probeMs+performance.now()-postProbe,
      before:readyBefore===null?null:readyBefore===gl.SIGNALED,after:readyAfter===null?null:readyAfter===gl.SIGNALED});
   }
   if(q)q.push([w*h,pieces.length,t1-t0,ended-t1,!!snapshot,failure]);''')
anchor='    g.__qaLiveWorldProof??=()=>this.qaProofWorld(g.__qaLiveWorldTape);'
change(anchor,anchor+'\n    g.__qaDirectSurfaceProof??=()=>this.qaDirectSurfaceProof(g.__qaLiveWorldTape);')
anchor=' private qaProofWorld(tapes:'
change(anchor,''' private qaDirectSurfaceProof(tapes:{pieces:QaDrawPiece[];l:number;t:number;w:number;h:number;smooth:boolean}[]){
  const target=new QaDryTriangleTarget(24*1024*1024,true);
  try{return tapes.map(t=>{
   if(!target.paint(t.pieces,t.l,t.t,t.w,t.h,t.smooth,true)||!(target.canvas instanceof OffscreenCanvas))
    throw Error('direct handoff draw unavailable');
   const show=(source:CanvasImageSource)=>{
    const c=document.createElement('canvas');c.width=t.w;c.height=t.h;
    const ctx=c.getContext('2d')!;
    ctx.imageSmoothingEnabled=t.smooth;ctx.drawImage(source,0,0,t.w,t.h,0,0,t.w,t.h);
    return ctx.getImageData(0,0,t.w,t.h).data;
   };
   const direct=show(target.canvas),img=target.canvas.transferToImageBitmap();
   try{
    const snapshot=show(img);let changed=0,alpha=0,covered=0;
    for(let i=0;i<snapshot.length;i+=4){
     if(snapshot[i+3])covered++;
     if(direct[i+3]!==snapshot[i+3])alpha++;
     if(direct[i]!==snapshot[i]||direct[i+1]!==snapshot[i+1]||direct[i+2]!==snapshot[i+2]||direct[i+3]!==snapshot[i+3])changed++;
    }
    return {changed,alpha,covered};
   }finally{img.close();}
  });}finally{target.dispose();}
 }
'''+anchor)
p.write_text(s)
