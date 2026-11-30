#!/usr/bin/env node
// Read real Core scene and paint telemetry from the unchanged Vite dev app.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
const scenario=process.argv[5]??'hydrology-settlement';
const fixture=scenario==='protected-fixture'?JSON.parse(readFileSync(process.argv[6],'utf8')):null;
const seed=fixture?.worldSeed??{plains:'8',snow:'6',sleep:'12345',bed:'12345',protected:'12345','hydrology-settlement':'12345'}[scenario];
if(!seed) throw Error('Unknown scenario: '+scenario);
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
  const folder=resolve(output,'..');
  mkdirSync(folder,{recursive:true});
  const evaluate=async expression=>{
    const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  async function until(expression,timeoutMs=60000){
    const deadline=Date.now()+timeoutMs;
    while(Date.now()<deadline){
      const result=await evaluate(expression);
      if(result) return result;
      await sleep(300);
    }
    throw Error('Timed out: '+expression);
  }
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  if(fixture){
    await send('Page.navigate',{url:new URL('/field/rock.svg',url).href});
    await until("location.pathname==='/field/rock.svg'");
    const checkpoint={key:'active-world',schemaVersion:1,worldSeed:fixture.worldSeed,minute:fixture.minute,
      savedAtWallMs:Date.now(),snapshotBase64:fixture.snapshotBase64,earthOrigin:null};
    const response=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`new Promise((resolve,reject)=>{
      const request=indexedDB.open('LifeLensContinuingWorld',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        const tx=db.transaction('checkpoints','readwrite');
        tx.objectStore('checkpoints').put(${JSON.stringify(checkpoint)});
        tx.onerror=()=>reject(tx.error);
        tx.oncomplete=()=>{db.close();resolve(true);};
      };
    })`});
    assert.equal(response.result.value,true,'could not stage isolated native fixture');
  }
  await send('Page.navigate',{url});
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  await evaluate("import('/src/state/observer-store.ts').then(m=>{window.readBaseline=()=>m.observerStore.getSnapshot()})");
  if(!fixture){
    await evaluate(`(()=>{
      const details=document.querySelector('.seed-replay');
      details.open=true;
      const input=details.querySelector('input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(seed)});
      input.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await evaluate("document.querySelector('.seed-replay button').click()");
  }
  await until(`readBaseline().terrain?.worldSeed===${JSON.stringify(seed)}`);
  const speed=label=>evaluate(`[...document.querySelectorAll('.time-speed-control button')].find(b=>b.offsetWidth&&b.textContent.trim()===${JSON.stringify(label)}).click()`);
  await speed('⏸');
  const results=[];
  await evaluate("import('/src/render/isometric-natural-presentation.ts').then(m=>{window.baselineLinks=m.observedRiverLinks})");
  await evaluate(`import('/src/render/field-observer-renderer.ts').then(({FieldObserverRenderer})=>{
    const scenarioIsSleep=${JSON.stringify(['sleep','bed','protected','protected-fixture'].includes(scenario))};
    const original=FieldObserverRenderer.prototype.draw;
    window.fieldSamples=[];
    FieldObserverRenderer.prototype.draw=function(options){
      const result=original.call(this,options);
      const sample={minute:options.worldMinute,view:this.last?.view,markers:scenarioIsSleep?this.last?.markers.filter(m=>m.kind==='resident'):undefined,
        caches:{terrain:this.terrainPainter.textures.size,sprites:this.atlas.images.size,
          plantVariants:this.atlas.plantVariants.size,motionSheets:this.atlas.motionSheets.size,
          motionPositions:this.motion.positions.size}};
      if(window.fieldSamples.length<2400) window.fieldSamples.push(sample);
      window.lastFieldSample=sample;
      return result;
    };
  })`);
  const save=async name=>{
    await sleep(400);
    const state=await evaluate(`(()=>{
      const {terrain,camera,world,environment,civilization,residents}=readBaseline();
      const local=terrain.chunks.filter(c=>Math.abs(c.x-camera.centerChunkX)<=2&&Math.abs(c.y-camera.centerChunkY)<=2);
      const links=baselineLinks(terrain).filter(edge=>local.includes(edge.from)&&local.includes(edge.to));
      return {seed:terrain.worldSeed,minute:world.minute,camera,time:document.querySelector('#timeLabel')?.textContent,
        weather:environment?.summary,precipitation:environment?.precipitationType,temperature:environment?.airTemperatureC,paint:window.lastFieldSample,local:local.map(c=>{
          const heights=c.elevationSamples??[c.elevation01];
          return {x:c.x,y:c.y,biome:c.biome,water:c.waterKind,forest:c.forestCoverage01,grass:c.grassCoverage01,
            minElevation:Math.min(...heights),maxElevation:Math.max(...heights)};
        }),links:links.map(({from,to})=>({from:[from.x,from.y],to:[to.x,to.y],kind:from.waterKind})),
        sleepers:residents.filter(r=>r.presentation?.phase==='Interacting'&&r.presentation?.active&&r.presentation?.physicalGoal==='Sleep')
          .map(r=>({id:r.id,gridX:r.gridX,gridY:r.gridY,directive:r.presentation})),
        sleepDraws:window.sleepDraws,shelterDraws:window.shelterDraws,
        facilities:civilization.facilities.map(f=>({id:f.id,kind:f.kind,state:f.state,gridX:f.gridX,gridY:f.gridY})),
        canvas:document.querySelector('#worldCanvas').getBoundingClientRect().toJSON()};
    })()`);
    assert.equal(state.seed,seed);
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    writeFileSync(join(folder,name+'.png'),Buffer.from(shot.data,'base64'));
    results.push({name,...state});
    writeFileSync(join(folder,'observed-scenes.json'),JSON.stringify({results,cacheSamples:await evaluate('window.fieldSamples'),errors},null,2)+'\n');
  };
  const bounds=await evaluate("document.querySelector('#worldCanvas').getBoundingClientRect().toJSON()");
  const x=Math.round(bounds.x+bounds.width*.5),y=Math.round(bounds.y+bounds.height*.51);
  await send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaY:1600,deltaX:0});
  if(['sleep','bed','protected','protected-fixture'].includes(scenario)){
    await evaluate(`(()=>{
      const original=CanvasRenderingContext2D.prototype.drawImage;
      window.sleepDraws=[];
      window.shelterDraws=[];
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
        const result=original.call(this,image,...args);
        if(this.canvas.id==='worldCanvas'&&/\\/field\\/hut\\.(webp|svg)$/.test(image.src??'')&&shelterDraws.length<128){
          shelterDraws.push({minute:readBaseline().world.minute,source:image.src.split('/').at(-1),args,alpha:this.globalAlpha});
        }
        if(this.canvas.id==='worldCanvas' && image.src?.includes('/field/motion-') &&
           args.length===8 && args[0]===576 && args[1]===384 && sleepDraws.length<1000){
          const transform=this.getTransform();
          sleepDraws.push({minute:readBaseline().world.minute,source:image.src.split('/').at(-1),args,
            pivot:[transform.e,transform.f],scale:[transform.a,transform.d]});
        }
        return result;
      };
    })()`);
    if(!fixture) await speed('4×');
    const predicate=`(()=>{
      const {residents,civilization}=readBaseline();
      return residents.some(r=>{
        const p=r.presentation;
        if(!p?.active || p.phase!=='Interacting' || p.physicalGoal!=='Sleep') return false;
        if(${JSON.stringify(scenario)}==='sleep') return true;
        if(${JSON.stringify(scenario)}.startsWith('protected')) return p.sleepContext==='Protected';
        return p.hasTargetGrid && civilization.facilities.some(f=>f.kind==='SleepingPlace'&&f.state==='Operational'
          &&f.gridX===p.targetGridX&&f.gridY===p.targetGridY);
      });
    })() && sleepDraws.length>0`;
    if(fixture){
      await evaluate("[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent.trim()==='현재 주민 위치로 돌아가기')?.click()");
    }
    try{
      await until(predicate,fixture?10000:180000);
    }catch(error){
      if(scenario!=='protected'||!String(error).includes('Timed out:')) throw error;
      await speed('⏸');
      await save('protected-not-observed');
      throw error;
    }
    await speed('⏸');
    await evaluate("[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent.trim()==='현재 주민 위치로 돌아가기')?.click()");
    await save(scenario);
    assert(results[0].sleepers.length>0);
    assert(results[0].sleepDraws.length>0);
    if(scenario.startsWith('protected')) assert(results[0].sleepers.some(({directive:p})=>p.sleepContext==='Protected'));
    if(fixture){
      const scene=results[0];
      const sleeper=scene.sleepers.find(({directive:p})=>p.sleepContext==='Protected');
      const marker=scene.paint.markers.find(m=>m.id===sleeper.id);
      assert(marker);
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:scene.canvas.x+marker.x,
        y:scene.canvas.y+marker.y+6,deltaY:-1400,deltaX:0});
      await save('protected-fixture-close');
    }
    if(scenario==='bed') assert(results[0].sleepers.some(({directive:p})=>results[0].facilities.some(
      f=>f.kind==='SleepingPlace'&&f.state==='Operational'&&f.gridX===p.targetGridX&&f.gridY===p.targetGridY)));
  }else if(scenario==='snow'){
    for(let attempt=0;attempt<8;attempt++){
      const target=[32,-28];
      const camera=await evaluate('readBaseline().camera');
      const delta=[target[0]-camera.centerChunkX,target[1]-camera.centerChunkY];
      if(!delta.some(Boolean)) break;
      const tile=Math.min(bounds.width*.49,bounds.height*.35)*.6;
      const dx=-Math.sign(delta[0])*Math.min(Math.abs(delta[0])+0.25,2)*tile;
      const dy=-Math.sign(delta[1])*Math.min(Math.abs(delta[1])+0.25,2)*tile*.77;
      await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
      await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:x+dx,y:y+dy,button:'left',buttons:1});
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+dx,y:y+dy,button:'left',clickCount:1});
      await sleep(350);
    }
    await save('snow');
    assert.equal(results[0].precipitation,'Snow');
  }else if(scenario==='plains'){
    await save('plains');
    const {camera,local}=results[0];
    assert.equal(local.find(c=>c.x===camera.centerChunkX&&c.y===camera.centerChunkY)?.biome,'Plains');
  }else{
    await save('river-and-relief');
    await speed('4×');
    await until("readBaseline().civilization.facilities.length>=2",150000);
    await speed('⏸');
    await evaluate("[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.textContent.trim()==='현재 주민 위치로 돌아가기')?.click()");
    await save('settlement');
  }
  assert.equal(errors.length,0);
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
