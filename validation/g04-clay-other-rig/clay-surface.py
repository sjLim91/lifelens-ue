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
    const present:Array<{node:string;center:number[];quantity:number;material:string;count:number;access:Array<number|undefined>;status:string;projected:number[];polygon:number[][];height:number}>=[];
    (globalThis as any).__qaClaySurfaceFrame=present;
    const seen=new Set<string>();
    for(const r of deposits){
      if(r.material!=='Clay'||seen.has(String(r.id)))continue;
      seen.add(String(r.id));
      const x=r.gridX,y=r.gridY;
      const report={node:String(r.id),center:[x,y],quantity:r.quantity,material:r.material,
        count:deposits.length,access:[r.hasAccessGrid?r.accessGridX:x,r.hasAccessGrid?r.accessGridY:y]};
      if(!Number.isFinite(x+y+r.quantity)||r.quantity<=0){
        readout?.({...report,status:'empty'});continue;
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
      const phase=rand(x,y,722)*2*Math.PI;
      const detail=(u:number,v:number)=>point(Math.cos(phase)*u-Math.sin(phase)*v,Math.sin(phase)*u+Math.cos(phase)*v);
      const rings=[1,.82,.63,.46,.27].map(radius=>Array.from({length:18},(_,i)=>{
        const theta=i/18*2*Math.PI;
        const variability=.94+.11*Math.sin(theta*3+phase)+.08*Math.sin(theta*5-phase);
        return detail(radius*variability*.74*Math.cos(theta),radius*variability*.56*Math.sin(theta));
      }));
      const fine=Array.from({length:6},(_,i)=>{
        const u=(rand(x,y,750+i*2)-.5)*.73,v=(rand(x,y,751+i*2)-.5)*.49;
        return [detail(u-.06,v+.025),detail(u+.065,v-.023)];
      });
      if(!safe){readout?.({...report,status:'wet-or-outside'});continue;}
      if(qaClay==='paint'){
        const shape=(v:{x:number;y:number}[],color:string)=>{
          ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(v[0].x,v[0].y);
          for(const h of v.slice(1))ctx.lineTo(h.x,h.y);
          ctx.closePath();ctx.fill();
        };
        ctx.save();
        const colors=['rgba(128,101,69,.12)','rgba(149,103,70,.22)','rgba(167,115,80,.25)',
          'rgba(173,119,84,.29)','rgba(177,128,91,.21)'];
        for(let i=0;i<rings.length;i++)shape(rings[i],colors[i]);
        ctx.lineWidth=Math.max(.45,tile/span*.027);
        for(let i=0;i<fine.length;i++){
          const [a,b]=fine[i];
          ctx.strokeStyle=i%2?'rgba(217,174,129,.25)':'rgba(97,69,51,.23)';
          ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        }
        ctx.restore();
      }
      const receipt={...report,status:qaClay==='paint'?'drawn':'present',projected:[center.x,center.y],
        polygon:rings[0].map(p=>[p.x,p.y]),height:centerHeight};
      present.push(receipt);
      readout?.(receipt);
    }
  }
'''+needle)
p.write_text(s)