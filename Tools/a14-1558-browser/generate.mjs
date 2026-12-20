import assert from 'node:assert/strict';import {readFileSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
const root=resolve(process.argv[2]), out=resolve(process.argv[3]), mode=process.argv[4]??'observe';
const pins={core:'e79ea98dc8fe2aeced74cd89995a214d728b18d9',js:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',wasm:'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7'};
const h=b=>createHash('sha256').update(b).digest('hex'),read=f=>readFileSync(resolve(root,f));
assert.equal(read('RUNTIME_COMMIT.txt').toString().trim(),pins.core);
const js=read('lifelens_core.js'),wasm=read('lifelens_core.wasm');assert.equal(h(js),pins.js);assert.equal(h(wasm),pins.wasm);
let net=0;globalThis.fetch=async()=>{++net;throw Error('No browser/network data should generate the fixture')};
globalThis.window=globalThis;globalThis.document={currentScript:null};
const {default:factory}=await import('data:text/javascript;base64,'+js.toString('base64'));
const m=await factory({wasmBinary:wasm,locateFile:p=>p});const c=new m.LifeLensWebClient(),replay=new m.LifeLensWebClient();
try{
 assert(c.newGame('17','',4));let start=JSON.parse(c.worldOverviewJson());assert.equal(start.livingResidents,4);
 const minute=3990, mid=3490;
 function advance(client,to){
   let t=JSON.parse(client.worldOverviewJson()).minute;
   while(t<to){client.runMinutes(Math.min(120,to-t));const next=JSON.parse(client.worldOverviewJson()).minute;assert(next>t&&next<=to);t=next;}
 }
 advance(c,mid);assert(replay.restoreSnapshotBase64(c.saveSnapshotBase64()));
 advance(c,minute);advance(replay,minute);
 const save=c.saveSnapshotBase64();assert.equal(save,replay.saveSnapshotBase64());
 const bytes=Buffer.from(save,'base64'), state=JSON.parse(c.worldOverviewJson());assert.equal(state.minute,3990);
 const readCore=client=>JSON.parse(client.civilizationWorldWindowJson(16,0,0,10));
 const real=readCore(c), actualSeed=String(state.seed??state.worldSeed??'17');
 assert.equal(actualSeed,'17');assert.equal(real.society.livingResidentCount,4);
 const visible=r=>{const first=new Map();for(const d of r.recentDiscoveries){const id=d.technique||d.factId;first.set(id,Math.min(first.get(id)??Infinity,Number(d.minute)||0));}return [...first].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([id])=>id);};
const pick=r=>r.technologyPopulation.find(x=>x.technology==='FiberCordage');
 const row=pick(real); const discoveries=real.recentDiscoveries.filter(x=>x.technique==='FiberCordage');
 assert.equal(row.livingKnowerCount,4);assert.equal(row.reproducibleKnowerCount,2);assert(discoveries.length&&visible(real).includes('FiberCordage'));
 assert.equal(c.saveSnapshotBase64(),save,'observer is read-only');
 assert.deepEqual(pick(JSON.parse(c.civilizationWorldWindowJson(16,100,-100,10))),row,'technology population is globally authoritative');
 assert.equal(net,0);const traced=[];
 for(let to=minute+1;to<=minute+120;to+=1){advance(c,to);const r=readCore(c); const v=pick(r);if(v.livingKnowerCount!==4||v.reproducibleKnowerCount!==2||r.society.livingResidentCount!==4||!visible(r).includes('FiberCordage'))break;traced.push(to)}
 assert.equal(h(bytes),'5b3751df151c6138e667fbcee25a4c373b0ed1f9b82092217f72ee82fa3f232b');assert.equal(bytes.length,288750);assert.equal(traced.at(-1),4110);
 const meta={kind:'untouched New Game via exact publicly served Core; no manually supplied relationship/knowledge/resources',seed:17,minute:3990,pins,sha:h(bytes),bytes:bytes.length,replay:true,readOnly:true,network:net,scope:{maxRecentDiscoveries:16,radiusChunks:10},observations:{living:real.society.livingResidentCount,known:row.livingKnowerCount,reproducible:row.reproducibleKnowerCount},discoveries,visibleOrder:visible(real),stableSampleThrough:traced.at(-1)??minute,sampledEveryMinutes:1};
 if(mode==='write')writeFileSync(resolve(out,'seed17-m3990.bin'),bytes,{flag:'wx'});
 writeFileSync(resolve(out,'seed17-m3990-proof.json'),JSON.stringify(meta,null,2)+'\n'); console.log(JSON.stringify(meta,null,2));
}finally{c.delete();replay.delete();}
