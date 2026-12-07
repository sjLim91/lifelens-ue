import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const scene=process.env.ROUTE_SCENE??'valley',args=['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run'];
const base=process.env.SOAK_BASE??'http://127.0.0.1:8974', bin=process.env.CHROME_BIN??'/tmp/chromium';
const [save]=JSON.parse(await fs.readFile((process.env.FIXTURE_PATH??('../clean-g02-release/results/'+scene+'.json')),'utf8'));
const wait=ms=>new Promise(r=>setTimeout(r,ms)), sha=x=>createHash('sha256').update(x).digest('hex');
const viewport=[[412,915],[915,412]], port=+(process.env.CDP_PORT??9407);
async function arm(flag){
 const profile=await fs.mkdtemp('/tmp/ll-g02-clean-');
 const chrome=spawn(bin,[...args,'--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let err='';chrome.stderr.on('data',b=>{if(err.length<3000)err+=b;});
 let ws;
 try{
  let page;for(let i=0;i<120&&!page;i++){
   try{page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(p=>p.type==='page');}catch{}
   if(!page)await wait(100);
  }
  assert(page,err);
  ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
  const jobs=new Map(), errors=[];let seq=0;
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=jobs.get(m.id);if(p){jobs.delete(m.id);m.error?p[1](m.error):p[0](m.result);}}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
  const c=(method,params={})=>new Promise((resolve,reject)=>{jobs.set(++seq,[resolve,reject]);ws.send(JSON.stringify({id:seq,method,params}));});
  const ev=async expression=>{const r=await c('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const until=async expression=>{for(let i=0;i<160;i++){try{if(await ev(expression))return;}catch{}await wait(125);}
   throw Error('준비 지연 '+expression+' '+JSON.stringify({page:await ev('({body:document.body?.innerText?.slice(0,350), stats:window.__smoke,html:document.body?.innerHTML?.slice(0,160),url:location.href})'),errors:errors.slice(0,3),err:err.slice(0,1500)}));};
  const size=(i)=>c('Emulation.setDeviceMetricsOverride',{width:viewport[i][0],height:viewport[i][1],deviceScaleFactor:2,mobile:true});
  const touch=(type,touchPoints)=>c('Input.dispatchTouchEvent',{type,touchPoints});
  await c('Page.enable');await c('Runtime.enable');await size(0);
  await c('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await c('Page.navigate',{url:base+'/gesture-setup.html'});
  await until("location.pathname==='/gesture-setup.html'&&document.readyState==='complete'");
  await ev(`new Promise((resolve,reject)=>{
   const request=indexedDB.open('LifeLensContinuingWorld',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
   request.onerror=()=>reject(String(request.error));
   request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
    tx.objectStore('checkpoints').put(${JSON.stringify(save)});
    tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(String(tx.error));
   };
  })`);
  const field='?view=field&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce=1&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02motion=fast&g02decor=cache&g02revisit=1&g02pendingpattern=edge&g02canopy=dry-fit';
  const read=`(()=>{const e=document.getElementById('timeLabel'),m=e?.textContent?.match(/(\\d+)일차.*?(\\d+):(\\d+)/);
   return {url:location.href,minute:m?((+m[1]-1)*1440+(+m[2])*60+(+m[3])):null,button:document.querySelector('.isometric-view-switch')?.getAttribute('aria-label'),ready:!!document.querySelector('.isometric-view-switch:not(:disabled)'),world:document.getElementById('livingOverlay')?.textContent,failed:document.querySelector('.runtime-retry')?.textContent};
  })()`;
  const stored=`new Promise((res,rej)=>{const q=indexedDB.open('LifeLensContinuingWorld',1);q.onerror=()=>rej(String(q.error));q.onsuccess=()=>{const db=q.result,r=db.transaction('checkpoints','readonly').objectStore('checkpoints').get('active-world');r.onerror=()=>rej(String(r.error));r.onsuccess=()=>{const {worldSeed,minute,savedAtWallMs,snapshotBase64}=r.result||{};db.close();res({worldSeed,minute,savedAtWallMs,bytes:snapshotBase64?.length??0});};};})`;
  const go=async href=>{await c('Page.navigate',{url:base+'/'+href});};
  const start=async expected=>{
    await until(`(()=>{const s=${read};return s.ready&&s.minute>0&&s.url.includes(${JSON.stringify(expected)})})()`);
    return ev(read);
  };
  const step=async (target,orientation)=>{
    await size(orientation);
    const el=await ev(`(()=>{const b=document.querySelector('.isometric-view-switch:not(:disabled)');if(!b)return null;
      b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
      return document.elementFromPoint(x,y)?.closest('.isometric-view-switch')===b?{x,y}:null;})()`);
    assert(el,'화면 전환 버튼은 실제로 누를 수 있어야 합니다');
    const from=await ev(read),p=await ev(stored);
    if(target==='safe')await go(field+'&safe=1');
    else {
     await touch('touchStart',[{...el,id:1}]);await touch('touchEnd',[]);
    }
    const after=await start(target==='safe'?'safe=1':'view='+target),saveAfter=await ev(stored);
    return {target,from,after,saveBefore:p,saveAfter,delta:after.minute-from.minute};
  };
  const fixtureRecord=await ev(stored);
  assert.equal(fixtureRecord.minute,save.minute);
  await go(field+'&safe=1');
  const control=await start('safe=1'), controlRecord=await ev(stored);
  assert.equal(controlRecord.worldSeed,save.worldSeed);
  assert.equal(controlRecord.minute,fixtureRecord.minute);
  assert(control.minute>=fixtureRecord.minute&&control.minute<=fixtureRecord.minute+10);
  await go(field);
  const opening=await start('view=field');
  assert(opening.minute>=save.minute&&opening.minute<=save.minute+10,JSON.stringify(opening));
  const rows=[];
  for(let i=0;i<4;i++){
   const current=await ev(read);
   await until(`(${read}).minute>=${current.minute+3}`);
   rows.push(await step(i%2===0?'region':'2.5d',i%2));
  }
  const last=await ev(stored);
  await until(`(${read}).minute>=${last.minute+5}`);
  rows.push(await step('safe',1));
  const details={build:process.env.RESTORE_BUILD,scene,control:{fixtureMinute:fixtureRecord.minute,observed:control.minute,durable:controlRecord.minute},opened:opening,expectedSeed:save.worldSeed,rows,errors:errors.map(x=>x.text)};
  await fs.writeFile(scene+'-restore.json',JSON.stringify(details,null,2));
  console.log('G02_PRODUCT_RESTORE '+JSON.stringify(details));
  assert(rows.every(r=>r.saveAfter.worldSeed===save.worldSeed&&r.saveAfter.bytes>1000),'저장 시드나 데이터 손실');
  assert(rows.filter(r=>r.target!=='safe').every(r=>r.delta>=0&&r.saveAfter.minute>=r.from.minute&&r.saveAfter.minute<=r.after.minute),'화면 전환 뒤 시간 불일치');
  assert.equal(errors.length,0);
  const flagsPreserved=rows.filter(r=>r.target==='2.5d').every(r=>new URL(r.after.url).searchParams.get('g02canopy')==='dry-fit');
  const safety=rows.find(r=>r.target==='safe');
  console.log('G02_DRY_FIT_STORAGE '+JSON.stringify({build:details.build,scene,control:details.control,flagsPreserved,app:rows.filter(r=>r.target!=='safe').map(r=>({target:r.target,delta:r.delta,saved:r.saveAfter.minute})),direct:{delta:safety.delta,before:safety.from.minute,after:safety.after.minute,lastSave:safety.saveBefore.minute,saveAfter:safety.saveAfter.minute}}));
  assert(safety.from.minute>=safety.saveBefore.minute+5,'주소 이동 직전의 저장 간격이 충분하지 않았습니다');
 }finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm('default');
