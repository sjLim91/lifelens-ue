from pathlib import Path
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
assert s.count(a)==1
s=s.replace(a,a+"""
      groundDetailProof:()=> (fieldRenderer as any)?.terrainPainter?.groundDetail?.metrics?.()??null,
      groundDetailDispose:()=> (fieldRenderer as any)?.terrainPainter?.groundDetail?.dispose?.(),
""");p.write_text(s)
p=Path('repo/web/src/render/field-ground-detail-queue.ts');s=p.read_text()
a='   if(!this.worker){'
assert s.count(a)==1
s=s.replace(a,a+"""
     if(new URLSearchParams(location.search).get('qafaildetail')==='1')throw new Error('QA WebGL worker unavailable');
""");p.write_text(s)
