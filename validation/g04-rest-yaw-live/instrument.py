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
      wakeDraw:()=>drawWorld(),
      restAdvance:(n:number)=>{if(!Number.isInteger(n)||n<1||n>8)throw Error('QA advance outside test bounds');worldSession?.runMinutes(n);refresh();},
      wakeAdvanceOne:()=>{worldSession?.runMinutes(1);refresh();},
      wakeResident:(id:string)=>{const r=residentSnapshot.find(x=>x.id===id);return r?{id:r.id,x:r.gridX,y:r.gridY,goal:r.presentation?.physicalGoal??null,phase:r.presentation?.phase??null,active:r.presentation?.active??false}:null;},
""")
p.write_text(s)

p=Path('repo/web/src/render/field-asset-atlas.ts');s=p.read_text()
a="import {fieldFacilityFallbackRect} from './field-facility-fallback';"
assert s.count(a)==1
s=s.replace(a,a+"\nimport type {RestPicture} from './field-rest-sequence';")
a='  drawResidentFrame?(ctx:CanvasRenderingContext2D, female:boolean, wrapped:boolean,'
assert s.count(a)==1
s=s.replace(a,"""  wakeSheetReady?(kind:'lay'|'wake',female:boolean,wrapped:boolean,preload:boolean):boolean;
  drawWakePicture?(ctx:CanvasRenderingContext2D,female:boolean,wrapped:boolean,picture:RestPicture,width:number,height:number):boolean;
"""+a)
a="    const filename=key.startsWith('sleep-rig-')"
assert s.count(a)==1
s=s.replace(a,"""    const filename=(key.startsWith('lay-rig-')||key.startsWith('wake-rig-'))
      ? `field/${key}.png`
      : key.startsWith('sleep-rig-')""")
a='  drawRigResident(ctx:CanvasRenderingContext2D,female:boolean'
assert s.count(a)==1
s=s.replace(a,"""  wakeSheetReady(kind:'lay'|'wake',female:boolean,wrapped:boolean,preload:boolean):boolean{
    if(!this.rigResidentsEnabled||this.disposed||!this.started)return false;
    const garment=(female?'female':'male')+(wrapped?'-wrap':'');
    const key=kind+'-rig-adult-'+garment,endKey=kind==='lay'?'sleep-rig-adult-'+garment:garment;
    const sheet=preload?this.loadRigSheet(key):this.rigSheets.get(key);
    // The transition draws before drawRigResident would otherwise request this.
    // Require the standing→reclined endpoint to be ready before starting.
    const end=preload?this.loadRigSheet(endKey):this.rigSheets.get(endKey);
    return !!sheet&&sheet.complete&&sheet.naturalWidth===960&&sheet.naturalHeight===896
      &&!!end&&end.complete&&end.naturalWidth===(kind==='lay'?96:1248)&&end.naturalHeight===896;
  }

  drawWakePicture(ctx:CanvasRenderingContext2D,female:boolean,wrapped:boolean,picture:RestPicture,width:number,height:number):boolean{
    if(!this.wakeSheetReady(picture.kind,female,wrapped,false))return false;
    const sheet=this.rigSheets.get(picture.kind+'-rig-adult-'+(female?'female':'male')+(wrapped?'-wrap':''))!;
    const w=width*picture.scale,h=height*picture.scale;
    ctx.drawImage(sheet,picture.column*96,picture.row*112,96,112,-w*.5,-h*(female?95.4:95)/112,w,h);
    return true;
  }

"""+a)
p.write_text(s)
p=Path('repo/web/src/render/field-resident-presentation.ts');s=p.read_text()
a="import { deriveResidentLifeVisualState } from './resident-life-presentation';"
assert s.count(a)==1
s=s.replace(a,a+"\nimport type {RestPicture} from './field-rest-sequence';")
a='  breath?:number;'
assert s.count(a)==1
s=s.replace(a,a+"\n  wake?:RestPicture;\n  qaDraw?:'lay'|'wake'|'reclined'|'upright-fallback'|'upright'|'other';")
a='    const painted=art.drawRigResident(ctx,female,wrapped,frame.facing,frame.pose,frame.step,100*a.build,153,lifeStage,'
assert s.count(a)==1
s=s.replace(a,"""    if(lifeStage==='Adult'&&frame.wake&&art.drawWakePicture?.(ctx,female,wrapped,frame.wake,100*a.build,153)){
      frame.qaDraw=frame.wake.kind;ctx.restore();ctx.restore();return;
    }
