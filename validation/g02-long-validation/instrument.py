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

path=Path('repo/web/src/render/field-g02-raster.worker.ts')
s=path.read_text()
first=s.index('export function rasterizeGround(job:Job){')
last=s.index('const worker=globalThis',first)
original=s[first:last].rstrip()
reference=original.replace('rasterizeGround(job:Job)','qaRasterReference(job:Job)')
candidate=original.replace('rasterizeGround(job:Job)','qaRasterScalar(job:Job)')
def swap(a,b):
 global candidate
 assert candidate.count(a)==1,(a,candidate.count(a))
 candidate=candidate.replace(a,b)
swap(' const out=new Uint8ClampedArray(w*h*4);',
     ' const out=new Uint8ClampedArray(w*h*4),stride=n*4;')
swap('  const A=faces.subarray(p+6,p+8),B=faces.subarray(p+8,p+10),C=faces.subarray(p+10,p+12);',
     '  const au=faces[p+6],av=faces[p+7],bu=faces[p+8],bv=faces[p+9],cu=faces[p+10],cv=faces[p+11];')
swap('A[0]*u+B[0]*v+C[0]*ww','au*u+bu*v+cu*ww')
swap('A[1]*u+B[1]*v+C[1]*ww','av*u+bv*v+cv*ww')
swap("""    for(let c=0;c<3;c++)out[output+c]=mix(mix(texture[input+c],texture[input+c+4],fx),
      mix(texture[input+c+n*4],texture[input+c+n*4+4],fx),fy);""",
"""    const down=input+stride;
    out[output]=mix(mix(texture[input],texture[input+4],fx),mix(texture[down],texture[down+4],fx),fy);
    out[output+1]=mix(mix(texture[input+1],texture[input+5],fx),mix(texture[down+1],texture[down+5],fx),fy);
    out[output+2]=mix(mix(texture[input+2],texture[input+6],fx),mix(texture[down+2],texture[down+6],fx),fy);""")
dispatch="""const qaRenderScalar=typeof document!=='undefined'&&new URLSearchParams(location.search).get('qaRasterScalar')==='1';
export function rasterizeGround(job:Job){
 const q=(globalThis as any).__qaScalarRaster;
 const audit=(globalThis as any).__qaScalarAudit;
 const start=q?performance.now():0;
 const rgba=qaRenderScalar?qaRasterScalar(job):qaRasterReference(job);
 if(q){q.calls++;q.pixels+=job.w*job.h;q.ms.push(performance.now()-start);}
 if(audit&&audit.runs<12){
  const other=qaRenderScalar?qaRasterReference(job):qaRasterScalar(job);
  audit.runs++;audit.pixels+=rgba.length/4;
  for(let i=0;i<rgba.length;i++)if(rgba[i]!==other[i])audit.changedChannels++;
  if(audit.changedChannels)throw Error('raster pixels changed: '+audit.changedChannels);
 }
 return rgba;
}
"""
path.write_text(s[:first]+reference+'\n'+candidate+'\n'+dispatch+s[last:])

# Comparison only: admit a bitmap on the second exact encounter, and try the
# existing direct-blit source on cold misses. Neither mode changes world data.
edit('render/field-g02-preview.ts',[
 (" private qaDryImageBytes=0;",
 """ private qaDryImageBytes=0;
 private readonly qaColdDirect=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaColdDirect')==='1';
 private readonly qaProbation=new Map<string,readonly QaDrawPiece[]>();"""),
 ("private qaCaptureDryPixels(bmp:ImageBitmap,w:number,h:number)",
  "private qaCaptureDryPixels(bmp:ImageBitmap|OffscreenCanvas,w:number,h:number)"),
 ("dispose(){for(const k of this.qaDryImages.keys())",
  "dispose(){this.qaProbation.clear();for(const k of this.qaDryImages.keys())"),
 ("  if(hit){\n   this.qaDryImages.delete(key);",
 """  let direct=false;
  if(this.qaColdDirect&&key&&!hit){
   const previous=this.qaProbation.get(key);
   this.qaProbation.delete(key);
   direct=!previous||!qaSameDryCommands(previous,pieces);
   if(direct){
    this.qaProbation.set(key,pieces.slice());
    if(this.qaProbation.size>16)this.qaProbation.delete(this.qaProbation.keys().next().value!);
   }
  }
  if(hit){
   this.qaDryImages.delete(key);"""),
 ("  const ready=!!hit||(gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false);",
 """  let ready=!!hit||(gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false);
  const directAudit=qaGlobal.__qaColdDirectAudit;
  if(direct&&ready&&directAudit&&directAudit.compares<12&&gpu?.canvas instanceof OffscreenCanvas){
   const a=this.qaCaptureDryPixels(gpu.canvas,w,h);
   const bmp=gpu.canvas.transferToImageBitmap();
   try {
    const b=this.qaCaptureDryPixels(bmp,w,h);
    directAudit.compares++;directAudit.pixels+=w*h;
    for(let k=0;k<a.length;k++)if(a[k]!==b[k])directAudit.changedChannels++;
   } finally { bmp.close(); }
   if(directAudit.changedChannels) throw Error('cold direct image differs: '+JSON.stringify(directAudit));
   ready=gpu.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled);
  }"""),
 ("else if(this.qaBitmapSurface){\n    if(typeof OffscreenCanvas",
  "else if(this.qaBitmapSurface&&!direct){\n    if(typeof OffscreenCanvas"),
 ("if(reuseStats){reuseStats.attempts++;if(hit){",
  "if(reuseStats){reuseStats.attempts++;if(direct)reuseStats.direct++;if(!hit&&snapshot)reuseStats.transfers++;if(hit){"),
])
