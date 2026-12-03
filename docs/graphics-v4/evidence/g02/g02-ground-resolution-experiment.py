from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a=s.index("    const tex=document.createElement('canvas');",s.index("  private create(seed:string"))
b=s.index("  paint(",a)
part=s[a:b]
k="""    const detailMode=new URLSearchParams(globalThis.location?.search??'').get('g02substrate');
    const drySubstrate=revised&&(detailMode==='1'||detailMode==='2')?fieldDrySubstrate(chunk,lookup,detailMode==='2'):null;"""
assert part.count(k)==1
part=part.replace(k,"""    const drySubstrate=revised&&(detailMode==='1'||detailMode==='2'||detailMode==='3')
      ?fieldDrySubstrate(chunk,lookup,detailMode!=='1'):null;""")
part=part.replace('this.size','size')
part="""    const detailMode=new URLSearchParams(globalThis.location?.search??'').get('g02substrate');
    const size=this.useV4Terrain&&detailMode==='3'&&dryFieldChunk(chunk)?160:this.size;
"""+part
# With a denser atlas, bring out actual soil and grass fibers rather than
# altering the world height or building a higher-valued gameplay resource.
s=s[:a]+part+s[b:]
p.write_text(s)
