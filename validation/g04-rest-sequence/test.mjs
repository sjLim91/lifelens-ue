import assert from 'node:assert/strict';
import {FieldRestSequence} from './field-rest-sequence.ts';
const q=new FieldRestSequence();
const state={id:'1',generation:1,now:0,x:22,y:29,pose:'idle',adult:true,facing:'W',layReady:true,wakeReady:true};
const s=(now,pose,more={})=>q.frame({...state,now,pose,...more});
assert.equal(s(0,'idle'),null);
assert.deepEqual(s(16,'sleep'),{kind:'lay',row:2,column:0,phase:0,scale:1.60/1.13});
const b=s(416,'sleep');assert.equal(b.column,8);assert.equal(b.scale,1);
assert.equal(s(446,'sleep'),null);
for(let t=746;t<7000;t+=300)assert.equal(s(t,'sleep'),null);
assert.equal(s(6900,'sleep'),null);
assert.equal(s(6916,'idle').kind,'wake');
assert.equal(s(7300,'idle').column,8);
assert.equal(s(7346,'idle'),null);
assert.equal(s(7350,'sleep',{layReady:false}),null);
assert.equal(s(7370,'sleep'),null,'no delayed start out of a Core edge');
assert.equal(s(7375,'idle',{generation:2}),null,'world switch cannot be a wake edge');
assert.equal(s(7390,'sleep',{generation:2,x:23}),null,'walking to a changed ground point');
assert.equal(s(7395,'sleep',{id:'2',adult:false}),null);
assert.equal(q.size,1);q.retain(new Set());assert.equal(q.size,0);
console.log('G04_REST_STATE combined visual branch guard passed');

const yaw=new FieldRestSequence(true);
for(const facing of ['S','SW','W','NW','N','NE','E','SE']){
 yaw.reset();
 const a=(now,pose,extra={})=>yaw.frame({...state,now,pose,facing,...extra});
 assert.equal(a(0,'idle'),null);
 const lay=a(16,'sleep');
 assert.equal(lay.kind,'lay');assert.equal(lay.row,['S','SW','W','NW','N','NE','E','SE'].indexOf(facing));
 assert.equal(a(447,'sleep'),null);
 assert.equal(a(480,'idle').row,lay.row);
 yaw.reset();a(0,'idle');
 assert.equal(a(16,'sleep',{facing:facing==='S'?'E':'S'}),null,'heading changes must not pick an atlas with the wrong idle endpoint');
}
console.log('G04 Rest heading guard passed for all eight visual directions');

