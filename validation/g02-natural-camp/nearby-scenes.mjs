import fs from 'node:fs';
const base=new URL(process.env.RUNTIME_BASE??'../built/web/dist/runtime/',import.meta.url);
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync(new URL('lifelens_core.js',base)).toString('base64'));
const runtime=await factory({wasmBinary:fs.readFileSync(new URL('lifelens_core.wasm',base)),locateFile:x=>x});
const seed=process.argv[2]||'2';
const c=new runtime.LifeLensWebClient();
if(!c.newGame(seed,'',4))throw Error('cannot create neutral world');
const overview=()=>JSON.parse(c.worldOverviewJson());
const lim=Number(process.env.MAX_MINUTE??5760);
const targets=process.env.MILESTONES?.split(',').map(Number)??[2040,3480,4260];
if(!targets.every((m,i)=>Number.isSafeInteger(m)&&m>0&&(i===0||m>targets[i-1])))throw Error('ordered minute milestones required');
for(const target of targets.filter(m=>m<=lim)){
 c.runMinutes(target-overview().minute);
 const residents=JSON.parse(c.residentsJson()).residents;
 const pos=residents.filter(r=>r.alive!==false&&r.hasPosition).map(r=>[r.gridX,r.gridY]);
 const generic=JSON.parse(c.civilizationWorldJson(8));
 const {settlements=[],facilities=[]}=generic;
 const mini=facilities.map(f=>({kind:f.kind,state:f.state,status:f.status,x:f.gridX,y:f.gridY}));
 console.log(JSON.stringify({seed,target,minute:overview().minute,position:pos,settlements:settlements.map(s=>({active:s.active,kind:s.kind,x:s.gridX,y:s.gridY})),facilities:mini,fields:Object.keys(generic)}));
 if(mini.length){
  fs.writeFileSync('natural-'+seed+'-'+target+'.json',JSON.stringify({seed,target,snapshotBase64:c.saveSnapshotBase64(),overview:overview(),mini,settlements,pos}));
 }
}
c.delete();
