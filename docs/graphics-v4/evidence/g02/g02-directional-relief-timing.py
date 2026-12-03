from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
k='      const created=this.create(seed,chunk,lookup,elev);'
assert s.count(k)==1
s=s.replace(k,"""      const shadeProbe=(globalThis as any).__g02live;
      const started=shadeProbe?performance.now():0;
      const created=this.create(seed,chunk,lookup,elev);
      if(shadeProbe)((globalThis as any).__g02TextureTrace??=[]).push(
        {x:chunk.x,y:chunk.y,water:chunk.waterKind,ms:performance.now()-started});""")
p.write_text(s)
