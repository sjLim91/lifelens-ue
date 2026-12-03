import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/lifelens-active-');
const chrome=spawn('/tmp/chromium',['--no-sandbox','--disable-gpu','--no-first-run','--user-data-dir='+profile,'--remote-debugging-port=9338','about:blank'],{stdio:'ignore'});
let ws;
try{
let page;
for(let i=0;i<120&&!page;i++){try{page=(await fetch('http://localhost:9338/json').then(r=>r.json())).find(x=>x.type==='page');}catch{}if(!page)await sleep(100);}
if(!page)throw Error('no page');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Log.entryAdded'&&x.params.entry.level==='error')errors.push(x.params.entry);};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
await call('Runtime.enable');await call('Page.enable');await call('Log.enable');
await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:1,mobile:true});
await call('Page.navigate',{url:'http://127.0.0.1:8897/'});
for(let i=0;i<140;i++){if((await call('Runtime.evaluate',{expression:'typeof probe'})).result.value==='function')break;await sleep(100);}
const r=await call('Runtime.evaluate',{expression:'probe()',returnByValue:true,awaitPromise:true});
if(r.exceptionDetails||errors.length)throw Error(JSON.stringify({err:r.exceptionDetails,errors}));
const version=await fetch('http://localhost:9338/json/version').then(r=>r.json());
await fs.writeFile('results/active-window-current.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,browser:version.Browser,errors,...r.result.value},null,2)+'\n');
}finally{ws?.close();chrome.kill();}
