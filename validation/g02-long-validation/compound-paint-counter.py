
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
for mode in ['현장 관찰 화면을 안전한 2D 화면으로 전환합니다.','2.5D 화면을 복구 가능한 2D 화면으로 전환합니다.']:
 a="      } catch (error) {\n        enterCanvasFailover('"+mode+"', error);"
 assert s.count(a)==1,(mode,s.count(a))
 s=s.replace(a,"""        const q=(window as any).__qaModeDraws;
        if(q)q.draw.push(performance.now());
"""+a)
p.write_text(s)
