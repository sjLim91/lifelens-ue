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
          if(src&&args.length===9){
            const asset=new URL(src,location.href).pathname;
            calls.push({asset,rect:args.slice(1,5),target:args.slice(5,9)});
            const qa=native.clay;
            if(qa&&/walk-rig-adult-male(?:-wrap)?\.png$/.test(asset)&&item.frame!.facing==='S'&&args[2]===0){
              const wrapped=asset.endsWith('-wrap.png');
              const chosen=wrapped?qa.woven:qa.basic;
              const t=this.getTransform(), dx=args[5],dy=args[6],dw=args[7],dh=args[8];
              const point=(u:number,v:number)=>{
                const px=dx+dw*u,py=dy+dh*v;
                return [t.a*px+t.c*py+t.e,t.b*px+t.d*py+t.f];
              };
              const j=item.resident!.presentation;
              const gx=j?.targetGridX,gy=j?.targetGridY;
              const h=typeof gx==='number'&&typeof gy==='number'?sampleGrid(gx,gy):null;
              const ground=h!==null&&typeof gx==='number'&&typeof gy==='number'?projection.gridPoint(gx,gy,h):null;
              calls[calls.length-1].candidate={asset:chosen.src,frame:qa.frame,rect:[qa.frame*96,0,96,112],
                pin:point(.5,95/112),bounds:[point(0,0),point(1,1)],worldTarget:ground,grid:[gx,gy]};
              return Reflect.apply(original,this,[chosen,qa.frame*96,0,96,112,dx,dy,dw,dh]);
            }
          }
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
