import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9394, base='http://127.0.0.1:8916';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},420000);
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
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/gesture-saves-local.json','utf8'));
const entries=[];
const cacheMode=process.env.G02_CACHE==='bands'?'bands':'chunks';
const prefix='g02-live-'+cacheMode;

const hash=x=>createHash('sha256').update(x).digest('hex');
const dist=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.z-b.z):null;
const byKey=q=>new Map(q.map(t=>[t[0]+':'+t[1],t]));
for(const screen of [[412,915,2,true],[1440,900,1,false]]){
 const [width,height,deviceScaleFactor,mobile]=screen;
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});
 await call('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:2});
 for(const save of records){
  if(!mobile&&save.worldSeed==='12345')continue;
  let prior=null;
  for(const active of [false,true]){
   await call('Page.navigate',{url:base+'/gesture-setup.html'});
   await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
   await ev(`new Promise((resolve,reject)=>{
     const req=indexedDB.open('LifeLensContinuingWorld',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
     req.onerror=()=>reject(req.error);
     req.onsuccess=()=>{const tx=req.result.transaction('checkpoints','readwrite');
       tx.objectStore('checkpoints').put(${JSON.stringify(save)});
       tx.oncomplete=()=>{req.result.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
    })`);
   await call('Page.navigate',{url:base+'/?view=field&g02probe=1'+(active?'&terrain=adaptive-g02&g02pan='+cacheMode:'')});
   await until('window.__g02live?.status().ready && window.__g02live.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
   await ev(`__g02live.reset(${save.x},${save.y})`);
   const initial=await ev('__g02live.status()');
   assert.equal(initial.mode,'field-canvas');assert.equal(initial.hidden,false);assert.equal(initial.stats.enabled,active);
   assert.equal(initial.world.minute,save.minute);
   assert.equal(initial.centerX,save.x);assert.equal(initial.centerY,save.y);
   const coreHash=hash(await ev('__g02live.sampleCore()'));
   const pairs=await ev('__g02live.pairs()');
   const timing=await ev('__g02live.bench()');
   const screenshot=await call('Page.captureScreenshot',{format:'jpeg',quality:83});
   if(mobile) await fs.writeFile('results/field-'+prefix+'-'+save.worldSeed+'-'+Number(active)+'.jpg',Buffer.from(screenshot.data,'base64'));
   if(mobile){
    const layer=await ev('__g02live.groundImage()');
    await fs.writeFile('results/field-g02-chunks-ground-'+save.worldSeed+'-'+Number(active)+'.png',Buffer.from(layer.split(',')[1],'base64'));
   }
   let changed=0,wet=0,wetPixChanges=0,match=0;
   if(prior){
    assert.equal(coreHash,prior.coreHash);
    const checkpoints=byKey(prior.pairs);
    for(const pair of pairs){
      const old=checkpoints.get(pair[0]+':'+pair[1]);
      if(!old||pair[2]!==old[2]||pair[3]!==old[3]||pair[4]!==old[4])continue;
      const diff=JSON.stringify(pair.slice(6))!==JSON.stringify(old.slice(6));
      match++;if(diff)changed++;
      if(pair[4]!=='None'||pair[5]>0){wet++;if(diff)wetPixChanges++;}
    }
    assert(match>20,JSON.stringify({match,screen,initial}));
    assert.equal(wetPixChanges,0,JSON.stringify({wetPixChanges,wet,initial}));
   }
   prior={coreHash,pairs};
   const pos=await ev(`(()=>{const r=document.querySelector('#worldCanvas').getBoundingClientRect();
    for(const yProp of [.54,.43,.62,.35])for(const xProp of [.5,.36,.62]){
     const x=Math.round(r.left+r.width*xProp),y=Math.round(r.top+r.height*yProp);
     if(document.elementFromPoint(x,y)?.id==='worldCanvas'&&document.elementFromPoint(x-48,y)?.id==='worldCanvas'&&document.elementFromPoint(x+48,y)?.id==='worldCanvas'&&__g02live.read(x,y))return {x,y};
    }
    return null;
   })()`);
   assert(pos,JSON.stringify({initial}));
   const {x,y}=pos,before=await ev(`__g02live.read(${x},${y})`);
   if(mobile){
    const span=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:span(30)});
    await delay(60);
    await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:span(45)});
    await delay(125);
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else await call('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:-120});
   await until('__g02live.status().zoom>'+initial.zoom,50);
   const zoom=await ev('__g02live.status()'),after=await ev(`__g02live.read(${x},${y})`);
   assert(zoom.zoom>initial.zoom);assert.equal(zoom.world.minute,save.minute);
   await ev('__g02live.resetGroundTrace()');
   const dragEnd={x:x+36,y:y+21};
   const dragPre=await ev(`__g02live.read(${x},${y})`);
   if(mobile){
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:20}]});
    await delay(70);
    for(const m of [.33,.66,1]){
     await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+Math.round(36*m),y:y+Math.round(21*m),id:20}]});
     await delay(56);
    }
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{
    await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'none',buttons:0,x,y});
    await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,x,y,clickCount:1});await delay(50);
    for(const m of [.33,.66,1]){
     await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'none',buttons:1,x:x+Math.round(36*m),y:y+Math.round(21*m)});
     await delay(56);
    }
    await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,x:dragEnd.x,y:dragEnd.y,clickCount:1});
   }
   const afterDrag=await ev('__g02live.status()'),dragPost=await ev(`__g02live.read(${dragEnd.x},${dragEnd.y})`);
   const groundTrace=await ev('__g02live.readGroundTrace()');
   const warmPanGroundMs=await ev("__g02live.lastGroundMs()");
   const parity=await ev('__g02live.partialParity()');
   const events=await ev('__g02live.events()');
   assert(events.some(e=>e.trusted&&(e.type==='wheel'||e.type==='pointerdown')));
   assert(events.every(e=>e.trusted));
   assert.equal(afterDrag.world.minute,save.minute);
   const moved=afterDrag.panX!==zoom.panX||afterDrag.panZ!==zoom.panZ||afterDrag.centerX!==zoom.centerX||afterDrag.centerY!==zoom.centerY;
   const record={seed:save.worldSeed,fixtureSha:save.sha,screen,active,coreHash,initial,timing,match,wet,wetPixChanges,changed,zoom,zoomError:dist(before,after),afterDrag,moved,warmPanGroundMs,groundTrace,parity,dragError:dist(dragPre,dragPost),events};
   entries.push(record);
   await fs.writeFile('results/'+prefix+'-progress.json',JSON.stringify(entries,null,2));
   console.log(save.worldSeed,screen[0],active,initial.stats,changed,wet,moved,record.zoomError,record.dragError,parity?.info?.chunkHits,parity?.difference,parity?.large,parity?.max);
  }
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/'+prefix+'-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
