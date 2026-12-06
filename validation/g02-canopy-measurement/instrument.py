from pathlib import Path
def edit(path, pairs):
    p=Path('repo/web/src')/path
    s=p.read_text()
    for a,b in pairs:
        assert s.count(a)==1,(path,a,s.count(a))
        s=s.replace(a,b)
    p.write_text(s)

edit('observer-engine.ts', [
 ("    const snapshot = measureCameraStage(\"qaSessionRefresh\",()=>worldSession!.refresh(requireFreshActivity));",
 """    const qa=(globalThis as any).__qaGapTape;
    const snapshot = measureCameraStage("qaSessionRefresh",()=>worldSession!.refresh(requireFreshActivity));
    if(qa)qa.stage.push(['query',queryStartedAt,performance.now()]);"""),
 ("        worldSession?.runMinutes(minutes);",
 """        const qa=(globalThis as any).__qaGapTape;
        const started=qa?performance.now():0;
        try {worldSession?.runMinutes(minutes);} finally {
          if(qa)qa.stage.push(['core',started,performance.now()]);
        }"""),
 ("      refresh();\n    } catch (error) {\n      runtimeDiagnostics.recordCoreFailure();",
 """      const qa=(globalThis as any).__qaGapTape;
      const started=qa?performance.now():0;
      try {refresh();} finally {
        if(qa)qa.stage.push(['refresh',started,performance.now()]);
      }
    } catch (error) {
      runtimeDiagnostics.recordCoreFailure();""")
])
edit('render/field-observer-renderer.ts', [
 ("  result.chunks=terrainPainter?terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround):drawGround(ctx);",
 """  const qa=(globalThis as any).__qaGapTape;
  const groundStart=qa?performance.now():0;
  result.chunks=terrainPainter?terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround):drawGround(ctx);
  if(qa)qa.stage.push(['ground',groundStart,performance.now()]);""")
])

edit('render/field-terrain-compositor.ts', [
 ("    const previous=this.projectedLayer;\n    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){",
 """    const previous=this.projectedLayer;
    const qa=(globalThis as any).__qaGapTape;
    const cause=this.previewDirty?'groundDirty':previous?.key!==key?'groundPose':previous?.chunks!==terrain.chunks?'groundRevision':'groundReuse';
    const qaStarted=qa?performance.now():0;
    try{
    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){"""),
 ("    return count;\n  }\n\n  invalidateProjectedLayer(){",
 """    return count;
    } finally {
      if(qa)qa.stage.push([cause,qaStarted,performance.now()]);
    }
  }

  invalidateProjectedLayer(){""")
])
edit('render/field-g02-preview.ts', [
 ("   if(q)q.push([w*h,pieces.length,t1-t0,performance.now()-t1,!!snapshot,failure]);",
 """   const qa=(globalThis as any).__qaGapTape;
   const qaEnded=performance.now();
   if(q)q.push([w*h,pieces.length,t1-t0,qaEnded-t1,!!snapshot,failure,gpu.canvas.width*gpu.canvas.height,w,h,gpu.canvas.width,gpu.canvas.height,layer.canvas.width>layer.canvas.height?1:0]);
   if(qa){
     if(snapshot)qa.stage.push(['bitmapTransfer',t0,t1]);
     qa.stage.push(['bitmapBlit',t1,qaEnded]);
   }""")
])

edit('render/field-g02-preview.ts',[
 (" private readonly qaTargets=new Map<number,QaDryTriangleTarget|null>();",
 """ private readonly qaTargets=new Map<number,QaDryTriangleTarget|null>();
 private readonly qaAspectTargets=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaAspectTargets')==='1';"""),
 ("  let gpu=this.qaPoolOn?this.qaTargets.get(band):this.qaGpu;",
 """  const separate=this.qaPoolOn&&this.qaAspectTargets&&band===2;
  const targetKey=separate&&layer.canvas.width>layer.canvas.height?3:band;
  let gpu=this.qaPoolOn?this.qaTargets.get(targetKey):this.qaGpu;"""),
 ("this.qaPoolOn?[4,8,12][band]*1024*1024:undefined",
  "this.qaPoolOn?(separate?6:[4,8,12][band])*1024*1024:undefined"),
 ("if(this.qaPoolOn)this.qaTargets.set(band,gpu);else this.qaGpu=gpu;",
  "if(this.qaPoolOn)this.qaTargets.set(targetKey,gpu);else this.qaGpu=gpu;"),
])

