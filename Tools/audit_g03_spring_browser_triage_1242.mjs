import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';

// node g03-spring-canvas-proof.mjs <before checkout> <after checkout> <out dir>
const [before,after,out,rejected]=process.argv.slice(2).map(x=>path.resolve(x));
if(!before||!after||!out||!rejected)throw new Error('expected baseline checkout, candidate checkout, and output directory');
const roots={before:path.join(before,'web/src'),after:path.join(after,'web/src'),rejected:path.join(rejected,'web/src')};
const spring={"x":1,"y":-2,"elevation01":0.482312,"waterKind":"Spring","waterFootprintRadiusCells":0.653703,"waterFootprintLinear":true,"salinity":"Fresh","waterAvailability":0.773418,"hasDownstream":true,"downstreamChunkX":1,"downstreamChunkY":-1,"biome":"Plains","moisture01":0.305548,"forestCoverage01":0.446478,"grassCoverage01":0.518453,"shrubCoverage01":0.669946,"rockCoverage01":0.348753,"wetlandCoverage01":0.125396};
const coast={"x":1,"y":-1,"elevation01":0.430897,"waterKind":"Coast","salinity":"Brackish","waterAvailability":1,"hasDownstream":false,"downstreamChunkX":0,"downstreamChunkY":0,"biome":"Coast","moisture01":0.305618,"forestCoverage01":0.168076,"grassCoverage01":0.373057,"shrubCoverage01":0.467334,"rockCoverage01":0.42964,"wetlandCoverage01":0.034862};
const driver=String.raw`
import * as baseline from '/before/render/field-terrain-compositor';
import * as candidate from '/after/render/field-terrain-compositor';
import * as rejected from '/rejected/render/field-terrain-compositor';
const spring=CFGSPRING, coast=CFGCOAST;
const W=380,H=700,P=320,Pad=30;
const project=(x,y)=>({x:Pad+(x-spring.x+.5)*P,y:Pad+(y-spring.y+.5)*P});
const check=(ok,label)=>{if(!ok)throw new Error(label);};
const uv=(x,y)=>[(x+.5-Pad)/P,(y+.5-Pad)/P];
const create=(api,chunk,vector=true)=> {
  const c=document.createElement('canvas'); c.width=W;c.height=H;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  const comp=new api.FieldTerrainCompositor(true);
  const list=[chunk,coast];
  const lookup=(x,y)=>list.find(q=>q.x===x&&q.y===y);
  const elev=(x,y)=>lookup(x,y)?.elevation01??.48;
  const render=()=>{
    const fn=globalThis.Path2D,fill=ctx.fill;
    if(vector==='omitFill')ctx.fill=function(...args){if(!(args[0] instanceof fn))return fill.apply(this,args);};
    if(!vector)globalThis.Path2D=undefined;
    try{
      comp.beginFrame();
      ctx.clearRect(0,0,W,H);
      for(const q of list)check(comp.paint(ctx,'77',q,lookup,project,elev,list),'paint');
    }finally{
      if(!vector)globalThis.Path2D=fn;
      ctx.fill=fill;
    }
  };
  return {render,ctx,comp};
};
const once=(api,chunk,vector)=>{const c=create(api,chunk,vector);c.render();
  const out=c.ctx.getImageData(0,0,W,H);c.comp.clear();return out;};
const changed=(x,y,i)=>[0,1,2].some(k=>x.data[i+k]!==y.data[i+k]);
const noChange=(name,chunk,vector=true)=>{
  const a=once(baseline,chunk,vector),b=once(candidate,chunk,vector);
  let total=0;
  for(let i=0;i<a.data.length;i+=4)if(changed(a,b,i))++total;
  check(total===0,name+' regression '+total);
  return total;
};
function crop(img,beginX,beginY,w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');
  ctx.putImageData(img,-beginX,-beginY,beginX,beginY,w,h);
  return c.toDataURL('image/png').split(',')[1];
}
function ms(api){
  const bench=create(api,spring);
  for(let i=0;i<12;i++)bench.render();
  const samples=[];
  for(let i=0;i<7;i++){
    const start=performance.now();
    for(let j=0;j<24;j++)bench.render();
    samples.push((performance.now()-start)/24);
  }
  bench.comp.clear();return samples.sort((a,b)=>a-b);
}
try {
  const old=once(baseline,spring,true), next=once(candidate,spring,true);
  const rejectedWet=once(rejected,spring,true), rejectedRaster=once(rejected,spring,'omitFill');
  const correctedRaster=once(candidate,spring,'omitFill');
  const cnt={changed:0,insideWet:0,antiAliasBand:0,outsidePlus2Px:0,
    darkenedOutsidePlus2Px:0,dryChunkInteriorChanged:0,coastalTintDelta:0};
  const waterFor=(x,y)=>{
    const [u,v]=uv(x,y);
    return baseline.fieldInlandWaterClearance(spring,u,v);
  };
  const heat=new ImageData(W,H), outside=[];
  const cause={rejectedOutside:0,rejectedRasterOnly:0,rejectedOverlayChanged:0,correctedRasterChanged:0};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=(y*W+x)*4;
    const fixedChanged=changed(old,next,i), badChanged=changed(old,rejectedWet,i);
    if(changed(old,correctedRaster,i))++cause.correctedRasterChanged;
    if(!fixedChanged&&!badChanged)continue;
    if(fixedChanged){++cnt.changed;if(y>Pad+P+2)++cnt.dryChunkInteriorChanged;}
    if(waterFor(x,y)>=0){if(fixedChanged)++cnt.insideWet;heat.data.set([20,160,205,190],i);continue;}
    // Canvas antialiasing and intentional raster seam bleed can affect a
    // narrow edge band. Do not call those pixels changed dry terrain.
    let near=false;
    for(let dy=-2;dy<=2&&!near;dy++)for(let dx=-2;dx<=2&&!near;dx++){
      if(Math.hypot(dx,dy)<=2.01 && waterFor(x+dx,y+dy)>=0)near=true;
    }
    if(near){if(fixedChanged)++cnt.antiAliasBand;heat.data.set([235,186,36,205],i);continue;}
    const sum=(a)=>a.data[i]+a.data[i+1]+a.data[i+2];
    if(badChanged){
      ++cause.rejectedOutside;
      const overlay=changed(rejectedRaster,rejectedWet,i),raster=changed(old,rejectedRaster,i);
      if(overlay)++cause.rejectedOverlayChanged;
      if(raster&&!overlay)++cause.rejectedRasterOnly;
      outside.push({x,y,clearance:waterFor(x,y),overlay,raster,fixedChanged,darkened:sum(rejectedWet)<sum(old)});
      heat.data.set([245,42,56,255],i);
    }
    if(fixedChanged){++cnt.outsidePlus2Px; if(sum(next)<sum(old))++cnt.darkenedOutsidePlus2Px;heat.data.set([222,27,223,255],i);}
  }
  const [sx,sy]=[Math.floor(Pad+.518*P),Math.floor(Pad+.985*P)];
  const i=(sy*W+sx)*4;
  const rgba=img=>[...img.data.slice(i,i+4)];
  const oldAt=rgba(old),newAt=rgba(next);
  cnt.coastalTintDelta=(newAt[2]-newAt[0])-(oldAt[2]-oldAt[0]);
  check(cnt.insideWet>50,'no useful visible water change');
  const passesGate=cnt.outsidePlus2Px===0&&!cause.correctedRasterChanged&&cause.rejectedOutside>0&&cause.rejectedRasterOnly===cause.rejectedOutside&&!cause.rejectedOverlayChanged;
  check(!cnt.dryChunkInteriorChanged,'coast away from seam changed');
  check(cnt.coastalTintDelta>5,'wet margin did not become more readable');
  const controls={
    dry:noChange('dry',{...spring,waterKind:'None',waterFootprintRadiusCells:0}),
    establishedStream:noChange('Stream',{...spring,waterKind:'Stream'}),
    standingLake:noChange('Lake',{...spring,waterKind:'Lake',waterFootprintLinear:false,hasDownstream:false}),
    noFootprint:noChange('radius zero',{...spring,waterFootprintRadiusCells:0}),
    noPath2D:noChange('raster fallback',spring,false),
  };
  const [a,b]=[ms(baseline),ms(candidate)];
  document.querySelector('pre').textContent=JSON.stringify({
    label:'Chromium Canvas/Path2D module; flat projection, two real Core chunk classifications; not full site or mobile hardware',
    fixture:spring,coast,pixels:cnt,cause,outside,passesGate,controls,marginSample:{sx,sy,oldAt,newAt,clearance:waterFor(sx,sy)},
    renderMs:{baselineMedian:a[3],candidateMedian:b[3],baseline:a,candidate:b,batches:7,warmFrames:12,framesPerBatch:24},
    png:{heatmap:crop(heat,0,0,W,H),rejected:crop(rejectedWet,Pad+P/2-23,Pad+P/2-11,46,188),baseline:crop(old,Pad+P/2-23,Pad+P/2-11,46,188),
      candidate:crop(next,Pad+P/2-23,Pad+P/2-11,46,188)}
  });
}catch(err){document.querySelector('pre').textContent=JSON.stringify({error:err.stack});}
`;
const probe=driver.replace('CFGSPRING',JSON.stringify(spring)).replace('CFGCOAST',JSON.stringify(coast));
const server=createServer((req,res)=>{
  try{
    const p=new URL(req.url,'http://127.0.0.1').pathname;
    if(p==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><pre id="proof"></pre><script type="module" src="/proof.mjs"></script>');return;}
    if(p==='/proof.mjs'){res.setHeader('Content-Type','text/javascript');res.end(probe);return;}
    const found=p.match(/^\/(before|after|rejected)\/([-\w/]+(?:\.ts)?)$/);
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
  if(!result.passesGate)process.exitCode=1;
}finally{
  server.close();
  fs.rmSync(profile,{recursive:true,force:true});
}
