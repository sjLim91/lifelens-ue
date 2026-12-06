from pathlib import Path
p=Path('web/src/observer-engine.ts')
s=p.read_text()
anchor='      previewTiming:()=>'
assert s.count(anchor)==1
src=Path('/tmp/ll-new/baseline/docs/graphics-v4/evidence/g02/g02-bank-proof-instrument.py').read_text()
start=src.index('      bankPixels:')
end=src.index('"""+key)',start)
bank=src[start:end]
s=s.replace(anchor,bank+'''      rockAtlasTime:()=> (globalThis as any).__g02RockCreation??[],
'''+anchor)
p.write_text(s)
p=Path('web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='      const created=this.create(seed,chunk,lookup,elev);'
assert s.count(k)==1
s=s.replace(k,'''      const started=performance.now();
'''+k+'''
      const t=(globalThis as any).__g02RockCreation??=[];
      t.push([chunk.x,chunk.y,performance.now()-started,chunk.waterKind,chunk.rockCoverage01]);''')
p.write_text(s)
