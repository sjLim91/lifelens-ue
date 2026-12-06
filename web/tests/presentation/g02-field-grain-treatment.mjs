import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const src=readFileSync(new URL('../../src/render/field-grain-treatment.ts',import.meta.url),'utf8');
const code=stripTypeScriptTypes(src).replace(/^export /gm,'');
const {fieldAngledGroundGrain:color,fieldGroundGrainExposure:opacity}=new Function(code+'\nreturn {fieldAngledGroundGrain,fieldGroundGrainExposure}')();
const o=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
let wet=0,shared=0;
for(const [x,y] of o)for(let i=0;i<=100;i++){
 const p=i/100,u=x===1?1:x===-1?0:p,v=y===1?1:y===-1?0:p;
 assert.equal(opacity(u,v,[[x,y]]),0);
 assert(opacity(u,v,[[x,y],...o])===0);wet++;
}
assert.equal(opacity(.5,.5,o),1);
const h=(x,y,s)=>Math.sin(x*1.1+y*2.7+s)*.5;
for(let cx=-80;cx<80;cx+=3)for(let cy=-80;cy<80;cy+=7)for(let v=0;v<=1;v+=.0625){
 const y=cy+v-.5,left=cx+1-.5,right=cx+1+0-.5,broad=h(left,y,7);
 const x=color(left,y,7,broad,h),z=color(right,y,7,broad,h);
 assert.equal(x,z);assert(Number.isFinite(x)&&Math.abs(x)<=19);shared++;
}
console.log('물가 경계 '+wet+'건 영향 없음, 공유 지면 '+shared+'건 일치');
