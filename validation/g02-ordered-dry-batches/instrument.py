"""QA only: local dry exact faces add their fractional coverage on a transparent scratch."""
from pathlib import Path
f=Path('repo/web/src/render/field-g02-preview.ts')
s=f.read_text()
a=' private paintPendingFaces('
assert s.count(a)==1
s=s.replace(a,''' private qaCoverageTile?:HTMLCanvasElement;
 private readonly qaCoverageOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='1';
 private readonly qaCoverage={calls:0,tooLarge:0,wet:0,folds:0,faceCount:0,maxFootprint:0,groups:0,maxBatch:0,ms:[] as number[],paintMs:[] as number[],presentMs:[] as number[]};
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
 private qaBatch:{layer:CanvasRenderingContext2D;l:number;t:number;r:number;b:number;
   pieces:{image:HTMLCanvasElement;faces:readonly PixelFace[]}[]}|null=null;
 qaFlushDryBatch(){
  const group=this.qaBatch;if(!group)return;
  this.qaBatch=null;
  const {layer,l,t,r,b,pieces}=group,w=r-l,h=b-t,st=this.qaCoverage;
  const start=performance.now();
  const tile=this.qaCoverageTile??=document.createElement('canvas');
  if(tile.width!==layer.canvas.width||tile.height!==layer.canvas.height){tile.width=layer.canvas.width;tile.height=layer.canvas.height;}
  const g=tile.getContext('2d');if(!g)throw Error('QA dry group scratch');
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();g.translate(-l,-t);
  g.globalCompositeOperation='lighter';g.globalAlpha=.5;
  g.imageSmoothingEnabled=layer.imageSmoothingEnabled;g.imageSmoothingQuality=layer.imageSmoothingQuality;
  for(const {image,faces} of pieces)this.paintPendingFaces(g,image,faces);
  g.restore();
  const staged=performance.now();
  layer.save();layer.filter=this.qaCoverageFilter();layer.drawImage(tile,0,0,w,h,l,t,w,h);layer.restore();
  const end=performance.now();
  st.groups++;st.maxBatch=Math.max(st.maxBatch,pieces.length);st.maxFootprint=Math.max(st.maxFootprint,w*h);
  const all=[st.ms,st.paintMs,st.presentMs],times=[end-start,staged-start,end-staged];
  for(let i=0;i<all.length;i++){all[i].push(times[i]);if(all[i].length>256)all[i].shift();}
 }
 private qaPaintCoverage(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,chunk:TerrainChunk,
    faces:readonly PixelFace[],complete:readonly PixelFace[],expected:number,lookup:PreviewLookup):boolean{
  if(!this.qaCoverageOn)return false;
  const st=this.qaCoverage;(globalThis as any).__qaCoverageSum=st;
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(!this.valid(lookup(chunk.x+x,chunk.y+y))){st.wet++;return false;}
  if(complete.length!==expected||complete.some(f=>f.area<=1e-5)){st.folds++;return false;}
  let l=ctx.canvas.width,t=ctx.canvas.height,r=0,b=0;
  for(const f of faces)for(const p of f.points){l=Math.min(l,p.x);t=Math.min(t,p.y);r=Math.max(r,p.x);b=Math.max(b,p.y);}
  l=Math.max(0,Math.floor(l)-1);t=Math.max(0,Math.floor(t)-1);
  r=Math.min(ctx.canvas.width,Math.ceil(r)+1);b=Math.min(ctx.canvas.height,Math.ceil(b)+1);
  if(r<=l||b<=t||ctx.canvas.width*ctx.canvas.height>1650000){st.tooLarge++;return false;}
  const old=this.qaBatch;
  if(old&&(old.layer!==ctx||old.pieces.length>=12||
       (Math.max(old.r,r)-Math.min(old.l,l))*(Math.max(old.b,b)-Math.min(old.t,t))>1150000))this.qaFlushDryBatch();
  const q=this.qaBatch??={layer:ctx,l,t,r,b,pieces:[]};
  q.l=Math.min(q.l,l);q.t=Math.min(q.t,t);q.r=Math.max(q.r,r);q.b=Math.max(q.b,b);
  q.pieces.push({image,faces});st.calls++;st.faceCount+=faces.length;
  return true;
 }
'''+a)
a='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(a)==1
s=s.replace(a,'''     if(!this.qaPaintCoverage(ctx,image,chunk,projected,complete,mesh.list.length,lookup)){
       this.qaFlushDryBatch();this.paintPendingFaces(ctx,image,projected);
     }''')
a=' dispose(){this.pipe?.dispose();'
assert s.count(a)==1
s=s.replace(a,''' dispose(){if(this.qaCoverageTile){this.qaCoverageTile.width=this.qaCoverageTile.height=0;this.qaCoverageTile=undefined;}this.pipe?.dispose();''')
f.write_text(s)

for a in ['    ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));',
          '       ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);',
          '   ctx.drawImage(scratch,x0,y0);',
          '  layer.putImageData(out,0,0);ctx.drawImage(scratch,x0,y0);']:
 assert s.count(a)==1,a
 s=s.replace(a,'    this.qaFlushDryBatch();\n'+a)
f.write_text(s)
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
for a,b in [('    const count=draw(layer);','    const count=draw(layer);\n    this.adaptive?.qaFlushDryBatch();'),
 ('      this.paintMesh(ctx,image,chunk,project,elev);','      this.adaptive?.qaFlushDryBatch();\n      this.paintMesh(ctx,image,chunk,project,elev);')]:
 assert s.count(a)==1,a
 s=s.replace(a,b)
p.write_text(s)
