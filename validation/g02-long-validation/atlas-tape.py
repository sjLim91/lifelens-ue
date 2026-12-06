from pathlib import Path
import re
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(' private qaOrderedHold:QaOrderedGroup[]=[];', ''' private readonly qaOrderedTapeOn=new URLSearchParams(location.search).get('qaOrderedTape')==='1';
 private qaOrderedHold:QaOrderedGroup[]=[];
 private qaTape: {after:number;draw:()=>void}[]=[];
 private qaPinned=new Map<HTMLCanvasElement|ImageBitmap,number>();
 private qaPinnedRelease=new Set<HTMLCanvasElement|ImageBitmap>();
 private qaPinnedBytes=0;
 private qaReplayTapeAt(index:number){
   for(const row of this.qaTape)if(row.after===index){
     row.draw();const q=(globalThis as any).__qaOrderedStats;if(q)q.tapeReplayed++;
   }
 }
 private qaReleaseTape(){
   this.qaTape.length=0;this.qaPinned.clear();this.qaPinnedBytes=0;
   for(const source of this.qaPinnedRelease)this.release(source);
   this.qaPinnedRelease.clear();
 }
 private qaCanTape(ctx:CanvasRenderingContext2D){
   if(!this.qaOrderedAtlas||!this.qaOrderedTapeOn||this.qaOrderedReplay||
     (!this.qaBatch&&!this.qaOrderedHold.length)||this.qaTape.length>=8)return false;
   return ctx.getTransform().isIdentity&&ctx.globalAlpha===1&&ctx.filter==='none'
     &&ctx.globalCompositeOperation==='source-over'&&!ctx.shadowBlur&&!ctx.shadowOffsetX&&!ctx.shadowOffsetY
     &&this.qaOrderedHold.every(g=>g.layer===ctx)&&(!this.qaBatch||this.qaBatch.layer===ctx);
 }
 private qaTapeImage(ctx:CanvasRenderingContext2D,img:HTMLCanvasElement|ImageBitmap,x:number,y:number){
   if(this.qaCanTape(ctx)&&[x,y].every(Number.isFinite)&&img.width>0&&img.height>0){
     this.qaFlushDryBatch(true);
     const bytes=this.qaPinned.has(img)?0:img.width*img.height*4;
     if(this.qaOrderedHold.length&&this.qaPinnedBytes+bytes<=4*1024*1024){
       const smooth=ctx.imageSmoothingEnabled,quality=ctx.imageSmoothingQuality;
       this.qaPinned.set(img,bytes||this.qaPinned.get(img)!);this.qaPinnedBytes+=bytes;
       this.qaTape.push({after:this.qaOrderedHold.length,draw:()=>{
         ctx.save();
         try{ctx.imageSmoothingEnabled=smooth;ctx.imageSmoothingQuality=quality;ctx.drawImage(img,x,y);}
         finally{ctx.restore();}
       }});
       const q=(globalThis as any).__qaOrderedStats;
       if(q){q.taped++;q.tapePeakBytes=Math.max(q.tapePeakBytes,this.qaPinnedBytes);}
       return;
     }
   }
   const q=(globalThis as any).__qaOrderedStats;if(q&&this.qaOrderedTapeOn)q.tapeRejected++;
   this.qaFlushDryBatch();ctx.drawImage(img,x,y);
 }''')
e("private release(c:HTMLCanvasElement|ImageBitmap){if('close' in c)",
  "private release(c:HTMLCanvasElement|ImageBitmap){if(this.qaPinned?.has(c)){this.qaPinnedRelease.add(c);return;}if('close' in c)")
e('   for(const {g,x,y,w,h} of slots)layer.drawImage(bmp,x,y,w,h,g.l,g.t,w,h);','''   for(const [i,{g,x,y,w,h}] of slots.entries()){
     layer.drawImage(bmp,x,y,w,h,g.l,g.t,w,h);
     this.qaReplayTapeAt(i+1);
   }''')
e('''    if(this.qaOrderedPresent(groups))return;
    this.qaOrderedReplay=true;
    try{for(const g of groups){this.qaBatch=g;this.qaFlushDryBatch();}}
    finally{this.qaOrderedReplay=false;}''','''    try{
      if(this.qaOrderedPresent(groups))return;
      this.qaOrderedReplay=true;
      for(const [i,g] of groups.entries()){
        this.qaBatch=g;this.qaFlushDryBatch();this.qaReplayTapeAt(i+1);
      }
    }finally{this.qaOrderedReplay=false;this.qaReleaseTape();}''')
e('dispose(){this.qaOrderedHold.length=0;','dispose(){this.qaReleaseTape();this.qaOrderedHold.length=0;')
def swap(draw,expr):
 global s
 # For cached and worker bitmaps: read-only source pinned while pending.
 pattern=r'this\.qaBeforeIndependent\([^\n]+\);[ \t\n]*'+re.escape(draw)
 s,n=re.subn(pattern,expr,s)
 assert n==1,(draw,n)
swap('ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));','this.qaTapeImage(ctx,cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));')
swap('ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);','this.qaTapeImage(ctx,cached.canvas,cached.x+dx,cached.y+dy);')
swap('ctx.drawImage(scratch,x0,y0);','this.qaTapeImage(ctx,scratch,x0,y0);')
# Canonical wet branch: fresh canvas, so preparation can run without touching
# destination. It is pinned even if its later cache key is replaced.
e('    this.qaBeforeIndependent(ctx,x0,y0,x1,y1);\n    const scratch=document.createElement','    const scratch=document.createElement')
e('     ctx.drawImage(scratch,x0,y0);\n     const dt=performance.now()-started','     this.qaTapeImage(ctx,scratch,x0,y0);\n     const dt=performance.now()-started')
p.write_text(s)
