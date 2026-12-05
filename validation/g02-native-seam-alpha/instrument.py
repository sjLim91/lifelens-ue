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
  private readonly qaDryAlpha={frames:0,changedFrames:0,changed:0,emptyAlphaKept:0,skipped:0,ms:[] as number[],last:0,audit:[] as {fromZero:number;rgbSourceDiff:number;alphaRaised:number;alphaLowered:number;opaqueDiff:number}[]};
  private qaInstallDryTransfer(){
    const id='ll-g02-qa-alpha-transfer';
    if(!document.getElementById(id)){
      const ns='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(ns,'svg');
      svg.setAttribute('aria-hidden','true');svg.setAttribute('width','0');svg.setAttribute('height','0');
      svg.style.position='absolute';svg.style.pointerEvents='none';
      const defs=document.createElementNS(ns,'defs');
      const filter=document.createElementNS(ns,'filter');filter.id=id;
      filter.setAttribute('x','0%');filter.setAttribute('y','0%');filter.setAttribute('width','100%');filter.setAttribute('height','100%');
      filter.setAttribute('color-interpolation-filters','sRGB');
      const map=document.createElementNS(ns,'feComponentTransfer');
      const a=document.createElementNS(ns,'feFuncA');
      a.setAttribute('type','linear');a.setAttribute('slope','255');a.setAttribute('intercept','0');
      map.append(a);filter.append(map);defs.append(filter);svg.append(defs);document.body.append(svg);
    }
    return 'url(#'+id+')';
  }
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
    const t0=performance.now(),transfer=this.qaInstallDryTransfer();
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

    mk.filter=transfer;
    mk.drawImage(layer.canvas,0,0);
    mk.filter='none';
    mk.globalCompositeOperation='destination-in';
    mk.fillStyle='#fff';mk.fill(fill);
    mk.globalCompositeOperation='destination-out';
    mk.fill(protect);mk.lineWidth=4;mk.lineJoin='round';mk.stroke(protect);
    mk.globalCompositeOperation='source-over';
    layer.save();layer.setTransform(1,0,0,1,0,0);
    layer.globalAlpha=1;layer.globalCompositeOperation='source-over';
    layer.drawImage(canvas,0,0);layer.restore();
    stats.changedFrames++;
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
