from pathlib import Path
import os
v=os.environ['QA_STRIPE']
assert v in ('stock','palette','shade','geometry')
if v=='stock':
    raise SystemExit(0)
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='    const relief=new Float32Array(81);'
assert s.count(a)==1
# Uniform or decomposed appearance in QA dry interior only. No projection, Core, water, or wet-edge change.
s=s.replace(a,'''    const testVariant='''+repr(v)+''';
    const dry=(c:TerrainChunk|undefined)=>Boolean(c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0));
    const diagnostic=revised&&dry(chunk)&&offsets.every(([x,y])=>dry(lookup(chunk.x+x,chunk.y+y)));
    const relief=new Float32Array(81);''')
a='      d[k]=(r+light+pigment)*waterWeight+bankR*silt;'
assert s.count(a)==1
s=s.replace(a,'''      if(diagnostic){
        const coefficients={palette:[1,0],shade:[0,1],geometry:[0,0]} as const;
        const [p,l]=coefficients[testVariant];
        const colored=[r,g,b],neutral=[138,153,111];
        // Feather only the last texels before a conserved wet/missing neighborhood.
        // At dry-dry shared boundaries all owners use the exact same rule.
        for(let c=0;c<3;c++)d[k+c]=neutral[c]+(colored[c]-neutral[c])*p+light*(c===2?.8:1)*l;
        d[k+3]=255;continue;
      }
'''+a)
s=s.replace('        // Feather only the last texels before a conserved wet/missing neighborhood.\n        // At dry-dry shared boundaries all owners use the exact same rule.\n','')
p.write_text(s)
