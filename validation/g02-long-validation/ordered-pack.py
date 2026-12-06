"""검증 전용: 같은 화면의 연속된 마른 지면 조각을 GPU 읽기 버퍼 한 번에 받는다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('  const q=(globalThis as any).__qaCroppedTransfer;\n  const t0=performance.now();', '''  const q=(globalThis as any).__qaCroppedTransfer;
  const t0=performance.now();''')
# Keep row order, ImageData color conversion, and alpha handling identical.
a=s.index('   const surface=this.qaReadSurface??=',s.index(' qaCroppedSnapshot('))
b=s.index('   let image=this.qaReadImage;',a)
c=s.index('   if(q){q.calls++;q.logicalBytes',b)
d=s.index(' uploadBytes=0;',c)
s=s[:a]+'''   if(!this.qaReadRows||this.qaReadRows.byteLength<bytes)this.qaReadRows=new Uint8Array(bytes);
   const rows=this.qaReadRows;
   gl.readPixels(0,this.canvas.height-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rows);
   if(gl.isContextLost())return;
   const t1=performance.now(),bmp=this.qaRowsSnapshot(rows,0,w,h);
   if(bmp&&q){q.calls++;q.logicalBytes+=bytes;q.backingBytes+=this.canvas.width*this.canvas.height*4;q.readMs+=t1-t0;q.packMs+=performance.now()-t1;}
   return bmp;
  }catch{return;}
 }
 qaRowsSnapshot(rows:Uint8Array<ArrayBuffer>,offset:number,w:number,h:number):ImageBitmap|undefined{
  try{
   const surface=this.qaReadSurface??=new OffscreenCanvas(w,h);
   if(surface.width!==w)surface.width=w;
   if(surface.height!==h)surface.height=h;
   const ctx=this.qaReadContext??=(surface.getContext('2d')??undefined);
   if(!ctx)return;
'''+s[b:c].replace('rows.subarray((h-y-1)*stride,(h-y)*stride)','rows.subarray(offset+(h-y-1)*stride,offset+(h-y)*stride)')+'''   return bmp;
  }catch{return;}
 }
'''+s[d:]
a=' qaFlushDryBatch(){\n  const group=this.qaBatch;if(!group)return;'
b=''' private readonly qaStagedPack=new URLSearchParams(location.search).get('qaStagedPack')==='1';
 private static readonly packCapacity=6*1024*1024;
 private qaPackTarget?:QaDryTriangleTarget;
 private qaPackLayer?:CanvasRenderingContext2D;
 private qaPackBuffer?:WebGLBuffer;
 private qaPackBytes=0;
 private qaPackHost?:Uint8Array<ArrayBuffer>;
 private readonly qaPackCommands:Array<{w:number;h:number;offset:number;key:string;reference?:Uint8Array<ArrayBuffer>;finish:(bitmap:ImageBitmap|undefined,staged:boolean)=>void}>=[];
 private qaDeletePack(){
  if(this.qaPackTarget&&this.qaPackBuffer)this.qaPackTarget.gl.deleteBuffer(this.qaPackBuffer);
  this.qaPackTarget=undefined;this.qaPackBuffer=undefined;
 }
 private qaDrainPack(){
  if(!this.qaPackCommands.length)return;
  const gpu=this.qaPackTarget!,gl=gpu.gl,buffer=this.qaPackBuffer!;
  const bytes=this.qaPackBytes, cmds=this.qaPackCommands.splice(0);
  this.qaPackLayer=undefined;this.qaPackBytes=0;
  const q=(globalThis as any).__qaPackStats;
  const start=performance.now();
  let rows:Uint8Array<ArrayBuffer>|undefined;
  if(!gl.isContextLost()){
   try{
    const rounded=Math.ceil(bytes/65536)*65536;
    if(!this.qaPackHost||this.qaPackHost.length<bytes)this.qaPackHost=new Uint8Array(rounded);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,this.qaPackHost,0,bytes);
    if(!gl.isContextLost())rows=this.qaPackHost;
   }catch{}finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
  }
  const t=performance.now();
  if(q){q.drains++;q.multi+=cmds.length>1?1:0;q.max=Math.max(q.max,cmds.length);q.readMs+=t-start;}
  for(const cmd of cmds){
   if(cmd.reference&&rows){
    const audit=(globalThis as any).__qaPackAudit;
    if(audit){
     audit.compared++;audit.pixels+=cmd.w*cmd.h;
     for(let i=0;i<cmd.reference.length;i++)if(cmd.reference[i]!==rows[cmd.offset+i])audit.bad++;
     if(audit.bad)throw Error('staged pack pixels changed '+audit.bad);
    }
   }
   const bitmap=rows?gpu.qaRowsSnapshot(rows,cmd.offset,cmd.w,cmd.h):undefined;
   if(q&&!bitmap)q.fallback++;
   cmd.finish(bitmap,true);
  }
  if(q)q.presentMs+=performance.now()-t;
 }
 private qaQueuePack(gpu:QaDryTriangleTarget,layer:CanvasRenderingContext2D,w:number,h:number,key:string,finish:(bitmap:ImageBitmap|undefined,staged:boolean)=>void){
  const gl=gpu.gl, q=(globalThis as any).__qaPackStats, bytes=w*h*4,at=this.qaPackBytes;
  if(gl.isContextLost()||at+bytes>FieldG02Ground.packCapacity)return false;
  const start=performance.now();
  if(this.qaPackTarget!==gpu){
   this.qaDeletePack();
   const buffer=gl.createBuffer();
   if(!buffer)return false;
   this.qaPackTarget=gpu;this.qaPackBuffer=buffer;
   try{
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);gl.bufferData(gl.PIXEL_PACK_BUFFER,FieldG02Ground.packCapacity,gl.STREAM_READ);
    // Allocation check is on target changes only, rather than synchronizing each draw.
    if(gl.getError()!==gl.NO_ERROR){this.qaDeletePack();return false;}
   }catch{this.qaDeletePack();return false;}
   finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
   if(q)q.allocations++;
  }
  try{
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.qaPackBuffer!);
   gl.readPixels(0,gpu.canvas.height-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,at);
   if(gl.isContextLost())return false;
  }catch{return false;}finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);}
  const audit=(globalThis as any).__qaPackAudit;
  let reference:Uint8Array<ArrayBuffer>|undefined;
  if(audit&&audit.requested<12){
   audit.requested++;
   reference=new Uint8Array(bytes);
   gl.readPixels(0,gpu.canvas.height-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,reference);
  }
  this.qaPackLayer=layer;this.qaPackCommands.push({w,h,offset:at,key,reference,finish});this.qaPackBytes+=bytes;
  if(q){q.submitted++;q.bytes+=bytes;q.peak=Math.max(q.peak,this.qaPackBytes);q.issueMs+=performance.now()-start;}
  return true;
 }
 qaFlushDryBatch(quotaBreak=false){
  try{this.qaIssueDryBatch(quotaBreak);}
  finally{if(!quotaBreak)this.qaDrainPack();}
 }
 private qaIssueDryBatch(quotaBreak:boolean){
  const group=this.qaBatch;if(!group)return;'''
edit(a,b)
edit('  const reused=this.qaTakeDryWorkerGroup(', '  if(this.qaDryWorkerOn)this.qaDrainPack();\n  const reused=this.qaTakeDryWorkerGroup(')
# Clear any strictly earlier draws before using a hit, a distinct source canvas or a fallback.
edit('  const entry=key&&!gpu?.gl.isContextLost()?this.qaDryImages.get(key):undefined;\n  const hit=entry&&qaSameDryCommands(entry.pieces,pieces)?entry:undefined;',
'''  let entry=key&&!gpu?.gl.isContextLost()?this.qaDryImages.get(key):undefined;
  const packAllowed=this.qaStagedPack&&!!gpu&&this.qaBitmapSurface&&this.qaCropTransfer&&!this.qaColdDirect&&
   !this.qaDryWorkerOn&&(quotaBreak||this.qaPackCommands.length>0)&&w*h*4<=FieldG02Ground.packCapacity;
  if(this.qaPackCommands.length&&(!packAllowed||this.qaPackTarget!==gpu||this.qaPackLayer!==layer||
      this.qaPackBytes+w*h*4>FieldG02Ground.packCapacity||entry&&qaSameDryCommands(entry.pieces,pieces)||
      !!key&&this.qaPackCommands.some(q=>q.key===key))){
   this.qaDrainPack();
   entry=key&&!gpu?.gl.isContextLost()?this.qaDryImages.get(key):undefined;
  }
  const hit=entry&&qaSameDryCommands(entry.pieces,pieces)?entry:undefined;''')
edit('  const staged=performance.now();\n  if(ready&&gpu){','''  const staged=performance.now();
  const smooth=layer.imageSmoothingEnabled;
  const finish=(packed:ImageBitmap|undefined,fromPack:boolean)=>{
   // A lost target uses the same fallback; a failed materialization re-renders these exact commands.
   if(fromPack&&!packed)ready=gpu?.paint(pieces,l,t,w,h,smooth)??false;
  if(ready&&gpu){''')
edit('   if(hit)snapshot=hit.bmp;\n   else if(this.qaBitmapSurface&&!direct){','   if(packed)snapshot=packed;\n   else if(hit)snapshot=hit.bmp;\n   else if(this.qaBitmapSurface&&!direct){')
edit('  for(let i=0;i<all.length;i++){all[i].push(times[i]);if(all[i].length>256)all[i].shift();}\n }',
'''  for(let i=0;i<all.length;i++){all[i].push(times[i]);if(all[i].length>256)all[i].shift();}
  };
  if(packAllowed&&!hit&&ready&&gpu&&this.qaQueuePack(gpu,layer,w,h,key,finish))return;
  const pending=this.qaPackCommands.length>0;
  this.qaDrainPack();
  // Preserve draw ownership even if the drain had to re-paint a previous group.
  if(pending&&ready&&!hit&&gpu)ready=gpu.paint(pieces,l,t,w,h,smooth);
  finish(undefined,false);
 }''')
edit('  if(old&&(old.layer!==ctx||old.pieces.length>=12||\n       (Math.max(old.r,r)-Math.min(old.l,l))*(Math.max(old.b,b)-Math.min(old.t,t))>1150000))this.qaFlushDryBatch();',
'''  if(old&&(old.layer!==ctx||old.pieces.length>=12||
       (Math.max(old.r,r)-Math.min(old.l,l))*(Math.max(old.b,b)-Math.min(old.t,t))>1150000))this.qaFlushDryBatch(old.layer===ctx);''')
edit(' dispose(){this.qaWetRows=undefined;', ' dispose(){this.qaPackCommands.length=0;this.qaPackHost=undefined;this.qaDeletePack();this.qaWetRows=undefined;')
p.write_text(s)
