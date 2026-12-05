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
  private readonly qaDryAlpha={frames:0,changedFrames:0,changed:0,emptyAlphaKept:0,skipped:0,ms:[] as number[],last:0};
  private qaCompleteDryAlpha(layer:CanvasRenderingContext2D,ids:Set<string>){
    if(!ids.size)return;
    const t0=performance.now(),w=layer.canvas.width,h=layer.canvas.height,stats=this.qaDryAlpha;
    stats.last=0;stats.frames++;
    (globalThis as any).__qaDryAlpha=stats;
    if(w*h>1650000||w*h<1){stats.skipped++;return;}
    const canvas=this.qaDryScratch??=document.createElement('canvas');
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const mk=canvas.getContext('2d',{willReadFrequently:true});if(!mk){stats.skipped++;return;}
    mk.clearRect(0,0,w,h);
    const fill=new Path2D(),protect=new Path2D();
    for(const q of this.triangles){
      const [a,b,c]=q.points.map(p=>p.screen);
      const cross=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if(!Number.isFinite(cross)||Math.abs(cross)<1e-9)continue;
      const path=ids.has(q.x+':'+q.y)?fill:protect;
      const [u,v]=cross>0?[b,c]:[c,b];
      path.moveTo(a.x,a.y);path.lineTo(u.x,u.y);path.lineTo(v.x,v.y);path.closePath();
    }
    mk.fillStyle='#fff';mk.fill(fill);
    // All non-pending routes, including actual water and original
    // bank/underpaint, are subtracted in screen coordinates with a 2px guard.
    mk.globalCompositeOperation='destination-out';
    mk.fill(protect);mk.lineWidth=4;mk.lineJoin='round';mk.stroke(protect);
    mk.globalCompositeOperation='source-over';
    const permit=mk.getImageData(0,0,w,h).data;
    const image=layer.getImageData(0,0,w,h),d=image.data;
    let num=0;
    for(let i=3;i<d.length;i+=4){
      const a=d[i];
      if(permit[i]===255&&a>0&&a<255){d[i]=255;num++;}
      else{if(permit[i]===255&&a===0)stats.emptyAlphaKept++;d[i-3]=d[i-2]=d[i-1]=d[i]=0;}
    }
    // One transparent patch, no write-back to other original layer pixels.
    if(num){
      mk.putImageData(image,0,0);layer.save();
      layer.setTransform(1,0,0,1,0,0);layer.globalAlpha=1;layer.globalCompositeOperation='source-over';
      layer.drawImage(canvas,0,0);layer.restore();
      stats.changedFrames++;stats.changed+=num;stats.last=num;
    }
    stats.ms.push(performance.now()-t0);if(stats.ms.length>256)stats.ms.shift();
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
