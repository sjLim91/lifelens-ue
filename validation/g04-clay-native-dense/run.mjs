import a from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const profile=await fs.mkdtemp('/tmp/ll-resident-id-');
const chrome=spawn(process.env.CHROME_BIN,['--headless=new','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const cap=setTimeout(()=>{chrome.kill();process.exit(1);},170000);
let ws;
try{
 let page;
 for(let i=0;i<260&&!page;i++){
  try{const p=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];page=(await fetch('http://127.0.0.1:'+p+'/json/list').then(r=>r.json())).find(x=>x.type==='page');}catch{}
  if(!page)await delay(100);
 }
 a(page);ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
 let id=0;const pending=new Map(),errors=[],requests=[];
 const call=(method,params={})=>new Promise((res,rej)=>{pending.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
 ws.onmessage=e=>{
   const t=JSON.parse(e.data);if(t.id){const p=pending.get(t.id);pending.delete(t.id);if(p)(t.error?p[1]:p[0])(t.error??t.result);}
   else if(t.method==='Runtime.exceptionThrown')errors.push(t.params.exceptionDetails.text);
   else if(t.method==='Network.responseReceived'&&t.params.response.status>=400)requests.push(t.params.response.url);
 };
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
 const mode=process.env.HAIR_MODE, group=process.env.G04_ACTION_GROUP;
 a(['pointwise','coherent'].includes(group));
 a(mode==='original'||mode==='swept');
 await call('Page.navigate',{url:'http://127.0.0.1:8924/wardrobe-qa.html?qahair='+mode+'&qagroup='+group});
 let ready=false;
 for(let i=0;i<120&&!ready;i++){const d=await call('Runtime.evaluate',{expression:"!!window.__wardrobeQA",returnByValue:true});ready=d.result.value;if(!ready)await delay(100);}
 a(ready,'application fixture ready '+JSON.stringify({errors,requests}));
 const result=await call('Runtime.evaluate',{expression:'__wardrobeQA()',awaitPromise:true,returnByValue:true});
 a(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));
 const {id:residentId,rows,anchors,shaderErrors,transitions}=result.result.value;
 a.equal(rows.length,192);a.equal(anchors.length,2);a.equal(shaderErrors,0);
 a.deepEqual(errors,[]);a.deepEqual(requests.filter(u=>!u.endsWith('/favicon.ico')),[]);
 a(rows.every(x=>Math.abs(x.pin[0]-48)<1e-6&&Math.abs(x.pin[1]-95)<1e-6),'actor anchor projected off product spec');
 a(rows.every(x=>JSON.stringify(x.arm.fixed0)===JSON.stringify(x.arm.fixed1)),'art candidate moved hips or feet');
 const phases=rows.filter(x=>x.yaw===0&&x.mode==='basic').map(x=>x.arm);
 a(phases.every(x=>Number.isFinite(x.distance)&&x.candidate===(group!=='original')));
 a(rows.every(x=>x.arm.safety.low+1e-8>=x.arm.plane),'posed finger skin below bench ground');
 a.equal(transitions.length,138);
 a(transitions.every(x=>Number.isFinite(x.skin.low)));
 for(const r of anchors)await fs.writeFile('results/'+mode+'-'+r.mode+'.png',Buffer.from(r.art,'base64'));
 await fs.writeFile('results/'+mode+'.json',JSON.stringify({id:residentId,rows,shaderErrors,transitions},null,2)+'\n');
 console.log('G04_NATIVE_WARDROBE_CAPTURE '+JSON.stringify({mode,id:residentId,frames:rows.length,shaderErrors}));
}finally{clearTimeout(cap);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100}).catch(()=>{});}
