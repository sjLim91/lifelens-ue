import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const src=readFileSync(new URL('../../src/render/field-g02-projected-vertices.ts',import.meta.url),'utf8');
const make=new Function(stripTypeScriptTypes(src).replace(/^export /gm,'')+'\nreturn fieldProjectionInputs')();
const u={u:0,v:0,h:0},m={u:-0,v:0,h:0},h={u:0,v:0,h:.1};
const edges=make([[u,m,h],[{...m},{...u},{...h}]]);
assert.equal(edges.vertices.length,3);
assert.deepEqual(Array.from(edges.indices),[0,1,2,1,0,2]);
const faces=[];
const vertex=(i,j)=>({u:i/16,v:j/16,h:((i*127+j*487)%160)/160});
for(let j=0;j<16;j++)for(let i=0;i<16;i++){
 faces.push([vertex(i,j),vertex(i+1,j),vertex(i+1,j+1)],[vertex(i,j),vertex(i+1,j+1),vertex(i,j+1)]);
}
const data=make(faces);
assert.equal(data.vertices.length,289);
assert.equal(data.indices.length,1536);
let count=0;
for(const scale of [.65,1.25,2.3,3.25])for(const width of [412,915,1830])for(const origin of [-35.22,0,413.51]){
 const p=({u,v,h})=>({x:origin+u*width*scale,y:.25+v*.77*width*scale-(h-.5)*1.3*width*scale});
 const projected=data.vertices.map(p);
 assert.deepEqual(Array.from(data.indices,i=>projected[i]),faces.flat().map(p));
 count+=data.indices.length;
}
console.log('실제 지형 투영 순서 '+count+'건 일치, 청크 정점 연산 1536→289');
