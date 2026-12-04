import a from 'node:assert/strict';
import {fieldRadialGroundEnabled as on,fieldRadialGroundPigment as p} from '../../../repo/web/src/render/field-ground-pigment.ts';
a(on('?terrain=adaptive-g02&g02pigment=radial'));
for(const x of ['', '?terrain=adaptive-g02','?g02pigment=radial','?terrain=legacy&g02pigment=radial'])a.equal(on(x),false);
let min=1,max=-1;
for(let x=-81;x<=81;x++)for(let y=-10;y<=10;y++){
 const a0=p(x*.077,y*.082,143),a1=p(x*.077,y*.082,143);
 a.equal(a0,a1);a(a0>=-.5&&a0<=.5);min=Math.min(min,a0);max=Math.max(max,a0);
}
a(max-min>.25);
for(const x of [-18,-1,0,1,24]){
 a(Math.abs(p(x-1e-9,1.21,18)-p(x+1e-9,1.21,18))<1e-6);
 a(Math.abs(p(7.34,x-1e-9,18)-p(7.34,x+1e-9,18))<1e-6);
}
console.log('RADIAL_CONTRACT',JSON.stringify({min,max}));
