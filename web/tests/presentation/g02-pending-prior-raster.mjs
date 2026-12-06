import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const file=readFileSync(new URL('../../src/render/field-g02-exact-raster.ts',import.meta.url),'utf8');
const at=new Function(stripTypeScriptTypes(file).replace(/^export /gm,'')+'\nreturn fieldBoundedPendingRasterPlacement')();
const image={},mesh={},axes=[243.2,0,0,205.4],pixel={x:10.5,y:10.5};
const r={image,mesh,axes,pixel,x:5,y:5,canvas:{width:260,height:190}};
let n=0;
for(const dx of [-97,-6.6,-2,0,.12,.25,.285,.48,1,1.2,97])for(const dy of [-97,-6.6,-2,0,.12,.25,.285,.48,1,1.2,97]){
 const shift=Math.max(Math.abs(dx-Math.round(dx)),Math.abs(dy-Math.round(dy)));
 const valid=shift>1e-7&&shift<=.28&&Math.abs(dx)<96&&Math.abs(dy)<96;
 const p={x:pixel.x+dx,y:pixel.y+dy};const x=r.x+dx,y=r.y+dy;
 const v=[x+4,y+4,x+256,y+186],f=[x+1,y+1,x+259,y+189];
 const res=at(r,image,mesh,axes,p,v,f);
 assert.equal(!!res,valid);
 assert.equal(at(r,{},mesh,axes,p,v,f),null);
 assert.equal(at(r,image,{},axes,p,v,f),null);
 assert.equal(at(r,image,mesh,[200,0,0,205.4],p,v,f),null);
 assert.equal(at(r,image,mesh,axes,p,[x-5,y,x+260,y+190],[x-10,y-10,x+270,y+200]),null);
 n+=5;
}
console.log('마른 지면 임시 그림의 위치와 잘림 검사 '+n+'건');
