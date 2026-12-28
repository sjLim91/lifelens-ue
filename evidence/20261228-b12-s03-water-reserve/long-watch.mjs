import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';
const [d,out,se,da]=process.argv.slice(2),seed=Number(se),days=Number(da),m=await(await import('data:text/javascript;base64,'+fs.readFileSync(d+'/lifelens_core.js').toString('base64'))).default({wasmBinary:fs.readFileSync(d+'/lifelens_core.wasm'),locateFile:p=>d+'/'+p});
const c=new m.LifeLensWebClient();assert(c.newGame(se,'',4));const starts=new Map(),ends=new Map();let atRisk=0,guest=0;const prev=new Map();
const wc=z=>z.filter(x=>x.item==='RawMaterial'&&x.material==='Water').reduce((a,x)=>a+x.quantity,0);
for(let i=0;i<=days*1440;i++){
 const time=i+480,rs=JSON.parse(c.residentRuntimeJson()).residents,L=rs.filter(v=>v.alive);if(i>0)guest+=L.length;const live=new Map();let detail,stocks;
 for(const r of L){const p=r.presentation;if(p?.civilizationIntent!=='Store'||p.civilizationMaterial!=='Water'||!p.contextActionToken||p.contextActionToken==='0')continue;
  const key=r.id+'/'+p.contextActionToken;if(!detail)detail=JSON.parse(c.residentsJson()).residents;
  const bag=detail.find(x=>x.id===r.id).civilization.inventory, held=wc(bag),q=p.civilizationQuantity;const rec={key,actor:r.id,q,held,minute:time,target:p.civilizationStorage};
  if(!starts.has(key))starts.set(key,rec);if(held-q<2){atRisk++;if(!starts.get(key).riskMinutes)starts.get(key).riskMinutes=0;starts.get(key).riskMinutes++;const f=out+'/natural-stale-'+seed+'-'+p.contextActionToken+'.bin';if(!fs.existsSync(f))fs.writeFileSync(f,Buffer.from(c.saveSnapshotBase64(),'base64'));}
  live.set(key,rec);
 }
 for(const [key,v] of prev)if(!live.has(key)){if(!detail)detail=JSON.parse(c.residentsJson()).residents;
 const row=detail.find(x=>x.id===v.actor);ends.set(key,{...v,post:wc(row.civilization.inventory),minuteAfter:time});}
 prev.clear();for(const [k,v] of live)prev.set(k,v);
 if(i>0&&[1,7,30,100].includes(i/1440)){const snap=c.saveSnapshotBase64(),t=new m.LifeLensWebClient();assert(t.restoreSnapshotBase64(snap));assert.equal(snap,t.saveSnapshotBase64());t.delete();console.log(JSON.stringify({core:fs.readFileSync(d+'/RUNTIME_COMMIT.txt','utf8').trim(),seed,days:i/1440,living:L.length,observedResidentMinutes:guest,started:starts.size,ended:ends.size,atRiskDepositMinutes:atRisk,uniqueRisk:[...starts.values()].filter(x=>x.riskMinutes),finalCausedShortfall:[...ends.values()].filter(v=>v.post<2&&v.post<v.held),save:crypto.createHash('sha256').update(Buffer.from(snap,'base64')).digest('hex')}));}
 if(i<days*1440)c.runMinutes(1);
}c.delete();
