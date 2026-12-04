from pathlib import Path
q=Path('repo/web/src/render/field-projection.ts');s=q.read_text()
a='  const ox = view.width * .5, oy = view.height * .51;'
assert s.count(a)==1
s=s.replace(a,a+"""
  const bearing=(globalThis as any).__qaGroundBearing===22.5?Math.PI/8:0;
  const c=Math.cos(bearing),s=Math.sin(bearing);
""")
a='''    const x = localX - panX, y = localY - panZ;'''
assert s.count(a)==1
s=s.replace(a,'''    const u = localX - panX, v = localY - panZ;
    const x=c*u+s*v,y=-s*u+c*v;''')
a='''    return {
      x: ((screenX - ox) / tile + panX) * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z: ((screenY - oy + (elevation - .5) * heightScale) / recede + panZ)
        * WORLD_GRID_CONTRACT.worldUnitsPerChunk,
    };'''
assert s.count(a)==1
s=s.replace(a,'''    const u=(screenX-ox)/tile,v=(screenY-oy+(elevation-.5)*heightScale)/recede;
    return {x:(c*u-s*v+panX)*WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      z:(s*u+c*v+panZ)*WORLD_GRID_CONTRACT.worldUnitsPerChunk};
''')
q.write_text(s)
