import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='web/dist/runtime';
const js=readFileSync(dir+'/lifelens_core.js');
const wasmBinary=readFileSync(dir+'/lifelens_core.wasm');
globalThis.window=globalThis;
globalThis.document={ currentScript:null };
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const module=await create({wasmBinary,locateFile:p=>p});
const seed=process.argv[2]??'6';
const days=Number(process.argv[3]??6);
assert(Number.isInteger(days)&&days>0);
const core=new module.LifeLensWebClient();
try{
  assert(core.newGame(seed,'',4));
  let observed=false;
  for(let part=0;part<=days*12;part++){
    const overview=JSON.parse(core.worldOverviewJson());
    const residents=JSON.parse(core.residentsJson()).residents;
    const facilities=JSON.parse(core.civilizationWorldJson(128)).facilities;
    const shelters=facilities.filter(f=>f.kind==='Shelter');
    const sleepers=residents.filter(r=>r.presentation?.physicalGoal==='Sleep'&&r.presentation?.phase==='Interacting');
    const protectedSleep=sleepers.filter(r=>r.presentation.sleepContext==='Protected');
    console.log(JSON.stringify({seed,minute:overview.minute,living:overview.livingResidents,
      shelters:shelters.map(({id,gridX,gridY,state})=>({id,gridX,gridY,state})),
      contexts:sleepers.map(r=>r.presentation.sleepContext??null),
      protectedSleep:protectedSleep.map(r=>({id:r.id,gridX:r.gridX,gridY:r.gridY,facilityId:r.presentation.facilityId}))}));
    if(protectedSleep.length){observed=true;break;}
    if(overview.livingResidents===0||part===days*12) break;
    core.runMinutes(120);
  }
  console.log(JSON.stringify({seed,observed}));
}finally{core.delete();}
