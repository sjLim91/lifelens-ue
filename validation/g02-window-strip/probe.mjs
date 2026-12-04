import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const coreCommit=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});


const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const encode=v=>JSON.stringify(canon(v));
const key=(x,y)=>x+':'+y;
const sites=[['ridge-east','2',-33,26,1,0,16,510],['ridge-south','2',-33,26,0,1,16,530],['valley-west','12345',-35,-31,-1,0,10,510],['coast-north','2',16,35,0,-1,8,840],['coast-diagonal','2',17,35,1,-1,8,975]];
const out=[];
for(const [label,seed,x,y,dx,dy,r,minute] of sites){
 const c=new wasm.LifeLensWebClient();assert(c.newGame(seed,'',4));
 c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const sample=(x,y,r)=>JSON.parse(c.terrainWindowJson(x,y,r));
 const old=sample(x,y,r),nx=x+dx,ny=y+dy;
 assert(old.available&&old.worldSeed===seed);
 const t=performance.now(),full=sample(nx,ny,r),fullMs=performance.now()-t;
 assert(full.available&&full.centerChunkX===nx&&full.centerChunkY===ny);
 const keys=new Set();
 for(let j=ny-r;j<=ny+r;j++)for(let i=nx-r;i<=nx+r;i++)keys.add(key(i,j));
 const retained=new Map(old.chunks.filter(c=>keys.has(key(c.x,c.y))).map(c=>[key(c.x,c.y),c]));
 const missing=[...keys].filter(k=>!retained.has(k)),calls=[];
 const start=performance.now();
 for(const k of missing){
  if(retained.has(k))continue;
  const [gx,gy]=k.split(':').map(Number),x2=gx+(dy!==0?1:0),y2=gy+(dx!==0&&dy===0?1:0);
  const small=sample(x2,y2,1);
  assert(small.available&&small.worldSeed===full.worldSeed);
  calls.push([x2,y2,small.chunks.length]);
  for(const q of small.chunks){const k=key(q.x,q.y);if(keys.has(k)&&!retained.has(k))retained.set(k,q);}
 }
 const traces=JSON.parse(c.humanTracesWindowJson(nx,ny,r)),chunks=[...retained.values()].sort((a,b)=>a.y-b.y||a.x-b.x);
 const combined={available:true,centerChunkX:nx,centerChunkY:ny,radiusChunks:r,worldSeed:seed,chunks,humanTraces:traces.humanTraces,wildlife:traces.wildlife};
 const mergeMs=performance.now()-start,bad=[];
 for(const q of full.chunks){
   const m=retained.get(key(q.x,q.y));
   if(!m){bad.push([q.x,q.y,['MISSING']]);continue;}
   const fields=[...new Set([...Object.keys(q),...Object.keys(m)])].filter(f=>encode(q[f])!==encode(m[f]));
   if(fields.length)bad.push([q.x,q.y,fields]);
 }
 out.push({label,seed,minute,r,missing:missing.length,calls,fullCount:full.chunks.length,mergedCount:retained.size,
   fullMs,mergeMs,exact:encode(full)===encode(combined),chunksExact:!bad.length,tracesExact:encode(full.humanTraces)===encode(combined.humanTraces),animalsExact:encode(full.wildlife)===encode(combined.wildlife),
   unknownFull:Object.keys(full).filter(k=>!(k in combined)),orderExact:full.chunks.every((x,i)=>x.x===chunks[i]?.x&&x.y===chunks[i]?.y),bad:bad.slice(0,20),badCount:bad.length});
 c.delete();
}
fs.writeFileSync('results/reconstructed-terrain.json',JSON.stringify(out,null,2));
console.log('G02_CORE_WINDOW_STRIP '+JSON.stringify(out.map(x=>({...x,calls:x.calls.length}))));
assert(out.every(x=>x.missing>0&&x.calls.length>0),'must exercise actual new perimeter');
assert(out.every(x=>x.exact),'do not adopt strip reuse without equivalent Core output');
