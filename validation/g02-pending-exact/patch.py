from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
priv=' private scratch?:HTMLCanvasElement;'
assert s.count(priv)==1
s=s.replace(priv,priv+'''
 private pendingExactCanvas?:HTMLCanvasElement;
 private pendingExactPixels=0;
''')
a=' beginFrame(){this.rendered.clear();'
assert s.count(a)==1
s=s.replace(a,' beginFrame(){this.pendingExactPixels=0;this.rendered.clear();')
# Use the same point/texture calculation as the exact existing synchronous
# fallback below, but cap work and use only the visible pixels.
start=s.index('  const out=layer.createImageData(w,h),pixels=out.data')
end=s.index('  this.stats.rasterMs+=performance.now()-mark;mark=performance.now();',start)
body=s[start:end].replace('for(const f of prepareFull?complete:projected){','for(const f of projected){')
a=' private paintPendingFaces('
assert s.count(a)==1
s=s.replace(a,''' private paintPendingExact(ctx:CanvasRenderingContext2D,texture:ImageData,projected:readonly PixelFace[],
  x0:number,y0:number,x1:number,y1:number):boolean{
  const w=x1-x0,h=y1-y0,area=w*h;
  if(!Number.isFinite(area)||!area||area>245760||this.pendingExactPixels+area>557056)return false;
  const scratch=this.pendingExactCanvas??=document.createElement('canvas');
  if(scratch.width!==w)scratch.width=w;
  if(scratch.height!==h)scratch.height=h;
  const layer=scratch.getContext('2d');if(!layer)return false;
'''+body+'''
  layer.putImageData(out,0,0);
  ctx.drawImage(scratch,x0,y0);
  this.pendingExactPixels+=area;
  const proof=globalThis as typeof globalThis&{__qaPendingMaskRuns?:number};
  proof.__qaPendingMaskRuns=(proof.__qaPendingMaskRuns??0)+1;
  return true;
 }
'''+a)
a='  let x0=ctx.canvas.width,y0=ctx.canvas.height,x1=0,y1=0;'
assert s.count(a)==1
a='  const margin=96;'
assert s.count(a)==1
s=s.replace(a,'''  const visibleRect=[x0,y0,x1,y1] as const;
'''+a)
a='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(a)==1
s=s.replace(a,'''     const t=performance.now();
     // Test only on a confirmed dry 3x3 island, keeping banks and the
     // mixed renderer untouched. Samples and picking still use this mesh.
     const exact=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qapendingexact')==='1'
       &&this.eligibles.get(chunk)?.mask===0&&this.paintPendingExact(ctx,texture,projected,...visibleRect);
     if(exact){
      const tr=(globalThis as any).__qaStableFaceFallback;
      if(tr){tr.calls++;tr.faces+=projected.length;tr.ms+=performance.now()-t;}
     }else this.paintPendingFaces(ctx,image,projected);''')
p.write_text(s)
