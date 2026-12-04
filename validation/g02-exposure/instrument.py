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
a="  const {width,height} = view;"
b=a+"\n  const fitRockFace=terrainPainter?.hasG02Preview===true&&new URLSearchParams(globalThis.location?.search??'').get('g04face')==='fit';"
assert s.count(a)==1
s=s.replace(a,b,1)
a="""          addScenery(steep?'cliff':'rock',u,v,
            steep?size*3.8:size);"""
b="""          if(fitRockFace&&steep){
            // The picture is an accent on an observed front-facing slope,
            // not a substitute landform. Keep the anchor at measured ground.
            const left=slopeSamples[0]-slopeSamples[2],right=slopeSamples[1]-slopeSamples[3];
            const supported=Math.min(left,right)>.032&&Math.max(left,right)<=3*Math.min(left,right);
            const realRise=(left+right)*.5*projection.heightScale;
            const fit=Math.min(size*2.65,realRise*.82);
            if(supported&&fit>=size*.86)addScenery('cliff',u,v,fit);
            else addScenery('rock',u,v,size);
          }else addScenery(steep?'cliff':'rock',u,v,steep?size*3.8:size);"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
