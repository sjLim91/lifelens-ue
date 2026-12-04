from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='''    if(vectorResident) drawFieldResident(ctx,item.resident!,item.x,item.y,
      item.w,item.h,item.frame!,art);'''
assert s.count(a)==1
p.write_text(s.replace(a,'''    if(vectorResident){
      const override=(globalThis as any).__qaFieldActionPaint;
      const painted=override?.(ctx,item.resident,item.frame,item.x,item.y,item.h);
      const native=(globalThis as any).__qaFieldNativePhase;
      if(!painted&&native?.actor===item.resident!.id&&native.action===item.frame!.pose&&!item.frame!.tool){
        const original=ctx.drawImage,calls:any[]=[];
        (ctx as any).drawImage=function(this:CanvasRenderingContext2D,...args:any[]){
          const src=args[0]?.currentSrc||args[0]?.src||'';
          if(src&&args.length===9)calls.push({asset:new URL(src,location.href).pathname,rect:args.slice(1,5)});
          return Reflect.apply(original,this,args);
        };
        try{
          drawFieldResident(ctx,item.resident!,item.x,item.y,item.w,item.h,{...item.frame!,step:native.phase},art);
        }finally{ctx.drawImage=original;}
        (globalThis as any).__qaFieldNativePaint={phase:native.phase,action:item.frame!.pose,x:item.x,y:item.y,calls};
      }else if(!painted)drawFieldResident(ctx,item.resident!,item.x,item.y,item.w,item.h,item.frame!,art);
    }'''))

e=Path('repo/web/src/observer-engine.ts')
t=e.read_text()
a='qaBoundaryAdvance:(minutes:number)=>{worldSession?.runMinutes(minutes);refresh();},'
assert t.count(a)==1
e.write_text(t.replace(a,a+'\n      qaFirstDayActualStep:()=>{worldSession?.runMinutes(1);refresh(true);},'))
