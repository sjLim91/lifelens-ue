from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='  const t0=performance.now();\n  for(const f of projected){'
assert s.count(a)==1
s=s.replace(a,'''  const t0=performance.now();
  const fillMask=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qapendingmask')==='1';
  if(fillMask){
   const g=globalThis as typeof globalThis & {__qaPendingMaskRuns?:number};
   g.__qaPendingMaskRuns=(g.__qaPendingMaskRuns??0)+1;
   // One clip against the true union. Interior faces may overlap by less
   // than a buffer pixel without painting outside the original mesh.
   ctx.save();
   const mask=new Path2D();
   for(const f of projected){
    const [a,b,c]=f.points;const [j,k]=f.area>0?[b,c]:[c,b];
    mask.moveTo(a.x,a.y);mask.lineTo(j.x,j.y);mask.lineTo(k.x,k.y);mask.closePath();
   }
   ctx.clip(mask);
  }
  for(const f of projected){''')
a='   ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.clip();'
assert s.count(a)==1
s=s.replace(a,'''   ctx.save();ctx.beginPath();
   if(fillMask){
    // Orient toward the outside, then bevel the joins to avoid spikes on
    // skinny triangles. The texture and sample coordinates stay original.
    const orient=f.area>0?1:-1;
    for(let i=0;i<3;i++){
     const p=f.points[i],q=f.points[(i+1)%3];
     const ux=q.x-p.x,uy=q.y-p.y,len=Math.hypot(ux,uy)||1;
     const ox=.85*orient*uy/len,oy=-.85*orient*ux/len;
     if(i===0)ctx.moveTo(p.x+ox,p.y+oy);else ctx.lineTo(p.x+ox,p.y+oy);
     ctx.lineTo(q.x+ox,q.y+oy);
    }
   }else{ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);}
   ctx.closePath();ctx.clip();''')
a='  this.stats.pendingCalls++;this.stats.pendingFaces+=projected.length;this.stats.pendingMs+=performance.now()-t0;'
assert s.count(a)==1
s=s.replace(a,'  if(fillMask)ctx.restore();\n'+a)
p.write_text(s)
