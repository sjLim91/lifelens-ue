"""QA only: make already drawn dry seam pixels opaque. No new RGB sampling."""
from pathlib import Path
repo=Path('repo/web/src/render')
p=repo/'field-g02-preview.ts'
s=p.read_text()
site=' private paintPendingFaces('
assert s.count(site)==1
s=s.replace(site,''' // Certified cheap outline for the stock heightfield (all quads cover the full square).
 private qaOutline(faces:readonly PixelFace[],total:number):Point[]|null{
  if(faces.length!==total||total<2)return null;
  const edge=[new Map<number,Point>(),new Map<number,Point>(),new Map<number,Point>(),new Map<number,Point>()];
  const put=(n:number,k:number,p:Point)=>{
   const old=edge[n].get(k);if(old)return p.x===old.x&&p.y===old.y;
   edge[n].set(k,p);return true;
  };
  for(const f of faces){
   if(f.area<=1e-5)return null;
   for(let i=0;i<3;i++){
    const v=f.world[i],p=f.points[i];
    if(v.v===0&&!put(0,v.u,p)||v.u===1&&!put(1,v.v,p)
       ||v.v===1&&!put(2,v.u,p)||v.u===0&&!put(3,v.v,p))return null;
   }
  }
  if(edge.some(s=>!s.has(0)||!s.has(1)))return null;
  const a=[...edge[0]].sort((x,y)=>x[0]-y[0]),b=[...edge[1]].sort((x,y)=>x[0]-y[0]),
   c=[...edge[2]].sort((x,y)=>y[0]-x[0]),d=[...edge[3]].sort((x,y)=>y[0]-x[0]);
  const lx=a[0][1].x,rx=b[0][1].x;
  if(!(lx<rx)||a.some(([_,p],i)=>i>0&&p.x<=a[i-1][1].x)
     ||c.some(([_,p],i)=>i>0&&p.x>=c[i-1][1].x)
     ||b.some(([_,p],i)=>p.x!==rx||i>0&&p.y<=b[i-1][1].y)
     ||d.some(([_,p],i)=>p.x!==lx||i>0&&p.y>=d[i-1][1].y))return null;
  return [a,b,c,d].flatMap(s=>s.slice(0,-1).map(v=>v[1]));
 }
'''+site)
site='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(site)==1
s=s.replace(site,'''     const qa=(globalThis as any).__qaOutlineFrame;
     if(qa){const start=performance.now();qa.set(id,this.qaOutline(complete,mesh.list.length));
       (globalThis as any).__qaOutlineCost+=performance.now()-start;}
'''+site)
p.write_text(s)
p=repo/'field-terrain-compositor.ts'
s=p.read_text()
site='  paintProjectedLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain:TerrainWindow,'
assert s.count(site)==1
s=s.replace(site,'''  private qaDryScratch?:HTMLCanvasElement;
  private readonly qaAlphaOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaDryAlphaOn')==='1';
  private readonly qaDryAlpha={outlineUses:0,triangleFallbacks:0,protectedBoxes:0,frames:0,changedFrames:0,changed:0,emptyAlphaKept:0,skipped:0,ms:[] as number[],buildMs:[] as number[],blendMs:[] as number[],outlineMs:[] as number[],copyMs:[] as number[],maskMs:[] as number[],presentMs:[] as number[],last:0,audit:[] as {fromZero:number;rgbSourceDiff:number;alphaRaised:number;alphaLowered:number;opaqueDiff:number;deficitBefore:number;deficitAfter:number;darkBefore:number;darkAfter:number}[]};
  private qaCompleteDryAlpha(layer:CanvasRenderingContext2D,ids:Map<string,{x:number;y:number}[]|null>){
    if(!ids.size)return;
    const w=layer.canvas.width,h=layer.canvas.height,stats=this.qaDryAlpha;
    stats.last=0;stats.frames++;
    (globalThis as any).__qaDryAlpha=stats;
    if(w*h>1650000||w*h<1){stats.skipped++;return;}
    const canvas=this.qaDryScratch??=document.createElement('canvas');
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const mk=canvas.getContext('2d');if(!mk){stats.skipped++;return;}
    // Audits read six separate samples, outside operations timing.
    const audit=stats.audit.length<6&&(stats.frames%9===2);
    const pre=audit?layer.getImageData(0,0,w,h).data:null;
    const t0=performance.now(),fill=new Path2D(),protect=new Path2D();
    stats.outlineMs.push((globalThis as any).__qaOutlineCost??0);
    if(stats.outlineMs.length>256)stats.outlineMs.shift();
    let left=w,top=h,right=0,bottom=0;
    const extent=(x:number,y:number)=>{
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    };
    const boxes=new Map<string,[number,number,number,number]>();
    for(const loop of ids.values()){
      if(!loop){stats.triangleFallbacks++;continue;}
      fill.moveTo(loop[0].x,loop[0].y);
      for(let i=0;i<loop.length;i++){
        const p=loop[i];extent(p.x,p.y);if(i>0)fill.lineTo(p.x,p.y);
      }
      fill.closePath();stats.outlineUses++;
    }
    for(const q of this.triangles){
      const key=q.x+':'+q.y;
      if(ids.get(key))continue;
      const a=q.points[0].screen,b=q.points[1].screen,c=q.points[2].screen;
      if(!ids.has(key)){
        const lx=Math.min(a.x,b.x,c.x),ty=Math.min(a.y,b.y,c.y);
        const rx=Math.max(a.x,b.x,c.x),by=Math.max(a.y,b.y,c.y);
        const old=boxes.get(key);
        if(old){old[0]=Math.min(old[0],lx);old[1]=Math.min(old[1],ty);old[2]=Math.max(old[2],rx);old[3]=Math.max(old[3],by);}
        else boxes.set(key,[lx,ty,rx,by]);
        continue;
      }
      const cross=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if(!Number.isFinite(cross)||Math.abs(cross)<1e-9)continue;
      extent(a.x,a.y);extent(b.x,b.y);extent(c.x,c.y);
      const [u,v]=cross>0?[b,c]:[c,b];
      fill.moveTo(a.x,a.y);fill.lineTo(u.x,u.y);fill.lineTo(v.x,v.y);fill.closePath();
    }
    // More conservative than protecting just projected non-pending faces.
    for(const [l,t,r,b] of boxes.values())protect.rect(l-2,t-2,r-l+4,b-t+4);
    stats.protectedBoxes+=boxes.size;
    const x=Math.max(0,Math.floor(left)),y=Math.max(0,Math.floor(top));
    const cw=Math.min(w,Math.ceil(right))-x,ch=Math.min(h,Math.ceil(bottom))-y;
    if(cw<1||ch<1)return;
    const t1=performance.now();
    mk.setTransform(1,0,0,1,0,0);mk.clearRect(0,0,cw,ch);
    // One original-to-scratch snapshot and one later present, no self-copy.
    mk.drawImage(layer.canvas,x,y,cw,ch,0,0,cw,ch);
    const tCopy=performance.now();
    mk.save();mk.beginPath();mk.rect(0,0,cw,ch);mk.clip();
    mk.setTransform(1,0,0,1,-x,-y);
    mk.globalCompositeOperation='destination-in';
    mk.fillStyle='#fff';mk.fill(fill);
    mk.globalCompositeOperation='destination-out';
    mk.fill(protect);
    mk.restore();
    // Existing opaque destination is in front of the patch. Not even a
    // rounding difference should be possible there.
    const tMask=performance.now();
    layer.save();layer.setTransform(1,0,0,1,0,0);
    layer.globalAlpha=1;layer.globalCompositeOperation='destination-over';
    layer.drawImage(canvas,0,0,cw,ch,x,y,cw,ch);layer.restore();
    const tShow=performance.now();
    for(const [arr,ms] of [[stats.copyMs,tCopy-t1],[stats.maskMs,tMask-tCopy],[stats.presentMs,tShow-tMask]] as const){arr.push(ms);if(arr.length>256)arr.shift();}
    stats.changedFrames++;
    stats.buildMs.push(t1-t0);stats.blendMs.push(performance.now()-t1);
    if(stats.buildMs.length>256)stats.buildMs.shift();if(stats.blendMs.length>256)stats.blendMs.shift();
    stats.ms.push(performance.now()-t0);if(stats.ms.length>256)stats.ms.shift();
    if(pre){
      const after=layer.getImageData(0,0,w,h).data;
      const row={fromZero:0,rgbSourceDiff:0,alphaRaised:0,alphaLowered:0,opaqueDiff:0,deficitBefore:0,deficitAfter:0,darkBefore:0,darkAfter:0};
      for(let i=3;i<pre.length;i+=4){
        const changed=pre[i-3]!==after[i-3]||pre[i-2]!==after[i-2]||pre[i-1]!==after[i-1];
        if(pre[i]>0&&pre[i]<255){row.deficitBefore+=255-pre[i];row.deficitAfter+=255-after[i];if(pre[i]<230)row.darkBefore++;if(after[i]<230)row.darkAfter++;}
        if(pre[i]===255&&changed)row.opaqueDiff++;
        if(pre[i]===0&&after[i]>0)row.fromZero++;
        if(pre[i]>0&&after[i]>pre[i]){row.alphaRaised++;if(changed)row.rgbSourceDiff++;}
        if(after[i]<pre[i])row.alphaLowered++;
      }
      stats.changed+=row.alphaRaised;stats.last=row.alphaRaised;stats.audit.push(row);
    }
  }

'''+site)
site='    const count=draw(layer);'
assert s.count(site)==1
s=s.replace(site,'''    const ids=this.qaAlphaOn?new Map<string,{x:number;y:number}[]|null>():undefined;
    if(ids){(globalThis as any).__qaOutlineFrame=ids;(globalThis as any).__qaOutlineCost=0;}
    let count:number;
    try{count=draw(layer);}
    finally{if(ids)(globalThis as any).__qaOutlineFrame=undefined;}
''')
site='    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};'
assert s.count(site)==1
s=s.replace(site,'''    if(ids)this.qaCompleteDryAlpha(layer,ids);
'''+site)
p.write_text(s)