edit('render/field-g02-preview.ts', [
("class QaDryTriangleTarget {", """// Test only: exact equivalence of dry raster inputs; never skips a paint.
function qaSameDryFaces(a:readonly PixelFace[],b:readonly PixelFace[]) {
 if(a===b)return true;
 if(a.length!==b.length)return false;
 for(let i=0;i<a.length;i++){
  const x=a[i],y=b[i];
  if(x===y)continue;
  if(!Object.is(x.area,y.area))return false;
  for(let j=0;j<3;j++){
   const p=x.points[j],q=y.points[j],m=x.world[j],n=y.world[j];
   if(!Object.is(p.x,q.x)||!Object.is(p.y,q.y)||!Object.is(m.u,n.u)||!Object.is(m.v,n.v)||!Object.is(m.h,n.h))return false;
  }
 }
 return true;
}
function qaSameDryCommands(a:readonly QaDrawPiece[],b:readonly QaDrawPiece[]) {
 return a.length===b.length&&a.every((x,i)=>{
  const y=b[i];
  if(x.image!==y.image||x.edgeMask!==y.edgeMask||!qaSameDryFaces(x.faces,y.faces))return false;
  const p=x.world,q=y.world;
  if(!p||!q)return p===q;
  return p.key===q.key&&p.camera.length===q.camera.length&&p.camera.every((v,i)=>Object.is(v,q.camera[i]))&&qaSameDryFaces(p.complete,q.complete);
 });
}
class QaDryTriangleTarget {"""),
("  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;",
"""  const repeat=(globalThis as any).__qaDryRepeat as undefined|{
    prior:Map<string,readonly QaDrawPiece[]>;
    groups:number;headerMatches:number;exact:number;sameArea:number;compareMs:number;eligibleArea:number;
  };
  if(repeat){
   const started=performance.now();
   repeat.groups++;
   const key=[l,t,w,h,layer.imageSmoothingEnabled,layer.canvas.width,layer.canvas.height,band,targetKey].join(':');
   const prior=repeat.prior.get(key);
   if(prior){repeat.headerMatches++;if(qaSameDryCommands(prior,pieces)){repeat.exact++;repeat.sameArea+=w*h;}}
   repeat.eligibleArea+=w*h;
   repeat.prior.delete(key);
   repeat.prior.set(key,pieces.slice());
   if(repeat.prior.size>24)repeat.prior.delete(repeat.prior.keys().next().value!);
   repeat.compareMs+=performance.now()-started;
  }
  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;""")
])

