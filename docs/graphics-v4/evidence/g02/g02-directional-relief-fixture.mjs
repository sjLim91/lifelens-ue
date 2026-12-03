import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const dir='runtime/';
const read=x=>fs.readFileSync(dir+x);
const coreCommit=read('RUNTIME_COMMIT.txt').toString().trim();
assert.equal(coreCommit,'bd272a4021204c6e47f418e84a9fd26f5c252342');
const {default:make}=await import('data:text/javascript;base64,'+read('lifelens_core.js').toString('base64'));
const wasm=await make({wasmBinary:read('lifelens_core.wasm'),locateFile:p=>p});

const sites=[{label:'ridge',worldSeed:'2',x:20,y:37,u:.625,v:.625,sha:'74acbd5c98f35a90ed39afa9ef86b3c1fd6c79e51a40c3f1338d145d67b4512f'},
 {label:'valley',worldSeed:'8',x:-14,y:-10,u:.3125,v:.625,sha:'5cc7e0835f0cba7c60488b1596b3feced013863683de33b3dd0beae61b485c35'}];
const emit=[],proof=[];
for(const site of sites){
 const {worldSeed,x,y,u,v,sha}=site,minute=510;
 const c=new wasm.LifeLensWebClient();assert(c.newGame(worldSeed,'',4));
 c.runMinutes(minute-JSON.parse(c.worldOverviewJson()).minute);
 const env=JSON.parse(c.dynamicEnvironmentJson(x,y)),terrain=JSON.parse(c.terrainWindowJson(x,y,4));
 const snapshotBase64=c.saveSnapshotBase64();
 assert.equal(createHash('sha256').update(Buffer.from(snapshotBase64,'base64')).digest('hex'),sha);
 const cell=terrain.chunks.find(q=>q.x===x&&q.y===y),h=(a,b)=>cell.elevationSamples[b*17+a];
 const gx=Math.round(u*16),gy=Math.round(v*16),center=h(gx,gy);
 const heights=[];
 for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++)heights.push(h(gx+i,gy+j));
 assert(cell.waterKind==='None'&&env.precipitationIntensity01===0&&env.visibility01>.85&&env.calendar.daylight01>.60);
 proof.push({...site,minute,curveX:center-(h(gx-4,gy)+h(gx+4,gy))*.5,curveY:center-(h(gx,gy-4)+h(gx,gy+4))*.5,range:Math.max(...heights)-Math.min(...heights),weather:env.precipitationType,daylight:env.calendar.daylight01,biome:cell.biome});
 emit.push({key:'active-world',schemaVersion:1,minute,savedAtWallMs:1,snapshotBase64,earthOrigin:null,...site});
 c.delete();
}
fs.writeFileSync('results/g02-directional-relief-saves-local.json',JSON.stringify(emit));
fs.writeFileSync('results/g02-directional-relief-fixtures-local.json',JSON.stringify({coreCommit,proof},null,2)+'\n');
console.log(JSON.stringify(proof));
