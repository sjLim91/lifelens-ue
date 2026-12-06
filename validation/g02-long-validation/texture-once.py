from pathlib import Path
root=Path('repo/web/src/render')
def edit(path,a,b):
 p=root/path
 s=p.read_text()
 assert s.count(a)==1,(path,a,s.count(a))
 p.write_text(s.replace(a,b))
(root/'field-g02-material-cache.ts').write_text('''// Bounded ownership protocol shared by both sides of the graphics worker.
export class FieldMaterialCache<T>{
 private readonly items=new Map<number,{bytes:number;value:T}>();
 bytes=0;
 get(id:number){
   const q=this.items.get(id);
   if(!q)return undefined;
   this.items.delete(id);this.items.set(id,q);
   return q;
 }
 add(id:number,bytes:number,value:T){
   const prior=this.items.get(id);
   if(prior){this.items.delete(id);this.bytes-=prior.bytes;}
   if(bytes<4||bytes>2*1024*1024)return;
   while(this.items.size>=64||this.bytes+bytes>2*1024*1024){
    const key=this.items.keys().next().value;
    if(key===undefined)break;
    const o=this.items.get(key)!;this.items.delete(key);this.bytes-=o.bytes;
   }
   this.items.set(id,{bytes,value});this.bytes+=bytes;
 }
 clear(){this.items.clear();this.bytes=0;}
}
''')
queue='field-g02-worker-queue.ts'
edit(queue,'export type FieldRasterRequest={','''import {FieldMaterialCache} from './field-g02-material-cache.ts';
export type FieldRasterRequest={qaTextureKey?:number;''')
edit(queue,' private worker?:Worker;',' private readonly qaSentMaterials=new FieldMaterialCache<true>();\n private worker?:Worker;')
edit(queue,'  this.failed=true;this.totals.failed++;','  this.qaSentMaterials.clear();this.failed=true;this.totals.failed++;')
edit(queue,'  try{this.worker.postMessage({id:j.id,...q},[q.texture.buffer,q.faces.buffer]);}','''  try{
    const key=q.qaTextureKey,info=(globalThis as any).__qaTextureWire;
    let buffer=q.texture;
    if(key!==undefined){
      const prior=this.qaSentMaterials.get(key);
      if(prior&&prior.bytes===q.texture.byteLength){
        buffer=new Uint8ClampedArray(0);if(info)info.receivedFromCache++;
      }else{
        buffer=q.texture.slice();
        this.qaSentMaterials.add(key,buffer.byteLength,true);
      }
    }
    if(info){info.sent++;info.bytes+=buffer.byteLength;info.faces+=q.faces.byteLength;info.peak=Math.max(info.peak,this.qaSentMaterials.bytes);}
    this.worker.postMessage({id:j.id,...q,texture:buffer},[buffer.buffer,q.faces.buffer]);
  }''')
preview='field-g02-preview.ts'
edit(preview,'faces:packed,texture:new Uint8ClampedArray(texture.data),bitmap:this.preferBitmap','''faces:packed,texture:this.qaTextureOnce?texture.data:new Uint8ClampedArray(texture.data),
       qaTextureKey:this.qaTextureOnce?this.identify(image):undefined,bitmap:this.preferBitmap''')
edit(preview,' stats={calls:',' private readonly qaTextureOnce=typeof location!==\'undefined\'&&new URLSearchParams(location.search).get(\'qaTextureOnce\')===\'1\';\n stats={calls:')
worker='field-g02-raster.worker.ts'
edit(worker,'const worker=globalThis','''import {FieldMaterialCache} from './field-g02-material-cache.ts';
const materials=new FieldMaterialCache<Uint8ClampedArray>();
const worker=globalThis''')
edit(worker,'    const start=performance.now(),rgba=rasterizeGround(e.data);','''    const start=performance.now();
    let input=e.data;
    const id=(input as Job&{qaTextureKey?:number}).qaTextureKey;
    if(id!==undefined){
      const bytes=input.textureW*input.textureH*4;
      if(input.texture.byteLength){
        if(input.texture.byteLength!==bytes)throw Error('graphics material size mismatch');
        materials.add(id,bytes,input.texture);
      }else{
        const prior=materials.get(id);
        if(!prior||prior.bytes!==bytes)throw Error('graphics material cache out of sync');
        input={...input,texture:prior.value};
      }
    }
    const rgba=rasterizeGround(input);''')
