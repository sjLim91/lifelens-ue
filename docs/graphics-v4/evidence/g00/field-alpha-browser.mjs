#!/usr/bin/env node
// Measure the shipped field images after Chromium decoding and Canvas rasterization.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
if(!url||!/^https?:\/\//.test(url))throw Error('usage: probe-field URL [chrome] [screenshot.png]');
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--no-first-run','--remote-allow-origins=*','--remote-debugging-port=0',
  `--user-data-dir=${profile}`,'about:blank',
],{stdio:'ignore'});
let socket,sequence=0;
const pending=new Map(),errors=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=(method,params={})=>new Promise((res,rej)=>{
  const id=++sequence;
  const timeout=setTimeout(()=>{pending.delete(id);rej(Error(method+' timeout'));},45000);
  pending.set(id,{res:x=>{clearTimeout(timeout);res(x);},
    rej:e=>{clearTimeout(timeout);rej(e);}});
  socket.send(JSON.stringify({id,method,params}));
});
try{
  const deadline=Date.now()+80000;
  let port;
  while(Date.now()<deadline){
    try{port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
      if(port>0)break;}catch{}
    if(chrome.exitCode!==null)throw Error('Chrome closed before field QA');
    await sleep(200);
  }
  assert(port,'Chrome debugging port unavailable');
  const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab=tabs.find(t=>t.type==='page');
  assert(tab?.webSocketDebuggerUrl,'no browser target');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  socket.addEventListener('message',event=>{
    const msg=JSON.parse(event.data);
    if(msg.id!==undefined){
      const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);
      if(msg.error)p.rej(Error(msg.error.message));else p.res(msg.result);
    } else if(msg.method==='Runtime.exceptionThrown'){
      errors.push(msg.params?.exceptionDetails?.text??'runtime error');
    }
  });
  await Promise.race([
    new Promise((res,rej)=>{socket.addEventListener('open',res,{once:true});
      socket.addEventListener('error',rej,{once:true});}),
    sleep(12000).then(()=>{throw Error('WebSocket timeout');}),
  ]);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate',{url});
  await sleep(800);
  const rows=readFileSync(new URL('./asset-metadata.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse)
    .filter(row=>row.path.startsWith('web/public/field/'));
  const result=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`Promise.all(
    ${JSON.stringify(rows)}.map(async ({path,atlasCrop})=>{
      const image=new Image();
      image.src=new URL('/'+path.replace('web/public/',''),location.href).href;
      await image.decode();
      const canvas=document.createElement('canvas');
      const width=canvas.width=image.naturalWidth,height=canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0);
      const {data}=ctx.getImageData(0,0,width,height);
      let left=width,top=height,right=0,bottom=0,transparent=0,painted=0,alphaMass=0,croppedMass=0,croppedOpaque=0;
      for(let y=0;y<height;y++) for(let x=0;x<width;x++){
        const alpha=data[(y*width+x)*4+3];
        if(!alpha){transparent++;continue;}
        painted++;
        alphaMass+=alpha;
        left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
        if(atlasCrop&&(x<atlasCrop[0]||y<atlasCrop[1]||x>=atlasCrop[2]||y>=atlasCrop[3])){
          croppedMass+=alpha;
          if(alpha===255) croppedOpaque++;
        }
      }
      return {path,width,height,painted,transparent,alphaBounds:[left,top,right,bottom],
        ...(atlasCrop?{atlasCrop,croppedAlphaFraction:croppedMass/alphaMass,croppedOpaque}:{})};
    })
  )`});
  if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
  const assets=result.result.value;
  assert.equal(assets.length,45);
  assert(assets.every(asset=>asset.painted>0));
  assert.equal(errors.length,0);
  writeFileSync(output,JSON.stringify({assets,errors},null,2)+'\n');
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
