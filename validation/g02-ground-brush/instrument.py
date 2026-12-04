from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,"
b=a+"""
      seamMesh:()=>{
        const t=(fieldRenderer as any).terrainPainter, c=t.projectedLayer.canvas as HTMLCanvasElement;
        const rgba=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
        let bytes='';
        for(let i=0;i<rgba.length;i+=8192)bytes+=String.fromCharCode(...rgba.subarray(i,i+8192));
        return {triangles:t.triangles,contact:(globalThis as any).__g04ContactFrame,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:.77};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))



p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def insert(a,b):
  global s
  assert s.count(a)==1, a
  s=s.replace(a,b,1)

a="  for(const item of items) {"
insert(a,"""  const contactMeasure=new URLSearchParams(globalThis.location?.search??'').get('g04probe')==='1';
  const measuredNames=new Set(['pine','cedar','oak','bush','rock','cliff']);
  const contactRows:Array<readonly unknown[]>=[];
  let contactShadowCpu=0,usedRamp=false;
"""+a)
a="      if(!sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation)){"
insert(a,"""      const since=contactMeasure&&measuredNames.has(item.name)?performance.now():0;
      const stamped=sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation);
      usedRamp ||= Boolean(stamped);
      if(!stamped){""")
a="        0,0,Math.PI*2);ctx.fill();"
# Match the end of the fallback together with the following selection clause.
a="""          0,0,Math.PI*2);ctx.fill();
      }
    }
    if(item.selected) {"""
insert(a,"""          0,0,Math.PI*2);ctx.fill();
      }
      if(since)contactShadowCpu+=performance.now()-since;
    }
    if(item.selected) {""")
a='    result.sprites[item.name]++;\n    if(!drawn){'
insert(a,"""    if(contactMeasure&&measuredNames.has(item.name))
      contactRows.push([item.name,item.x,item.y,item.w,item.h,item.variation??null,drawn,opacity]);
"""+a)
a='  // Weather/light is drawn over the world, not over the UI controls.'
insert(a,"""  if(contactMeasure)(globalThis as any).__g04ContactFrame={
    items:contactRows,shadowMs:contactShadowCpu,option:!!sceneryContact,usedRamp,
  };
"""+a)
p.write_text(s)


p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a="""    return count;
  };
  result.chunks="""
b="""    let stamps=0,strokes=0;
    if(terrainPainter?.hasG02Preview&&view.zoom>=1.7&&new URLSearchParams(location.search).get('g02brush')==='ground'){
      const dry=(c:TerrainChunk|undefined)=>!!c&&c.waterKind==='None'
        &&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0)&&!c.hasDownstream;
      ctx.save();
      ctx.lineCap='round';
      for(const chunk of chunks){
        const grass=chunk.grassCoverage01,rock=chunk.rockCoverage01;
        if(!dry(chunk)||grass===undefined||rock===undefined||grass<.32||rock>.62||
          ![[-1,0],[1,0],[0,-1],[0,1]].every(([dx,dy])=>dry(terrainLookup(chunk.x+dx,chunk.y+dy))))continue;
        const c=screen(chunk.x,chunk.y,chunk.elevation01);
        if(!visible(c.x,c.y,tile*.86))continue;
        // Real Core grass cover determines the amount of ground brushwork.
        // Each individual mark is pigment on the surface, not a spawned plant.
        const density=Math.round(6+17*grass);
        const slope=(coreSample(chunk.x,chunk.y,.57,.5)-coreSample(chunk.x,chunk.y,.43,.5));
        for(let i=0;i<density;i++){
          const u=.10+.80*rand(chunk.x,chunk.y,2223+i*17);
          const v=.10+.80*rand(chunk.x,chunk.y,2227+i*17);
          const h=sample(chunk.x,chunk.y,u,v),point=screen(chunk.x+u-.5,chunk.y+v-.5,h);
          if(!visible(point.x,point.y,tile*.022))continue;
          const tone=rand(chunk.x,chunk.y,2231+i*17);
          const angle=tone*Math.PI*2+Math.atan(slope*5);
          const length=.010+.019*rand(chunk.x,chunk.y,2233+i*17);
          ctx.lineWidth=Math.min(1.65,Math.max(.66,tile*.00165));
          for(let j=0;j<5;j++){
            const a=angle+(j-2)*.52;
            const width=length*(.62+.18*j),px=u+Math.cos(a)*width,py=v+Math.sin(a)*width;
            const q=screen(chunk.x+px-.5,chunk.y+py-.5,sample(chunk.x,chunk.y,px,py));
            ctx.strokeStyle=j%3===0?'rgba(186,181,111,.32)':tone>.43?'rgba(53,74,39,.43)':'rgba(127,154,83,.38)';
            ctx.beginPath();ctx.moveTo(point.x,point.y);
            ctx.quadraticCurveTo((point.x+q.x)/2+(j-2)*tile*.0007,(point.y+q.y)/2,q.x,q.y);
            ctx.stroke();strokes++;
          }
          stamps++;
        }
      }
      ctx.restore();
    }
    (globalThis as any).__g02GroundBrush={stamps,strokes};
    return count;
  };
  result.chunks="""
assert s.count(a)==1
s=s.replace(a,b)
if 'TerrainChunk' not in s.splitlines()[3:7]:
 s=s.replace('Resident, TerrainWindow, WildlifeAnimalObservation','Resident, TerrainChunk, TerrainWindow, WildlifeAnimalObservation')
p.write_text(s)
