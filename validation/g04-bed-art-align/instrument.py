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

s=p.read_text()
a='  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);'
assert s.count(a)==1
b="""  const qaView=new URLSearchParams(location.search).get('qaposture');
  const qaSeparated=qaView==='separated';
  const sleeping=qaView?items.filter(it=>it.resident&&it.frame?.pose==='sleep'):[];
  const flatGround=(item:DrawItem)=>{
    const c=item.construction;
    return c&&(c.state==='Planned'||c.state==='Ruined'||c.state==='Unknown'||
      c.trace.facilityKind==='SleepingPlace'||c.trace.facilityKind==='CultivatedPlot');
  };
  const overlapsSleep=(item:DrawItem)=>sleeping.some(body=>
    item!==body&&item.y>=body.y-8&&Math.abs(item.x-body.x)<item.w*.42+body.w*.43&&
    item.y-item.h*.91<body.y+body.h*.11&&item.y>body.y-body.h*.24);
  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);
  if(qaView){
    (globalThis as any).__qaSleepOverlap=items.filter(it=>overlapsSleep(it)).map(it=>({
      name:it.name,marker:it.marker?.id??null,depth:it.depth,x:it.x,y:it.y,
      stage:it.construction?.state??null,facility:it.construction?.trace.facilityKind??null,
      flat:!!flatGround(it),movesToGround:qaSeparated&&!!flatGround(it),
      vegetation:['pine','cedar','oak','bush'].includes(it.name??''),
    }));
  }
  if(qaSeparated)for(const it of items){
    if(flatGround(it)&&it.construction)paintFieldFacilityGroundMark(ctx,it.x,it.y,it.w,it.construction.state,it.construction.trace);
  }"""
s=s.replace(a,b)
a='    const opacity=fieldSpriteVisualOcclusion(item,people);'
assert s.count(a)==1
s=s.replace(a,"""    const ordinaryOpacity=fieldSpriteVisualOcclusion(item,people);
    const reduceCanopy=qaSeparated&&['pine','cedar','oak','bush'].includes(item.name??'')&&overlapsSleep(item);
    const opacity=reduceCanopy?Math.min(.32,ordinaryOpacity):ordinaryOpacity;""")
a='      paintFieldFacilityGroundMark(ctx,item.x,item.y,item.w,item.construction.state,item.construction.trace);'
assert s.count(a)==1
s=s.replace(a,'      if(!(qaSeparated&&flatGround(item)))'+a.strip())
p.write_text(s)

p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
assert s.count(a)==1
s=s.replace(a,a+"""
      qaOperationalBed:(id:string)=>terrain?.humanTraces?.entries.find(t=>t.kind==='Facility'&&t.id===id)??null,
      qaBedResident:(id:string)=>{const r=residentSnapshot.find(x=>x.id===id);return r?{x:r.gridX,y:r.gridY,goal:r.presentation?.physicalGoal??null,phase:r.presentation?.phase??null,active:r.presentation?.active??false}:null;},
""");p.write_text(s)

p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='  const items:DrawItem[]=[];'
assert s.count(a)==1
s=s.replace(a,a+"""
  const qaBedAlign=new URLSearchParams(location.search).get('qabedalign');
  const sleepersForBed=new Set(qaBedAlign?options.residents.filter(r=>r.hasPosition&&
    r.presentation?.physicalGoal==='Sleep'&&r.presentation.active&&r.presentation.phase==='Interacting')
    .map(r=>r.gridX+':'+r.gridY):[]);
  const occupiedBedArt=new Set<DrawItem>();
""")
a='    if(item && facilityArt.groundMark) item.construction={state:facilityArt.groundMark,trace};'
assert s.count(a)==1
s=s.replace(a,a+"""
    if(item&&name==='sleeping'&&trace.facilityKind==='SleepingPlace'&&trace.state==='Operational'&&trace.active&&
      sleepersForBed.has(trace.gridX+':'+trace.gridY))occupiedBedArt.add(item);
""")
a='    const left=item.x-item.w*.5,top=item.y-item.h;'
assert s.count(a)==1
s=s.replace(a,"""    const left=item.x-item.w*.5,centered=qaBedAlign==='occupant'&&occupiedBedArt.has(item);
    const top=item.y-item.h*(centered ? .52 : 1);
    if(qaBedAlign&&item.marker&&occupiedBedArt.has(item)){
      const output=(globalThis as any).__qaBedArt??={};
      output[item.marker.id]={left,top,width:item.w,height:item.h,anchor:[item.x,item.y],centered};
    }""")
p.write_text(s)
