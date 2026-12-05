import assert from 'node:assert/strict';
import {planGroundAtlas as plan} from './atlas-layout.mjs';
let count=0;
const overlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
function checkCase(groups,options){
 const p=plan(groups,options);assert(p);
 assert.equal(p.slots.length,groups.length);assert.equal(p.bytes,p.width*p.height*4);
 for(const [i,a] of p.slots.entries()){
  assert(a.x>=0&&a.y>=0&&a.x+a.w<=p.width&&a.y+a.h<=p.height);
  for(const b of p.slots.slice(i+1))assert(!overlap(a,b));
 }
 count++;return p;
}
checkCase([{id:7,w:824,h:900},{id:1,w:824,h:911},{id:2,w:392,h:140}]);
assert.equal(checkCase([{id:7,w:112,h:56}],{}).bytes,112*56*4);
assert.equal(plan([{id:1,w:99,h:1}],{maxSide:98}),null);count++;
assert.equal(plan([{id:1,w:19,h:13}],{maxBytes:980}),null);count++;
assert.equal(plan([{id:1,w:9,h:2},{id:1,w:9,h:2}]),null);count++;
for(let j=0;j<128;j++){
 const g=Array.from({length:2+j%9},(_,id)=>({id,w:90+(j*29+id*179)%480,h:80+(j*35+id*59)%505}));
 const p=checkCase(g);
 assert.equal(JSON.stringify(p),JSON.stringify(plan(g.slice().reverse())));
}
console.log('terrain atlas layout: '+count+' passed');
