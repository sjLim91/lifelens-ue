import assert from 'node:assert/strict';
import test from 'node:test';
import {createFrameQueue} from './frame-owner.mjs';
const req=(key,geometryVersion=1,materialVersion=2)=>({key,width:200,height:100,geometryVersion,materialVersion,payload:{},payloadBytes:2000});
const reply=r=>{
 const bmp={width:r.width,height:r.height,closes:0,close(){this.closes++;}};
 return {...r,bitmap:bmp};
}
test('same camera gets exact image; different pose, size or mesh cannot consume it',()=>{
 const sent=[];const q=createFrameQueue({send:r=>sent.push(r)});
 const a=req('a');q.request(a,0);assert.equal(q.get(a),null);
 const res=reply(sent[0]);q.receive(res,10);
 assert.equal(q.get(a),res.bitmap);
 assert.equal(q.get(req('a',5)),null);
 assert.equal(q.get({...a,width:100}),null);
 assert.equal(q.request(a,11),1);
 assert.equal(sent.length,1);
 q.request(req('b'),12);assert.equal(res.bitmap.closes,1);assert.equal(q.get(a),null);
 q.close();assert.equal(res.bitmap.closes,1);
});
test('backlog is one active plus latest; never show old result after A→B→A',()=>{
 const sent=[];const q=createFrameQueue({send:r=>sent.push(r)});
 const a=req('a');q.request(a,0);q.request(req('b'),1);q.request(a,2);
 const old=reply(sent[0]);q.receive(old,3);
 assert.equal(old.bitmap.closes,1);assert.equal(q.get(a),null);
 assert.deepEqual(sent.map(x=>x.key),['a','a']);
 assert.notEqual(sent[0].epoch,sent[1].epoch);
 const latest=reply(sent[1]);q.receive(latest,4);assert.equal(q.get(a),latest.bitmap);
});
test('wrong epoch, material mismatch, and mismatching backing size are rejected',()=>{
 const sent=[];const q=createFrameQueue({send:r=>sent.push(r)});
 const a=req('a');q.request(a,0);
 const unknown=reply({...sent[0],epoch:200});q.receive(unknown,2);
 assert.equal(unknown.bitmap.closes,1);assert.equal(q.stats().active,1);
 const bad=reply({...sent[0],materialVersion:99});q.receive(bad,3);
 assert.equal(bad.bitmap.closes,1);assert.equal(q.get(a),null);
 const b=req('b');q.request(b,4);const size=reply(sent[1]);size.bitmap.width=123;
 q.receive(size,5);assert.equal(size.bitmap.closes,1);assert.equal(q.get(b),null);
});
test('timeout stops worker and late reply closes without superseding fallback',()=>{
 const sent=[];let stop=0;
 const q=createFrameQueue({send:r=>sent.push(r),stop:()=>stop++,softDeadline:17});
 const a=req('a');q.request(a,0);q.request(req('b'),1);q.expire(19);
 const old=reply(sent[0]);q.receive(old,20);
 assert.equal(old.bitmap.closes,1);assert.equal(q.stats().broken,true);assert.equal(stop,1);assert.equal(q.stats().inputBytes,0);
 q.close();assert.equal(stop,1);
});
test('revision and byte caps never admit superseded or oversized buffers',()=>{
 const sent=[];const q=createFrameQueue({send:r=>sent.push(r),maxInput:6000});
 q.request(req('a'),0);q.request({...req('b'),payloadBytes:7000},1);
 assert.equal(q.stats().latest,null);
 q.request(req('c'),2);q.invalidate();
 const a=reply(sent[0]);q.receive(a,3);assert.equal(a.bitmap.closes,1);assert.equal(q.stats().inputBytes,0);
 assert.equal(sent.length,1);
});
test('deterministically interleave 1,000 camera/geometry changes and validate ownership',()=>{
 const sent=[];const q=createFrameQueue({send:r=>sent.push(r),softDeadline:5000});
 let index=0,last;
 const pictures=[];
 for(let t=0;t<1000;t++){
  last=req(String(t%7),t%11,t%13);q.request(last,t);
  if(index<sent.length&&t%3===0){
   const x=reply(sent[index++]);pictures.push(x.bitmap);q.receive(x,t+1);
   const bmp=q.get(last);
   if(bmp){
    assert.equal(x.key,last.key);assert.equal(x.materialVersion,last.materialVersion);assert.equal(x.geometryVersion,last.geometryVersion);
    assert.equal(bmp,x.bitmap);
   }
  }
  assert.ok(q.stats().inputBytes<=4000);
 }
 q.close();
 assert.ok(pictures.every(b=>b.closes===1));
});
