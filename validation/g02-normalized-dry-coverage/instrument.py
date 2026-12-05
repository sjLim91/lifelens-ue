"""QA only: local dry exact faces add their fractional coverage on a transparent scratch."""
from pathlib import Path
f=Path('repo/web/src/render/field-g02-preview.ts')
s=f.read_text()
a=' private paintPendingFaces('
assert s.count(a)==1
s=s.replace(a,''' private qaCoverageTile?:HTMLCanvasElement;
 private readonly qaCoverageOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='1';
 private readonly qaCoverage={calls:0,tooLarge:0,wet:0,folds:0,faceCount:0,maxFootprint:0,tiles:0,split:0,repeatedFaces:0,ms:[] as number[],paintMs:[] as number[],presentMs:[] as number[]};
 private qaCoverageFilter(){
  const id='ll-g02-qa-coverage-two';
  if(!document.getElementById(id)){
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
   svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');svg.style.position='absolute';
   const f=document.createElementNS(ns,'filter');
   f.id=id;f.setAttribute('x','0%');f.setAttribute('y','0%');f.setAttribute('width','100%');f.setAttribute('height','100%');
   f.setAttribute('color-interpolation-filters','sRGB');
   const t=document.createElementNS(ns,'feComponentTransfer'),a=document.createElementNS(ns,'feFuncA');
   a.setAttribute('type','linear');a.setAttribute('slope','2');a.setAttribute('intercept','0');
   t.append(a);f.append(t);svg.append(f);document.body.append(svg);
  }
  return 'url(#'+id+')';
 }
 private qaPaintCoverage(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,chunk:TerrainChunk,
    faces:readonly PixelFace[],complete:readonly PixelFace[],expected:number,lookup:PreviewLookup):boolean{
  if(!this.qaCoverageOn)return false;
  const st=this.qaCoverage;(globalThis as any).__qaCoverageSum=st;
  // Same world dry material and geometry only. Wet strips/folds remain on stock.
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(!this.valid(lookup(chunk.x+x,chunk.y+y))){st.wet++;return false;}
  if(complete.length!==expected||complete.some(f=>f.area<=1e-5)){st.folds++;return false;}
  let l=ctx.canvas.width,t=ctx.canvas.height,r=0,b=0;
  for(const f of faces)for(const p of f.points){l=Math.min(l,p.x);t=Math.min(t,p.y);r=Math.max(r,p.x);b=Math.max(b,p.y);}
  l=Math.max(0,Math.floor(l)-1);t=Math.max(0,Math.floor(t)-1);
  r=Math.min(ctx.canvas.width,Math.ceil(r)+1);b=Math.min(ctx.canvas.height,Math.ceil(b)+1);
  const w=r-l,h=b-t;
  if(w<1||h<1||w>1024||h>1024){st.tooLarge++;return false;}
  const start=performance.now();
  if(!this.qaCoverageTile){
   this.qaCoverageTile=document.createElement('canvas');this.qaCoverageTile.width=this.qaCoverageTile.height=512;
  }
  const tile=this.qaCoverageTile,g=tile.getContext('2d');
  if(!g)return false;
  const cropFaces=faces.map(f=>({f,
    l:Math.min(f.points[0].x,f.points[1].x,f.points[2].x),r:Math.max(f.points[0].x,f.points[1].x,f.points[2].x),
    t:Math.min(f.points[0].y,f.points[1].y,f.points[2].y),b:Math.max(f.points[0].y,f.points[1].y,f.points[2].y)}));
  let paint=0,present=0,raw=0;
  if(w>512||h>512)st.split++;
  const filter=this.qaCoverageFilter();
  for(let y=t;y<b;y+=512)for(let x=l;x<r;x+=512){
   const cw=Math.min(512,r-x),ch=Math.min(512,b-y);
   const active=cropFaces.filter(f=>f.l<x+cw+1&&f.r>x-1&&f.t<y+ch+1&&f.b>y-1).map(f=>f.f);
   if(!active.length)continue;
   const t0=performance.now();
   g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cw,ch);
   g.save();g.beginPath();g.rect(0,0,cw,ch);g.clip();
   // Keep headroom for 3+ partial edge coverages.
   g.globalCompositeOperation='lighter';g.globalAlpha=.5;
   g.imageSmoothingEnabled=ctx.imageSmoothingEnabled;g.imageSmoothingQuality=ctx.imageSmoothingQuality;
   g.translate(-x,-y);
   this.paintPendingFaces(g,image,active);
   g.restore();
   const t1=performance.now();
   ctx.save();ctx.filter=filter;
   ctx.drawImage(tile,0,0,cw,ch,x,y,cw,ch);
   ctx.restore();
   const t2=performance.now();
   st.tiles++;st.maxFootprint=Math.max(st.maxFootprint,cw*ch);raw+=active.length;paint+=t1-t0;present+=t2-t1;
  }
  st.calls++;st.faceCount+=faces.length;st.repeatedFaces+=Math.max(0,raw-faces.length);
  const all=[st.ms,st.paintMs,st.presentMs],times=[performance.now()-start,paint,present];
  for(let i=0;i<all.length;i++){all[i].push(times[i]);if(all[i].length>256)all[i].shift();}
  return true;
 }
'''+a)
a='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(a)==1
s=s.replace(a,'''     if(!this.qaPaintCoverage(ctx,image,chunk,projected,complete,mesh.list.length,lookup))
       this.paintPendingFaces(ctx,image,projected);''')
a=' dispose(){this.pipe?.dispose();'
assert s.count(a)==1
s=s.replace(a,''' dispose(){if(this.qaCoverageTile){this.qaCoverageTile.width=this.qaCoverageTile.height=0;this.qaCoverageTile=undefined;}this.pipe?.dispose();''')
f.write_text(s)
