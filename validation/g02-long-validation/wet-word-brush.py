"""검증 전용. 지형 픽셀의 공개 코어·보간·순서는 그대로, RGBA 메모리 접근만 줄인다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('stone-brush.py')))
p=Path('repo/web/src/render/field-g02-raster.worker.ts')
s=p.read_text()
start=s.index('export function qaRasterScalar')
end=s.index('const qaRenderScalar=',start)
src=s[start:end]
src=src.replace('qaRasterScalar(job:Job,target?:Uint8ClampedArray<ArrayBuffer>)',
'qaRasterWords(job:Job,target?:Uint8ClampedArray<ArrayBuffer>,packed=false)')
a=' const out=target??new Uint8ClampedArray(w*h*4),stride=n*4;'
assert src.count(a)==1
src=src.replace(a,''' if(!littleEndian||texture.byteOffset%4||(target?.byteOffset??0)%4
    ||!Number.isSafeInteger(originX)||!Number.isSafeInteger(originY))return qaRasterScalar(job,target);
 const out=target??new Uint8ClampedArray(w*h*4);
 const s=new Uint32Array(texture.buffer,texture.byteOffset,n*k);
 const dest=packed?new Uint32Array(out.buffer,out.byteOffset,w*h):undefined;''')
a='''    const input=(ty*n+tx)*4,output=((y-originY)*w+x-originX)*4;
    const down=input+stride;
    out[output]=mix(mix(texture[input],texture[input+4],fx),mix(texture[down],texture[down+4],fx),fy);
    out[output+1]=mix(mix(texture[input+1],texture[input+5],fx),mix(texture[down+1],texture[down+5],fx),fy);
    out[output+2]=mix(mix(texture[input+2],texture[input+6],fx),mix(texture[down+2],texture[down+6],fx),fy);
    out[output+3]=255;'''
b='''    const i=ty*n+tx,o=(y-originY)*w+x-originX;
    const a=s[i],b=s[i+1],c=s[i+n],d=s[i+n+1];
    const red=mix(mix(a&255,b&255,fx),mix(c&255,d&255,fx),fy);
    const green=mix(mix(a>>>8&255,b>>>8&255,fx),mix(c>>>8&255,d>>>8&255,fx),fy);
    const blue=mix(mix(a>>>16&255,b>>>16&255,fx),mix(c>>>16&255,d>>>16&255,fx),fy);
    if(dest)dest[o]=0xff000000|(tieEven(blue)<<16)|(tieEven(green)<<8)|tieEven(red);
    else {const j=o*4;out[j]=red;out[j+1]=green;out[j+2]=blue;out[j+3]=255;}'''
assert src.count(a)==1
src=src.replace(a,b)
s=s[:end]+'''const littleEndian=new Uint8Array(new Uint32Array([0x00000001]).buffer)[0]===1;
// Clamping ties to even matches Uint8ClampedArray for byte-range samples.
const tieEven=(v:number)=>{
 const i=v|0,f=v-i;
 return i+Number(f>.5||(f===.5&&(i&1)===1));
};
'''+src+s[end:]
a=' const rgba=qaRenderScalar||target?qaRasterScalar(job,target):qaRasterReference(job);'
assert s.count(a)==1
s=s.replace(a,''' const words=target?qaWordsMode:null;
 const witness=(globalThis as any).__qaWetWordCalls;
 if(witness&&words==='texel')witness.calls++;

 const rgba=words==='rgba'||words==='texel'
  ?qaRasterWords(job,target,words==='rgba')
  :qaRenderScalar||target?qaRasterScalar(job,target):qaRasterReference(job);''')
a="const qaRenderScalar=typeof document!=='undefined'"
assert s.count(a)==1
s=s.replace(a,"const qaWordsMode=typeof document!=='undefined'?new URLSearchParams(location.search).get('qaWetWords'):null;\n"+a)
p.write_text(s)
