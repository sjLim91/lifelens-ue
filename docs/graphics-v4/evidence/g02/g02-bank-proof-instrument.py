from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
key='      resetGroundTrace:()=>{(window as any).__g02GroundTrace=[];},'
assert s.count(key)==1
s=s.replace(key,"""      bankPixels:(step:number, offset:number)=>{
        const cache=(fieldRenderer as any)?.terrainPainter,layer=cache?.projectedLayer?.canvas;
        if(!cache||!layer||!terrain)return null;
        const pixels=layer.getContext('2d').getImageData(0,0,layer.width,layer.height).data;
        const chunks=new Map(terrain.chunks.map(c=>[c.x+':'+c.y,c]));
        const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
        const flow=new Set(['Spring','Stream','River']);
        const terrainKinds=new Map<string,Array<[number,number,number,number,number]>>();
        const editZones=new Map<string,boolean>();
        for(const c of terrain.chunks){
          const key=c.x+':'+c.y;
          const near=[];
          for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)near.push(chunks.get((c.x+i)+':'+(c.y+j)));
          editZones.set(key,near.every(Boolean));
          const areas:Array<[number,number,number,number,number]>=[];
          for(const d of near){
            if(!d)continue;
            const r=Number(d.waterFootprintRadiusCells);
            if(!Number.isFinite(r)||r<=0)continue;
            const ax=(d.x+.5)*span,ay=(d.y+.5)*span;
            const dx=Number(d.downstreamChunkX)-d.x,dy=Number(d.downstreamChunkY)-d.y;
            const line=Boolean(d.waterFootprintLinear&&d.hasDownstream&&Number.isFinite(dx+dy)&&Math.max(Math.abs(dx),Math.abs(dy))===1);
            areas.push([ax,ay,ax+(line?dx*span:0),ay+(line?dy*span:0),r]);
          }
          terrainKinds.set(key,areas);
        }
        const rows=[];
        for(let y=offset;y<layer.height;y+=step)for(let x=offset;x<layer.width;x+=step){
          const hit=cache.pick(x+.5,y+.5);
          if(!hit)continue;
          const cx=Math.floor(hit.x+.5),cy=Math.floor(hit.y+.5),key=cx+':'+cy,c=chunks.get(key);
          if(!c)continue;
          const px=(hit.x+.5)*span,py=(hit.y+.5)*span;
          let nearest=Infinity,upstream=Infinity;
          for(const [ax,ay,bx,by,r] of terrainKinds.get(key)??[]){
            const vx=bx-ax,vy=by-ay,denom=vx*vx+vy*vy;
            const t=denom?Math.max(0,Math.min(1,((px-ax)*vx+(py-ay)*vy)/denom)):0;
            const dist=Math.hypot(px-(ax+t*vx),py-(ay+t*vy))-r;
            nearest=Math.min(nearest,dist);
            if(ax!==(cx+.5)*span||ay!==(cy+.5)*span)upstream=Math.min(upstream,dist);
          }
          const mixed=flow.has(c.waterKind)&&Number(c.waterFootprintRadiusCells)>0;
          const nonstream=c.waterKind!=='None'&&!mixed;
          const kind=nonstream?'untouched-tile':nearest<=0?(upstream<=0?'wet-inbound':'wet-core'):
            nearest<=1?'wet-rim':!editZones.get(key)?'missing-ring':mixed?'dry-bank':'dry-other';
          const i=(y*layer.width+x)*4;
          rows.push([x,y,hit.x,hit.y,kind,pixels[i],pixels[i+1],pixels[i+2],pixels[i+3]]);
        }
        return rows;
      },
"""+key)
p.write_text(s)
