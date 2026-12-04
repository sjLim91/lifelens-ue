import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const base='http://127.0.0.1:8924';
const file=await fs.readFile('fixture/core-facility.lls'), proof=JSON.parse(await fs.readFile('fixture/core-web-scene-proof.json','utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(file),proof.sha256);
assert.equal(proof.rows.length,2);
const scene=proof.rows[0].matches.find(r=>r.cells===32);
assert(scene&&proof.rows.every(r=>r.matches.some(x=>x.cells===32&&x.cx===scene.cx&&x.cy===scene.cy)));
const ids=proof.rows.map(r=>'facility:'+r.id);
const timeout=setTimeout(()=>process.exit(1),180000);
const total=[];
try{
 for(const [mode,fail,fit] of [['normal',false,false],['normal-fit',false,true],['broken',true,false],['broken-fit',true,true]]){
  const profile=await fs.mkdtemp('/tmp/ll-facility-world-');
  const chrome=spawn(process.env.CHROME_BIN,['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  let ws;
  try{
   let page;
   for(let k=0;k<160&&!page;k++){
    try{
     const port=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];
     page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(x=>x.type==='page');
    }catch{}
    if(!page)await delay(80);
   }
   assert(page,'Chrome CDP');ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
   const pending=new Map(), failed=[],errors=[],routes=[];let num=0;
   const send=(method,params={})=>new Promise((res,rej)=>{pending.set(++num,[res,rej]);ws.send(JSON.stringify({id:num,method,params}));});
   ws.onmessage=evt=>{
    const r=JSON.parse(evt.data);
    if(r.id){const p=pending.get(r.id);pending.delete(r.id);if(p)(r.error?p[1]:p[0])(r.error??r.result);}
    else if(r.method==='Fetch.requestPaused'){
     const {requestId,request}=r.params;
     const path=new URL(request.url).pathname;
     if(fail&&['/field/sleeping.webp','/field/site.webp'].includes(path)){
      routes.push(path);void send('Fetch.failRequest',{requestId,errorReason:'Failed'});
     }else void send('Fetch.continueRequest',{requestId});
    }else if(r.method==='Runtime.exceptionThrown')errors.push(r.params.exceptionDetails.text);
    else if(r.method==='Network.responseReceived'&&r.params.response.status>=400)failed.push(r.params.response.url);
   };
   const evalJS=async expression=>{
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
   };
   const until=async (p,n=160)=>{for(let i=0;i<n;i++){try{const got=await evalJS(p);if(got)return got;}catch{}await delay(80);}throw Error('wait for '+p);};
   await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
   await send('Network.setCacheDisabled',{cacheDisabled:true});
   await send('Fetch.enable',{patterns:[{urlPattern:base+'/field/*.webp',requestStage:'Request'}]});
   const dimensions=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
   await dimensions(412,915);
   await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
   await send('Page.navigate',{url:base+'/gesture-setup.html'});
   await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
   const save={key:'active-world',schemaVersion:1,savedAtWallMs:1,earthOrigin:null,worldSeed:proof.seed,minute:proof.minute,snapshotBase64:file.toString('base64')};
   await evalJS("new Promise((resolve,reject)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onerror=()=>reject(r.error);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>{const db=r.result,tx=db.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put("+JSON.stringify(save)+");tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(tx.error);};})");
   await send('Page.navigate',{url:base+'/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1&g02motion=fast&g02decor=cache&g02seam=underlay&g04contact=soft'+(fit?'&g04facility=fit':'')});
   await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(proof.seed));
   await evalJS('__g04ContactProbe.reset('+scene.cx+','+scene.cy+')');
   await until('__g04ContactProbe.allAtlasReady()');
   const observed=await evalJS('__g04ContactProbe.facilitySceneProof()');
   assert.equal(observed.trace.length,2);
   for(const gold of proof.rows){
    const f=observed.trace.find(t=>t.id==='facility:'+gold.id);
    assert.equal(f.state,gold.matches[0].trace.state);assert.equal(f.gridX,gold.x);assert.equal(f.gridY,gold.y);
   }
   const kinds=await evalJS("performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname).filter(x=>/^\\/field\\/(sleeping|site)\\.(webp|svg)$/.test(x))");
   assert.equal(kinds.filter(x=>x.endsWith('.svg')).length,fail?2:0);
   const dismissDialog=async()=>{
    if(await evalJS("!!document.querySelector('dialog[open]')")){
      const close=await until("(()=>{const b=document.querySelector('dialog[open] button[aria-label=\"팝업 닫기\"]');if(!b)return null;const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()");
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:7,x:close.x,y:close.y}]});
      await delay(75);
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await until("!document.querySelector('dialog[open]')",30);
    }
   };
   const rows=[];
   for(const [label,w,h] of [['portrait',412,915],['landscape',915,412]]){
    await dismissDialog();
    await dimensions(w,h);await delay(250);
    // Project the actual pair's midpoint. Width and height decisions are
    // made from the same fixed Core snapshot in every browser condition.
    const centerX=proof.rows.reduce((n,r)=>n+r.x,0)/proof.rows.length/32;
    const centerY=proof.rows.reduce((n,r)=>n+r.y,0)/proof.rows.length/32;
    await evalJS('__g04ContactProbe.pose(2.12,'+((centerX-scene.cx-.5)*8)+','+((centerY-scene.cy-.5)*8)+')');
    await delay(720);
    const pan=await evalJS("(()=>{const p=__g04ContactProbe,s=p.status(),m=p.markerProof().filter(m=>m.kind==='trace'&&"+JSON.stringify(ids)+".includes(m.id));if(m.length!==2)return null;const [w,h]=s.buffer,t=Math.max(16,Math.min(w*.49,h*.35)*s.zoom);return {x:s.panX+((m[0].x+m[1].x)/2-w*.5)/t*8,y:s.panZ+((m[0].y+m[1].y)/2-h*.44)/(t*.77)*8};})()");
    assert(pan,'both actual facility markers');
    await evalJS('__g04ContactProbe.clearFacilitySelection();__g04ContactProbe.pose(2.12,'+pan.x+','+pan.y+')');
    await delay(1250);
    const v=await evalJS("(()=>{const p=__g04ContactProbe,s=p.status(),q=[];for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)q.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));return {s,q,ground:p.mappedGround(),image:p.canvasImage(),core:p.sampleCore(),markers:p.markerProof(),facility:p.facilitySceneProof()};})()");
    assert.equal(v.s.world.minute,proof.minute,'fixture minute changed');
    const ground=Buffer.from(v.ground.split(',')[1],'base64'),image=Buffer.from(v.image.split(',')[1],'base64');
    await fs.writeFile('results/facility-'+mode+'-'+label+'.png',image);
    const targets=[];
    for(const id of ids){
     // A successful prior tap can raise the details drawer over the sibling.
     // Dismiss that real drawer via the existing selection state before trying a new tap.
     await dismissDialog();
     await evalJS('__g04ContactProbe.clearFacilitySelection()');
     await delay(340);
     let loc;
     try {loc=await until('__g04ContactProbe.facilityTapPoint('+JSON.stringify(id)+')',55);}
     catch(error){
       const info=await evalJS("(()=>{const p=__g04ContactProbe,s=p.status();return {label:"+JSON.stringify(label)+",markers:p.markerProof(),rect:s.canvas,details:document.body.innerText.slice(-700),selected:p.facilitySceneProof().selected};})()");
       console.error('FACILITY_TAP_BLOCK '+mode+' '+id+' '+JSON.stringify(info));
       throw error;
     }
     await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:loc.x,y:loc.y,id:1}]});
     await delay(90);
     await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     await until('__g04ContactProbe.facilitySceneProof().selected==='+JSON.stringify(id),40);
     targets.push({id,...loc});
    }
    rows.push({label,ground:sha(ground),image:sha(image),picks:v.q,core:sha(v.core),markers:v.markers,facility:v.facility.trace,residents:v.facility.residents,targets});
   }
   assert.deepEqual(errors,[]);
   assert.deepEqual(failed,[]);
   assert.equal(routes.length,fail?2:0);
   total.push({mode,rows});
  }finally{
   ws?.close();chrome.kill();
   await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100}).catch(()=>{});
  }
 }
 const baseline=total[0];
 const result=total.map(trial=>({mode:trial.mode,rows:trial.rows.map((r,i)=>{
  const b=baseline.rows[i];
  assert.equal(r.ground,b.ground,'ground screenshot parity '+trial.mode+'/'+r.label);
  for(const x of ['picks','markers','facility','residents','targets'])assert.deepEqual(r[x],b[x],x+' '+trial.mode+'/'+r.label);
  assert.equal(r.core,b.core);
  return {label:r.label,targets:r.targets,picks:r.picks.length,normalCanvasMatch:r.image===b.image};
 })}));
 await fs.writeFile('results/core-facility-browser-proof.json',JSON.stringify({fixtureSha:proof.sha256,result,total},null,2)+'\n');
 console.log('NATIVE_FACILITY_BROWSER '+JSON.stringify(result));
}finally{clearTimeout(timeout);}
