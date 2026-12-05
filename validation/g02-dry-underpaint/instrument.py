"""QA only: make already drawn dry seam pixels opaque. No new RGB sampling."""
from pathlib import Path
repo=Path('repo/web/src/render')
p=repo/'field-g02-preview.ts'
s=p.read_text()
site='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(site)==1
s=s.replace(site,'''     (globalThis as any).__qaDryIds?.add(id);
'''+site)
p.write_text(s)
p=repo/'field-terrain-compositor.ts'
s=p.read_text()
site='  paintProjectedLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain:TerrainWindow,'
assert s.count(site)==1
s=s.replace(site,'''  private qaDryScratch?:HTMLCanvasElement;
  private readonly qaAlphaOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaDryAlphaOn')==='1';
  private readonly qaDryAlpha={frames:0,changedFrames:0,changed:0,emptyAlphaKept:0,skipped:0,ms:[] as number[],buildMs:[] as number[],blendMs:[] as number[],last:0,audit:[] as {fromZero:number;rgbSourceDiff:number;alphaRaised:number;alphaLowered:number;opaqueDiff:number}[]};
  private qaCompleteDryAlpha(layer:CanvasRenderingContext2D,ids:Set<string>){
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
    let left=w,top=h,right=0,bottom=0;
    for(const q of this.triangles){
      const [a,b,c]=q.points.map(p=>p.screen);
      const cross=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if(!Number.isFinite(cross)||Math.abs(cross)<1e-9)continue;
      const pending=ids.has(q.x+':'+q.y);
      if(pending){
        left=Math.min(left,a.x,b.x,c.x);right=Math.max(right,a.x,b.x,c.x);
        top=Math.min(top,a.y,b.y,c.y);bottom=Math.max(bottom,a.y,b.y,c.y);
      }
      const path=pending?fill:protect,[u,v]=cross>0?[b,c]:[c,b];
      path.moveTo(a.x,a.y);path.lineTo(u.x,u.y);path.lineTo(v.x,v.y);path.closePath();
    }
    const x=Math.max(0,Math.floor(left)),y=Math.max(0,Math.floor(top));
    const cw=Math.min(w,Math.ceil(right))-x,ch=Math.min(h,Math.ceil(bottom))-y;
    if(cw<1||ch<1)return;
    const t1=performance.now();
    mk.setTransform(1,0,0,1,0,0);mk.clearRect(0,0,cw,ch);
    // Two native self-composites yield four contributions of the very
    // same source pixel; alpha zero stays zero with no color filter.
    mk.drawImage(layer.canvas,x,y,cw,ch,0,0,cw,ch);
    for(let i=0;i<2;i++)mk.drawImage(canvas,0,0,cw,ch,0,0,cw,ch);
    mk.save();mk.beginPath();mk.rect(0,0,cw,ch);mk.clip();
    mk.setTransform(1,0,0,1,-x,-y);
    mk.globalCompositeOperation='destination-in';
    mk.fillStyle='#fff';mk.fill(fill);
    mk.globalCompositeOperation='destination-out';
    mk.fill(protect);mk.lineWidth=4;mk.lineJoin='round';mk.stroke(protect);
    mk.restore();
    // Existing opaque destination is in front of the patch. Not even a
    // rounding difference should be possible there.
    layer.save();layer.setTransform(1,0,0,1,0,0);
    layer.globalAlpha=1;layer.globalCompositeOperation='destination-over';
    layer.drawImage(canvas,0,0,cw,ch,x,y,cw,ch);layer.restore();
    stats.changedFrames++;
    stats.buildMs.push(t1-t0);stats.blendMs.push(performance.now()-t1);
    if(stats.buildMs.length>256)stats.buildMs.shift();if(stats.blendMs.length>256)stats.blendMs.shift();
    stats.ms.push(performance.now()-t0);if(stats.ms.length>256)stats.ms.shift();
    if(pre){
      const after=layer.getImageData(0,0,w,h).data;
      const row={fromZero:0,rgbSourceDiff:0,alphaRaised:0,alphaLowered:0,opaqueDiff:0};
      for(let i=3;i<pre.length;i+=4){
        const changed=pre[i-3]!==after[i-3]||pre[i-2]!==after[i-2]||pre[i-1]!==after[i-1];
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
s=s.replace(site,'''    const ids=this.qaAlphaOn?new Set<string>():undefined;
    if(ids)(globalThis as any).__qaDryIds=ids;
    let count:number;
    try{count=draw(layer);}
    finally{if(ids)(globalThis as any).__qaDryIds=undefined;}
''')
site='    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};'
assert s.count(site)==1
s=s.replace(site,'''    if(ids)this.qaCompleteDryAlpha(layer,ids);
'''+site)
p.write_text(s)
