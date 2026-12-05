from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='''            calls.push({asset,rect:args.slice(1,5),target:args.slice(5,9)});'''
assert s.count(a)==1
s=s.replace(a,a+'''
            if(asset.endsWith('/walk-rig-adult-female.png')&&item.resident!.sex==='Female'){
              const j=item.resident!.presentation,gx=j?.targetGridX,gy=j?.targetGridY;
              if(typeof gx==='number'&&typeof gy==='number'&&j?.civilizationMaterial==='Clay'&&j.active){
                const h=sampleGrid(gx,gy);
                if(h!==null){
                  const p=projection.gridPoint(gx,gy,h);
                  const transform=this.getTransform();
                  const q=new DOMPoint(p.x,p.y).matrixTransform(transform.inverse());
                  const [dx,dy,dw,dh]=args.slice(5,9);
                  calls[calls.length-1].contact={world:[gx,gy,h],projected:[p.x,p.y],
                    source:[(q.x-dx)*96/dw,(q.y-dy)*112/dh],
                    transform:[transform.a,transform.b,transform.c,transform.d,transform.e,transform.f],
                    facing:item.frame!.facing};
                  const f=(globalThis as any).__qaFemaleReach;
                  const frame=item.frame!.step;
                  if(f&&typeof gx==='number'&&typeof gy==='number'&&gx===590&&gy===1132&&item.resident!.gridX===590&&item.resident!.gridY===1133&&item.frame!.facing==='S'&&args[2]===0&&(args[1]===864||args[1]===960)){
                    const sway=(frame<.29?(frame-.16)/.13:(.47-frame)/.18);
                    const step=Math.round(6*Math.max(0,Math.min(1,sway)));
                    const k=f.rows.find((row:any)=>row.rect[0]===args[1]&&row.step===step);
                    if(k&&Math.abs(k.sourceTarget[0]-(q.x-dx)*96/dw)<.1&&Math.abs(k.sourceTarget[1]-(q.y-dy)*112/dh)<.1){
                      const pos=new DOMPoint(dx+k.hand[0]*dw/96,dy+k.hand[1]*dh/112).matrixTransform(transform);
                      calls[calls.length-1].candidate={step,frame,tip:[pos.x,pos.y],pxError:Math.hypot(pos.x-p.x,pos.y-p.y)};
                      return Reflect.apply(original,this,[f.image,(step-1)*96,args[1]===864?0:112,96,112,dx,dy,dw,dh]);
                    }
                  }
                }
              }
            }''')
p.write_text(s)