import a from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const profile=await fs.mkdtemp('/tmp/ll-resident-id-');
const chrome=spawn(process.env.CHROME_BIN,['--headless=new','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const cap=setTimeout(()=>{chrome.kill();process.exit(1);},180000);
let ws;
try{
 let page;
 for(let i=0;i<330&&!page;i++){
  try{const p=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];page=(await fetch('http://127.0.0.1:'+p+'/json/list').then(r=>r.json())).find(x=>x.type==='page');}catch{}
  if(!page)await delay(100);
 }
 a(page,'Chrome page unavailable: '+chromeLog);ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
 let id=0;const pending=new Map(),errors=[],requests=[];
 const call=(method,params={})=>new Promise((res,rej)=>{pending.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
 ws.onmessage=e=>{
   const t=JSON.parse(e.data);if(t.id){const p=pending.get(t.id);pending.delete(t.id);if(p)(t.error?p[1]:p[0])(t.error??t.result);}
   else if(t.method==='Runtime.exceptionThrown')errors.push(t.params.exceptionDetails.text);
   else if(t.method==='Network.responseReceived'&&t.params.response.status>=400)requests.push(t.params.response.url);
 };
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
 const mode=process.env.HAIR_MODE;
 const sex=process.env.G04_PACK_SEX; a(mode==='earth'&&(sex==='Male'||sex==='Female'));
 await call('Page.navigate',{url:'http://127.0.0.1:8924/wardrobe-qa.html?qahair=swept&qacloth='+mode+'&qapacksex='+sex.toLowerCase()});
 let ready=false;
 for(let i=0;i<120&&!ready;i++){const d=await call('Runtime.evaluate',{expression:"!!window.__wardrobeQA",returnByValue:true});ready=d.result.value;if(!ready)await delay(100);}
 a(ready,'application fixture ready '+JSON.stringify({errors,requests}));
 const result=await call('Runtime.evaluate',{expression:'__wardrobeQA()',awaitPromise:true,returnByValue:true});
 a(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));
 const {id:residentId,rows,anchors,stage,shaderErrors}=result.result.value;
 a.equal(rows.length,720);a.equal(anchors.length,6);a.equal(shaderErrors,0);
 a.deepEqual(errors,[]);a.deepEqual(requests.filter(u=>!u.endsWith('/favicon.ico')),[]);
 a.equal(stage.length,2);a(stage.every(x=>Number.isFinite(x.support)&&Math.abs(x.clearance-.012)<.02),'actual sleep support missing');
 const sleep=rows.filter(x=>x.kind==='sleep');a.equal(sleep.length,16);
 for(const x of sleep)a(Math.abs(x.sourceGridPinY-x.pin[1]-x.support*Math.cos(28*Math.PI/180)*112/(2*1.60))<1e-5,'sleep atlas sleep support anchor did not move by the measured world and mesh offset');
 console.log('G04_SLEEP_CANONICAL_SUPPORT '+JSON.stringify(stage));
 for(const r of anchors)await fs.writeFile('results/'+mode+'-'+r.mode+'.png',Buffer.from(r.art,'base64'));
 await fs.writeFile('results/'+mode+'.json',JSON.stringify({id:residentId,rows,stage,shaderErrors},null,2)+'\n');
 console.log('G04_ACTUAL_OTHER_PACKAGE_CAPTURE '+JSON.stringify({mode,id:residentId,frames:rows.length,shaderErrors}));
}finally{clearTimeout(cap);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:100}).catch(()=>{});}
