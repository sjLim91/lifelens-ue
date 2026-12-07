import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {FieldG02Ground as Original} from './original-height.mjs';
import {FieldG02Ground as Revised} from './revised-height.mjs';
globalThis.window=globalThis;
globalThis.document={currentScript:null};
const raw=await fs.readFile('runtime/lifelens_core.js');
const {default:factory}=await import('data:text/javascript;base64,'+raw.toString('base64'));
const wasm=await factory({wasmBinary:await fs.readFile('runtime/lifelens_core.wasm'),locateFile:x=>x});
for(const [seed,cx,cy,minute] of [['12345',-35,-31,510],['2',16,35,840]]){
 const core=new wasm.LifeLensWebClient();
 assert(core.newGame(seed,'',4));
 core.runMinutes(minute-JSON.parse(core.worldOverviewJson()).minute);
 const chunks=JSON.parse(core.terrainWindowJson(cx,cy,8)).chunks;
 const index=new Map(chunks.map(c=>[c.x+':'+c.y,c]));
 const lookup=(x,y)=>index.get(x+':'+y);
 const a=new Original(true,false,false,0,true,true,true),b=new Revised(true,false,false,0,true,true,true);
 let state=9876;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const points=[[0,0],[0,1],[1,1],[1,0],[NaN,.4],[-Infinity,.7],[Infinity,-1],[-.01,.9]];
 for(let y=0;y<=16;y++)for(let x=0;x<=16;x++){
   points.push([x/16,y/16],[(x+1e-10)/16,(y-1e-10)/16]);
   points.push([(x+.426)/16,(y+.426+1e-10)/16]);
 }
 for(let i=0;i<200;i++)points.push([rand(),rand()]);
 let checked=0,detailed=0;
 for(const c of chunks)for(const [u,v] of points){
  const probe=(p)=>{
   try{return p.sample(c,lookup,u,v,false);}
   catch(error){if(Number.isNaN(u)&&error instanceof TypeError)return 'NaN-input-error';throw error;}
  };
  const aa=probe(a),bb=probe(b);
  assert(Object.is(aa,bb),JSON.stringify({seed,x:c.x,y:c.y,u,v,aa,bb}));
  checked++;if(typeof aa==='number')detailed++;
 }
 assert(detailed>10000);
 const rows=[[],[]];
 for(let t=0;t<10;t++)for(const arm of(t%2?[1,0]:[0,1])){
  const p=arm?b:a;
  const start=performance.now();let sig=0;
  for(const c of chunks)for(let i=points.length-200;i<points.length;i++){
   const [u,v]=points[i];sig+=p.sample(c,lookup,u,v,false)??0;
  }
  assert(Number.isFinite(sig));
  if(t>=2)rows[arm].push(performance.now()-start);
 }
 const medians=rows.map(x=>{x.sort((a,b)=>a-b);return (x[3]+x[4])/2});
 console.log('G02_HEIGHT_LOOKUP '+JSON.stringify({seed,checked,detailed,medianMsBeforeAfter:medians}));
 core.delete();
}
