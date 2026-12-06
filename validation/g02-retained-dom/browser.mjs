import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {stripTypeScriptTypes} from 'node:module';
const p=await fs.readFile(new URL('../../web/src/render/field-projection.ts',import.meta.url),'utf8');
const code=stripTypeScriptTypes(p.replace(/^import[^\n]+\n/,'')); 
const project=new Function('WORLD_GRID_CONTRACT',code.replace(/^export /gm,'')+'\nreturn createFieldProjection;')({worldUnitsPerChunk:8,gridCellsPerChunk:8});
const profile=await fs.mkdtemp('/tmp/ll-native-layer-');
const chrome=spawn(process.env.CHROME_BIN,[
 '--headless=new','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0',
 '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank',
],{stdio:['ignore','ignore','pipe']});
let stderr='',ws;
chrome.stderr.on('data',s=>{if(stderr.length<1600)stderr+=s;});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 let page;
 for(let i=0;i<300&&!page;i++){
  try{
   const port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);
   if(port)page=(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)}).then(r=>r.json())).find(p=>p.type==='page');
  }catch{}
  if(!page)await wait(100);
 }
 assert(page,'Chrome 디버그 연결 실패: '+stderr);
 ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
 const jobs=new Map(),exception=[];let did=0;
 ws.onmessage=e=>{
  const m=JSON.parse(e.data);if(m.id){
   const job=jobs.get(m.id);if(job){jobs.delete(m.id);m.error?job[1](m.error):job[0](m.result);}
  }else if(m.method==='Runtime.exceptionThrown')exception.push(m.params.exceptionDetails.text);
 };
 const call=(method,params={})=>new Promise((resolve,reject)=>{jobs.set(++did,[resolve,reject]);ws.send(JSON.stringify({id:did,method,params}));});
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const config=(w,h)=>call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:2,mobile:true});
 await call('Runtime.enable');await call('Page.enable');await config(915,412);
 await call('Page.navigate',{url:'http://127.0.0.1:8974/'});
 let ready=false;
 for(let i=0;i<100&&!ready;i++){try{ready=await ev('!!window.__drawG02Retained');}catch{}if(!ready)await wait(100);}
 assert(ready,JSON.stringify(exception));
 const scene=process.env.ROUTE_SCENE;
 for(const [index,[w,h,z,x,y]] of [[915,412,.88,0,0],[915,412,1.25,.32,-.25],[412,915,1.25,-.10,.12],[412,915,2.3,.18,-.17]].entries()){
  await config(w,h);await wait(180);
  const sample=await ev(`(()=>{window.__drawG02Retained(${z},${x},${y});return window.__g02Retained.samples.at(-1)})()`);
  const v=project({width:sample.width,height:sample.height,zoom:z,centerChunkX:0,centerChunkY:0,panX:x*8,panZ:y*8});
  const q=v.project(...sample.terrainPoint);
  assert(Math.max(Math.abs(q.x-sample.screen[0]),Math.abs(q.y-sample.screen[1]))<1e-8);
  assert.deepEqual(sample.css,[w,h]);
  assert.equal(sample.glError,0);
  await wait(210);
  const png=await call('Page.captureScreenshot',{format:'png',fromSurface:true});
  await fs.writeFile('results/'+scene+'-retained-'+index+'.png',Buffer.from(png.data,'base64'));
 }
 const state=await ev('window.__g02Retained');
 assert.equal(state.uploads,1);
 assert.equal(state.readbacks,0);
 assert.equal(state.draws,5);
 assert(state.dry>0&&state.seams>0);
 assert.equal(state.unequal,0);
 assert.equal(state.scene,scene);
 assert.deepEqual(state.errors,[]);
 assert.deepEqual(exception,[]);
 await fs.writeFile('results/retained-browser.json',JSON.stringify(state,null,2));
 console.log('G02_RETAINED_DOM '+JSON.stringify(state));
}finally{
 ws?.close();chrome.kill();
 await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});
 await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
