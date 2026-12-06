from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a="    if(stoneTexels){const q=globalThis as any;q.__qaDryStoneTexels=(q.__qaDryStoneTexels??0)+stoneTexels;}"
assert s.count(a)==1
s=s.replace(a,a+"""
    const target=globalThis as any;
    if( new URLSearchParams(location.search).get('qaSeamSource')==='1'&&chunk.x>=-37&&chunk.x<=-32&&chunk.y>=28&&chunk.y<=34){
      const list=target.__qaSeamSourceTextures??(target.__qaSeamSourceTextures=[]);
      if(!list.some((x:any)=>x.cx===chunk.x&&x.cy===chunk.y))list.push({cx:chunk.x,cy:chunk.y,dryStone,stone:stoneTexels,tex});
    }""")
p.write_text(s)
