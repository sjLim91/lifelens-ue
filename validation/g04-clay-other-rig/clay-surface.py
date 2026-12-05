"""QA: optional clay surface paint, based on a verified Core deposit only."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
needle='''  paintFieldCampGround(ctx,campAnchors,tile);'''
assert s.count(needle)==1
s=s.replace(needle,'''  const qaClay=(globalThis as any).__qaClaySurface;
  if(qaClay){
    const deposits=options.civilization.available?(options.civilization.resources??[]):[];
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
    const readout=(globalThis as any).__qaClaySurfaceReceipt;
    const seen=new Set<string>();
    for(const resident of options.residents){
      const a=resident.presentation;
      if(!a?.active||a.civilizationIntent!=='Gather'||a.civilizationMaterial!=='Clay'
        ||!a.civilizationResourceNode||!a.hasTargetGrid)continue;
      const tx=a.targetGridX,ty=a.targetGridY;
      if(typeof tx!=='number'||typeof ty!=='number')continue;
      // Accept only a Core-reported deposit whose id and access point agree.
      const r=deposits.find(q=>String(q.id)===String(a.civilizationResourceNode)&&q.material==='Clay');
      const base={resident:resident.id,target:[tx,ty],node:String(a.civilizationResourceNode),
        count:deposits.length,clayCount:deposits.filter(x=>x.material==='Clay').length};
      if(!r){readout?.({...base,status:'not-reported'});continue;}
      if(seen.has(String(r.id)))continue;
      seen.add(String(r.id));
      const x=r.gridX,y=r.gridY;
      const report={...base,center:[x,y],quantity:r.quantity,
        access:[r.hasAccessGrid?r.accessGridX:x,r.hasAccessGrid?r.accessGridY:y]};
      if(!Number.isFinite(x+y+r.quantity)||r.quantity<=0||Math.hypot(tx-x,ty-y)>.01){
        readout?.({...report,status:'not-at-live-contact'});continue;
      }
      const centerHeight=sampleGrid(x,y);
      if(centerHeight===null)continue;
      const center=projection.gridPoint(x,y,centerHeight);
      if(!visible(center.x,center.y,tile/span))continue;
      let safe=true;
      const point=(a:number,b:number)=>{
        const gx=x+a,gy=y+b;
        const chunk=byChunk.get(Math.floor(gx/span)+':'+Math.floor(gy/span));
        // This authoring experiment deliberately excludes water and banks.
        const h=sampleGrid(gx,gy);
        if(!chunk||chunk.waterKind!=='None'||Boolean(chunk.waterFootprintRadiusCells)||h===null){
          safe=false;return center;
        }
        return projection.gridPoint(gx,gy,h);
      };
      const outline=[[-.68,-.18],[-.43,-.47],[.02,-.62],[.48,-.48],[.66,-.20],
        [.61,.16],[.37,.40],[.08,.55],[-.34,.47],[-.64,.26]];
      const paint=outline.map(([u,v])=>point(u,v));
      const edge=outline.map(([u,v])=>point(u*1.17,v*1.17));
      const fine=[[-.4,.12,-.07,.17],[-.26,-.16,.11,-.08],[.08,.27,.40,.20],
        [.12,-.25,.43,-.16],[-.12,.33,.11,.34]].map(([a,b,c,d])=>[point(a,b),point(c,d)]);
      if(!safe){readout?.({...report,status:'wet-or-outside'});continue;}
      if(qaClay==='paint'){
        const shape=(v:{x:number;y:number}[],color:string)=>{
          ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(v[0].x,v[0].y);
          for(const h of v.slice(1))ctx.lineTo(h.x,h.y);
          ctx.closePath();ctx.fill();
        };
        ctx.save();
        shape(edge,'rgba(115,91,64,.23)');
        shape(paint,'rgba(161,108,73,.76)');
        ctx.lineWidth=Math.max(.45,tile/span*.039);
        for(let i=0;i<fine.length;i++){
          const [a,b]=fine[i];
          ctx.strokeStyle=i%2?'rgba(229,183,131,.52)':'rgba(95,62,43,.45)';
          ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        }
        ctx.restore();
      }
      readout?.({...report,status:qaClay==='paint'?'drawn':'present',projected:[center.x,center.y],
        polygon:edge.map(p=>[p.x,p.y]),height:centerHeight});
    }
  }
'''+needle)
p.write_text(s)