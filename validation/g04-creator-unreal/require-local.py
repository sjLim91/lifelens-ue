from pathlib import Path
p=Path('repo/web/src/render/resident-world-layer.ts')
s=p.read_text();a="      return this.loader.loadAsync(fallback);"
assert s.count(a)==1
p.write_text(s.replace(a,"      if(file==='ual1.glb'||file==='ual2.glb')throw Error('Pinned creator animation failed: '+file);\n"+a))
