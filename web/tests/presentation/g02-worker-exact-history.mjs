import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const src=readFileSync(new URL('../../src/render/field-g02-worker-queue.ts',import.meta.url),'utf8')
 .replace('import.meta.url',"'file:///test.js'");
const code=stripTypeScriptTypes(src,{mode:'transform'}).replace(/^export /gm,'');
let worker, raf=0;
class Worker{
 constructor(){worker=this;}
 postMessage(data){this.data=data;}
 terminate(){}
 finish(bitmap){this.onmessage({data:{id:this.data.id,ms:1,bitmap}});}
}
const make=flag=>new Function('Worker','location','requestAnimationFrame','cancelAnimationFrame',
 code+'\nreturn new FieldG02WorkerQueue(0);')(Worker,{search:flag?'?g02workerlate=1':''},()=>++raf,()=>{});
const build=(w,h)=>()=>({w,h,originX:0,originY:0,textureW:8,textureH:8,faces:new Float64Array(12),texture:new Uint8ClampedArray(256),bitmap:true});
const bmp=(width,height)=>({width,height,closed:0,close(){this.closed++;}});
const rev={},other={};
{
 const q=make(true);q.setFrame('A',rev);
 q.offer('exact-A',32,32,build(32,32));
 q.setFrame('B',rev);const a=bmp(32,32);worker.finish(a);
 assert.equal(q.take('not-A'),undefined);
 q.setFrame('A',rev);assert.equal(q.take('exact-A').bitmap,a);assert.equal(a.closed,0);
}
{
 const q=make(true);q.setFrame('A',rev);
 q.offer('exact-A',32,32,build(32,32));
 q.setFrame('B',other);const a=bmp(32,32);worker.finish(a);
 assert.equal(a.closed,1);assert.equal(q.take('exact-A'),undefined);
}
{
 const q=make(false);q.setFrame('A',rev);
 q.offer('exact-A',32,32,build(32,32));
 q.setFrame('B',rev);const a=bmp(32,32);worker.finish(a);
 assert.equal(a.closed,1);assert.equal(q.take('exact-A'),undefined);
}
{
 const q=make(true);q.setFrame('A',rev);
 q.offer('large-A',1024,1024,build(1024,1024));const a=bmp(1024,1024);worker.finish(a);
 q.setFrame('B',rev);assert.equal(q.savedBytes,4*1024*1024);
 q.offer('large-B',1024,1024,build(1024,1024));const b=bmp(1024,1024);worker.finish(b);
 q.setFrame('C',rev);assert.equal(q.savedBytes,4*1024*1024);assert.equal(a.closed,1);
 q.dispose();assert.equal(b.closed,1);assert.equal(q.savedBytes,0);
}
console.log('늦은 지면 정확한 키, 새 월드 폐기, 메모리 상한과 그림 해제 검사 통과');
