from pathlib import Path
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
k='      mappedGround:()=>'
assert s.count(k)==1
s=s.replace(k,"""      crossSection:(cx:number,cy:number,u:number,v:number)=>{
        const cache=(fieldRenderer as any)?.terrainPainter, layer=cache?.projectedLayer;
        const data=terrain?.chunks.find(c=>c.x===cx&&c.y===cy)?.elevationSamples;
        if(!cache||!data||data.length!==289||!layer)return null;
        const view=layer.view??(fieldRenderer as any)?.last?.view;
        if(!view)return null;
        const tile=Math.max(16,Math.min(view.width*.49,view.height*.35)*Math.max(.6,Math.min(3.6,view.zoom)));
        const recede=tile*.77,scale=tile*1.30;
        const rows=[];
        for(const axis of ['x','y'])for(let d=-4;d<=4;d++){
          const ax=Math.round(u*16)+(axis==='x'?d:0),ay=Math.round(v*16)+(axis==='y'?d:0);
          if(ax<0||ax>16||ay<0||ay>16)continue;
          const fx=ax/16,fy=ay/16;
          for(const f of cache.triangles){
            if(f.x!==cx||f.y!==cy)continue;
            const [a,b,c]=f.points;
            const bx=b.u-a.u,by=b.v-a.v,dx=c.u-a.u,dy=c.v-a.v,rx=fx-a.u,ry=fy-a.v;
            const det=bx*dy-by*dx;
            const m=(rx*dy-ry*dx)/det,n=(bx*ry-by*rx)/det,l=1-m-n;
            if(Math.min(l,m,n)<-1e-9)continue;
            const px=a.screen.x*l+b.screen.x*m+c.screen.x*n,py=a.screen.y*l+b.screen.y*m+c.screen.y*n;
            const worldY=cy-.5+fy,flat=view.height*.51+(worldY-view.centerChunkY-(view.panZ??0)/8)*recede;
            const visible=px>=0&&px<view.width&&py>=0&&py<view.height;
            rows.push([axis,d, data[ay*17+ax],.5+(flat-py)/scale,px,py,visible]);
            break;
          }
        }
        return {rows,view};
      },
"""+k)
p.write_text(s)
