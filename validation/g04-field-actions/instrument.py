from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='''    if(vectorResident) drawFieldResident(ctx,item.resident!,item.x,item.y,
      item.w,item.h,item.frame!,art);'''
assert s.count(a)==1
p.write_text(s.replace(a,'''    if(vectorResident){
      const override=(globalThis as any).__qaFieldActionPaint;
      const painted=override?.(ctx,item.resident,item.frame,item.x,item.y,item.h);
      if(!painted)drawFieldResident(ctx,item.resident!,item.x,item.y,item.w,item.h,item.frame!,art);
    }'''))

e=Path('repo/web/src/observer-engine.ts')
t=e.read_text()
a='qaBoundaryAdvance:(minutes:number)=>{worldSession?.runMinutes(minutes);refresh();},'
assert t.count(a)==1
e.write_text(t.replace(a,a+'\n      qaFirstDayActualStep:()=>{worldSession?.runMinutes(1);refresh(true);},'))
