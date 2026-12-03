from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
for a,b in [
 ('    for(const item of reuse.items)items.push(item);','    for(const item of reuse.items)items.push(item);\n    if((window as any).__g02MemoAccounting)(window as any).__g02MemoAccounting.hit++;'),
 ('    if(memoPainter)fieldDecorationMemo.set','    if(memoPainter&&(window as any).__g02MemoAccounting)(window as any).__g02MemoAccounting.miss++;\n    if(memoPainter)fieldDecorationMemo.set'),
]:
 assert s.count(a)==1,a
 s=s.replace(a,b,1)
p.write_text(s)

p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,"
b=a+"\n      stalledRasterRedraw:()=>{(fieldRenderer as any)?.terrainPainter.requestPreviewRefresh();drawWorld();},"
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
