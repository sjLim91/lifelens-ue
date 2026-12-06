"""검증 전용. 원래 수치 연산은 그대로 유지하면서 삼각형 밖 행 끝만 생략한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-g02-raster.worker.ts')
s=p.read_text()
a='export function qaRasterScalar(job:Job,target?:Uint8ClampedArray<ArrayBuffer>){'
assert s.count(a)==1
s=s.replace(a,a.replace('>){','>,clipSpan=false){'))
i=s.index('export function qaRasterScalar')
j=s.index('const qaRenderScalar=',i)
t=s[i:j]
a='  for(let y=top;y<=bot;y++){'
b="""  const span=r-l,dw=-du-dv;
  // Short/ill-conditioned spans use the original path; bounded recurrence error
  // below is much smaller than the conservative 1e-7 weight cushion.
  const bounded=clipSpan&&span>=16&&span<=4096&&
    Math.abs(du*span)<=4&&Math.abs(dv*span)<=4&&Math.abs(dw*span)<=8;
  const iu=bounded&&du< -1e-10?-1/du:Infinity,iv=bounded&&dv< -1e-10?-1/dv:Infinity,iw=bounded&&dw< -1e-10?-1/dw:Infinity;
  for(let y=top;y<=bot;y++){"""
assert t.count(a)==1
t=t.replace(a,b)
a='   for(let x=l;x<=r;x++,u+=du,v+=dv){'
b="""   let end=r;
   if(bounded&&Math.abs(u)<=4&&Math.abs(v)<=4){
    const w0=1-u-v,padding=1e-7;
    if(iu!==Infinity)end=Math.min(end,l+Math.max(0,Math.ceil((u+padding)*iu)));
    if(iv!==Infinity)end=Math.min(end,l+Math.max(0,Math.ceil((v+padding)*iv)));
    if(iw!==Infinity)end=Math.min(end,l+Math.max(0,Math.ceil((w0+padding)*iw)));
   }
   for(let x=l;x<=end;x++,u+=du,v+=dv){"""
assert t.count(a)==1
t=t.replace(a,b)
s=s[:i]+t+s[j:]
a='export function rasterizeGround(job:Job,target?:Uint8ClampedArray<ArrayBuffer>){'
assert s.count(a)==1
s=s.replace(a,"const clipWetRaster=typeof document!=='undefined'&&new URLSearchParams(location.search).get('qaWetSpanClip')==='1';\n"+a)
a=' const rgba=qaRenderScalar||target?qaRasterScalar(job,target):qaRasterReference(job);'
assert s.count(a)==1
s=s.replace(a,' const proof=(globalThis as any).__qaWetSpanCalls;if(proof&&clipWetRaster&&target)proof.calls++;\n const rgba=qaRenderScalar||target?qaRasterScalar(job,target,clipWetRaster&&!!target):qaRasterReference(job);')
p.write_text(s)
