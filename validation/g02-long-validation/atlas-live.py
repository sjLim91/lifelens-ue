from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e('type QaAtlasPiece=', '''type QaOrderedGroup={layer:CanvasRenderingContext2D;l:number;t:number;r:number;b:number;pieces:QaDrawPiece[]};
type QaAtlasPiece=''')
a=' qaFlushDryBatch(){'
e(a,''' private readonly qaOrderedAtlas=new URLSearchParams(location.search).get('qaOrderedAtlas')==='1';
 private qaOrderedHold:QaOrderedGroup[]=[];
 private qaOrderedTarget?:QaDryTriangleTarget;
 private qaOrderedReplay=false;
 private qaOrderedPresent(groups:QaOrderedGroup[]){
  if(groups.length<2)return false;
  const q=globalThis as any, stats=q.__qaOrderedStats;
  if(stats)stats.trials++;
  const layer=groups[0].layer,W=1920,H=768,pad=2;
  const safe=layer.getTransform().isIdentity&&layer.globalAlpha===1&&layer.globalCompositeOperation==='source-over';
  if(!safe||groups.some(g=>g.layer!==layer))return false;
  const slots:{g:QaOrderedGroup;x:number;y:number;w:number;h:number}[]=[];
  let xx=0,yy=0,hh=0;
  for(const g of groups){
   const {l,t,r,b,pieces}=g,w=r-l,h=b-t;
   if(![l,t,w,h].every(Number.isInteger)||w<=0||h<=0||w+2*pad>W||h+2*pad>H)return false;
   const band=w<=512&&h<=384?0:w<=1024&&h<=768?1:2;
   const separate=this.qaPoolOn&&this.qaAspectTargets&&band===2;
   const targetKey=separate&&layer.canvas.width>layer.canvas.height?3:band;
   const key=[l,t,w,h,layer.imageSmoothingEnabled,layer.canvas.width,layer.canvas.height,band,targetKey].join(':');
   const entry=this.qaDryImages.get(key);
   if(entry&&qaSameDryCommands(entry.pieces,pieces)){if(stats)stats.cached++;return false;}
   if(xx+w+2*pad>W){xx=0;yy+=hh;hh=0;}
   if(yy+h+2*pad>H)return false;
   slots.push({g,w,h,x:xx+pad,y:yy+pad});xx+=w+2*pad;hh=Math.max(hh,h+2*pad);
  }
  if(stats)stats.safe++;
  const started=performance.now();
  let bmp:ImageBitmap, t0:number, t1:number;
  try{
   if(!this.qaOrderedTarget){
    const target=new QaDryTriangleTarget(6*1024*1024,true);
    target.canvas.width=W;target.canvas.height=H;
    this.qaOrderedTarget=target;
   }
   const target=this.qaOrderedTarget;
   if(!(target.canvas instanceof OffscreenCanvas))return false;
   for(const {g,x,y,w,h} of slots)
     if(!target.paint(g.pieces,g.l,g.t,w,h,layer.imageSmoothingEnabled,true,true,[x,y]))return false;
   t0=performance.now();bmp=target.canvas.transferToImageBitmap();t1=performance.now();
  }catch{return false;}
  // Preparation above has not touched the destination. From here paint once,
  // in the same sequence, before the next wet/non-batch draw.
  try{
   for(const {g,x,y,w,h} of slots)layer.drawImage(bmp,x,y,w,h,g.l,g.t,w,h);
  }finally{bmp.close();}
  const ended=performance.now(),area=slots.reduce((n,s)=>n+s.w*s.h,0),
   pieceCount=slots.reduce((n,s)=>n+s.g.pieces.length,0);
  const tape=q.__qaBitmapSurface;
  if(tape)tape.push([area,pieceCount,t1-t0,ended-t1,true,false,W*H,W,H,W,H,layer.canvas.width>layer.canvas.height?1:0]);
  if(q.__qaGapTape){q.__qaGapTape.stage.push(['bitmapTransfer',t0,t1]);q.__qaGapTape.stage.push(['bitmapBlit',t1,ended]);}
  if(stats){stats.pages++;stats.groups+=slots.length;stats.area+=area;stats.ms.push(ended-started);}
  return true;
 }
 qaFlushDryBatch(defer=false){
  if(this.qaOrderedAtlas&&!this.qaOrderedReplay){
   const group=this.qaBatch;
   if(defer&&group&&this.qaOrderedHold.length<3){
    this.qaOrderedHold.push(group);this.qaBatch=null;return;
   }
   if(this.qaOrderedHold.length){
    const groups=this.qaOrderedHold.splice(0);if(group)groups.push(group);this.qaBatch=null;
    if(this.qaOrderedPresent(groups))return;
    this.qaOrderedReplay=true;
    try{for(const g of groups){this.qaBatch=g;this.qaFlushDryBatch();}}
    finally{this.qaOrderedReplay=false;}
    return;
   }
  }''')
e('>1150000))this.qaFlushDryBatch();','>1150000))this.qaFlushDryBatch(old.layer===ctx);')
e(' dispose(){this.qaProbation.clear();for(const k of this.qaDryImages.keys())',' dispose(){this.qaOrderedHold.length=0;this.qaOrderedTarget?.dispose();this.qaOrderedTarget=undefined;this.qaProbation.clear();for(const k of this.qaDryImages.keys())')
p.write_text(s)
