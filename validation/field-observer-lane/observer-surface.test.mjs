import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ObserverSurfaceReceiver,packObserverPacket} from './observer-surface.ts';

const chunk=(x,y)=>({x,y,elevation01:.55,biome:'TemperateForest'});
const view=(x,y,{seed='12345',minute=15100,changed=true,available=true,trace='workbench',radius=8}={})=>({
 overview:{worldSeed:seed,minute},centerX:x,centerY:y,terrainStaticChanged:changed,
 terrain:{worldSeed:seed,centerChunkX:x,centerChunkY:y,radiusChunks:radius,available,
   chunks:available?[chunk(x,y)]:[],humanTraces:{total:1,entries:[{id:trace}]}},
 residents:[{id:'observed-resident'}],
});

test('keeps the same authoritative terrain chunks while applying new minute and trace',()=>{
 const receiver=new ObserverSurfaceReceiver();receiver.begin(1);
 const a=view(-25,-18);
 const initial=receiver.accept(1,structuredClone(packObserverPacket(a)));
 const b=view(-25,-18,{minute:15103,changed:false,trace:'furnace'});
 const wire=packObserverPacket(b);assert(!Object.hasOwn(wire.terrain,'chunks'));
 const seen=receiver.accept(1,structuredClone(wire));
 assert.deepEqual(seen,b);assert.equal(seen.terrain.chunks,initial.terrain.chunks);
 assert.equal(seen.overview.minute,15103);
});

test('rejects out-of-date epoch, a different world, or a wrong camera window',()=>{
 const receiver=new ObserverSurfaceReceiver();
 receiver.begin(1);receiver.accept(1,packObserverPacket(view(-25,-18)));
 const delta=packObserverPacket(view(-25,-18,{changed:false}));
 assert.throws(()=>receiver.accept(1,packObserverPacket(view(-26,-18,{changed:false}))));
 assert.throws(()=>receiver.accept(1,packObserverPacket(view(-25,-18,{changed:false,radius:9}))));
 assert.throws(()=>receiver.accept(1,packObserverPacket(view(-25,-18,{changed:false,seed:'2'}))));
 receiver.begin(2);assert.throws(()=>receiver.accept(1,delta));assert.throws(()=>receiver.accept(2,delta));
 assert.throws(()=>receiver.begin(2));
 assert.deepEqual(receiver.accept(2,packObserverPacket(view(-26,-18,{seed:'2'}))).terrain.chunks,[chunk(-26,-18)]);
});

test('does not paint stale terrain on an unavailable new window or accept missing geometry',()=>{
 const receiver=new ObserverSurfaceReceiver();receiver.begin(1);
 const steady=receiver.accept(1,packObserverPacket(view(-25,-18)));
 const unavailable=view(-28,-18,{changed:false,available:false});
 assert.deepEqual(receiver.accept(1,packObserverPacket(unavailable)),unavailable);
 const again=receiver.accept(1,packObserverPacket(view(-25,-18,{changed:false})));
 assert.equal(again.terrain.chunks,steady.terrain.chunks);
 assert.throws(()=>receiver.accept(1,{...again,terrainStaticChanged:true,terrain:{...again.terrain,chunks:[]}}));
});
