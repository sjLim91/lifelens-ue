import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});

const label=process.env.SOAK_SCENE??'open-valley';
assert(['open-valley','open-ridge'].includes(label));
const minute=510,kind=label.split('-')[1];
const sites=[],cores=new Map();
for(const [seed,centers] of [
 ['2',[[-37,37],[-23,21],[16,35],[-41,25],[24,-24]]],
 ['17',[[-42,42],[-30,30],[21,-20],[36,12],[-24,-24]]],
 ['29',[[-33,-35],[-24,13],[16,-38],[-35,14],[40,18]]],
 ['193',[[30,-15],[21,-6],[-38,29],[-28,-24],[24,24]]],
 ['211',[[31,23],[21,-6],[-38,29],[-28,-24],[0,36]]],
 ['509',[[36,-35],[19,23],[-24,12],[-12,-36],[25,39]]],
]){
 const c=new wasm.LifeLensWebClient();assert(c.newGame(seed,'',4));c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);cores.set(seed,c);
 const map=new Map;
 for(const [x,y] of centers){const w=JSON.parse(c.terrainWindowJson(x,y,6));for(const q of w.chunks)map.set(q.x+':'+q.y,q);}
 const sample=(x,y)=>{
  const cx=Math.floor(x+.5),cy=Math.floor(y+.5),c=map.get(cx+':'+cy);
  if(!c||!c.elevationSamples||c.elevationSamples.length!==289||['Ocean','Lake','Coast'].includes(c.waterKind))return null;
  const i=Math.round((x-cx+.5)*16),j=Math.round((y-cy+.5)*16);
  return c.elevationSamples[j*17+i];
 };
 for(const c of map.values()){
   if(c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0||c.forestCoverage01>.78)continue;
   const sector=[];
   for(let yy=-2;yy<=2;yy++)for(let xx=-3;xx<=3;xx++){
     const q=map.get((c.x+xx)+':'+(c.y+yy));if(q)sector.push(q);
   }
   if(sector.length!==35)continue;
   const dry=sector.filter(q=>q.waterKind==='None').length;
   if(dry<32)continue;
   const surrounding=sector.reduce((s,q)=>s+q.forestCoverage01,0)/sector.length;
   if(surrounding>.43||c.forestCoverage01>.36)continue;
   for(const u of [.25,.5,.75])for(const v of [.25,.5,.75]){
     const x=c.x+u-.5,y=c.y+v-.5;
     const strips=[-.1875,0,.1875].map(dx=>Array.from({length:13},(_,n)=>sample(x+dx,y+(n-6)*.1875)));
     if(strips.flat().some(x=>x===null||!Number.isFinite(x)))continue;
     const profile=strips[0].map((_,i)=>(strips[0][i]+strips[1][i]+strips[2][i])/3);
     const center=profile[6],l=(profile[0]+profile[1])/2,r=(profile[11]+profile[12])/2;
     const side=kind==='valley'?[l-center,r-center]:[center-l,center-r],relief=Math.min(...side);
     if(relief<.10)continue;
     const s=(kind==='valley'?1:-1);
     let backtrack=0;for(let j=0;j<6;j++){backtrack+=Math.max(0,s*(profile[j+1]-profile[j]));backtrack+=Math.max(0,s*(profile[11-j]-profile[12-j]));}
     const score=relief-.75*backtrack-Math.abs(side[0]-side[1])*.15;
     if(score>.055)sites.push({weighted:score-(surrounding*.29+c.forestCoverage01*.14),surrounding,dry,worldSeed:seed,x:c.x,y:c.y,u,v,relief,profile,score,side,biome:c.biome,forest:c.forestCoverage01,exactHeight:sample(x,y)});
   }
 }
}
sites.sort((a,b)=>b.weighted-a.weighted||b.score-a.score);
console.log('G02_MULTI_CHUNK_SHAPE_SEARCH '+JSON.stringify({kind,qualified:sites.length,sites:sites.slice(0,4)}));
const p=sites[0];assert(p,'no broad real shape available');assert(!['8','12345'].includes(p.worldSeed),'not independent of baseline fixtures');
const c=cores.get(p.worldSeed),snapshotBase64=c.saveSnapshotBase64(),digest=createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex');
const proof={...p,label,minute,digest,coreCommit};
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify([{...proof,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64}]));
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify(proof,null,2));
for(const s of cores.values())s.delete();