edit('render/field-g02-preview.ts',[
 (" private readonly qaAspectTargets=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaAspectTargets')==='1';",
 """ private readonly qaAspectTargets=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaAspectTargets')==='1';
 private readonly qaDryReuse=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaDryReuse')==='1';
 private readonly qaDryProtect=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaDryProtect')==='1';
 private readonly qaDryImages=new Map<string,{pieces:readonly QaDrawPiece[];bmp:ImageBitmap;bytes:number;reused:boolean}>();
 private qaProtectDry(k:string){
  if(!this.qaDryProtect)return;
  const entry=this.qaDryImages.get(k);if(!entry)return;
  entry.reused=true;
  let count=0,bytes=0;
  for(const t of this.qaDryImages.values())if(t.reused){count++;bytes+=t.bytes;}
  for(const t of this.qaDryImages.values()){
   if(count<=4&&bytes<=8*1024*1024)break;
   if(t.reused){t.reused=false;count--;bytes-=t.bytes;}
  }
 }
 private qaDryImageBytes=0;
 private qaRemoveDryImage(k:string){
  const v=this.qaDryImages.get(k);
  if(!v)return;
  v.bmp.close();this.qaDryImages.delete(k);this.qaDryImageBytes-=v.bytes;
 }
 private qaCaptureDryPixels(bmp:ImageBitmap,w:number,h:number){
  const c=new OffscreenCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true});
  if(!g)throw Error('QA dry image proof context not available');
  g.drawImage(bmp,0,0,w,h,0,0,w,h);
  return g.getImageData(0,0,w,h).data;
 }"""),
 (" dispose(){this.qaLiveGate?.close();"," dispose(){for(const k of this.qaDryImages.keys())this.qaRemoveDryImage(k);this.qaLiveGate?.close();"),
 ("  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;",
 """  const qaGlobal=globalThis as any;
  const reuseStats=qaGlobal.__qaDryReuseStats;
  const audit=qaGlobal.__qaDryAudit;
  const key=this.qaDryReuse&&gpu?[l,t,w,h,layer.imageSmoothingEnabled,layer.canvas.width,layer.canvas.height,band,targetKey].join(':'):'';
  const entry=key&&!gpu?.gl.isContextLost()?this.qaDryImages.get(key):undefined;
  const hit=entry&&qaSameDryCommands(entry.pieces,pieces)?entry:undefined;
  if(hit){
   this.qaDryImages.delete(key);this.qaDryImages.set(key,hit);this.qaProtectDry(key);
   if(audit&&audit.compares<10&&gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)&&gpu.canvas instanceof OffscreenCanvas){
    const fresh=gpu.canvas.transferToImageBitmap();
    try{
     const a=this.qaCaptureDryPixels(hit.bmp,w,h),b=this.qaCaptureDryPixels(fresh,w,h);
     audit.compares++;audit.pixels+=w*h;
     let changed=0;
     for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;
     audit.changed+=changed;
     if(changed){this.qaRemoveDryImage(key);throw Error('dry reuse changed '+changed+' pixels');}
    }finally{fresh.close();}
   }
  }
  const ready=!!hit||(gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false);"""),
 ("   if(this.qaBitmapSurface){\n    if(typeof OffscreenCanvas",
  "   if(hit)snapshot=hit.bmp;\n   else if(this.qaBitmapSurface){\n    if(typeof OffscreenCanvas"),
 ("   try{layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);}\n   finally{snapshot?.close();}",
 """   let retained=!!hit;
   try{
    layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);
    if(reuseStats){reuseStats.attempts++;if(hit){reuseStats.hits++;reuseStats.savedArea+=w*h;}}
    if(!hit&&key&&snapshot){
     const bytes=snapshot.width*snapshot.height*4;
     if(bytes<=16*1024*1024){
      this.qaRemoveDryImage(key);
      while(this.qaDryImages.size>=8||this.qaDryImageBytes+bytes>16*1024*1024){
       const oldest=this.qaDryProtect
        ?(Array.from(this.qaDryImages.entries()).find(([,v])=>!v.reused)?.[0]??this.qaDryImages.keys().next().value)
        :this.qaDryImages.keys().next().value;
       if(oldest===undefined)break;
       if(reuseStats&&this.qaDryImages.get(oldest)?.reused)reuseStats.reusedEvictions++;
       this.qaRemoveDryImage(oldest);if(reuseStats)reuseStats.evictions++;
      }
      this.qaDryImages.set(key,{pieces:pieces.slice(),bmp:snapshot,bytes,reused:false});
      this.qaDryImageBytes+=bytes;retained=true;
      if(reuseStats){reuseStats.peakBytes=Math.max(reuseStats.peakBytes,this.qaDryImageBytes);reuseStats.peakEntries=Math.max(reuseStats.peakEntries,this.qaDryImages.size);}
     }
    }
   }finally{if(!retained)snapshot?.close();}"""),
 ("   if(q)q.push([w*h,pieces.length,t1-t0,qaEnded-t1,!!snapshot,failure,",
  "   if(q&&!hit)q.push([w*h,pieces.length,t1-t0,qaEnded-t1,!!snapshot,failure,"),
 ("     if(snapshot)qa.stage.push(['bitmapTransfer',t0,t1]);","     if(snapshot&&!hit)qa.stage.push(['bitmapTransfer',t0,t1]);"),
])

edit('render/field-observer-renderer.ts', [
 ("  if(location.search.includes('qaFarCanopyReport=1')){",
  "  if(location.search.includes('qaFarCanopyReport=1')&&!(globalThis as any).__qaSilenceCanopyTelemetry){")
])
