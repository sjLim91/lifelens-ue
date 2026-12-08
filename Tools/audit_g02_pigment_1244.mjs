import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';

// node g03-spring-canvas-proof.mjs <before checkout> <after checkout> <out dir>
const [before,after,out]=process.argv.slice(2).map(x=>path.resolve(x));
if(!before||!after||!out)throw new Error('expected baseline checkout, candidate checkout, and output directory');
const roots={before:path.join(before,'web/src'),after:path.join(after,'web/src')};
const spring={"x":1,"y":-2,"elevation01":0.482312,"waterKind":"Spring","waterFootprintRadiusCells":0.653703,"waterFootprintLinear":true,"salinity":"Fresh","waterAvailability":0.773418,"hasDownstream":true,"downstreamChunkX":1,"downstreamChunkY":-1,"biome":"Plains","moisture01":0.305548,"forestCoverage01":0.446478,"grassCoverage01":0.518453,"shrubCoverage01":0.669946,"rockCoverage01":0.348753,"wetlandCoverage01":0.125396};
const coast={"x":1,"y":-1,"elevation01":0.430897,"waterKind":"Coast","salinity":"Brackish","waterAvailability":1,"hasDownstream":false,"downstreamChunkX":0,"downstreamChunkY":0,"biome":"Coast","moisture01":0.305618,"forestCoverage01":0.168076,"grassCoverage01":0.373057,"shrubCoverage01":0.467334,"rockCoverage01":0.42964,"wetlandCoverage01":0.034862};
const driver=String.raw`
import * as before from '/before/render/field-terrain-compositor';
import * as after from '/after/render/field-terrain-compositor';
import * as pigmentOld from '/before/render/field-natural-art';
import * as pigmentNew from '/after/render/field-natural-art';
const recordedSpring=CFGSPRING,recordedCoast=CFGCOAST;
const base={waterKind:'None',elevation01:.55,biome:'Plains',moisture01:.30,
 grassCoverage01:.71,forestCoverage01:.20,rockCoverage01:.20,wetlandCoverage01:.20};
const N=240,P=16,W=N*2+P*2,H=N*2+P*2;
const render=(api,chunks)=>{
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 const origin=chunks[0];const minY=Math.min(...chunks.map(q=>q.y));
 const lookup=(x,y)=>chunks.find(q=>q.x===x&&q.y===y);
 const projection=(x,y)=>({x:P+(x-origin.x+.5)*N,y:P+(y-minY+.5)*N});
 const comp=new api.FieldTerrainCompositor(true);
 comp.beginFrame();
 for(const q of chunks)if(!comp.paint(ctx,'77',q,lookup,projection,()=>origin.elevation01))
  throw Error('compositor did not paint');
 const image=ctx.getImageData(0,0,W,H);comp.clear();return {image,lookup};
};
const distance=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
const paletteDelta=(p,s)=>distance(...s.map(c=>hex(p.fieldNaturalFloorColor(c))));
const pixel=(image,x,y)=>[...image.data.slice((y*W+x)*4,(y*W+x)*4+3)];
const check=(yes,label)=>{if(!yes)throw Error(label);};
const differences=(a,b)=>{
 let changed=0,max=0,alpha=0;
 for(let i=0;i<a.data.length;i+=4){
  const d=Math.max(...[0,1,2].map(k=>Math.abs(a.data[i+k]-b.data[i+k])));
  if(d>0)changed++;if(d>max)max=d;
  if(a.data[i+3]!==b.data[i+3])alpha++;
 }
 return {changed,max,alpha};
};
const crop=(img,w,h)=>{
 const c=document.createElement('canvas');c.width=w;c.height=h;
 c.getContext('2d').putImageData(img,-P,-P);
 return c.toDataURL('image/png').split(',')[1];
};
const band=(a,b,x,r)=> {
 let oldTotal=0,newTotal=0,delta=0,n=0;
 for(let y=P+8;y<P+N-8;y++)for(let i=1;i<=r;i++){
  const p=pixel(a,x-i,y),q=pixel(a,x+i-1,y),j=pixel(b,x-i,y),k=pixel(b,x+i-1,y);
  oldTotal+=distance(p,q);newTotal+=distance(j,k);
  delta+=distance(p,j)+distance(q,k);n++;
 }
 return {meanOldAcross:oldTotal/n,meanNewAcross:newTotal/n,meanAlteration:delta/(2*n)};
};
try {
 const pairs=[];const png={};
 for(const [name,key,cutoff] of [['forest','forestCoverage01',.60],
   ['rock','rockCoverage01',.65],['wet','wetlandCoverage01',.54]]){
  const pair=[{...base,x:0,y:0,[key]:cutoff-.0001},{...base,x:1,y:0,[key]:cutoff+.0001}];
  const a=render(before,pair),b=render(after,pair);
  const delta=differences(a.image,b.image);
  const baselinePaletteDelta=paletteDelta(pigmentOld,pair),candidatePaletteDelta=paletteDelta(pigmentNew,pair);
  let maxEdgeDifference=0;
  for(let j=0;j<=20;j++){
   const v=j/20,ga=after.fieldWorldGroundColor('77',0,0,1,v,b.lookup,undefined,true),
    gb=after.fieldWorldGroundColor('77',1,0,0,v,b.lookup,undefined,true);
   maxEdgeDifference=Math.max(maxEdgeDifference,distance(ga,gb));
  }
  check(baselinePaletteDelta>=5&&candidatePaletteDelta<=1,name+' threshold did not contract');
  check(delta.changed>N*N/20&&delta.alpha===0,name+' must affect color only');
  check(maxEdgeDifference<1e-9,name+' introduces a numerical seam');
  pairs.push({name,key,cutoff,baselinePaletteDelta,candidatePaletteDelta,delta,maxEdgeDifference,
   firstPixelBand:band(a.image,b.image,P+N,1),wideBand:band(a.image,b.image,P+N,10)});
  png[name+'-before']=crop(a.image,N*2,N);png[name+'-after']=crop(b.image,N*2,N);
 }
 const untouched=[];
 for(const [label,chunks] of [
  ['natural seed77 v4 Spring/Coast source coordinates from bd272a4', [recordedSpring,recordedCoast]],
  ['dry strong forest/ridge', [{...base,x:0,y:0,forestCoverage01:.89},{...base,x:1,y:0,rockCoverage01:.88}]],
  ['dry strong wet/mixed', [{...base,x:0,y:0,wetlandCoverage01:.83},{...base,x:1,y:0,forestCoverage01:.91,rockCoverage01:.93,wetlandCoverage01:.94}]],
 ]){
  // Full-canvas equality includes both real chunk profiles.
  const a=render(before,chunks),b=render(after,chunks),delta=differences(a.image,b.image);
  check(delta.changed===0&&delta.alpha===0,label+' changed');
  untouched.push({label,delta});
 }
 document.querySelector('pre').textContent=JSON.stringify({
  label:'Chromium real Canvas active field compositor (not full product, phone, or natural threshold prevalence)',
  syntheticBracket:'Same dry elevation/projected zoom (240 px/chunk); only selected coverage ±0.0001; one pair per material',
  naturalControl:'Recorded seed77 terrain classifications; control only, render projection is deliberately flat',
  pairs,untouched,png});
}catch(err){document.querySelector('pre').textContent=JSON.stringify({error:err.stack});}
`;
const probe=driver.replace('CFGSPRING',JSON.stringify(spring)).replace('CFGCOAST',JSON.stringify(coast));
const server=createServer((req,res)=>{
  try{
    const p=new URL(req.url,'http://127.0.0.1').pathname;
    if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><pre id="proof"></pre><script type="module" src="/proof.mjs"></script>');return;}
    if(p==='/proof.mjs'){res.setHeader('Content-Type','text/javascript');res.end(probe);return;}
    const found=p.match(/^\/(before|after)\/([-\w/]+(?:\.ts)?)$/);
    if(!found){res.writeHead(404).end();return;}
    const file=path.join(roots[found[1]],found[2].endsWith('.ts')?found[2]:found[2]+'.ts');
    const ts=fs.readFileSync(file,'utf8');
    res.setHeader('Content-Type','text/javascript');
    res.end(stripTypeScriptTypes(ts,{mode:'transform'}));
  }catch(err){res.writeHead(500).end(String(err));}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'lifelens-spring-chromium-'));
