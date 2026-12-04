import fs from 'node:fs';
import a from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const commit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
a.equal(commit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const core=await make({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const c=new core.LifeLensWebClient(),worldSeed='2',sex=process.env.PACK_SEX;
a(c.newGame(worldSeed,'',4));
const id=sex==='Male'?'1':'3', target=()=>JSON.parse(c.residentRuntimeJson()).residents.find(x=>x.id===id);

const save=label=>{
 const resident=target();a(resident&&resident.sex===sex&&resident.hasPosition&&resident.lifeStage==='Adult');
 const {gridX,gridY}=resident, minute=JSON.parse(c.worldOverviewJson()).minute;
 const snapshotBase64=c.saveSnapshotBase64(),sha=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
 return {label,gridX,gridY,id,sex,minute,cx:Math.floor(gridX/32),cy:Math.floor(gridY/32),goal:resident.presentation?.physicalGoal??null,sha,record:{key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed,minute,snapshotBase64}};
};
const baseline=save('baseline');
const scenes=[],found=new Set(),materials=new Set(['PlantFood','Stone','Flint','CopperOre','TinOre','IronOre']);
for(let minute=0;minute<4320&&scenes.length<2;minute++){
 c.runMinutes(1);
 const r=target(),p=r?.presentation;
 if(!r?.hasPosition||!p?.active||p.phase!=='Interacting'||r.lifeStage!=='Adult')continue;
 const near=p.hasTargetGrid&&Math.hypot(p.targetGridX-r.gridX,p.targetGridY-r.gridY)<=3.5;
 let group,label;
 if(p.kind==='Civilization'&&p.civilizationIntent==='Gather'&&near&&p.civilizationResourceNode&&materials.has(p.civilizationMaterial)){
   group='material';label='gather';
 }else if(p.kind==='Physical'&&['Eat','Drink','Wash'].includes(p.physicalGoal)){
   group='body';label=p.physicalGoal.toLowerCase();
 }
 if(!group||found.has(group))continue;
 const scene=save(label);scene.group=group;
 const terrain=JSON.parse(c.terrainWindowJson(scene.cx,scene.cy,1));
 const tile=terrain.chunks.find(x=>x.x===scene.cx&&x.y===scene.cy);
 const ei=Math.round((r.gridX/32-scene.cx)*16),ej=Math.round((r.gridY/32-scene.cy)*16);
 const trueZ=tile?.elevationSamples?.[ej*17+ei];
 a(Number.isFinite(trueZ),'known Core ground sample required');
 scene.baseElevation=trueZ;scene.readOnlyAppearance={id:r.id,gridX:r.gridX,gridY:r.gridY,lifeStage:r.lifeStage,sex:r.sex,
  presentation:p,garment:r.civilization?.wornGarment??null};
 scenes.push(scene);found.add(group);
}
a.equal(scenes.length,2,'both adult life and gather must be observed: '+JSON.stringify([...found]));
for(const scene of scenes){
 const wanted=scene.readOnlyAppearance.presentation;
 const matches=(r)=>r?.gridX===scene.gridX&&r?.gridY===scene.gridY&&r.presentation?.active&&r.presentation.phase==='Interacting'
   &&(scene.group==='material'?r.presentation.kind==='Civilization'&&r.presentation.civilizationIntent==='Gather'
    &&r.presentation.civilizationResourceNode===wanted.civilizationResourceNode&&r.presentation.civilizationMaterial===wanted.civilizationMaterial
    :r.presentation.kind==='Physical'&&r.presentation.physicalGoal===wanted.physicalGoal);
 let chosen;
 for(const back of [1,2,4,8,15,30,scene.minute-baseline.minute]){
    if(back<1||scene.minute-back<baseline.minute)continue;
    a(c.restoreSnapshotBase64(baseline.record.snapshotBase64));
    const from=scene.minute-back-baseline.minute;if(from>0)c.runMinutes(from);
    const start=save('replay-before-'+scene.label);
    a(c.restoreSnapshotBase64(start.record.snapshotBase64));c.runMinutes(back);
    if(matches(target())){chosen={replayFrom:start.minute,replayMinutes:back,record:start.record};break;}
 }
 a(chosen,'Could not re-observe the original Core behavior on replay: '+scene.label);
 Object.assign(scene,chosen);
}
fs.writeFileSync('results/fixtures.json',JSON.stringify(scenes));
console.log('G04_CREATOR_LIFE_CORE '+JSON.stringify(scenes.map(({record,...r})=>r)));
c.delete();
