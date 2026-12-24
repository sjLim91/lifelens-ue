import assert from 'node:assert/strict';import {readFileSync as read,writeFileSync as write} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';import {pins} from './pins.mjs';
const [pages,candidate,out,stage='browser']=process.argv.slice(2),sha=b=>createHash('sha256').update(b).digest('hex');
const jobs=[],failures=[];const browser=stage==='browser'?JSON.parse(read(join(out,'result.json'))):null;
globalThis.window=globalThis;globalThis.document={currentScript:null};
for(const arm of ['stock','candidate']){
 const root=arm==='stock'?join(pages,'runtime'):candidate,js=read(join(root,'lifelens_core.js')),wasmBinary=read(join(root,'lifelens_core.wasm'));
 assert.equal(sha(js),pins[arm].js);assert.equal(sha(wasmBinary),pins[arm].wasm);
 const {default:make}=await import('data:text/javascript;base64,'+js.toString('base64'));const module=await make({wasmBinary,locateFile:n=>n});
 for(const kind of ['normal','urgent']){
  const label=arm+'-'+kind,a=new module.LifeLensWebClient(),r=new module.LifeLensWebClient();try{
   const raw=read(join(out,label+'-input.bin'));assert(a.restoreSnapshotBase64(raw.toString('base64')));
   const normalized=Buffer.from(a.saveSnapshotBase64(),'base64');assert(r.restoreSnapshotBase64(normalized.toString('base64')));assert.equal(sha(Buffer.from(r.saveSnapshotBase64(),'base64')),sha(normalized));write(join(out,label+'-canonical.bin'),normalized);
   const time=()=>JSON.parse(a.worldOverviewJson()).minute,frame=()=>{const x=JSON.parse(a.residentsJson()).residents;return Object.fromEntries(x.filter(y=>['1','7002'].includes(y.id)).map(y=>[y.id,{id:y.id,name:y.name,alive:y.alive,grid:[y.gridX,y.gridY],needs:y.needs,inventory:y.civilization.inventory,presentation:y.presentation}]));};
   const start=time(),end=browser?browser.rows.find(v=>v.arm===arm&&v.kind===kind)?.pauseMinute:kind==='normal'?490:500;
   assert(Number.isInteger(end)&&end>=start&&end<=660);
   const row=[],sameRestores=[];
   for(let m=start;m<=end;++m){assert.equal(time(),m);const b=a.saveSnapshotBase64(),f=frame(),hash=sha(Buffer.from(b,'base64'));assert(r.restoreSnapshotBase64(b));assert.equal(sha(Buffer.from(r.saveSnapshotBase64(),'base64')),hash);
    const rf=JSON.parse(r.residentRuntimeJson()).residents;for(const c of rf.filter(c=>['1','7002'].includes(c.id)))assert.deepEqual([c.gridX,c.gridY],f[c.id].grid);sameRestores.push(m);row.push({minute:m,hash,frame:f});
    if(m<end)a.runMinutes(1);
   }
   const at=m=>row.find(o=>o.minute===m).frame;
   if(kind==='normal'){assert.deepEqual(at(480)['7002'].grid,[-48,-1105]);assert.deepEqual(at(481)['7002'].grid,[-49,-1105]);assert.deepEqual(at(483)['7002'].grid,[arm==='stock'?-49:-48,-1105]);assert.deepEqual(at(483)['1'].grid,[arm==='stock'?-49:-48,-1105]);}
   else{
    const t=row.find((z,i)=>i>0&&row[i-1].frame['7002'].needs.thirst-z.frame['7002'].needs.thirst>.1);
    assert(t,'actual urgent child intake was not settled');const before=row.find(z=>z.minute===t.minute-1).frame;
    // Real carried water, not the synthetic no-birth-receipt legacy
    // nursing eligibility. Every unit must be actually debited.
    const amount=(frame,item,material)=>frame['1'].inventory.filter(x=>x.item===item&&(!material||x.material===material)).reduce((sum,x)=>sum+x.quantity,0);
    assert.equal(amount(before,'RawMaterial','Water'),1);
    assert.equal(amount(t.frame,'RawMaterial','Water'),0);
    assert.equal(amount(before,'SimpleContainer'),1);
    assert.equal(amount(t.frame,'SimpleContainer'),1);
    assert(t.frame['1'].needs.thirst-before['1'].needs.thirst<.024);
   }
   if(browser){
    const actual=browser.rows.find(v=>v.arm===arm&&v.kind===kind),rec=JSON.parse(read(join(out,label+'-saved.json'))),last=row.at(-1);
    assert.equal(rec.minute,end);assert.equal(rec.record.minute,end);assert.equal(rec.record.worldSeed,'50505');assert.equal(sha(Buffer.from(rec.record.snapshotBase64,'base64')),rec.sha256);
    assert.equal(rec.sha256,last.hash,'actual normal browser persistent save vs independent actual Core replay at same minute');
    assert.deepEqual(actual.coords.adult,last.frame['1'].grid);assert.deepEqual(actual.coords.child,last.frame['7002'].grid);
    assert(r.restoreSnapshotBase64(rec.record.snapshotBase64));assert.equal(sha(Buffer.from(r.saveSnapshotBase64(),'base64')),last.hash);
    write(join(out,label+'-verified-saved.bin'),Buffer.from(rec.record.snapshotBase64,'base64'));
   }
   jobs.push({label,start,end,input:{bytes:raw.length,sha:sha(raw)},firstCanonical:{bytes:normalized.length,sha:sha(normalized)},restoreMinutes:sameRestores,rows:row,actualBrowserCompared:!!browser});
  }catch(e){failures.push({label,error:String(e)})}finally{a.delete();r.delete()}
 }
}
write(join(out,'oracle-'+stage+'.json'),JSON.stringify({pins,jobs,failures},null,2));console.log(JSON.stringify({stage,verified:jobs.length,failures}));assert.deepEqual(failures,[]);assert.equal(jobs.length,4);
