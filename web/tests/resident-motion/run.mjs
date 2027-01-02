import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
const root=resolve(import.meta.dirname,'../..'), out=resolve(import.meta.dirname,'review');
const compiled=new Set();
function compile(path){
 const target=resolve(out,path.replace(/\.ts$/,'.mjs'));if(compiled.has(path))return target;compiled.add(path);
 let code=ts.transpileModule(readFileSync(resolve(root,'src',path),'utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 code=code.replace(/(from\s+['"])(\.[^'"]+)(['"])/g,(_,a,p,b)=>{const dependency=resolve(dirname(path),p+'.ts');const relative=dependency.slice(resolve('.').length+1);compile(relative);return a+p+'.mjs'+b;});
 code=code.replaceAll('import.meta.env.BASE_URL',"'/'");mkdirSync(dirname(target),{recursive:true});writeFileSync(target,code);return target;
}
const source=async path=>import(pathToFileURL(compile(path)));
const {resolveResidentSemanticMotion:motion}=await source('render/resident-semantic-motion.ts');
const {createResidentMotionLibrary}=await source('render/resident-motion-library.ts');
const {ResidentWorldLayer}=await source('render/resident-world-layer.ts');
const {residentCarriedMaterial,residentVisibleItems}=await source('render/resident-props.ts');
const {RESIDENT_PRESENTATION_CONTRACT, residentPresentationMotionTimeScale}=await source('runtime/lifelens-contract.ts');
const loader=new GLTFLoader(),assets=new Map();
for(const name of ['character','ual1','ual2']){const b=readFileSync(resolve(root,'public/vendor/characters/'+name+'.glb'));assets.set(name,await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''));}
let loads=0,failUAL2=false,failBoth=false;
GLTFLoader.prototype.loadAsync=async function(url){loads++;const name=url.includes('character.glb')?'character':url.includes('ual2')||url.includes('UAL2')?'ual2':'ual1';if(name!=='character'&&(failBoth||name==='ual2'&&failUAL2))throw Error('expected asset failure');return assets.get(name);};
let passed=0;function test(name,fn){fn();passed++;console.log('PASS',name);}
const p=(extra={})=>({active:true,kind:'Civilization',phase:'Interacting',hasTargetGrid:true,targetGridX:64,targetGridY:64,...extra});
const c={moving:false,nearbyResident:true,hasWaterContainer:true};
test('3D resident picking ignores hidden geometry while preserving actual hits and child touch',()=>{
 const pick=(setup,x=0)=>{
  const group=new THREE.Group(),actors=new Map(),geometries=[],materials=[];
  const material=(visible=true)=>{const m=new THREE.MeshBasicMaterial({visible});materials.push(m);return m;};
  const actor=(id,z,lifeStageVisual='Adult',atX=0)=>{
   const root=new THREE.Group();
   root.userData.residentId=id;root.position.set(atX,0,z);group.add(root);
   actors.set(id,{root,current:root.position.clone(),lifeStageVisual});
   return root;
  };
  const mesh=(parent,visible=true)=>{
   const geometry=new THREE.PlaneGeometry(4,4);geometries.push(geometry);
   const m=new THREE.Mesh(geometry,material(visible));parent.add(m);return m;
  };
  try{
   setup({actor,mesh,material});group.updateMatrixWorld(true);
   const ray=new THREE.Raycaster(new THREE.Vector3(x,.45,8),new THREE.Vector3(0,0,-1));
   return ResidentWorldLayer.prototype.pickResident.call({group,actors},ray);
  }finally{geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}
 };
 assert.equal(pick(({actor,mesh})=>{mesh(actor('front',2),false);mesh(actor('back',0));}),'back','hidden donor material cannot obscure a visible resident');
 assert.equal(pick(({actor,mesh})=>mesh(actor('front',2),false)),null,'a hidden donor alone is not a surface hit');
 assert.equal(pick(({actor,mesh})=>{
  const parent=new THREE.Group();parent.visible=false;actor('front',2).add(parent);mesh(parent);mesh(actor('back',0));
 }),'back','recursive raycast still visits an invisible ancestor');
 assert.equal(pick(({actor,mesh})=>{mesh(actor('front',2)).visible=false;mesh(actor('back',0));}),'back','invisible hit mesh');
 assert.equal(pick(({actor,mesh})=>{mesh(actor('front',2));mesh(actor('back',0));}),'front','closest visible hit remains first');
 const grouped=(hitVisible)=>({actor,mesh,material})=>{
  const m=mesh(actor('front',2));m.geometry.clearGroups();m.geometry.addGroup(0,6,1);
  m.material=[material(!hitVisible),material(hitVisible)];mesh(actor('back',0));
 };
 assert.equal(pick(grouped(true)),'front','actual face group is visible despite another hidden material');
 assert.equal(pick(grouped(false)),'back','actual face group is hidden despite another visible material');
 assert.equal(pick(({actor})=>actor('adult',2)),null,'adult has no invented touch collider');
 assert.equal(pick(({actor})=>actor('child',2,'Child')),'child','existing child near touch fallback');
 assert.equal(pick(({actor})=>actor('child',2,'Child'),5),null,'child touch remains bounded');
 assert.equal(pick(({actor,mesh})=>{const hidden=actor('front',2);mesh(hidden);hidden.visible=false;mesh(actor('back',0));}),'back','hidden actor root remains excluded');
 assert.equal(pick(({actor,mesh})=>{actor('child',2,'Child');mesh(actor('back',0));}),'back','real visible mesh retains priority over child touch radius');
});
test('complete deterministic semantic matrix and pre-arrival guard',()=>{
 const rows=[
 ...['Stone','Flint','CopperOre','TinOre'].map(m=>[p({civilizationIntent:'Gather',civilizationMaterial:m}),'gatherMineral']),
 ...[['Wood','gatherWood'],['Clay','gatherClay'],['Fiber','gatherFiber'],['PlantFood','harvest']].map(([m,k])=>[p({civilizationIntent:'Gather',civilizationMaterial:m}),k]),
 ...[['Work','construct'],['Repair','repair'],['Fuel','fuel'],['Ignite','ignite'],['LoadSmeltCharge','loadFurnace'],['CollectCharcoal','collect'],['CollectMetal','collect'],['DeliverMaterial','store']].map(([a,k])=>[p({facilityAction:a}),k]),
 ...['Craft','Experiment','Store','Retrieve'].map(a=>[p({civilizationIntent:a}),a.toLowerCase()]),
 ...[['Plant','plant'],['Water','water'],['Tend','tend'],['Harvest','harvest']].map(([a,k])=>[p({facilityKind:'CultivatedPlot',facilityAction:a}),k]),
 ...['Eat','Drink'].map(a=>[p({kind:'Physical',physicalGoal:a}),'consume']),
 [p({kind:'Physical',physicalGoal:'Sleep'}),'sleep'],[p({kind:'Physical',physicalGoal:'Wash',directNaturalWaterSource:true}),'wash'],
 [p({kind:'Social',socialIntent:'Comfort'}),'comfort'],[p({kind:'Social',socialIntent:'Repair'}),'reconcile'],[p({kind:'Social'}),'talk'],
 [p({kind:'KnowledgeTeaching'}),'teach'],[p({kind:'Parenting',parentingAction:'Educate'}),'teach'],[p({kind:'Parenting',parentingAction:'Feed'}),'care'],
 ];
 for(const [d,want] of rows){for(let i=0;i<5;i++)assert.equal(motion(d,c),want);assert.equal(motion(d,{...c,moving:true}),'walk');assert.equal(motion({...d,phase:'Moving'},c),'walk');}
 assert.equal(motion(p({facilityAction:'DeliverMaterial'}),{...c,moving:true,hasCarriedLoad:true}),'carry');
 assert.equal(motion(p({kind:'Social'}),{...c,nearbyResident:false}),'idle');
});
const {ResidentPhysicalTargets}=await source('render/resident-interaction-context.ts');
test('G06 3D shows paid local and Sink washing, never an unpaid reserved Sink',()=>{
 const targets=new ResidentPhysicalTargets(), local=p({kind:'Physical',physicalGoal:'Wash',
   hasTargetGrid:false,hasObjectTarget:false,directNaturalWaterSource:false,
   emergencyFallback:true,durationTicks:3});
 const r={id:'3',alive:true,hasPosition:true,gridX:16,gridY:16,civilization:{inventory:[]}};
 const at=(d,who=r,x=0,z=0)=>targets.allows(who,d,x,z,0,0);
 // Data fields from real Core carry wash: Water debited on first of four
 // ticks; m481 is already paid without a water destination or object.
 assert.equal(motion(local,c),'wash');
 assert(at(local),'actual paid local wash with empty inventory');
 assert(at({...local,durationTicks:1}));
 for(const d of [{...local,durationTicks:0},{...local,phase:'Moving'},
   {...local,directNaturalWaterSource:true},{...local,emergencyFallback:false},
   {...local,active:false},{...local,hasObjectTarget:undefined}]) assert(!at(d));
 assert(!at(local,r,1.0,0),'the displayed actor has not arrived at its actual local point');
 assert(!at(local,{...r,hasPosition:false}));
 const sink={id:'500',kind:'Sink',reservedById:'3',gridX:16,gridY:16,useDurationTicks:8};
 const d={...local,hasTargetGrid:true,targetGridX:16,targetGridY:16,
   hasObjectTarget:true,objectId:'500',objectKind:'Sink',emergencyFallback:false,durationTicks:8};
 targets.setObjects({available:true,smartObjects:[sink]});
 assert(!at(d),'unpaid first Use at reservation');
 assert.equal(motion({...d,durationTicks:7},c),'wash');
 assert(at({...d,durationTicks:7}),'paid Sink continues with empty Water');
 // Preserve the shared semantic API's safe unknown-target contract; the
 // existing action-context incomplete Sink test must keep its old result.
 for(const incomplete of [
   {...d,durationTicks:7,objectId:undefined}, {...d,durationTicks:7,objectId:'0'},
   {...d,durationTicks:7,objectId:'18446744073709551616'},
   {...d,durationTicks:7,hasTargetGrid:false}, {...d,durationTicks:7,targetGridX:undefined},
   {...d,durationTicks:7,targetGridY:16.5}, {...d,durationTicks:undefined}, {...d,durationTicks:0},
 ]) {
   assert.equal(motion(incomplete,c),'interact');
   assert(!at(incomplete),'incomplete Sink must not render a paid wash');
 }
 assert.equal(motion({active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Wash',hasObjectTarget:true,objectKind:'Sink'},c),'interact');
 assert(at({...d,durationTicks:1}));
 assert(!at({...d,durationTicks:0}));
 assert(!at({...d,durationTicks:7},{...r,gridX:15}));
 for(const invalid of [{...sink,reservedById:'4'},{...sink,gridX:15},{...sink,id:'999'},{...sink,useDurationTicks:0}]){
   targets.setObjects({available:true,smartObjects:[invalid]});
   assert(!at({...d,durationTicks:7}));
 }
 targets.setObjects({available:false});
 assert(!at({...d,durationTicks:7}));
});
test('fallback library uses exact verified safe names and bounded shared clips',()=>{
 const library=createResidentMotionLibrary(assets.get('ual1').animations);assert.equal(library.get('walk').name,'Walk_Loop');assert.equal(library.get('carry').name,'Walk_Loop');
 assert.equal(library.get('harvest').name,'Fixing_Kneeling');assert(![...library.values()].some(clip=>/Sword|Punch|Death/.test(clip.name)));
 assert.equal(createResidentMotionLibrary([]).size,0);
});
const {calibrateResidentSleep,residentSleepFallbackClip}=await source('render/resident-sleep-motion.ts');
test('actual sleep clip and fallback retain exact Three skin calibration bytes',()=>{
 const clip=[...assets.get('ual1').animations,...assets.get('ual2').animations].find(c=>c.name==='LayToIdle');
 assert(clip);
 function fixture(reference) {
  const parent=new THREE.Group(), root=cloneSkeleton(assets.get('character').scene);
  parent.scale.set(1.11,.83,1.19);parent.position.set(5,3,2);
  parent.rotation.set(.21,.17,.33);parent.add(root);parent.updateMatrixWorld(true);
  let calls=0;
  if(reference) root.traverse(mesh=>{if(mesh instanceof THREE.SkinnedMesh) {
   const applyBoneTransform=mesh.applyBoneTransform;
   // The supported override path exercises the exact Three reference.
   mesh.applyBoneTransform=function(vertex,point) {
    calls++;return applyBoneTransform.call(this,vertex,point);
   };
  }});
  return {root,calls:()=>calls};
 }
 for(const motion of [clip,residentSleepFallbackClip()]) {
  const expected=fixture(true), optimized=fixture(false);
  const a=calibrateResidentSleep(expected.root,motion), b=calibrateResidentSleep(optimized.root,motion);
  assert(expected.calls()>0, 'reference must execute Three skinning');
  assert.equal(a.duration,b.duration);
  assert.equal(b.offsets.length,291);
  assert.deepEqual(Buffer.from(b.offsets.buffer),Buffer.from(a.offsets.buffer));
 }
});
const terrain={available:true,worldSeed:'motion',centerChunkX:0,centerChunkY:0,chunks:[{x:0,y:0,elevation01:0}],humanTraces:{entries:[]}};
const resident=(id='a',presentation=p({kind:'Physical',physicalGoal:'Sleep'}),extra={})=>({id,hasPosition:true,gridX:64,gridY:64,sex:'Female',ageYears:30,presentation,...extra});
async function layer(){const l=new ResidentWorldLayer();for(let i=0;i<10&&!l.ready;i++)await new Promise(r=>setImmediate(r));assert(l.ready);return l;}
function bodyBounds(actor){actor.root.updateMatrixWorld(true);const b=new THREE.Box3(),v=new THREE.Vector3();actor.model.traverse(mesh=>{if(!mesh.isMesh)return;if(mesh.isSkinnedMesh)mesh.skeleton.update();const positions=mesh.geometry.getAttribute('position');for(let i=0;i<positions.count;i++){v.fromBufferAttribute(positions,i);if(mesh.isSkinnedMesh)mesh.applyBoneTransform(i,v);v.applyMatrix4(mesh.matrixWorld);b.expandByPoint(v);}});return b;}
const review=[];
function bake(actor,label){
 actor.root.updateMatrixWorld(true);const meshes=[],point=new THREE.Vector3();
 actor.model.traverse(mesh=>{if(!mesh.isMesh)return;if(mesh.isSkinnedMesh)mesh.skeleton.update();const p=mesh.geometry.getAttribute('position'),color=mesh.geometry.getAttribute('color'),positions=[],colors=[],mat=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
  for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i);if(mesh.isSkinnedMesh)mesh.applyBoneTransform(i,point);point.applyMatrix4(mesh.matrixWorld);positions.push(point.z-actor.current.z,point.y-actor.current.y,-point.x+actor.current.x);const c=mat.color.clone();if(color&&mat.vertexColors)c.multiply(new THREE.Color(color.getX(i),color.getY(i),color.getZ(i)));colors.push(...c.toArray());}
  meshes.push({positions,colors,indices:mesh.geometry.index?[...mesh.geometry.index.array]:Array.from({length:p.count},(_,i)=>i)});
 });review.push({label,meshes});
}
const careLayer=await layer();
test('designated dependent escort cannot pose as care away from its reported active sanitation site',()=>{
 const site={id:'72',kind:'DugPit',gridX:64,gridY:64,active:true};
 const care=p({kind:'Parenting',parentingAction:'ToiletAssist',targetResidentId:'2',sanitationSiteId:site.id});
 const pose=(directive=care,x=64,sites=[site],available=true)=>{
  careLayer.setWorldObjects({available,sanitationSites:sites});
  const residents=[resident('1',{...directive,targetGridX:x},{alive:true,gridX:x}),
    resident('2',null,{alive:true,gridX:x,lifeStage:'Baby',ageYears:1})];
  const facts=JSON.stringify(residents);
  careLayer.setResidents(residents,terrain,0,0);
  careLayer.rebasePresentation();
  careLayer.update(1/60);
  assert.equal(JSON.stringify(residents),facts);
  return careLayer.actors.get('1').active;
 };
 assert.equal(pose(), 'care', 'supported designated contact keeps its existing pose');
 assert.equal(pose(care,63), 'idle', 'co-located child during return does not re-authorize care');
 assert.equal(pose(care,64,[{...site,active:false}]), 'idle', 'inactive site is not contact');
 assert.equal(pose(care,64,[{...site,id:'73'}]), 'idle', 'a different site does not substitute');
 assert.equal(pose(care,64,[site],false), 'idle', 'unavailable site observation fails closed');
 assert.equal(pose({...care,sanitationSiteId:'0'},63), 'care', 'existing outdoor fallback is preserved');
 assert.equal(pose({...care,parentingAction:'Feed',sanitationSiteId:'0'},63), 'care', 'actual feeding presentation is unchanged');
 assert.equal(pose({...care,active:false},63), 'idle', 'interruption clears the pose');
});
careLayer.dispose();
const pausedLayer=await layer();
test('first paused sleep observation uses the resting clip endpoint without advancing a running transition',()=>{
 const r=resident('paused-sleeper'); const facts=JSON.stringify(r);
 pausedLayer.setSimulationSpeed(0);pausedLayer.setResidents([r],terrain,0,0);
 const actor=pausedLayer.actors.get(r.id); const gridAnchor=actor.root.position.clone();
 pausedLayer.update(0);
 assert(actor.sleepMotion.resting,'confirmed sleep must not restore in a standing pose');
 assert(bodyBounds(actor).getSize(new THREE.Vector3()).y<.65);
 assert(actor.root.position.equals(gridAnchor));assert.equal(JSON.stringify(r),facts);
 const atRest=bodyBounds(actor).clone();pausedLayer.update(1/60);
 assert(bodyBounds(actor).equals(atRest));
 pausedLayer.setSimulationSpeed(1);const live=resident('live-sleeper');
 pausedLayer.setResidents([live],terrain,0,0);const active=pausedLayer.actors.get(live.id);
 pausedLayer.update(0);assert(active.sleepMotion.active&&!active.sleepMotion.resting);
 pausedLayer.update(1/60);const during=bodyBounds(active).clone();
 pausedLayer.setSimulationSpeed(0);pausedLayer.update(1/60);
 assert(bodyBounds(active).equals(during),'pausing an existing transition must freeze, not snap');
 const walking=resident('not-resting',p({kind:'Physical',physicalGoal:'Sleep',phase:'Moving'}));
 pausedLayer.setResidents([walking],terrain,0,0);pausedLayer.update(0);
 assert(!pausedLayer.actors.get(walking.id).sleepMotion.active);
});
pausedLayer.dispose();
const l=await layer();
for(const [name,support,window] of [['ground',0,terrain],['bedding',.14,{...terrain,humanTraces:{entries:[{id:'bed',kind:'Facility',facilityKind:'SleepingPlace',state:'Operational',gridX:64,gridY:64}]}}]]){
 test('native sleep enter/rest/wake stays above '+name,()=>{
  const r=resident(name);l.setResidents([r],window,0,0);const a=l.actors.get(name),initial=a.current.clone();
  for(let i=0;i<100;i++){l.update(1/60);assert(bodyBounds(a).min.y>=support-.005);assert.equal(a.active,'sleep');assert.equal(a.visual.rotation.z,0);if(i===5||i===99)bake(a,name+' sleep '+i);}
  assert(a.sleepMotion.resting);const stable=bodyBounds(a).clone(),yaw=a.root.rotation.y;
  for(let i=0;i<80;i++)l.update(1/60);assert(bodyBounds(a).equals(stable));assert.equal(a.root.rotation.y,yaw);assert(a.current.equals(initial));
  l.setResidents([resident(name,p({kind:'Physical',physicalGoal:'Eat'}),{civilization:{inventory:[{item:'RawMaterial',material:'PlantFood',quantity:1}]}})],terrain,0,0);
  let previous=a.visual.position.clone();for(let i=0;i<110;i++){l.update(1/60);assert(bodyBounds(a).min.y >= (a.sleepMotion.active ? -.005 : -.025));assert(a.visual.position.distanceTo(previous)<.3);previous.copy(a.visual.position);}
  assert(!a.sleepMotion.active);assert.equal(a.active,'consume');assert.equal(a.visual.position.length(),0);
 });
}
test('sleep clearance survives phenotype/age extremes and sloping ground/bedding support',()=>{
 const slope={...terrain,chunks:[{x:0,y:0,elevation01:.01},{x:1,y:0,elevation01:.02},{x:0,y:1,elevation01:.015}],humanTraces:{entries:[]}};
 for(const [sex,ageYears,axis] of [['Male',30,1],['Female',30,0],['Female',4,1],['Male',85,0]]){
  for (const bedding of [false,true]) {
  const window={...slope,humanTraces:{entries:bedding ? [{id:'slope-mat',kind:'Facility',facilityKind:'SleepingPlace',state:'Operational',gridX:64,gridY:64}] : []}};
 const r=resident('slope-'+sex+ageYears+bedding,undefined,{sex,ageYears,genetics:{heightPotential:axis,buildPotential:axis,faceShape:axis}});
  l.setResidents([r],window,0,0);const a=l.actors.get(r.id);for(let i=0;i<70;i++)l.update(1/60);
  assert(a.sleepMotion.resting);assert(bodyBounds(a).min.y>=a.current.y+a.sleepSupportHeightWorldUnits-.005);
  const before=bodyBounds(a).clone();l.setResidents([r],window,0,0);l.update(1/60);assert(bodyBounds(a).equals(before));
 }
 }
});
test('resource facing uses Core node center without moving from access cell',()=>{
 l.setCivilization({available:true,resources:[{id:'wood',gridX:80,gridY:64,hasAccessGrid:true,accessGridX:64,accessGridY:64,material:'Wood',quantity:10,maxQuantity:10}]});
 l.setResidents([resident('face',p({civilizationIntent:'Gather',civilizationMaterial:'Wood',civilizationResourceNode:'wood'}))],terrain,0,0);const a=l.actors.get('face'),before=a.current.clone();
 for(let i=0;i<30;i++)l.update(1/60);assert(Math.abs(a.root.rotation.y-Math.PI/2)<.01);assert(a.current.equals(before));
 a.presentation=p({hasTargetGrid:false});assert.equal(l.interactionTargetYaw(a),null);
});
test('Core resource access cell keeps the resident fixed while the real eye and bounded hand align',()=>{
 const workTerrain={...terrain,chunks:[
  {x:2,y:2,elevation01:.03,waterKind:'None'},
  {x:3,y:2,elevation01:.03,waterKind:'None'},
 ]};
 const resource={id:'reachable-wood',gridX:80,gridY:64,hasAccessGrid:true,
  accessGridX:64,accessGridY:64,material:'Wood',quantity:10,maxQuantity:10};
 l.setCivilization({available:true,resources:[resource]});
 const directive=p({kind:'Civilization',phase:'Interacting',
  civilizationIntent:'Gather',civilizationMaterial:'Wood',
  civilizationResourceNode:resource.id,targetGridX:64,targetGridY:64});
 l.setResidents([resident('work-arm',directive,{gridX:64,gridY:64})],workTerrain,0,0);
 const actor=l.actors.get('work-arm'),original=actor.current.clone();
 assert(l.productionTargets.interacting(directive,actor.current.x,actor.current.z,0,0));
 const hand=l.interactionHandTarget(actor);
 const eye=l.workGazeTarget.clone();
 assert(hand,'real Core resource should yield a bounded observed hand gesture');
 const shoulder=actor.procedural.rig.joints.get('rightArm');
 assert(shoulder,'verified resident rig has a right arm');
 const shoulderPos=shoulder.getWorldPosition(new THREE.Vector3());
 assert(hand.distanceTo(shoulderPos)<=actor.root.scale.y*.58+1e-5,
  'hand stretched past the resident anatomy');
 const size=8,span=32,actualX=(resource.gridX/span-.5)*size;
 assert(Math.abs(eye.x-actualX)<1e-7,'resident looked at gesture waypoint instead of Core resource');
 assert(eye.distanceTo(hand)>1,'far resource incorrectly made reachable as a literal touch');
 assert(actor.current.equals(original),'visual arm action moved the authoritative actor root');
});
test('visible arrival guards interactions and preserves walk grace',()=>{
 const r=resident('arrival',p({kind:'Physical',physicalGoal:'Eat',targetGridX:80}),{civilization:{inventory:[{item:'RawMaterial',material:'PlantFood',quantity:1}]}});l.setResidents([r],terrain,0,0);l.setResidents([{...r,gridX:80}],terrain,0,0);const a=l.actors.get('arrival');
 for(let i=0;i<5;i++){l.update(1/60);assert.equal(a.active,'walk');assert(a.current.distanceTo(a.target)>.008);}
 a.current.copy(a.target);l.update(1/60);assert.equal(a.active,'walk');
 for(let i=0;i<30;i++)l.update(1/60);assert.equal(a.active,'consume');
});
test('social facing/connector cache follows the real partner and visible arrival',()=>{
 const rs=[resident('speaker',p({kind:'Social',socialIntent:'Comfort',targetResidentId:'listener'})),resident('listener',null,{gridX:68})];
 l.setResidents(rs,terrain,0,0);for(let i=0;i<20;i++){l.setResidents(rs,terrain,0,0);l.update(1/60);}const a=l.actors.get('speaker');
 assert.equal(a.active,'comfort');assert(Math.abs(a.root.rotation.y-Math.PI/2)<.01);assert.equal(l.socialConnectors.size,1);
 a.target.x+=1;l.update(1/60);assert(![...l.socialConnectors.values()][0].line.visible);
});
test('water prop cannot pour before visual arrival',()=>{
 l.setCivilization({available:true,facilities:[{id:'plot',kind:'CultivatedPlot',state:'Operational',active:true,gridX:80,gridY:64}]});
 const r=resident('pour',p({facilityKind:'CultivatedPlot',facilityId:'plot',facilityAction:'Water',targetGridX:80}),{civilization:{inventory:[{item:'SimpleContainer',quantity:1},{item:'RawMaterial',material:'Water',quantity:1}]}});
 l.setResidents([r],terrain,0,0);l.setResidents([{...r,gridX:80}],terrain,0,0);l.update(1/60);const a=l.actors.get(r.id);assert(!a.inventoryProps.hasWaterContainer);assert(a.inventoryProps.hasCarriedLoad);assert.equal(a.active,'carry');
 a.current.copy(a.target);for(let i=0;i<30;i++)l.update(1/60);assert(a.inventoryProps.hasWaterContainer);assert.equal(a.active,'water');
});
test('heading reversal turns before translating backward; pause freezes sleep',()=>{
 l.setResidents([resident('turn',p({phase:'Moving'}))],terrain,0,0);const a=l.actors.get('turn');
 a.root.rotation.y=0;a.targetYaw=Math.PI;a.target.z-=5;a.targetTravelSpeedWorldUnitsPerSecond=1;
 const z=a.current.z;l.update(1/60);assert.equal(a.current.z,z);for(let i=0;i<20;i++)l.update(1/60);assert(a.current.z<z);
 assert(Math.cos(a.targetYaw-a.root.rotation.y)>0);
 l.setResidents([resident('pause')],terrain,0,0);for(let i=0;i<60;i++)l.update(1/60);const sleeper=l.actors.get('pause');
 l.setSimulationSpeed(0);const bounds=bodyBounds(sleeper).clone();for(let i=0;i<10;i++)l.update(1/60);assert(bodyBounds(sleeper).equals(bounds));l.setSimulationSpeed(1);
});
test('1x/4x affect real travel and mixer equally, carry shares gait rate',()=>{
 l.setResidents([resident('speed',p({phase:'Moving',facilityAction:'DeliverMaterial',civilizationMaterial:'Wood'}),{civilization:{inventory:[{item:'RawMaterial',material:'Wood',quantity:2}]}})],terrain,0,0);const a=l.actors.get('speed');
 a.target.x+=100;a.targetYaw=Math.PI/2;a.root.rotation.y=Math.PI/2;a.targetTravelSpeedWorldUnitsPerSecond=1;a.smoothedTravelSpeedWorldUnitsPerSecond=1;
 l.setSimulationSpeed(1);const x=a.current.x,t=a.mixer.time;l.update(.05);const d1=a.current.x-x,t1=a.mixer.time-t;
 a.smoothedTravelSpeedWorldUnitsPerSecond=4;l.setSimulationSpeed(4);const x4=a.current.x,t4=a.mixer.time;l.update(.05);
 assert(Math.abs((a.current.x-x4)/d1-4)<1e-6);assert(Math.abs((a.mixer.time-t4)/t1-4)<1e-6);
 assert.equal(a.actions.get('walk').getEffectiveTimeScale(),a.actions.get('carry').getEffectiveTimeScale());
 l.setSimulationSpeed(0);const frozen=a.current.clone(),mt=a.mixer.time;l.update(.05);assert(a.current.equals(frozen));assert.equal(a.mixer.time,mt);
 l.setSimulationSpeed(1);
});
test('walk and carry cycle with the actual on-screen travel, not the already accelerated mixer clock',()=>{
 const r=resident('gait-sync',p({phase:'Moving'}));
 l.setResidents([r],terrain,0,0);
 const a=l.actors.get('gait-sync');
 a.target.x+=100;
 a.root.rotation.y=Math.PI/2;
 a.targetYaw=Math.PI/2;
 const ref=RESIDENT_PRESENTATION_CONTRACT.walkReferenceSpeedWorldUnitsPerSecond;
 const check=(speed)=>{
  const expected=Math.min(
   RESIDENT_PRESENTATION_CONTRACT.walkMaxTimeScale*speed,
   Math.max(
    RESIDENT_PRESENTATION_CONTRACT.walkMinTimeScale*speed,
    a.displayedTravelSpeedWorldUnitsPerSecond/ref*a.gaitRateBias,
   ),
  );
  const actual=a.actions.get('walk').getEffectiveTimeScale()
   *residentPresentationMotionTimeScale(speed);
  assert(Math.abs(actual-expected)<1e-6,
   'each played gait cycle must be calibrated against physical display distance');
 };
 l.setSimulationSpeed(1);
 a.smoothedTravelSpeedWorldUnitsPerSecond=ref;
 a.targetTravelSpeedWorldUnitsPerSecond=ref;
 l.update(.05);
 assert.equal(a.active,'walk');
 check(1);
 assert(a.actions.get('walk').getEffectiveTimeScale()<
  RESIDENT_PRESENTATION_CONTRACT.walkMaxTimeScale/2,
  'baseline 4x mixer must not cause 4x gait for 1x visible travel');
 l.setSimulationSpeed(4);
 a.smoothedTravelSpeedWorldUnitsPerSecond=ref;
 l.update(.05);
 check(4);
 l.setSimulationSpeed(1);
});
test('stale Moving phase never makes stationary feet cycle forever',()=>{
 const r=resident('gait-stationary',p({phase:'Moving'}));
 l.setResidents([r],terrain,0,0);
 const a=l.actors.get(r.id);
 for(let i=0;i<35;i++)l.update(1/60);
 assert.equal(a.active,'idle');
 l.setResidents([{...r,gridX:80}],terrain,0,0);
 for(let i=0;i<5;i++)l.update(1/60);
 assert.equal(a.active,'walk');
 a.current.copy(a.target);
 for(let i=0;i<35;i++)l.update(1/60);
 assert.equal(a.active,'idle','a stale Core Moving flag cannot pin the walk clip');
 assert.equal(a.actions.get('walk').getEffectiveTimeScale(),0);
 assert(a.current.equals(a.target));
});
test('heading reversal rotates without stepping backward or playing walk on the spot',()=>{
 const r=resident('gait-turn',p({phase:'Moving'}));
 l.setResidents([r],terrain,0,0);
 const a=l.actors.get(r.id);
 a.root.rotation.y=0;
 a.target.z-=5;
 a.targetTravelSpeedWorldUnitsPerSecond=1;
 a.walkGraceRemainingSeconds=0;
 const before=a.current.z;
 l.update(1/60);
 assert.equal(a.current.z,before);
 assert.equal(a.active,'idle');
 for(let i=0;i<20;i++)l.update(1/60);
 assert(a.current.z<before);
 assert.equal(a.active,'walk');
});
test('inventory ownership never creates floating equipment or unrelated cargo',()=>{
 const inventory=[
  {item:'DiggingStick',quantity:1},
  {item:'StoneHammer',quantity:1},
  {item:'RawMaterial',material:'Wood',quantity:3},
  {item:'RawMaterial',material:'PlantFood',quantity:2},
 ];
 assert.deepEqual(residentVisibleItems(inventory),[]);
 assert.deepEqual(residentVisibleItems(inventory,'DiggingStick'),['DiggingStick']);
 assert.deepEqual(residentVisibleItems(inventory,'BronzeAxe'),[]);
 assert.equal(residentCarriedMaterial(inventory,p({kind:'Social',phase:'Moving'})),null);
 assert.equal(residentCarriedMaterial(inventory,p({kind:'Physical',phase:'Moving',physicalGoal:'Eat'})),null);
 assert.equal(residentCarriedMaterial(inventory,p({phase:'Moving',civilizationIntent:'Gather',civilizationMaterial:'Wood'})),null);
 assert.equal(residentCarriedMaterial(inventory,p({phase:'Moving',civilizationIntent:'Store',civilizationMaterial:'Wood'})),'Wood');
 assert.equal(residentCarriedMaterial(inventory,p({phase:'Moving',civilizationIntent:'Store',civilizationMaterial:'CopperOre'})),null);
 const idle=resident('prop-owner',p({kind:'Social',phase:'Moving'}),{civilization:{inventory}});
 l.setResidents([idle],terrain,0,0);l.update(1/60);
 const a=l.actors.get('prop-owner');
 assert.equal(a.inventoryProps.root.visible,false,'owned tools have no equipped Core token');
 assert.equal(a.inventoryProps.loadRoot.visible,false,'social movement does not create a cargo bundle');
 // A real Core storage target and matching access cell are necessary for a
 // cargo transfer; a free-floating Store directive alone is not enough.
 l.setCivilization({available:true,storages:[{id:'real-storage',gridX:64,gridY:64}]});
 l.setResidents([{...idle,presentation:p({kind:'Civilization',phase:'Moving',
   civilizationIntent:'Store',civilizationMaterial:'Wood',civilizationStorage:'missing-storage'})}],terrain,0,0);
 assert.equal(a.inventoryProps.loadRoot.visible,false,'unknown storage cannot authorize visible cargo');
 l.setResidents([{...idle,presentation:p({kind:'Civilization',phase:'Moving',
   civilizationIntent:'Store',civilizationMaterial:'Wood',civilizationStorage:'real-storage'})}],terrain,0,0);
 assert.equal(a.inventoryProps.loadRoot.visible,true,'Core-authorized physical storage transfer retains cargo');
});
test('worn fiber wrap is a body-fitted, live-skinned mesh rather than a rigid cylinder',()=>{
 const wornGarment={item:'PrimitiveWrap',material:'Fiber',quantity:1,quality:.8,durability:.9};
 const r=resident('wrapped',p({kind:'Physical',physicalGoal:'Eat',phase:'Idle'}),{civilization:{wornGarment,inventory:[{item:'DiggingStick',quantity:1}]}});
 l.setResidents([r],terrain,0,0);
 const actor=l.actors.get('wrapped');
 const wrap=actor.model.getObjectByName('LifeLensPrimitiveFiberWrap');
 const body=actor.model.getObjectByName('LifeLensAuthoredAnatomicalBody');
 assert(wrap instanceof THREE.SkinnedMesh,'worn garment must bind the anatomical skeleton');
 assert(body instanceof THREE.SkinnedMesh);
 assert.equal(wrap.skeleton,body.skeleton);
 assert(wrap.geometry.getIndex().count>0);
 assert(wrap.geometry.getAttribute('skinWeight'));
 assert(wrap.geometry.getAttribute('skinIndex'));
 assert(wrap.geometry.getAttribute('position').count<body.geometry.getAttribute('position').count,
   'only torso triangles should receive cloth geometry');
 assert.equal(wrap.geometry.type,'BufferGeometry');
 assert.equal(actor.model.getObjectByName('LifeLensPrimitiveWrapCord'),undefined,'no floating belt torus');
 l.update(1/60);
 const wrappedAgain=resident('wrapped',r.presentation,{civilization:{wornGarment,inventory:[{item:'DiggingStick',quantity:1}]}});
 l.setResidents([wrappedAgain],terrain,0,0);
 assert.equal(actor.model.getObjectByName('LifeLensPrimitiveFiberWrap'),wrap,'unchanged garment is cached');
 l.setResidents([resident('wrapped',r.presentation,{civilization:{wornGarment:null,inventory:[]}})],terrain,0,0);
 assert.equal(actor.model.getObjectByName('LifeLensPrimitiveFiberWrap'),undefined,'removed garment cannot persist');
});
test('resident count scales once; repeated directives and updates allocate no new actions/meshes',()=>{
 const rs=Array.from({length:32},(_,i)=>resident('many'+i,p({kind:'Physical',physicalGoal:'Eat'})));l.setResidents(rs,terrain,0,0);
 const count=()=>{let meshes=0;for(const a of l.actors.values())a.root.traverse(o=>{if(o.isMesh)meshes++;});return [l.actors.size,meshes,[...l.actors.values()].reduce((n,a)=>n+a.mixer.stats.actions.total,0)];};
 const before=count(),downloads=loads;for(let i=0;i<10;i++){l.setResidents(rs,terrain,0,0);l.update(.016);}assert.deepEqual(count(),before);assert.equal(loads,downloads);
 assert([...l.actors.values()].every(a=>a.mixer.stats.actions.total<=32));
 console.log('CACHE METRICS',JSON.stringify({actors:before[0],meshes:before[1],actions:before[2],actionsPerActor:rs.map(r=>l.actors.get(r.id).mixer.stats.actions.total)[0]}));
 const frames=[];for(let i=0;i<200;i++){const start=performance.now();l.update(.016);frames.push(performance.now()-start);}frames.sort((a,b)=>a-b);console.log('CPU UPDATE 32 residents ms',JSON.stringify({median:frames[100],p95:frames[190]}));
 const clone=THREE.Vector3.prototype.clone;let clones=0;THREE.Vector3.prototype.clone=function(){clones++;return clone.call(this);};try{l.update(.016);}finally{THREE.Vector3.prototype.clone=clone;}assert.equal(clones,0);
});
for(const [name,d] of [
 ['wood',p({civilizationIntent:'Gather',civilizationMaterial:'Wood'})],['mineral',p({civilizationIntent:'Gather',civilizationMaterial:'Stone'})],
 ['clay',p({civilizationIntent:'Gather',civilizationMaterial:'Clay'})],['fiber',p({civilizationIntent:'Gather',civilizationMaterial:'Fiber'})],
 ['food',p({civilizationIntent:'Gather',civilizationMaterial:'PlantFood'})],['construct',p({facilityAction:'Work'})],['repair',p({facilityAction:'Repair'})],
 ['craft',p({civilizationIntent:'Craft'})],['experiment',p({civilizationIntent:'Experiment'})],['fuel',p({facilityAction:'Fuel'})],
 ['ignite',p({facilityAction:'Ignite'})],['teach',p({kind:'KnowledgeTeaching',targetResidentId:'partner'})],['comfort',p({kind:'Social',socialIntent:'Comfort',targetResidentId:'partner'})],['care',p({kind:'Parenting',parentingAction:'Feed',targetResidentId:'partner'})],
 ]){
 if(d.kind==='Civilization'){if(d.civilizationIntent==='Gather'){d.civilizationResourceNode='review-node';l.setCivilization({available:true,resources:[{id:'review-node',gridX:66,gridY:64,hasAccessGrid:true,accessGridX:64,accessGridY:64,material:d.civilizationMaterial,quantity:10,maxQuantity:10}]});}else if(d.civilizationIntent!=='Experiment'){d.facilityId='review-facility';d.facilityKind=['Fuel','Ignite'].includes(d.facilityAction)?'FirePit':d.civilizationIntent==='Craft'?'WorkSurface':'Shelter';l.setCivilization({available:true,facilities:[{id:d.facilityId,kind:d.facilityKind,gridX:64,gridY:64,state:d.facilityAction==='Work'?'UnderConstruction':'Operational',active:true}]});}}
 l.setResidents([resident('review-'+name,d),resident('partner',null,{gridX:68})],terrain,0,0);for(let i=0;i<8;i++)l.update(1/60);bake(l.actors.get('review-'+name),name);
}
writeFileSync(resolve(out,'poses.json'),JSON.stringify(review));
test('concealed view resumes at actual observations without replay or Core mutation',()=>{
 const facts=resident('resume',p({phase:'Moving'}));l.setResidents([facts],terrain,0,0);
 const next={...facts,gridX:90,gridY:85};const original=JSON.stringify(next);
 l.setResidents([next],terrain,0,0);const a=l.actors.get('resume');
 assert(a.current.distanceTo(a.target)>0);
 l.rebasePresentation();assert(a.current.equals(a.target));assert(a.root.position.equals(a.target));
 assert.equal(a.walkGraceRemainingSeconds,0);assert.equal(a.displayedTravelSpeedWorldUnitsPerSecond,0);
 assert.equal(JSON.stringify(next),original);
});
test('inactive skeleton cache is bounded and dispose uncaches all actor actions',()=>{l.setResidents([],terrain,0,0);assert(l.actors.size<=32);});
l.dispose();assert.equal(l.actors.size,0);
for(const both of [false,true]){
 failUAL2=true;failBoth=both;const warn=console.warn;console.warn=()=>{};let fallback;try{fallback=await layer();}finally{console.warn=warn;}
 test('missing '+(both?'all animation libraries':'UAL2')+' retains stable actual lying fallback',()=>{
  fallback.setResidents([resident('fallback')],terrain,0,0);const a=fallback.actors.get('fallback');
  for(let i=0;i<100;i++){fallback.update(1/60);assert(bodyBounds(a).min.y>=-.005);}assert(a.sleepMotion.resting);assert(bodyBounds(a).getSize(new THREE.Vector3()).y<.65);
  const b=bodyBounds(a).clone();for(let i=0;i<50;i++)fallback.update(1/60);assert(bodyBounds(a).equals(b));if(!both)assert.equal(a.actions.get('walk').getClip().name,'Walk_Loop');
 });fallback.dispose();
}
console.log('Resident motion checks:',passed,'PASS');




