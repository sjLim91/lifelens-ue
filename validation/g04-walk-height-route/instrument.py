from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a="""    if(vectorResident) drawFieldResident(ctx,item.resident!,item.x,item.y,
      item.w,item.h,item.frame!,art);"""
assert s.count(a)==1
b="""    if(vectorResident) {
      drawFieldResident(ctx,item.resident!,item.x,item.y,item.w,item.h,item.frame!,art);
      if(new URLSearchParams(location.search).has('qaliveatlas')){
        const q=(globalThis as any).__qaLiveAtlas??={};
        q[item.resident!.id]={id:item.resident!.id,x:item.x,y:item.y,w:item.w,h:item.h,
         pose:item.frame!.pose,facing:item.frame!.facing,phase:item.frame!.step,
         wrapped:item.resident!.civilization?.wornGarment?.item??null};
      }
    }"""
# Restricted to the isolated QA checkout; no original project files are published.
p.write_text(s.replace(a,b))

p=Path('repo/web/src/render/field-resident-presentation.ts');s=p.read_text()
a="    if(!painted && frame.pose!=='idle'){"
assert s.count(a)==1
s=s.replace(a,"""    if(new URLSearchParams(location.search).has('qaliveatlas')){
      const q=(globalThis as any).__qaLifePaint??={};
      q[r.id]={painted,pose:frame.pose,lifeStage,wrapped,material:r.presentation?.civilizationMaterial??null};
    }
"""+a)
p.write_text(s)

p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
assert s.count(a)==1
s=s.replace(a,a+"""
      qaLifeAdvance:(n:number)=>{
        if(!Number.isInteger(n)||n<1||n>4320)throw Error("QA replay outside fixture");
        worldSession?.runMinutes(n);refresh();
      },
      qaLifeDirective:(id:string)=>residentSnapshot.find(r=>r.id===id)?.presentation??null,
      qaWalkNow:(elapsed:number)=>{
        if(!Number.isFinite(elapsed)||elapsed<0||elapsed>315)throw Error('review frame outside observed walk');
        const renderer=fieldRenderer as any;if(!renderer)throw Error('field absent');
        renderer.motionTime=elapsed;drawWorld();
      },
""")
p.write_text(s)

p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='    const elevation=sampleGrid(pos.x,pos.y);'
assert s.count(a)==1
s=s.replace(a,a+"""
    if(new URLSearchParams(location.search).has('qaliveatlas')){
      const span=WORLD_GRID_CONTRACT.gridCellsPerChunk,cx=Math.floor(pos.x/span),cy=Math.floor(pos.y/span),u=pos.x/span-cx,v=pos.y/span-cy;
      const trace=(globalThis as any).__qaWalkSpace??={};
      trace[resident.id]={position:[pos.x,pos.y],resident:[resident.gridX,resident.gridY],elevation,
        coarse:coarseSample(cx,cy,u,v),raw:coreSample(cx,cy,u,v),
        adaptive:terrainPainter?.previewHeight(terrainLookup(cx,cy),terrainLookup,u,v)??null,
        previewFaces:terrainPainter?.previewStats?.().faces??0};
    }
""")
p.write_text(s)
