import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const load=(name)=>readFileSync(new URL('../../src/render/'+name+'.ts',import.meta.url),'utf8');
const code=stripTypeScriptTypes(load('field-ground-noise-cache')).replace('export function','function');
const make=new Function(code+'\nreturn makeFieldGroundNoiseCache')();
const visual=load('field-scene-clarity').split('export function fieldVisualUnit(')[1].split('\n}\n')[0];
const stable=load('isometric-natural-presentation').split('export function stableNatureUnit(')[1].split('\n}\n')[0];
const compute=new Function(stripTypeScriptTypes('function stableNatureUnit('+stable+'\n}\nfunction fieldVisualUnit('+visual+'\n}')+'\nreturn fieldVisualUnit')();
let calculated=0;
const cache=make((...v)=>{calculated++;return compute(...v);});
let samples=0;
for(const seed of ['1','12345','18446744073709551615','한글:시드','12345']){
 for(let x=-35;x<19;x++)for(let y=-31;y<36;y++)for(const salt of [702,703]){
  for(const [u,v] of [[x,y],[x+1,y],[x,y+1],[x+1,y+1]]){
   assert.equal(cache(seed,u,v,salt),compute(seed,u,v,salt));
   samples++;
  }
 }
 for(const q of [0,-0,2.5,NaN,Infinity,-Infinity,2147483647,2147483648,-2147483648,-2147483649]){
  for(const salt of [702,703,704]){
   assert.equal(cache(seed,q,q,salt),compute(seed,q,q,salt));samples++;
  }
 }
 // Negative coordinates with the same low bucket bits still cannot alias.
 for(const x of [-8192,0,8192,-8192]){
  assert.equal(cache(seed,x,17,702),compute(seed,x,17,702));samples++;
 }
}
assert(calculated<samples*.55,'인접 격자의 실제 재사용이 충분하지 않습니다.');
console.log('연속 지면 격자 '+samples+'건 완전 일치, 원본 계산 '+calculated+'건');
