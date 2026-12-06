import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const t=readFileSync(new URL('../../src/render/field-g02-exact-raster.ts',import.meta.url),'utf8');
const fn=new Function(stripTypeScriptTypes(t).replace(/^export /gm,'')+'\nreturn fieldExactRasterPlacement')();
const image={},mesh={},axes=[245.2,0,0,205.6],pixel={x:121.125,y:-27.375};
const old={image,mesh,axes,pixel,x:102,y:-40,canvas:{width:300,height:260}};
let tested=0;
for(let dx=-20;dx<=20;dx++)for(let dy=-20;dy<=20;dy++){
 const now={x:pixel.x+dx,y:pixel.y+dy}, x=102+dx,y=-40+dy;
 assert.deepEqual(fn(old,image,mesh,axes,now,[x+1,y+3,x+292,y+240]),{x,y});
 assert.equal(fn(old,image,mesh,axes,now,[x-1,y,x+300,y+260]),null);
 assert.equal(fn(old,image,mesh,axes,{x:now.x+.125,y:now.y},[x,y,x+300,y+260]),null);
 assert.equal(fn(old,{},mesh,axes,now,[x,y,x+300,y+260]),null);
 assert.equal(fn(old,image,{},axes,now,[x,y,x+300,y+260]),null);
 assert.equal(fn(old,image,mesh,[250,0,0,205.6],now,[x,y,x+300,y+260]),null);
 tested+=6;
}
assert.equal(fn(old,image,mesh,axes,{x:NaN,y:0},[0,0,30,30]),null);
console.log('그림 재방문 위치·잘림·재질 계약 '+tested+'건 통과');
