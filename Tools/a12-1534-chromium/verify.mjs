export const pins=Object.freeze({
  base:'ff290afde5ff39eb4ec4f0c5541949eaa72dfc6b',baseCore:'ff290afde5ff39eb4ec4f0c5541949eaa72dfc6b',
  baseCoreTree:'a69f770dcbb21b3b201cddd8d10b9ef89ac2f965',
  candidate:'fa68b5cf9cd6f3654dab699a0ccd618ba03d111a',candidateCoreTree:'3fd1e4905580fd9be8662e1c0741c2addf447be5',
  archive:'dca8d2db93824925bf13c22edddd99636763cdda21e96f05fcc53171c4a1ae16',
  js:'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
  baseWasm:'d80981fb787ba64ecca841eccbc983459c66e1d9d524c6fbabb52f957eb1e342',
  candidateWasm:'408123a7edd2284dc6ef6aaeaa11ba52e3db66ae96accf658374fc8363a35008',
  a1:'4a9dbe6821c8624854825e05ae82bbdf1e13f78fde7db1dafc8689d4bb9a2c9c',
  a2:'41f8624dc29ed61c6a7e8e21728528c0f65198e9186074a52815169e5d043f07',
});
export function same(got,want,what){
  if(JSON.stringify(got)!==JSON.stringify(want))throw Error(what+': expected '+JSON.stringify(want)+', got '+JSON.stringify(got));
}
export async function digest(a){const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',a));return [...hash].map(v=>v.toString(16).padStart(2,'0')).join('');}
function savedBytes(s){return Uint8Array.from(atob(s),v=>v.charCodeAt(0));}
function encoded(bytes){return btoa(Array.from(bytes,v=>String.fromCharCode(v)).join(''));}
const allThree=[['1','2012615578341256997',720],['2','18295338810376189538',720],['3','4928219101529102472',720]];
const phases={a1:['Adult','Baby','Baby','Adult'],a2:['Adult','Adult','Baby','Adult']};
function view(c,minute){
 const prior=c.saveSnapshotBase64(),world=JSON.parse(c.worldOverviewJson()),rr=JSON.parse(c.residentsJson()).residents;
 const society=JSON.parse(c.civilizationWorldWindowJson(0,0,0,0)).society;
 same(world.worldSeed,'17','actual seed');same(world.minute,minute,'actual world minute');same(rr.length,4,'all actual residents');
 same(c.saveSnapshotBase64()===prior,true,'read-only projection');
 const membership=rr.flatMap(r=>r.memories.filter(m=>m.what==='institution:1'&&m.where==='society-organization'
   &&m.who===r.id&&m.sourceCharacter===r.id&&m.witnessed&&m.source==='DirectWitness').map(m=>{
   const ids=m.tags.filter(tag=>/^fact:[1-9][0-9]*$/.test(tag));same(ids.length,1,'exact original fact ID metadata');
   same(m.tags.includes('direct-witness'),true,'actual self witness, not capability or hearsay');
   return [r.id,ids[0].slice(5),m.minute];
 })).sort((a,b)=>a[0].localeCompare(b[0]));
 const institution=society.institutions.find(i=>i.kind==='ProductionNetwork');
 if(!institution)throw Error('missing actual ProductionNetwork Core projection');
 return {minute,lifeStages:rr.map(r=>r.lifeStage),roles:society.residents.map(r=>[r.residentId,r.role]),institution,membership};
}
async function stateSummary(b64){const buf=savedBytes(b64);return {bytes:buf.length,sha256:await digest(buf)};}
export async function verify(factory,data,build=null){
 const target=build?.head??pins.candidate;
 const targetWasm=build?.wasmSha256??pins.candidateWasm;
 if(!/^[0-9a-f]{40}$/.test(target)||!/^[0-9a-f]{64}$/.test(targetWasm))throw Error('exact candidate head and WASM hash required');
 const {baselineBinary,candidateBinary,a1,a2}=data;
 for(const [name,bytes] of Object.entries({baseWasm:baselineBinary,candidateWasm:candidateBinary,a1,a2}))
  same(await digest(bytes),name==='candidateWasm'?targetWasm:pins[name],name+' immutable input hash');
 const [A,B]=await Promise.all([baselineBinary,candidateBinary].map(wasmBinary=>factory({wasmBinary,locateFile:p=>p})));
 const cases=[];let historical;
 for(const [name,input] of Object.entries({a1,a2})){
  for(const [arm,M] of [['baseline',A],['candidate',B]]){
   const c=new M.LifeLensWebClient(),r=new M.LifeLensWebClient();
   try{
    same(c.restoreSnapshotBase64(encoded(input)),true,'native-origin canonical transport accepted by product WASM');
    const start=view(c,719);same(start.lifeStages,phases[name],'exact controlled age strata');
    same(start.roles.slice(0,3).map(s=>s[1]),['Forager','Forager','Forager'],'role-only count not the member count');
    same(start.membership,[],'no pre-seeded production joins');
    same(start.institution.active,arm==='baseline'||name==='a2','network status from current eligibility');
    same(start.institution.evidenceCount,arm==='baseline'?3:name==='a1'?1:2,'evidence count vs role classification');
    c.runMinutes(1);
    const after=view(c,720), saved=c.saveSnapshotBase64();
    same(after.membership,arm==='baseline'?allThree:name==='a1'?[]:allThree.slice(0,2),'new exact member IDs/time');
    same(r.restoreSnapshotBase64(saved),true,'same product WASM reopening');
    same(r.saveSnapshotBase64()===saved,true,'same backend byte equality');
    same(view(r,720).membership,after.membership,'same member identities after reopen');
    if(name==='a1'&&arm==='baseline')historical=saved;
    cases.push({name,arm,start,after,reopen:true,final:await stateSummary(saved)});
   }finally{c.delete();r.delete();}
  }
 }
 const migrated=new B.LifeLensWebClient();
 try{
   same(migrated.restoreSnapshotBase64(historical),true,'actual old baseline-generated WASM state accepted by candidate');
   same(migrated.saveSnapshotBase64()===historical,true,'cross product, same WASM backend checkpoint preserved byte for byte');
   const before=view(migrated,720);
   same(before.membership,allThree,'all historical direct witness IDs/minutes preserved');
   same(before.institution.active,false,'history does not resurrect eligibility');
   migrated.runMinutes(360);
   const after=view(migrated,1080);
   same(after.membership,allThree,'historical membership identities stable at the next tick');
   return {scope:'controlled official product WASM bridge, not unseeded demographic induction or React browser UI',
     baseline:pins.base,candidate:target,cases,historical:{before,after,reopen:true,initial:await stateSummary(historical),final:await stateSummary(migrated.saveSnapshotBase64())}};
 }finally{migrated.delete();}
}

