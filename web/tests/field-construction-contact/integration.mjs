import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file);
  const module={exports:{}};
  cache.set(file,module.exports);
  const {outputText}=ts.transpileModule(readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  new Function('exports','module','require',outputText)(module.exports,module,spec=>{
    assert(spec.startsWith('.'),spec);
    return load(resolve(dirname(file),spec+'.ts'));
  });
  cache.set(file,module.exports);
  return module.exports;
}
const {FieldResidentMotion}=load(fileURLToPath(new URL('../../src/render/field-resident-presentation.ts',import.meta.url)));

// Published WASM 9d970df5, seed 12345 m1246. Actual SleepingPlace #1 is northeast of the resident.
const p={active:true,kind:'Civilization',phase:'Interacting',civilizationIntent:'Craft',facilityAction:'Work',
  facilityId:'1',facilityKind:'SleepingPlace',hasTargetGrid:true,targetGridX:-767,targetGridY:-560,
  contextActionToken:'63',issuedMinute:1245,durationTicks:8};
const resident={id:'1',hasPosition:true,alive:true,gridX:-768,gridY:-559,presentation:p};
const facility={id:'1',kind:'SleepingPlace',state:'UnderConstruction',gridX:-767,gridY:-560,active:false};
const world={available:true,facilities:[facility]};
const before=JSON.stringify([resident,world]);
const frame=(m,r=resident,w=world,x=r.gridX,y=r.gridY,now=500)=>
  m.frame(r,x,y,now,undefined,undefined,undefined,w,1246);
const model=new FieldResidentMotion();
const working=frame(model);
assert.equal(working.pose,'build');
assert.equal(working.facing,'NE','pending Work must face its actual current construction contact');
assert.equal(working.tool,null);
const stopped={...resident,presentation:{...p,phase:'Idle',facilityAction:'None',contextActionToken:'0'}};
assert.equal(frame(model,stopped,world,-768,-559,1100).pose,'idle');
assert.equal(frame(model,stopped,world,-768,-559,1300).facing,'S','construction heading does not leak onto the next idle observation');
assert.equal(frame(new FieldResidentMotion(),resident,{...world,facilities:[]}).facing,'S');
for(const f of [
  {...facility,id:'2'},{...facility,kind:'Shelter'},{...facility,state:'Ruined'},
  {...facility,gridX:-766},
]) assert.equal(frame(new FieldResidentMotion(),resident,{available:true,facilities:[f]}).facing,'S');
assert.equal(frame(new FieldResidentMotion(),resident,world,-769,-558).facing,'S','rendered point beyond contact reach must not turn');
assert.equal(frame(new FieldResidentMotion(),{...resident,gridX:-770},world,-768,-559).facing,'S');
for(const [key,value] of [['contextActionToken','0'],['contextActionToken',undefined],['durationTicks',0],['facilityAction','Repair']]){
  assert.equal(frame(new FieldResidentMotion(),{...resident,presentation:{...p,[key]:value}}).facing,'S');
}
const travelling=new FieldResidentMotion();
frame(travelling,{...resident,presentation:{...p,phase:'Moving'}},world,-769,-559,400);
assert.equal(frame(travelling,resident,world,-768,-559,500).pose,'walk','legitimate measured displacement preserves locomotion priority');
assert.equal(frame(travelling,resident,world,-768,-559,900).facing,'NE');
assert.equal(JSON.stringify([resident,world]),before);
// Published WASM 6dc1aec3, seed 874213954 v4, resident #4, m2398–2402.
// m2399 is a real final delivery step; m2401 is actual stationary Work (#100).
// The single work observation precedes actual labor 1.970884 -> 3.809102.
const site5={id:'5',kind:'SleepingPlace',state:'UnderConstruction',gridX:973,gridY:-1184,active:false};
const actualWork={active:true,kind:'Civilization',phase:'Interacting',civilizationIntent:'Craft',facilityAction:'Work',
  facilityId:'5',facilityKind:'SleepingPlace',hasTargetGrid:true,targetGridX:973,targetGridY:-1184,
  contextActionToken:'100',issuedMinute:2400,durationTicks:8};
const inactive={active:false,kind:'None',phase:'Idle',contextActionToken:'0',durationTicks:0};
const delivery={...actualWork,phase:'Moving',facilityAction:'DeliverMaterial',contextActionToken:'97',
  issuedMinute:2355,durationTicks:4,civilizationMaterial:'Fiber'};
const siteWorld={available:true,facilities:[site5]};
function sameSiteReplay(bridge,observedWorld=siteWorld,work=actualWork){
  const motion=new FieldResidentMotion(bridge);
  return [[2398,975,delivery],[2399,974,inactive],[2400,974,inactive],[2401,974,work],[2402,974,inactive]]
    .map(([minute,x,presentation],i)=>motion.frame({id:'4',alive:true,hasPosition:true,gridX:x,gridY:-1185,
      lifeStage:'Adult',presentation},x,-1185,500+i*100,undefined,undefined,undefined,observedWorld,minute));
}
for(const bridge of [false,true]){
  const phases=sameSiteReplay(bridge);
  assert.deepEqual(phases.map(pose=>pose.pose),['idle','walk','walk','build','idle']);
  assert.equal(phases[3].facing,'SW','stationary work faces the verified SleepingPlace');
  assert.equal(phases[3].tool,null);
  for(const disallowed of [
    sameSiteReplay(bridge,{available:true,facilities:[]}),
    sameSiteReplay(bridge,siteWorld,{...actualWork,phase:'Moving'}),
    sameSiteReplay(bridge,siteWorld,{...actualWork,contextActionToken:'0'}),
  ]) assert.equal(disallowed[3].pose,'walk','no proven current work contact does not cancel locomotion');
}
console.log('PASS field construction faces exact current contact without changing pose, walking, or source data');
