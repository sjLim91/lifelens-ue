import fs from 'node:fs';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const rt=fs.readFileSync('runtime/RUNTIME_COMMIT.txt','utf8').trim();
const source=JSON.parse(fs.readFileSync('results/curved-native-source.json','utf8'));
assert.equal(rt,source.coreCommit);
const {default:factory}=await import('data:text/javascript;base64,'+fs.readFileSync('runtime/lifelens_core.js').toString('base64'));
const wasm=await factory({wasmBinary:fs.readFileSync('runtime/lifelens_core.wasm'),locateFile:x=>x});
assert(source.counts.fullPaths>0);
const picks=[
 {label:'valley-best',...source.chosen.valley[0]},
 {label:'valley-other',...source.chosen.valley.find(v=>v.worldSeed!==source.chosen.valley[0].worldSeed)},
 {label:'ridge-best',...source.chosen.ridge[0]},
 {label:'ridge-other',...source.chosen.ridge.find(v=>v.worldSeed!==source.chosen.ridge[0].worldSeed)},
 {label:'near-flat',kind:'control',worldSeed:'2711',x:-36,y:-32,u:.5,v:.5,chain:[]},
];
const saves=[];
for(const item of picks){
 const {label,kind,worldSeed,x,y,u,v,chain}=item;
 const core=new wasm.LifeLensWebClient();assert(core.newGame(worldSeed,'',4));
 const minute=JSON.parse(core.worldOverviewJson()).minute;
 const view=JSON.parse(core.terrainWindowJson(x,y,6));
 const samples=new Map(view.chunks.map(ch=>[ch.x+':'+ch.y,ch]));
 const src=(a,b)=>{
  const X=Math.floor(a+.5),Y=Math.floor(b+.5),ch=samples.get(X+':'+Y);
  assert(ch?.elevationSamples?.length===289);
  return ch.elevationSamples[Math.round((b+.5-Y)*16)*17+Math.round((a+.5-X)*16)];
 };
 const snapshotBase64=core.saveSnapshotBase64(), exactHeight=src(x+u-.5,y+v-.5);
 if(kind!=='control'){
  assert.equal(chain.length,7);
  const sign=kind==='valley'?1:-1;
  for(const band of chain){
   const [a,b,c,d,e,f,g]=band.s.map(([a,b],i)=>{const h=src(a,b);assert.equal(h,band.s[i][2]);return h;});
   const mid=(c+2*d+e)/4;
   assert(Math.min(sign*((a+b)/2-mid),sign*((f+g)/2-mid))>=.035);
  }
 }
 const range=kind==='control'?Math.max(...samples.get(x+':'+y).elevationSamples)-Math.min(...samples.get(x+':'+y).elevationSamples):item.range;
 saves.push({...item,exactHeight,angle:item.deg,range,minute,key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,snapshotBase64});
 core.delete();
}
fs.writeFileSync('results/broad-landform-saves.json',JSON.stringify(saves));
fs.writeFileSync('results/broad-landform-proof.json',JSON.stringify({core:rt,counts:source.counts,selected:saves.map(({snapshotBase64,...r})=>r)},null,2));
