"""QA-only: preload observed adult action artwork before a wash begins."""
from pathlib import Path
root=Path('repo/web/src/render')
p=root/'field-asset-atlas.ts'
s=p.read_text()
a='  drawWildlife?(ctx: CanvasRenderingContext2D, animal: WildlifeAnimalObservation,'
assert s.count(a)==1
s=s.replace(a,'''  qaWarmObservedActions?(female:boolean,wrapped:boolean):void;
'''+a)
a='  private readonly rigSheets=new Map<string,HTMLImageElement>();'
assert s.count(a)==1
s=s.replace(a,a+'''
  private readonly qaWarmEnabled=typeof location!=='undefined'
    && new URLSearchParams(location.search).get('qaWashReady')==='1';
  private readonly qaWarmRequested=new Set<string>();
  qaWarmObservedActions(female:boolean,wrapped:boolean){
    if(!this.qaWarmEnabled||!this.rigResidentsEnabled||this.disposed)return;
    const key=(female?'female':'male')+(wrapped?'-wrap':'')+'-actions';
    if(this.rigSheets.has(key)||this.qaWarmRequested.has(key)||this.qaWarmRequested.size>=2)return;
    this.qaWarmRequested.add(key);
    const load=()=>{
      if(this.disposed)return;
      const im=this.loadRigSheet(key);
      const record={key,requested:performance.now(),complete:im.complete&&im.naturalWidth>0};
      const data=(globalThis as any).__qaObservedActionReady??=[];
      data.push(record);
      if(!record.complete)im.addEventListener('load',()=>{Object.assign(record,{loaded:performance.now(),width:im.naturalWidth,height:im.naturalHeight});},{once:true});
    };
    if(typeof requestIdleCallback==='function')requestIdleCallback(load,{timeout:900});
    else setTimeout(load,200);
  }
''')
p.write_text(s)
p=root/'field-observer-renderer.ts'
s=p.read_text()
a="import { formatResidentName } from '../localization/korean';"
assert s.count(a)==1
s=s.replace(a,a+"\nimport { validWornPrimitiveWrap } from './resident-worn-garment';")
a='''    put(resident.sex==='Female'?'citizen_f':'citizen_m',p,size,size*1.27,marker,
      selected,label,
      resident,frame);'''
assert s.count(a)==1
s=s.replace(a,'''    const residentSprite=put(resident.sex==='Female'?'citizen_f':'citizen_m',p,size,size*1.27,marker,
      selected,label,
      resident,frame);
    if(residentSprite&&resident.lifeStage==='Adult')
      art.qaWarmObservedActions?.(resident.sex==='Female',validWornPrimitiveWrap(resident.civilization?.wornGarment));''')
p.write_text(s)
