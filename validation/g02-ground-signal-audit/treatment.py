"""Readability isolation, no new colors. Only redirect existing noise on slopes in fully dry 3x3 neighborhoods."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='    let artR=0,artG=0,artB=0;'
assert s.count(a)==1
s=s.replace(a,'''      if(qaSignalDry){
        // Don't increase the actual slope signal. Compare the same 
        // existing surface after reducing unrelated coarse noise only.
        const strength=smooth((Math.abs(light)-.55)/2.25);
        if(strength>0){
          const fine=8*terrainPigment(gx*41,gy*41,salt^901);
          pigment+=(fine-pigment)*strength*.72;
          const q=globalThis as any;q.__qaGroundSignalTexels=(q.__qaGroundSignalTexels??0)+1;
        }
      }
'''+a)
a='    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){'
assert s.count(a)==1
s=s.replace(a,'''    const qaSignalDry=revised&&typeof location!=='undefined'&&
      new URLSearchParams(location.search).get('qaGroundSignal')==='1'&&
      [[0,0],...offsets].every(([dx,dy])=>{
        const t=lookup(chunk.x+dx,chunk.y+dy);
        return !!t&&t.waterKind==='None'&&!t.waterFootprintLinear&&!(Number(t.waterFootprintRadiusCells)>0);
      });
'''+a)
p.write_text(s)
