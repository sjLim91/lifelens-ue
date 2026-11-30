#!/usr/bin/env node
// Read real Core scene and paint telemetry from the unchanged Vite dev app.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
const fixture=JSON.parse(readFileSync(process.argv[5],'utf8'));
if(!url)throw Error('usage: field-rig-walk-browser URL CHROMIUM OUTPUT.json CORE_CHECKPOINT.json');
const threeWorld=new URL(url).searchParams.get('view')==='3d';
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage',...(threeWorld?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-gpu']),'--disable-background-timer-throttling','--disable-renderer-backgrounding',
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

  await send('Emulation.setDeviceMetricsOverride',{width:threeWorld?640:1000,height:threeWorld?480:760,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.rigDraws=[];
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...coordinates){
      const sheet=image?.src?.split('/').at(-1);
      if(sheet?.startsWith('walk-rig-adult-')&&window.rigDraws.length<1000){
        window.rigDraws.push({sheet,frame:coordinates[0]/96,row:coordinates[1]/112});
      }
      return draw.call(this,image,...coordinates);
    };
  `});
  await send('Page.navigate',{url:new URL('/field/rock.svg',url).href});
  await until("location.pathname==='/field/rock.svg'");
  const checkpoint={key:'active-world',schemaVersion:1,worldSeed:fixture.worldSeed,minute:fixture.minute,
    savedAtWallMs:Date.now(),snapshotBase64:fixture.snapshotBase64,earthOrigin:null};
  await evaluate(`new Promise((resolve,reject)=>{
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
  })`);
  const target=new URL(url);
  assert(!target.searchParams.has('residentWalk'),'verify the default product renderer');
  await send('Page.navigate',{url:target.href});
  await until("document.querySelector('#status')?.textContent.includes('시뮬레이션 코어 연결됨')");
  if(threeWorld){
    await evaluate('window.__nativeResidentObserver.actions.setSimulationSpeed(0)');
    await until(`(()=>{
      const q=window.__nativeResidentObserver;
      return q?.store.getSnapshot().terrain?.worldSeed===${JSON.stringify(fixture.worldSeed)}
        && q.sample().actors.length===4 && q.sample().actors.every(actor=>actor.native);
    })()`);
    const report=await evaluate(`(async()=>{
      const q=window.__nativeResidentObserver;
      q.renderer.stop();
      const state=q.store.getSnapshot();
      const residents=state.residents.map(r=>({id:r.id,sex:r.sex,garment:r.civilization?.wornGarment??null}));
      const actors=[...q.world.residentLayer.actors].map(([id,actor])=>{
        const tiers=actor.model.getObjectByName('LifeLensNativeResident').children;
        return {id,wrap:tiers.map(level=>level.children.find(mesh=>mesh.material.userData.observerFiberWrap)
          .material.userData.observerFiberWrap.value)};
      });
      function assertCanvas(canvas,context){
        if(canvas.id!=='threeWorldCanvas'||context.isContextLost())throw Error('Invalid 3D product canvas');
      }
      const captures={};
      for(const sex of ['Female','Male']){
        q.focusId=residents.find(r=>r.sex===sex).id;
        q.world.applyCamera(q.world.desiredCameraState);
        const renderer=q.renderer.renderer;
        renderer.render(q.world.scene,q.world.camera);
        assertCanvas(renderer.domElement,renderer.getContext());
        captures[sex.toLowerCase()]=renderer.domElement.toDataURL('image/jpeg',.9);
      }
      return {minute:state.world.minute,residents,actors,captures};
    })()`);
    const expectedIds=new Set((fixture.worn??[]).map(row=>String(row.id)));
    for(const actor of report.actors){
      const expected=expectedIds.has(String(actor.id));
      assert.deepEqual(actor.wrap,[expected,expected,expected]);
      const resident=report.residents.find(r=>r.id===actor.id);
      assert.equal(resident?.garment?.item??null,expected?'PrimitiveWrap':null);
      if(expected)assert.equal(resident.garment.material,'Fiber');
    }
    const {captures,...proof}=report;
    for(const [sex,data] of Object.entries(captures))
      writeFileSync(output.replace(/\.json$/,`-${sex}.jpg`),Buffer.from(data.split(',')[1],'base64'));
    assert.deepEqual(errors,[]);
    writeFileSync(output,JSON.stringify({...proof,errors},null,2)+'\n');
  }else await verifyField();

  async function verifyField(){
    const wornSexes=new Set((fixture.worn??[]).map(row=>row.sex.toLowerCase()));
    const expectedSheets=['female','male'].map(sex=>'walk-rig-adult-'+sex+(wornSexes.has(sex)?'-wrap':'')+'.png');
    await until(`${JSON.stringify(expectedSheets)}.every(sheet=>window.rigDraws.some(draw=>draw.sheet===sheet))`);
    const result=await evaluate(`(async()=>{
      const store=window.__nativeResidentObserver?.store
        ?? (await import('/src/state/observer-store.ts')).observerStore;
      const state=store.getSnapshot();
      const resources=performance.getEntriesByType('resource');
      const rigRequests=resources.map(entry=>new URL(entry.name).pathname.split('/').at(-1))
        .filter(name=>/^walk-rig-adult-.*-wrap[.]png$/.test(name));
      const runtimeRequests=resources.filter(entry=>/lifelens_core[.](wasm|js)$/.test(entry.name))
        .map(entry=>({url:entry.name,status:entry.responseStatus}));
      return {seed:String(state.world.worldSeed??state.terrain?.worldSeed??""),minute:state.world.minute,rigRequests,runtimeRequests,
        residents:state.residents.map(r=>({id:r.id,sex:r.sex,garment:r.civilization?.wornGarment??null})),
        draws:[...window.rigDraws]};
    })()`);
    assert.equal(result.seed,fixture.worldSeed);
    assert.deepEqual(result.rigRequests.sort(),expectedSheets.filter(sheet=>sheet.endsWith('-wrap.png')).sort());
    for(const expected of fixture.worn??[]){
      const actual=result.residents.find(r=>String(r.id)===String(expected.id));
      assert.equal(actual?.sex,expected.sex);
      assert.equal(actual?.garment?.item,'PrimitiveWrap');
      assert.equal(actual.garment.material,'Fiber');
    }
    assert(result.draws.every(({frame,row})=>Number.isInteger(frame)&&Number.isInteger(row)&&frame>=0&&frame<=12&&row>=0&&row<8));
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,optimizeForSpeed:true});
    writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(shot.data,'base64'));
    const {image,cases,gatherCases,gatherImage}=await evaluate(`(async()=>{
      const [{FieldSpriteAtlas},{drawFieldResident,FieldResidentMotion},{observerStore}]=await Promise.all([
        import('/src/render/field-asset-atlas.ts'),import('/src/render/field-resident-presentation.ts'),
        import('/src/state/observer-store.ts')
      ]);
      const store=window.__nativeResidentObserver?.store??observerStore;
      const atlas=new FieldSpriteAtlas(()=>{},true);
      atlas.warm();
      const canvas=document.createElement('canvas');
      canvas.width=720;canvas.height=305;
      const ctx=canvas.getContext('2d');
      for(const female of [true,false])
        atlas.drawRigResident(ctx,female,true,'S','idle',0,0,0);
      await Promise.all([...atlas.rigSheets.values()].map(sheet=>sheet.decode()));
      window.rigDraws=[];
      ctx.fillStyle='#27392d';ctx.fillRect(0,0,720,305);
      ctx.fillStyle='#f2e8d2';ctx.font='17px sans-serif';
      const cases=[];
      const wrap={item:'PrimitiveWrap',material:'Fiber',quantity:1,quality:.6,durability:.8};
      for(const [row,sex] of ['Female','Male'].entries()){
        const original=store.getSnapshot().residents.find(r=>r.sex===sex);
        for(const [col,[label,civilization]] of [
          ['기본',{}],
          ['채집·연구·보유',{inventory:[wrap],knownTechnologyCount:1}],
          ['섬유 두르개 착용',{inventory:[wrap],wornGarment:wrap}],
          ['착용 해제',{inventory:[wrap],wornGarment:null}]
        ].entries()){
          const x=90+col*180,y=137+row*152;
          if(row===0)ctx.fillText(label,col*180+18,24);
          drawFieldResident(ctx,{...original,sex,lifeStage:'Adult',civilization},x,y,66,98,
            {facing:'SE',pose:'walk',step:.35},atlas);
          cases.push({sex,label,sheet:window.rigDraws.at(-1)?.sheet});
        }
      }
      const gatherCanvas=document.createElement('canvas');
      gatherCanvas.width=720;gatherCanvas.height=305;
      const gatherContext=gatherCanvas.getContext('2d');
      gatherContext.fillStyle='#27392d';gatherContext.fillRect(0,0,720,305);
      gatherContext.fillStyle='#f2e8d2';gatherContext.font='17px sans-serif';
      const gatherCases=[];
      const directive={active:true,kind:'Civilization',phase:'Interacting',civilizationIntent:'Gather',
        civilizationMaterial:'Fiber',civilizationResourceNode:'Grass',hasTargetGrid:true,targetGridX:64,targetGridY:65};
      for(const [row,sex] of ['Female','Male'].entries()){
        const original=store.getSnapshot().residents.find(r=>r.sex===sex);
        for(const [col,{label,presentation,civilization}] of [
          {label:'이동 중',presentation:{...directive,phase:'Moving'},civilization:{}},
          {label:'섬유 채집',presentation:directive,civilization:{}},
          {label:'두르개 입고 채집',presentation:directive,civilization:{wornGarment:wrap}},
          {label:'채집지 바깥',presentation:{...directive,targetGridX:82},civilization:{}}
        ].entries()){
          const r={...original,sex,lifeStage:'Adult',civilization,presentation};
          const frame=new FieldResidentMotion().frame(r,64,64,600);
          if(row===0)gatherContext.fillText(label,col*180+18,24);
          drawFieldResident(gatherContext,r,90+col*180,137+row*152,66,98,frame,atlas);
          gatherCases.push({sex,label,pose:frame.pose,...window.rigDraws.at(-1)});
        }
      }
      atlas.dispose();
      return {cases,gatherCases,image:canvas.toDataURL('image/png'),gatherImage:gatherCanvas.toDataURL('image/png')};
    })()`);
    for(const [index,row] of cases.entries()){
      const sex=row.sex.toLowerCase();
      assert.equal(row.sheet,`walk-rig-adult-${sex}${index%4===2?'-wrap':''}.png`);
    }
    writeFileSync(output.replace(/\.json$/,'-wardrobe.png'),Buffer.from(image.split(',')[1],'base64'));
    for(const [index,row] of gatherCases.entries()){
      const variant=index%4;
      const gathered=variant===1||variant===2;
      assert.equal(row.pose,gathered?'gather':'idle');
      assert.equal(row.sheet,`walk-rig-adult-${row.sex.toLowerCase()}${variant===2?'-wrap':''}.png`);
      assert(gathered?row.frame>=9&&row.frame<=12:row.frame===8);
    }
    writeFileSync(output.replace(/\.json$/,'-gather.png'),Buffer.from(gatherImage.split(',')[1],'base64'));
    assert.deepEqual(errors,[]);
    writeFileSync(output,JSON.stringify({...result,cases,gatherCases,errors},null,2)+'\n');
  }
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
