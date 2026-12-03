from pathlib import Path
p=Path('repo/web/src/render/field-projection.ts')
s=p.read_text()
k="  const depth = .77;"
assert s.count(k)==1
s=s.replace(k,"""  const oblique = new URLSearchParams(globalThis.location?.search??'').get('g02angle') === 'oblique';
  const depth = oblique ? .67 : .77;""")
s=s.replace("  const heightScale = tile * 1.30;","  const heightScale = tile * (oblique ? 1.44 : 1.30);")
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='      bankPixels:(step:number, offset:number)=>{'
assert s.count(k)==1
s=s.replace(k,"""      projectedShape:()=>{
        const cache=(fieldRenderer as any)?.terrainPainter,layer=cache?.projectedLayer?.canvas;
        if(!cache||!layer||!terrain)return null;
        let faces=0,reversed=0,degenerate=0,centersVisible=0,mismatched=0;
        const worst:Array<readonly [number,number,number,number,number,number]>=[];
        for(const f of cache.triangles){
          const [a,b,c]=f.points;
          const x=(a.screen.x+b.screen.x+c.screen.x)/3,y=(a.screen.y+b.screen.y+c.screen.y)/3;
          if(x<1||x>layer.width-1||y<1||y>layer.height-1)continue;
          faces++;
          const determinant=(b.screen.x-a.screen.x)*(c.screen.y-a.screen.y)-(b.screen.y-a.screen.y)*(c.screen.x-a.screen.x);
          const uv=(b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
          if(Math.abs(determinant)<1e-8||Math.abs(uv)<1e-9){degenerate++;continue;}
          if(determinant*uv<0)reversed++;
          const read=cache.pick(x,y),gx=f.x-.5+(a.u+b.u+c.u)/3,gy=f.y-.5+(a.v+b.v+c.v)/3;
          centersVisible++;
          const delta=read?Math.hypot(gx-read.x,gy-read.y):Infinity;
          if(delta>1e-6){mismatched++;if(worst.length<12)worst.push([x,y,gx,gy,read?.x??0,read?.y??0]);}
        }
        return {faces,reversed,degenerate,centersVisible,mismatched,worst};
      },
"""+k)
p.write_text(s)
