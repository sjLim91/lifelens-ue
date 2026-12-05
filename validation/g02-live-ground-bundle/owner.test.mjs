import assert from 'node:assert/strict';
import {createTerrainBundleOwner as owner} from './owner.mjs';
let n=0;
const f=(key,regions=[[0,8,8,3,5],[1,8,8,12,5]],materialVersion=1)=>({key,width:100,height:70,geometryVersion:1,materialVersion,payloadBytes:16,regions,payload:{}});
const handles=(r)=>r.map(region=>({region,bitmap:{width:region[1],height:region[2],closed:0,close(){this.closed++}}}));
function packet(j,items=handles(j.payload.regions)){return {...j,items};}
function setup(m={}){const jobs=[];return {jobs,q:owner({...m,send:j=>jobs.push(j)})};}
function test(action){action();n++;}
test(()=>{const {jobs,q}=setup();q.request(f('A'),0);const a=packet(jobs[0]);q.receive(a,10);assert.equal(q.get(),a.items);q.close();q.close();assert(a.items.every(x=>x.bitmap.closed===1));});
test(()=>{const {jobs,q}=setup();q.request(f('A'),0);const a=packet(jobs[0]);q.request(f('B'),1);assert.equal(q.get(),null);q.receive(a,2);assert(a.items.every(x=>x.bitmap.closed===1));const b=packet(jobs[1]);q.receive(b,3);assert.equal(q.get(),b.items);});
test(()=>{const {jobs,q}=setup();q.request(f('A'),0);const a=packet(jobs[0]);a.items.reverse();q.receive(a,2);assert.equal(q.get(),null);assert(a.items.every(x=>x.bitmap.closed===1));});
test(()=>{const {jobs,q}=setup();q.request(f('A'),0);const a=packet(jobs[0]);a.items[1].bitmap=a.items[0].bitmap;q.receive(a,2);assert.equal(q.get(),null);assert.equal(a.items[0].bitmap.closed,1);});
test(()=>{const {jobs,q}=setup({maxOutputBytes:30000});q.request(f('A',[[0,100,100,0,0]]),0);assert.equal(jobs.length,0);assert.equal(q.stats().rejectedBytes,1);});
test(()=>{const {jobs,q}=setup();q.request(f('A'),0);const a=packet(jobs[0]);q.receive(a,70);assert.equal(q.get(),null);assert(a.items.every(x=>x.bitmap.closed===1));});
test(()=>{const {jobs,q}=setup();q.request(f('A'),0);const a=packet(jobs[0]);q.receive(a,2);q.request(f('A',[[0,8,8,4,5],[1,8,8,12,5]]),3);assert.equal(q.get(),null);assert(a.items.every(x=>x.bitmap.closed===1));});
console.log('terrain bundle ownership: '+n+' passed');
