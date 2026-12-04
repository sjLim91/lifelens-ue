import assert from 'node:assert/strict';
import {readAdjacentFieldTerrain} from '../../../repo/web/src/runtime/field-terrain-rebase.ts';
const seed='2';const center=[8,9];const r=10;
function full(x,y,r){
 return {available:true,centerChunkX:x,centerChunkY:y,radiusChunks:r,worldSeed:seed,
   chunks:Array.from({length:(r*2+1)**2},(_,i)=>{const a=x-r+i%(r*2+1),b=y-r+Math.floor(i/(r*2+1));return{x:a,y:b,heightData:[a*17+b,a-b]};}),
   humanTraces:{events:[{view:[x,y,r]}]},wildlife:{animals:[{observer:[x,y,r]}]}};
}
const into=[9,10];
const fixture=()=>full(...center,r);
const traces=(x,y,r)=>{const f=full(x,y,r);return{available:true,centerChunkX:x,centerChunkY:y,radiusChunks:r,humanTraces:f.humanTraces,wildlife:f.wildlife};};
const tests=[];
function t(name,fn){fn();tests.push(name);}
function out(prior=fixture(),xy=into,radius=r,useSeed=seed,window=full,tail=traces){
 return readAdjacentFieldTerrain(prior,...xy,radius,useSeed,window,tail);
}
for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])t('adjacent-'+dx+':'+dy,()=>{
 const pos=[center[0]+dx,center[1]+dy];let narrow=0,dynamic=0;
 const prior=fixture(),original=JSON.stringify(prior);
 assert.deepEqual(out(prior,pos,r,seed,(...a)=>{narrow++;assert.equal(a[2],1);return full(...a);},(...a)=>{dynamic++;return traces(...a);}),full(...pos,r));
 assert(narrow>0 && narrow<=24);assert.equal(dynamic,1);assert.equal(JSON.stringify(prior),original);
});
const never=()=>assert.fail('unexpected Core call for an unsupported previous observation');
t('same-center',()=>assert.equal(out(fixture(),center,r,seed,never,never),null));
t('far-center',()=>assert.equal(out(fixture(),[11,9],r,seed,never,never),null));
t('different-radius',()=>assert.equal(out(fixture(),into,r+1,seed,never,never),null));
t('different-seed',()=>assert.equal(out(fixture(),into,r,'999',never,never),null));
t('unavailable-prior',()=>assert.equal(out({...fixture(),available:false},into,r,seed,never,never),null));
t('prior-field-changed',()=>assert.equal(out({...fixture(),unrecognizedFutureBiome:{}},into,r,seed,never,never),null));
t('missing-chunk-array',()=>assert.equal(out({...fixture(),chunks:undefined},into,r,seed,never,never),null));
t('duplicate-prior',()=>{const f=fixture();f.chunks[1]=f.chunks[0];assert.equal(out(f,into,r,seed,never,never),null);});
t('late-missing-source-strip',()=>assert.equal(out(fixture(),into,r,seed,(...a)=>({...full(...a),chunks:[]}),never),null));
t('unknown-source-strip-field',()=>assert.equal(out(fixture(),into,r,seed,(...a)=>({...full(...a),unrecognizedFutureBiome:0}),never),null));
t('dynamic-fallback',()=>assert.equal(out(fixture(),into,r,seed,full,(...a)=>({...traces(...a),wildlife:undefined})),null));
t('dynamic-wrong-window',()=>assert.equal(out(fixture(),into,r,seed,full,(...a)=>({...traces(...a),centerChunkX:99})),null));
console.log(JSON.stringify({check:'G02_ADJACENT_UNIT',cases:tests,n:tests.length,sourceOnly:true}));
