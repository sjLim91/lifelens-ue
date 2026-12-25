import {readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import assert from'node:assert/strict';
const w=readFileSync(new URL('lifelens_core.wasm',import.meta.url)),j=readFileSync(new URL('lifelens_core.js',import.meta.url));const sha=b=>createHash('sha256').update(b).digest('hex');assert.equal(sha(w),'d4c31df25387f70c4ee3538a9a6a412972e76ba1b4c42d5a17e4a752d94ba29d');
const {default:init}=await import('data:text/javascript;base64,'+j.toString('base64'));const m=await init({wasmBinary:w,locateFile:n=>n}),c=new m.LifeLensWebClient();

const seed='18',src=readFileSync(new URL('seed18-m480.save',import.meta.url));c.newGame(seed,'',4);const fresh=c.saveSnapshotBase64(),r=new m.LifeLensWebClient();assert(r.restoreSnapshotBase64(src.toString('base64')));assert.equal(r.saveSnapshotBase64(),fresh);const a=JSON.parse(c.residentsJson()).residents[0],x=Math.floor(a.gridX/32),y=Math.floor(a.gridY/32);
const observations={};for(const [key,args] of [['residentsJson',[]],['civilizationWorldWindowJson',[0,x,y,2]],['terrainWindowJson',[x,y,2]],['dynamicEnvironmentJson',[x,y]]]){
const A=c[key](...args),B=r[key](...args);assert.equal(A,B);observations[key]={equal:true,sha:sha(Buffer.from(A))};}
r.delete();c.delete();console.log(JSON.stringify(observations,null,2));