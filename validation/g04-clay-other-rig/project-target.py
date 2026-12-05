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
                }
              }
            }''')
p.write_text(s)