"""+a)
a="    if(!painted && frame.pose!=='idle'){"
assert s.count(a)==1
s=s.replace(a,"    frame.qaDraw=frame.pose==='sleep'?(painted?'reclined':'upright-fallback'):(frame.pose==='idle'&&painted?'upright':'other');\n"+a)
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a="import { drawFieldResident, FieldResidentMotion, type FieldResidentFrame } from './field-resident-presentation';"
assert s.count(a)==1
s=s.replace(a,a+"""
import {FieldRestSequence} from './field-rest-sequence';
import {deriveResidentLifeVisualState} from './resident-life-presentation';
import {validWornPrimitiveWrap} from './resident-worn-garment';
""")
a='  sceneryContact?:FieldSceneryContact,'
assert s.count(a)==1
s=s.replace(a,a+'\n  wakeSequence?:FieldRestSequence,\n  presentationMs=0,')
a='    const frame=motion?.frame(resident,pos.x,pos.y,nowMs,target?continuity.positionFor(target)??undefined:undefined);'
assert s.count(a)==1
s=s.replace(a,a+"""
    if(frame&&wakeSequence){
      const adult=deriveResidentLifeVisualState(resident).stage==='Adult';
      const actualSleep=frame.pose==='sleep'&&resident.presentation?.physicalGoal==='Sleep'&&
        resident.presentation.active===true&&resident.presentation.phase==='Interacting';
      const female=resident.sex==='Female',wrap=validWornPrimitiveWrap(resident.civilization?.wornGarment);
      const layReady=adult&&!!art.wakeSheetReady?.('lay',female,wrap,frame.pose==='idle');
      const wakeReady=adult&&!!art.wakeSheetReady?.('wake',female,wrap,actualSleep);
      // This isolated browser test mounts a single existing-world session. Renderer resets also clear history.
      const pic=wakeSequence.frame({id:resident.id,x:pos.x,y:pos.y,now:presentationMs,generation:1,
        pose:actualSleep?'sleep':frame.pose==='idle'?'idle':'other',adult,facing:frame.facing,layReady,wakeReady});
      if(pic)frame.wake=pic;
    }
""")
a='  private readonly wildernessMotion=new FieldWildlifeMotion();'
a='  private readonly wildlifeMotion=new FieldWildlifeMotion();'
assert s.count(a)==1
s=s.replace(a,"""  private readonly wakeSequence=new URLSearchParams(this.search).get('qarestloop')==='1'?new FieldRestSequence(new URLSearchParams(this.search).get('qarestyaw')==='1'):undefined;
"""+a)
a='    this.motion.prune(options.residents);'
assert s.count(a)==1
s=s.replace(a,a+'\n    this.wakeSequence?.retain(new Set(options.residents.filter(r=>r.alive!==false).map(r=>r.id)));')
a='      options.residentCloseup?undefined:this.sceneryContact);'
assert s.count(a)==1
s=s.replace(a,'      options.residentCloseup?undefined:this.sceneryContact,this.wakeSequence,started);')
s=s.replace('resetMotion():void {this.motion.reset();}','resetMotion():void {this.motion.reset();this.wakeSequence?.reset();}')
s=s.replace('dispose():void {this.motion.reset();this.resetWildlife();','dispose():void {this.resetMotion();this.resetWildlife();')
a='         pose:item.frame!.pose,facing:item.frame!.facing,phase:item.frame!.step,'
assert s.count(a)==1
s=s.replace(a,a+'wake:item.frame!.wake??null,qaDraw:item.frame!.qaDraw??null,')
p.write_text(s)
