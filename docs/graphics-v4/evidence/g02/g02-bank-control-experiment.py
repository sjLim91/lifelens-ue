from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='function fieldMixedBankPigment(chunk:TerrainChunk,lookup:FieldTerrainLookup){'
assert s.count(k)==1
s=s.replace(k,k.replace('lookup:FieldTerrainLookup','lookup:FieldTerrainLookup,trial:string|null'))
k='    const c=lookup(chunk.x+x,chunk.y+y);\n    if(!c)return null;'
assert s.count(k)==1
s=s.replace(k,"""    const c=trial==='missing-ring'&&x===1&&y===1?undefined:lookup(chunk.x+x,chunk.y+y);
    if(!c)return null;""")
k='    const line=Boolean(c.waterFootprintLinear&&c.hasDownstream);'
assert s.count(k)==1
s=s.replace(k,"    if(trial==='own-only'&&(x!==0||y!==0))continue;\n"+k)
k="    const bankPigment=this.useV4Terrain&&detailMode==='4'?fieldMixedBankPigment(chunk,lookup):null;"
assert s.count(k)==1
s=s.replace(k,"""    const bankControl=new URLSearchParams(globalThis.location?.search??'').get('g02bankControl');
    const bankPigment=this.useV4Terrain&&detailMode==='4'?fieldMixedBankPigment(chunk,lookup,bankControl):null;""")
p.write_text(s)
