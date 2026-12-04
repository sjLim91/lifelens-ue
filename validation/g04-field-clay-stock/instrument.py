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
              const t=this.getTransform(), dx=args[5],dy=args[6],dw=args[7],dh=args[8];
              const point=(u:number,v:number)=>{
                const px=dx+dw*u,py=dy+dh*v;
                return [t.a*px+t.c*py+t.e,t.b*px+t.d*py+t.f];
              };
              const j=item.resident!.presentation;
              const gx=j?.targetGridX,gy=j?.targetGridY;
              const h=typeof gx==='number'&&typeof gy==='number'?sampleGrid(gx,gy):null;
              const ground=h!==null&&typeof gx==='number'&&typeof gy==='number'?projection.gridPoint(gx,gy,h):null;
              if(ground){
                const q=new DOMPoint(ground.x,ground.y).matrixTransform(t.inverse());
                const target=[(q.x-dx)*96/dw,(q.y-dy)*112/dh];
                const col=Math.floor(args[1]/96)-9;
                // Existing facing-S original art. Only sample and deform a
                // small right-forearm support, not hair, body, or garment.
                const tips=[[37,82],[40,80],[35,76],[34,68]];
                const tip=tips[col];
                if(tip){
                  const amp=qa.frame===8?.42:qa.frame===16?.37:1;
                  const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
                  const s=(n:number)=>{const b=clamp(n,0,1);return b*b*(3-2*b);};
                  const vx=clamp(target[0]-tip[0],-6,3)*amp,vy=clamp(target[1]-tip[1],0,11)*amp;
                  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=112;
                  const pen=canvas.getContext('2d')!;
                  pen.drawImage(args[0],args[1],args[2],96,112,0,0,96,112);
                  const originalCell=pen.getImageData(0,0,96,112),moved=pen.createImageData(96,112);
                  moved.data.set(originalCell.data);
                  const strength=(x:number,y:number)=>s((x-22)/8)*s((43-x)/5)*s((y-59)/17)*s((103-y)/10);
                  let altered=0,protectedAltered=0;
                  for(let y=60;y<=102;y++)for(let x=23;x<=42;x++){
                    let u=x,v=y;
                    for(let k=0;k<7;k++){const w=strength(u,v);u=x-vx*w;v=y-vy*w;}
                    const ax=Math.floor(u),ay=Math.floor(v),fx=u-ax,fy=v-ay;
                    const a=(ay*96+ax)*4,b=a+4,c=a+384,d=c+4;
                    const ws=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy],ii=[a,b,c,d];
                    let alpha=0,r=0,g=0,bv=0;
                    for(let l=0;l<4;l++){
                      const p=ii[l],m=ws[l]*originalCell.data[p+3];alpha+=m;r+=m*originalCell.data[p];g+=m*originalCell.data[p+1];bv+=m*originalCell.data[p+2];
                    }
                    const p=(y*96+x)*4;
                    const before=originalCell.data;
                    if(alpha>0){moved.data[p]=r/alpha;moved.data[p+1]=g/alpha;moved.data[p+2]=bv/alpha;moved.data[p+3]=alpha;}
                    else{moved.data[p]=0;moved.data[p+1]=0;moved.data[p+2]=0;moved.data[p+3]=0;}
                    if([0,1,2,3].some(k=>moved.data[p+k]!==before[p+k]))altered++;
                  }
                  for(let y=0;y<112;y++)for(let x=0;x<96;x++){
                    if(x>=23&&x<=42&&y>=60&&y<=102)continue;
                    const p=(y*96+x)*4;
                    if([0,1,2,3].some(k=>moved.data[p+k]!==originalCell.data[p+k]))protectedAltered++;
                  }
                  pen.putImageData(moved,0,0);
                  calls[calls.length-1].candidate={asset,frame:qa.frame,rect:args.slice(1,5),
                    pin:point(.5,95/112),bounds:[point(0,0),point(1,1)],worldTarget:ground,grid:[gx,gy],
                    sourceTip:tip,sourceTarget:target,delta:[vx,vy],altered,protectedAltered};
                  return Reflect.apply(original,this,[canvas,0,0,96,112,dx,dy,dw,dh]);
                }
              }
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
