import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const rt=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(rt,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const W=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const windows=[[-36,-36],[-36,36],[36,36],[36,-36],[22,11],[-24,-12],[-10,30],[15,-17]];
const seeds=['43','137','509','1009','1777','2711'];
const list={valley:[],crest:[],flat:[]};const seen={valley:[],crest:[]};const nearest={valley:null,crest:null};
const means=a=>a.reduce((x,y)=>x+y,0)/a.length;
const round=x=>+x.toFixed(6);
const minute=510;
let inspected=0;
for(const seed of seeds){
 const c=new W.LifeLensWebClient(); assert(c.newGame(seed,'',4));
 c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const map=new Map;
 for(const [x,y] of windows){
  const w=JSON.parse(c.terrainWindowJson(x,y,7));
  for(const q of w.chunks)map.set(q.x+':'+q.y,q);
 }
 const sample=(x,y)=>{
   const cx=Math.floor(x+.5),cy=Math.floor(y+.5),q=map.get(cx+':'+cy);
   if(q?.waterKind!=='None'||q.waterFootprintLinear||q.waterFootprintRadiusCells>0||q.elevationSamples?.length!==289)return null;
   const j=Math.round(16*(y-cy+.5)),i=Math.round(16*(x-cx+.5));
   const v=q.elevationSamples[j*17+i];return Number.isFinite(v)?v:null;
 };
 const snap=c.saveSnapshotBase64();
 for(const q of map.values()){
  if(!sample(q.x,q.y))continue;
  const area=[];
  for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)area.push(map.get((q.x+dx)+':'+(q.y+dy)));
  if(area.some(x=>!x)||means(area.map(x=>x.forestCoverage01))>.57)continue;
  for(const angle of [0,45,90,135]){
   const a=angle*Math.PI/180, cs=Math.cos(a),sn=Math.sin(a);
   const quant=x=>Math.round(x*16)/16;
   const bands=[-1.5,-.75,0,.75,1.5].map(dx=>Array.from({length:17},(_,k)=>{
    const t=(k-8)*.25;
    return sample(quant(q.x+dx*cs-t*sn),quant(q.y+dx*sn+t*cs));
   }));
  if(bands.some(row=>row.some(v=>v===null)))continue;
  inspected++;
  const range=Math.max(...bands.flat())-Math.min(...bands.flat());
  const middle=bands.map(r=>means(r.slice(7,10))),levelVar=Math.max(...middle)-Math.min(...middle);
  const sides=bands.map((r,j)=>[means(r.slice(0,4))-middle[j],means(r.slice(-4))-middle[j]]);
  const weakestValley=Math.min(...sides.flat()),weakestCrest=-Math.max(...sides.flat());
  const forest=means(area.map(x=>x.forestCoverage01)),rock=means(area.map(x=>x.rockCoverage01));
  const common={worldSeed:seed,x:q.x,y:q.y,u:.5,v:.5,minute,angle,exactHeight:sample(q.x,q.y),forest:round(forest),rock:round(rock),range:round(range),levelVar:round(levelVar),biome:q.biome,bands:bands.map(r=>r.map(round)),sides:sides.map(r=>r.map(round)),snapshotBase64:snap};
  seen.valley.push(weakestValley);seen.crest.push(weakestCrest);
  for(const [k,value] of [['valley',weakestValley],['crest',weakestCrest]])if(!nearest[k]||value>nearest[k].score)nearest[k]={...common,score:value,qualifiedShape:false};
  if(weakestValley>.035)list.valley.push({...common,score:weakestValley-levelVar*.25-forest*.02});
  if(weakestCrest>.035)list.crest.push({...common,score:weakestCrest-levelVar*.25-forest*.02});
  if(angle===0&&range<.048&&forest<.43)list.flat.push({...common,score:-range});
 } }
 c.delete();
}
const saves=[];const proof={core:rt,seeds,scanWindows:windows.length*seeds.length,inspected,qualified:{},bestVerifiedThere:{valley:round(Math.max(...seen.valley)),crest:round(Math.max(...seen.crest))},shapeThreshold:.035};
for(const [label,a] of Object.entries(list)){
 proof.qualified[label]=a.length;
 a.sort((x,y)=>y.score-x.score);
 const best=a.length?{...a[0],qualifiedShape:true}:nearest[label];
 if(!best)continue;
 const {snapshotBase64,...v}=best;
 const digest=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
 saves.push({key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64,digest,label,...v});
}
// Known steep dry anchor used as a positive geometric control, not generated scenery.
const rockCore=new W.LifeLensWebClient();assert(rockCore.newGame('193','',4));
rockCore.runMinutes(minute-JSON.parse(rockCore.worldOverviewJson()).minute);
const rockTile=JSON.parse(rockCore.terrainWindowJson(-40,35,1)).chunks.find(t=>t.x===-40&&t.y===35);
assert(rockTile?.waterKind==='None'&&rockTile.elevationSamples?.length===289&&rockTile.rockCoverage01>.6);
const rockState=rockCore.saveSnapshotBase64(),rockElev=rockTile.elevationSamples;
saves.push({key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64:rockState,
 digest:createHash('sha256').update(Buffer.from(rockState,'base64')).digest('hex'),label:'steep-control',
 exactHeight:rockElev[144],angle:null,worldSeed:'193',x:-40,y:35,u:.5,v:.5,minute,qualifiedShape:false,
 range:Math.max(...rockElev)-Math.min(...rockElev),rock:rockTile.rockCoverage01});
rockCore.delete();
fs.writeFileSync('results/broad-landform-saves.json',JSON.stringify(saves));
fs.writeFileSync('results/broad-landform-proof.json',JSON.stringify({...proof,selected:saves.map(({snapshotBase64,...rest})=>rest)},null,2));
console.log(JSON.stringify({...proof,selected:saves.map(({snapshotBase64,bands,...r})=>r)}));
