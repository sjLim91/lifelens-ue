import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
const samples=[],saves=new Map();
const tags=['dry-ridge-window','dry-valley-window'];
for(const worldSeed of ['2','8','12345']){
 const c=new wasm.LifeLensWebClient();assert(c.newGame(worldSeed,'',4));
 const minute=510;c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const snapshotBase64=c.saveSnapshotBase64();
 saves.set(worldSeed,{snapshotBase64,digest:createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex')});
 const visited=new Set();
 for(let y0=-45;y0<=45;y0+=9)for(let x0=-45;x0<=45;x0+=9){
  const terrain=JSON.parse(c.terrainWindowJson(x0,y0,4));
  for(const x of terrain.chunks){
   const k=x.x+':'+x.y;if(visited.has(k))continue;visited.add(k);
   if(x.waterKind!=='None'||(x.waterFootprintRadiusCells??0)>0||x.elevationSamples?.length!==289)continue;
   const rock=x.rockCoverage01??0, grass=x.grassCoverage01??0, forest=x.forestCoverage01??0;
   const hs=x.elevationSamples;const span=Math.max(...hs)-Math.min(...hs);
   const rough=Math.abs(hs[144]-.25*(hs[136]+hs[152]+hs[8]+hs[280]));
   samples.push({worldSeed,x:x.x,y:x.y,minute,rock,grass,forest,span,rough,biome:x.biome,elev:x.elevation01,min:Math.min(...hs),max:Math.max(...hs)});
  }
 }
 c.delete();
}
// The rendered camera looks along the world Y axis. Score actual profiles on
// three adjacent full rows, rather than only the highest pixel of one chunk.
const map=new Map(samples.map(r=>[r.worldSeed+':'+r.x+':'+r.y,r]));
const windows=[];
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
for(const c of samples){
 const matrix=[-1,0,1].map(y=>[-1,0,1].map(x=>map.get(c.worldSeed+':'+(c.x+x)+':'+(c.y+y))));
 if(matrix.flat().some(x=>!x))continue;
 const cover=mean(matrix.flat().map(x=>x.forest));
 if(cover>.62||matrix.flat().some(x=>x.forest>.88))continue;
 const rows=matrix.map(m=>mean(m.map(x=>x.elev)));
 const ridge=rows[1]-Math.max(rows[0],rows[2]);
 const valley=Math.min(rows[0],rows[2])-rows[1];
 const range=Math.max(...matrix.flat().map(x=>x.max))-Math.min(...matrix.flat().map(x=>x.min));
 windows.push({...c,cover,rows,ridge,valley,range,scoreFactor:(1-cover)**2});
}
const pick=k=>windows.filter(c=>c[k]>.024&&c.range>.08).sort((a,b)=>b[k]*b.scoreFactor-a[k]*a.scoreFactor)[0];
const selections=[pick('ridge'),pick('valley')];
assert(selections.every(Boolean),'no two positive dry multi-chunk landforms');
const records=selections.map((r,i)=>({...r,label:tags[i],u:.5,v:.5,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,...saves.get(r.worldSeed)}));
fs.writeFileSync('results/core-landscape-saves.json',JSON.stringify(records));
const data={coreCommit,dryChunksInspected:samples.length,eligibleWindows:windows.length,sites:records.map(({snapshotBase64,...v})=>v)};
fs.writeFileSync('results/core-landscape-proof.json',JSON.stringify(data,null,2));
console.log('G02_DRY_LANDFORMS '+JSON.stringify(data));
