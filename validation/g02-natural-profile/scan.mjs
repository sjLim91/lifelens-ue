import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});


const candidates=[];let scanned=0,dry=0;
for(const seed of ['2','8','12345','193']){
 const c=new wasm.LifeLensWebClient();c.newGame(seed,'',4);
 c.runMinutes(510-JSON.parse(c.worldOverviewJson()).minute);
 const seen=new Set();
 for(const y of [-36,-24,-12,0,12,24,36])for(const x of [-36,-24,-12,0,12,24,36]){
   const terrain=JSON.parse(c.terrainWindowJson(x,y,6));
   for(const q of terrain.chunks){
     const key=q.x+':'+q.y;if(seen.has(key))continue;seen.add(key);scanned++;
     const z=q.elevationSamples;if(z?.length!==289||!z.every(Number.isFinite)||q.waterKind!=='None'||(q.waterFootprintRadiusCells??0)>0)continue;
     dry++;
     if((q.forestCoverage01??0)>.72)continue;
     const at=(a,b)=>z[b*17+a];
     const range=Math.max(...z)-Math.min(...z);
     if(range<.07)continue;
     for(let j=4;j<=12;j++)for(let i=4;i<=12;i++){
       const av=k=>(at(i-1,k)+at(i,k)+at(i+1,k))/3;
       const current=av(j),back=av(j-4),front=av(j+4);
       const ridge=current-Math.max(back,front),valley=Math.min(back,front)-current;
       if(Math.max(ridge,valley)<.025)continue;
       const span=[back,current,front];
       const folds=[j-3,j-2,j-1,j,j+1,j+2].filter(n=>-(av(n+1)-av(n))*16>0.77/1.30).length;
       const kind=ridge>valley?'ridge':'valley';
       const relief=Math.max(ridge,valley);
       // Search for coherent profiles spanning 8 subtiles; never multiply or change height.
       const score=relief*(1+.13*folds)*Math.pow(1-(q.forestCoverage01??0),.45);
       if(score>.018)candidates.push({kind,seed,x:q.x,y:q.y,u:i/16,v:j/16,relief,folds,score,span,range,forest:q.forestCoverage01??0,gridE:[i,j],biome:q.biome});
     }
   }
 }
 c.delete();
}
const chosen=[];
for(const k of ['ridge','valley']){
 const ranked=candidates.filter(x=>x.kind===k).sort((a,b)=>b.score-a.score);
 const used=new Set();const selected=[];
 for(const q of ranked){const k=q.seed+':'+q.x+':'+q.y;if(used.has(k))continue;used.add(k);selected.push(q);if(selected.length===12)break;}
 console.log('G02_PROFILE_POOL '+JSON.stringify({kind:k,weightedSamples:ranked.length,picked:selected.length,highest:selected[0]?.score??null}));
 chosen.push(...selected);
}
fs.writeFileSync('results/strong-profiles.json',JSON.stringify(chosen,null,2));
console.log('G02_NATURAL_PROFILE_SEARCH '+JSON.stringify({scanned,dry,candidates:candidates.length,top:['ridge','valley'].flatMap(k=>chosen.filter(x=>x.kind===k).slice(0,2))}));

assert(['ridge','valley'].every(k=>chosen.some(x=>x.kind===k)),'no profiles were found even for diagnostic selection');
