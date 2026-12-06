"""검증 전용. 정확한 같은 픽셀 순서를 유지하며 물가 삼각형 안의 연속 행을 분리한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-g02-raster.worker.ts')
s=p.read_text()
a='export function qaRasterScalar(job:Job,target?:Uint8ClampedArray<ArrayBuffer>){'
assert s.count(a)==1
s=s.replace(a,a.replace('>){','>,interior=false){'))
i=s.index('export function qaRasterScalar');j=s.index('const qaRenderScalar=',i)
t=s[i:j]
needle='  const du=(by-cy)/area,dv=(cy-ay)/area;\n  for(let y=top;y<=bot;y++){'
alter="""  const du=(by-cy)/area,dv=(cy-ay)/area,dw=-du-dv;
  const span=r-l;
  const bounded=interior&&span>=28&&span<=4096&&Math.abs(du*span)<=4&&Math.abs(dv*span)<=4&&Math.abs(dw*span)<=8;
  const a=du<-1e-10||du>1e-10?1/du:0,b=dv<-1e-10||dv>1e-10?1/dv:0,c=dw<-1e-10||dw>1e-10?1/dw:0;
  for(let y=top;y<=bot;y++){"""
assert t.count(needle)==1
t=t.replace(needle,alter)
a0=t.index('   for(let x=l;x<=r;x++,u+=du,v+=dv){')
a1=t.index('\n  }\n }\n return out;',a0)
original=t[a0:a1]
inner=original.split('\n',1)[1].removesuffix('\n   }')
assert 'if(u< -1e-8' in inner
# The helper is deliberately inlined by repeating the unchanged color expressions.
line='    const ww=1-u-v;if(u< -1e-8||v< -1e-8||ww< -1e-8)continue;'
assert line in inner
fast=inner.replace(line,'    const ww=1-u-v;')
# Establish a wider possible interval and an inner definitely-covered interval.
replacement="""   if(!bounded||Math.abs(u)>4||Math.abs(v)>4){
"""+original+"""
     continue;
   }
   const padding=1e-7,W=1-u-v;
   let from=0,to=span,inside0=0,inside1=span;
   if(a>0){from=Math.max(from,Math.floor((-padding-u)*a));inside0=Math.max(inside0,Math.ceil((padding-u)*a));}
   else if(a<0){to=Math.min(to,Math.ceil((-padding-u)*a));inside1=Math.min(inside1,Math.floor((padding-u)*a));}
   else if(Math.abs(u)<padding)inside1=-1;
   if(b>0){from=Math.max(from,Math.floor((-padding-v)*b));inside0=Math.max(inside0,Math.ceil((padding-v)*b));}
   else if(b<0){to=Math.min(to,Math.ceil((-padding-v)*b));inside1=Math.min(inside1,Math.floor((padding-v)*b));}
   else if(Math.abs(v)<padding)inside1=-1;
   if(c>0){from=Math.max(from,Math.floor((-padding-W)*c));inside0=Math.max(inside0,Math.ceil((padding-W)*c));}
   else if(c<0){to=Math.min(to,Math.ceil((-padding-W)*c));inside1=Math.min(inside1,Math.floor((padding-W)*c));}
   else if(Math.abs(W)<padding)inside1=-1;
   if(from>to)continue;
   // Do not replace the prefix's additions by multiplication: the original
   // floating-point recurrence controls the exact color at half-byte edges.
   for(let k0=0;k0<from;k0++,u+=du,v+=dv){}
   let x=l+from;
   const hotFrom=l+Math.max(from,inside0),hotTo=l+Math.min(to,inside1);
   for(;x<=l+to&&x<hotFrom;x++,u+=du,v+=dv){
"""+inner+"""
   }
   for(;x<=hotTo;x++,u+=du,v+=dv){
"""+fast+"""
   }
   for(;x<=l+to;x++,u+=du,v+=dv){
"""+inner+"""
   }"""
# Near-flat derivative was not solved analytically. The fast interval
# may only be used if all near-flat weights remain on the positive side.
replacement=replacement.replace('else if(Math.abs(u)<padding)inside1=-1;','else if(u<2*padding)inside1=-1;').replace('else if(Math.abs(v)<padding)inside1=-1;','else if(v<2*padding)inside1=-1;').replace('else if(Math.abs(W)<padding)inside1=-1;','else if(W<2*padding)inside1=-1;')
# Near-zero slope can drift by 4096*1e-10, so reserve a wider safety band.
replacement=replacement.replace('2*padding','6*padding')
t=t[:a0]+replacement+t[a1:]
s=s[:i]+t+s[j:]
a='export function rasterizeGround(job:Job,target?:Uint8ClampedArray<ArrayBuffer>){'
assert s.count(a)==1
s=s.replace(a,"const qaWetInterior=typeof document!=='undefined'&&new URLSearchParams(location.search).get('qaWetInterior')==='1';\n"+a)
a=' const rgba=qaRenderScalar||target?qaRasterScalar(job,target):qaRasterReference(job);'
assert s.count(a)==1
s=s.replace(a,' const proof=(globalThis as any).__qaWetInteriorCalls;if(proof&&qaWetInterior&&target)proof.calls++;\n const rgba=qaRenderScalar||target?qaRasterScalar(job,target,qaWetInterior&&!!target):qaRasterReference(job);')
p.write_text(s)