try{
  const args=['--headless','--disable-gpu','--no-sandbox','--disable-dev-shm-usage',
    '--user-data-dir='+profile,'--no-first-run','--dump-dom',
    'http://127.0.0.1:'+server.address().port+'/'];
  const chromium=spawn(process.env.LIFELENS_CHROMIUM||'chromium',args,{stdio:['ignore','pipe','pipe']});
  let html='',stderr='';
  chromium.stdout.on('data',x=>html+=x);
  chromium.stderr.on('data',x=>stderr=(stderr+x).slice(-1600));
  const timeout=setTimeout(()=>chromium.kill(),65000);
  const code=await new Promise((resolve,reject)=>{chromium.once('exit',resolve);chromium.once('error',reject);});
  clearTimeout(timeout);
  const encoded=html.match(/<pre id="proof">([\s\S]*?)<\/pre>/)?.[1];
  if(code||!encoded)throw Error('Chromium probe did not complete: '+code+' '+stderr);
  const result=JSON.parse(encoded.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'));
  if(result.error)throw Error(result.error);
  fs.mkdirSync(out,{recursive:true});
  for(const [name,b64] of Object.entries(result.png))fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(b64,'base64'));
  delete result.png;
  fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}finally{
  server.close();
  fs.rmSync(profile,{recursive:true,force:true});
}
