import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chromeLog=await fs.open((process.env.SOAK_RESULT||'results/soak-fast.json')+'.chrome.log','w');
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore',chromeLog.fd,chromeLog.fd]});
let launchError;
chrome.on('error',error=>{launchError=error;});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page,dbg,lastDiscovery;
for(let i=0;i<420&&!page;i++){
 if(launchError)throw launchError;
 if(chrome.exitCode!==null || chrome.signalCode!==null)throw Error('Chrome stopped before discovery: '+chrome.exitCode+'/'+chrome.signalCode);
 try{
   const port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);
   assert(Number.isInteger(port)&&port>0,'Chrome-owned CDP port');
   dbg='http://127.0.0.1:'+port;
   const list=await fetch(dbg+'/json/list',{signal:AbortSignal.timeout(2000)}).then(r=>r.json());
   page=list.find(x=>x.type==='page'&&x.webSocketDebuggerUrl);
 }catch(error){lastDiscovery=String(error);}
 if(!page)await delay(100);
}
if(!page)console.error('Chrome discovery:',lastDiscovery);
assert(page,'CDP page');console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable'); await call('Performance.enable',{timeDomain:'timeTicks'});
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));

const mode=process.env.SOAK_MODE||'baseline';
const cast=process.env.CAST_VARIANT==='cast';
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===(process.env.SOAK_SCENE||'ridge'));
assert(save&&Number.isFinite(save.exactHeight));
// Center the real elevated point instead of centering a fictitious flat base.
const focusZ=((save.v-.5)-(save.exactHeight-.5)*1.30/.77)*8;
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};'});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(save)});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02motion=fast&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'+'&g02pigment=radial'+(mode==='overlay'?'&g02ground=detail':mode==='fallback'?'&g02ground=detail&qafaildetail=1':cast?'&qaCastDepth=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${focusZ})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
async function groundProof(){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround(),full:p.canvasImage()};
 })()`);
 const png=frame.image;delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);frame.full=hash(frame.full);
 return frame;
}
const report=[];
function seamSummary(mesh){
 const {triangles,width,height,rgba,drawn}=mesh;
 const routes={}, adaptive=new Set(drawn);
 const edges=new Map();
 let pairCount=0, maxLockDelta=0, tested=0, zero=0, low=0,strong=0,maxResidual=0;
 const points=[];
 const composite=(x,y)=>{
  const i=(Math.floor(y)*width+Math.floor(x))*4,a=rgba[i+3]/255;
  return [137,168,133].map((b,k)=>b+(rgba[i+k]-b)*a);
 };
 const coord=(cx,cy,p)=>[(cx+p.u).toFixed(8),(cy+p.v).toFixed(8)].join(',');
 for(const t of triangles)for(let i=0;i<3;i++){
  let a=t.points[i],b=t.points[(i+1)%3];
  if(!((a.u===b.u&&(a.u===0||a.u===1))||(a.v===b.v&&(a.v===0||a.v===1))))continue;
  let ka=coord(t.x,t.y,a),kb=coord(t.x,t.y,b);
  if(ka>kb){[ka,kb]=[kb,ka];[a,b]=[b,a];}
  const key=ka+'|'+kb, owner=t.x+':'+t.y;
  if(!edges.has(key))edges.set(key,[]);
  edges.get(key).push({owner,a:a.screen,b:b.screen});
 }
 for(const entries of edges.values()){
  const a=entries[0],b=entries.find(x=>x.owner!==a.owner);
  if(!b)continue;
  pairCount++;
  const route=String(Number(adaptive.has(a.owner))+Number(adaptive.has(b.owner)));
  const type=routes[route]??={samples:0,low:0,strong:0};
  maxLockDelta=Math.max(maxLockDelta,Math.hypot(a.a.x-b.a.x,a.a.y-b.a.y),Math.hypot(a.b.x-b.b.x,a.b.y-b.b.y));
  for(const u of [.25,.5,.75]){
   const x=Math.floor(a.a.x+(a.b.x-a.a.x)*u),y=Math.floor(a.a.y+(a.b.y-a.a.y)*u);
   if(x<2||y<2||x>=width-2||y>=height-2)continue;
   tested++;type.samples++;
   const alpha=rgba[(y*width+x)*4+3]; if(alpha===0)zero++; if(alpha<254){low++;type.low++;}
   if(alpha<254&&x>=4&&y>=4&&x<width-4&&y<height-4){
    const dx=a.b.x-a.a.x,dy=a.b.y-a.a.y,len=Math.hypot(dx,dy)||1;
    const ox=2*dy/len,oy=-2*dx/len;
    const [p,m,n]=[composite(x+.5,y+.5),composite(x+.5-ox,y+.5-oy),composite(x+.5+ox,y+.5+oy)];
    const residual=Math.max(...p.map((v,k)=>Math.max(0,Math.min(m[k],n[k])-v,v-Math.max(m[k],n[k]))));
    if(residual>=12){strong++;type.strong++;}
    maxResidual=Math.max(maxResidual,residual);
    points.push({x,y,alpha,residual:+residual.toFixed(2),route,owners:[a.owner,b.owner]});
   }
  }
 }
 return {pairCount,maxLockDelta,tested,zero,low,width,height,strong,maxResidual,routes,ranked:points.sort((a,b)=>b.residual-a.residual).slice(0,12)};
}
// Reconstruct elevation from the verified horizontal projection and
// measure only triangles that intersect the clipped screen bounds.
function projectionStats({triangles,view,width,height,center,yCenter,projectionDepth}){
 const tile=Math.max(16,Math.min(view.width*.49,view.height*.35)*view.zoom);
 const depth=projectionDepth*tile, commonDepth=.77*tile, heightScale=1.30*tile;
 const visible=triangles.filter(({points:p})=>
   !p.every(q=>q.screen.x<0)&&!p.every(q=>q.screen.x>width)&&
   !p.every(q=>q.screen.y<0)&&!p.every(q=>q.screen.y>height));
 const normal=[], rises=[], relativeDepth=[], visibleElevations=[];
 const z=(f,d)=>-(d.screen.y-(f.y-yCenter+d.v)*depth)/heightScale;
 let folded=0;
 for(const f of visible){
   const [a,b,c]=f.points;
   const d=(b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
   const q=(b.screen.x-a.screen.x)*(c.screen.y-a.screen.y)-
     (b.screen.y-a.screen.y)*(c.screen.x-a.screen.x);
   if(Math.abs(d)<1e-10)continue;
   const ratio=q/(d*tile*commonDepth);
   if(ratio<=0)folded++;
   normal.push(ratio);
   const e=[z(f,a),z(f,b),z(f,c)];
   visibleElevations.push(...e);
   const rise=(Math.max(...e)-Math.min(...e))*heightScale;
   rises.push(rise);
   const vSpan=Math.max(a.v,b.v,c.v)-Math.min(a.v,b.v,c.v);
   if(vSpan>0)relativeDepth.push(rise/(vSpan*depth));
 }
 const quant=(a,t)=>{const b=a.toSorted((x,y)=>x-y);return b.length?+b[Math.round((b.length-1)*t)].toFixed(3):null};
 const beds=visibleElevations.reduce((r,h)=>[Math.min(r[0],h),Math.max(r[1],h)],[Infinity,-Infinity]);
 return {projectionDepth,tile:+tile.toFixed(3),visibleFaces:normal.length,folded,ratioP05:quant(normal,.05),
   ratioP95:quant(normal,.95),riseP50px:quant(rises,.5),riseP95px:quant(rises,.95),
   reliefToDepthP95:quant(relativeDepth,.95),relativeHeightSpan:visibleElevations.length?+(beds[1]-beds[0]).toFixed(4):null};
}
for(const [w,h] of [[412,915],[915,412]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(w,h));await delay(350);
 for(const [zoom,x,z,next] of [.88,1.62,2.3,3.6].map(zoom=>[zoom,(save.u-.5)*8,focusZ,0])){
  const priorSurface=(await ev('__g04ContactProbe.groundDetailProof()?.painted??0'));
  const priorTrace=(await ev('__g04ContactProbe.groundDetailProof()?.steps.length??0'));
  await ev(`__g04ContactProbe.reset(${save.x+next},${save.y});__g04ContactProbe.pose(${zoom},${x},${z})`);
  await delay(950);
  if(mode==='overlay'&&zoom>=2.3)await until('__g04ContactProbe.groundDetailProof()?.painted>'+priorSurface,72);
  const surfaceCount=(await ev('__g04ContactProbe.groundDetailProof()?.painted??0'))-priorSurface;
  assert(mode==='overlay'&&zoom>=2.3?surfaceCount>0:surfaceCount===0,'screen material tier mismatch');
  const trace=((await ev('__g04ContactProbe.groundDetailProof()?.steps.slice('+priorTrace+')'))??[]).map(t=>({g:t.generation,a:t.opacity,quiet:400,elapsed:0,paintMs:0}));
  const generations=new Map();
  for(const t of trace)if(t.quiet>=400){const v=generations.get(t.g)??[];v.push(t);generations.set(t.g,v);}
  const finished=[...generations.values()].filter(v=>v.some(t=>t.a===1));
  const fade=finished.length?finished.at(-1):[];
  if(mode==='overlay'&&zoom>=2.3){
   assert(fade.length>=4&&fade.filter(t=>t.a>.05&&t.a<.95).length>=3,'requires several intermediate rendered values');
   assert(fade.slice(1).every((t,i)=>t.a>=fade[i].a),'material blend not monotone');
  }else assert(trace.length===0,'unexpected fade');
  const firstRaw=hash(await ev('__g04ContactProbe.mappedGround()'));
  await delay(400);
  const protection=await ev('__g04ContactProbe.wetPaintProof()');
  assert(protection);
  const row=await ev(`(()=>{const p=__g04ContactProbe,t=p.seamMesh();return {
   triangles:t.triangles,contact:t.contact,view:t.view,projectionDepth:t.depth,yCenter:p.status().centerY,width:t.width,height:t.height,b64:t.b64,drawn:t.drawn,center:p.status().centerX,minute:p.status().world.minute,
   worker:p.workerInfo(),textures:(window.__g02RockCreation??[]).slice(-128)};})()`);
  const rgba=Buffer.from(row.b64,'base64');
  const alpha=Buffer.allocUnsafe(rgba.length/4);
  for(let k=0;k<alpha.length;k++)alpha[k]=rgba[4*k+3];
  const alphaDigest=createHash('sha256').update(alpha).digest('hex');
  const s=seamSummary({...row,rgba});
  const durations=row.textures.map(t=>t[2]).sort((a,b)=>a-b);
  const slices=await ev('__g04ContactProbe.crossSection('+save.x+','+save.y+','+save.u+','+save.v+')');
  assert(slices?.rows.length>=16&&slices.rows.filter(row=>row[1]===0).every(row=>row[6]),'actual centered section must be visible '+JSON.stringify({rows:slices?.rows,zoom,x,z,saveHeight:save.exactHeight}));
  const snap=await ev('__g04ContactProbe.canvasImage()');
  const shade=await ev('window.__qaTreeCast??{casts:0,shadowPatches:0,moved:0}');
  const raw=await ev('__g04ContactProbe.mappedGround()');
  for(const [tag,image] of [['scene',snap],['ground',raw]])
   await fs.writeFile('results/seam-'+save.label+'-'+(cast?'cast':mode)+'-'+report.length+'-'+tag+'.png',Buffer.from(image.split(',')[1],'base64'));
  const stable=await ev(`(()=>{const p=__g04ContactProbe,s=p.status(),points=[];
    for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)points.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
    return {points,core:p.sampleCore()};})()`);
  const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
  assert(row.contact && row.contact.option && row.contact.usedRamp && row.contact.items.some(i=>i[6]));
  report.push({...shade,w,h,zoom,x,z,next,surfaceCount,fade:{n:fade.length,intermediate:fade.filter(t=>t.a>.05&&t.a<.95).length,ms:fade.at(-1)?.elapsed??0,copyP95:q(fade.map(t=>t.paintMs))},alphaDigest,stableGround:firstRaw===hash(raw),protection,projection:projectionStats(row),landform:slices.rows,contact:{visible:row.contact.items.length,drawn:row.contact.items.filter(i=>i[6]).length,props:digest(row.contact.items),ground:hash(raw),picks:digest(stable.points),pickCount:stable.points.length,core:digest(stable.core),shadowCpu:row.contact.shadowMs},center:row.center,minute:row.minute,textureTiming:{n:durations.length,p95:durations[Math.ceil(durations.length*.95)-1],max:durations.at(-1),dense:row.textures.filter(t=>t[5]===160).length},worker:row.worker&&{busy:row.worker.busy,pending:row.worker.pending,ready:row.worker.ready},seams:{pairs:s.pairCount,zero:s.zero,tested:s.tested,delta:s.maxLockDelta}});
  console.log(JSON.stringify({event:'SEAM_PROBE',scene:save.label,mode,...report.at(-1)}));
  assert(s.pairCount>0&&s.tested>0);
 }
}
const detail=await ev('__g04ContactProbe.groundDetailProof()');
if(mode==='radial')assert.equal(detail,null,'disabled option created detail worker');
if(mode==='fallback')assert(detail?.failed&&detail.painted===0,'unsupported path did not retain baseline');
if(mode==='overlay'){
 assert(detail?.painted>=4&&!detail.failed,'review path never rendered');
 await ev('__g04ContactProbe.groundDetailDispose()');
 await ev('__g04ContactProbe.pose(3.2,0,0)');
 await delay(950);
 const afterDispose=await ev('__g04ContactProbe.groundDetailProof()');
 assert.equal(afterDispose.painted,detail.painted,'disposed detail worker was painted');
 assert.equal(afterDispose.submitted,detail.submitted,'disposed worker still enqueued work');
}
console.log('G02_REVIEW_DETAIL_LIFECYCLE '+JSON.stringify({mode,failed:detail?.failed??false,painted:detail?.painted??0,submitted:detail?.submitted??0}));
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
await fs.writeFile(result,JSON.stringify({scene:save.label,seed:save.worldSeed,report},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100}).catch(()=>{});}
