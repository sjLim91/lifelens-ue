import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9380, base='http://127.0.0.1:8902';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},240000);
try{
let page;
const dbg='http://127.0.0.1:'+port;
for(let i=0;i<120&&!page;i++){try{page=(await fetch(dbg+'/json').then(r=>r.json())).find(x=>x.type==='page');}catch{}if(!page)await delay(100);}
assert(page,'CDP page');console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g01?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/gesture-saves-local.json','utf8'));
const entries=[];
await fs.writeFile("results/g01-zoom-progress.ndjson","");
for(const screen of [[412,915,2,true],[1200,800,1,false]]){
 const [width,height,deviceScaleFactor,mobile]=screen;
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});
 for(const save of records){
  await call('Page.navigate',{url:base+'/gesture-setup.html'}); 
  console.log('setup nav');await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
  console.log('setup loaded');await ev(`new Promise((resolve,reject)=>{
   const req=indexedDB.open('LifeLensContinuingWorld',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const tx=req.result.transaction('checkpoints','readwrite');
     tx.objectStore('checkpoints').put(${JSON.stringify(save)});
     tx.oncomplete=()=>{req.result.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
   })`);
  console.log('save seeded');await call('Page.navigate',{url:base+'/?view=region'});console.log('app nav');
  await until('window.__g01?.status().ready && window.__g01.status().data.worldSeed==='+JSON.stringify(save.worldSeed));
  await ev(`__g01.reset(${save.x},${save.y},'legacy')`);
  const status=await ev('__g01.status()');console.log('scenario',save.worldSeed,screen,status.rect,status.centerX,status.centerY,status.zoom);
  assert.equal(status.centerX,save.x);assert.equal(status.centerY,save.y);
  assert.equal(status.mode,'isometric-canvas');
  assert.equal(status.hidden,false);
  const points=await ev(`(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect(), a=[];
   for(let jy=2;jy<=12;jy++) for(let ix=2;ix<=12;ix++){
    const x=Math.round(r.left+r.width*ix/14),y=Math.round(r.top+r.height*jy/14);
    if(x<62||x>innerWidth-62||document.elementFromPoint(x-48,y)?.id!=='worldCanvas'||document.elementFromPoint(x+48,y)?.id!=='worldCanvas'||document.elementFromPoint(x,y)?.id!=='worldCanvas')continue;
    const t=__g01.read(x,y);
    a.push({x,y,type:t.reason,d:t.painted?Math.hypot(t.painted.x-t.legacy.x,t.painted.z-t.legacy.z):null});
   }
   const comparable=a.filter(a=>a.type==='painted').sort((a,b)=>a.d-b.d);
   const pathological=a.filter(a=>a.type==='folded-or-concave');
   const pick=[comparable[0],comparable[Math.floor(comparable.length/3)],comparable[Math.floor(comparable.length*2/3)],comparable.at(-1),pathological[0]].filter(Boolean);
   return {chosen:pick.filter((v,i)=>pick.findIndex(p=>p.x===v.x&&p.y===v.y)===i),counts:{painted:comparable.length,folded:pathological.length,missing:a.length-comparable.length-pathological.length}};
  })()`);
  assert(points.chosen.length>=3,JSON.stringify(points));
  for(const input of mobile?['pinch']:['wheel']){
   await call('Emulation.setTouchEmulationEnabled',{enabled:input==='pinch',maxTouchPoints:2});
   for(const point of points.chosen)for(const method of ['legacy','painted','affine']){
    const {x,y}=point;
    await ev(`__g01.reset(${save.x},${save.y},${JSON.stringify(method)})`);
    const before=await ev(`__g01.read(${x},${y})`);
    if(input==='wheel'){await call('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:-100});}
    else{
      const span=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
      await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:span(32)});
      await delay(45);
      await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:span(48)});
      await delay(95);
      await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    await until('__g01.result().zooms.length>0',35);
    const output=await ev('__g01.result()');
    const after=await ev(`__g01.read(${x},${y})`);
    assert(output.events.length&&output.events.every(e=>e.trusted),JSON.stringify(output));
    assert.equal(output.zooms.length,1,JSON.stringify(output));
    assert.equal(output.zooms[0].anchor.x,x);assert.equal(output.zooms[0].anchor.y,y);
    assert(output.zoom>status.zoom,JSON.stringify(output));
    assert.equal(output.events.filter(e=>e.type=== (input==='wheel'?'wheel':'pointerdown')).length,input==='wheel'?1:2);
    entries.push({seed:save.worldSeed,snapshotSha256:save.sha,fixtureMinute:save.minute,initialCenter:[save.x,save.y],
     screen,canvasCSS:status.rect,canvas:status.canvas,input,point,counts:points.counts,method,before,after,...output});
    await fs.appendFile("results/g01-zoom-progress.ndjson",JSON.stringify(entries.at(-1))+"\n");
   }
  }
 }
}
assert.equal(entries.length%3,0);
assert.equal(errors.length,0,JSON.stringify(errors));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/g01-trusted-zoom.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
