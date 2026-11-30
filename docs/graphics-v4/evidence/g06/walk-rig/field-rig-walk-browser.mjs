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
      if(/^(walk|action|sleep)-rig-/.test(sheet??'')&&window.rigDraws.length<1000){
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
  }else if(process.argv[6]==='age-sleep') await verifyAgeSleep();
  else await verifyField();

  async function verifyAgeSleep(){
    const evidence=await evaluate(`(async()=>{
      const [{drawFieldResident},{FieldSpriteAtlas},{fieldLifeStageScale}]=await Promise.all([
        import('/src/render/field-resident-presentation.ts'),import('/src/render/field-asset-atlas.ts'),
        import('/src/render/field-resident-actions.ts')
      ]);
      const stages=[['Baby',.7],['Toddler',3],['Child',9],['Teen',15],['Adult',30],['Elderly',78]];
      const headings=['S','SW','W','NW','N','NE','E','SE'];
      const atlas=new FieldSpriteAtlas(()=>{},true);
      atlas.warm();
      const canvas=document.createElement('canvas');canvas.width=840;canvas.height=440;
      const ctx=canvas.getContext('2d');
      const rows=[];
      for(let attempt=0;attempt<80;attempt++){
        rows.length=0;
        ctx.fillStyle='#273f35';ctx.fillRect(0,0,840,440);
        ctx.fillStyle='#f2e8d2';ctx.font='17px sans-serif';
        window.rigDraws=[];
        for(const [i,[lifeStage,ageYears]] of stages.entries()){
          ctx.fillText(lifeStage,i*140+39,24);
          for(const [variant,[sex,wrapped]] of [['Female',false],['Male',false],['Female',true],['Male',true]].entries()){
            const wornGarment=wrapped?{item:'PrimitiveWrap',material:'Fiber',quantity:1,quality:.7,durability:1}:null;
            const resident={id:sex,sex,lifeStage,ageYears,civilization:{wornGarment}};
            const scale=fieldLifeStageScale(resident);
            for(const facing of headings){
              const before=window.rigDraws.length;
              drawFieldResident(ctx,resident,-200,-200,80*scale,100*scale,{facing,pose:'sleep',step:0},atlas);
              rows.push({lifeStage,sex,wrapped,facing,draw:window.rigDraws[before]??null});
            }
            drawFieldResident(ctx,resident,i*140+70,variant*100+109,80*scale,100*scale,
              {facing:'SW',pose:'sleep',step:0},atlas);
          }
        }
        if(rows.every(row=>row.draw?.sheet.startsWith('sleep-rig-')))break;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      atlas.dispose();
      return {rows,image:canvas.toDataURL('image/png')};
    })()`);
    assert.equal(evidence.rows.length,192);
    for(const {lifeStage,sex,wrapped,draw} of evidence.rows){
      assert.equal(draw?.sheet,`sleep-rig-${lifeStage.toLowerCase()}-${sex.toLowerCase()}${wrapped?'-wrap':''}.webp`);
      assert.equal(draw.frame,0);
      assert([1,2,5,6].includes(draw.row));
    }
    assert.deepEqual(errors,[]);
    writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(evidence.image.split(',')[1],'base64'));
    writeFileSync(output,JSON.stringify({rows:evidence.rows,errors},null,2)+'\n');
  }

  async function verifyField(){
    const wornSexes=new Set((fixture.worn??[]).map(row=>row.sex.toLowerCase()));
    const expectedSheets=['female','male'].map(sex=>'walk-rig-adult-'+sex+(wornSexes.has(sex)?'-wrap':'')+'.png');
    const expectedSleep=(fixture.expectSleep??[]).map(sex=>'sleep-rig-adult-'+sex+'.webp');
    await until(`${JSON.stringify(expectedSleep.length?expectedSleep:expectedSheets)}.every(sheet=>window.rigDraws.some(draw=>draw.sheet===sheet))`);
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
    assert(result.draws.every(({sheet,frame,row})=>Number.isInteger(frame)&&Number.isInteger(row)&&frame>=0&&frame<=(sheet.startsWith('action')?35:12)&&row>=0&&row<8));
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
    const actions=await evaluate(`(async()=>{
      const [{FieldSpriteAtlas},{drawFieldResident,FieldResidentMotion},{fieldRigActions,fieldRigActionClips}]=await Promise.all([
        import('/src/render/field-asset-atlas.ts'),import('/src/render/field-resident-presentation.ts'),
        import('/src/render/field-rig-actions.ts'),
      ]);
      const atlas=new FieldSpriteAtlas(()=>{},true);
      const canvas=document.createElement('canvas');
      canvas.width=1000;canvas.height=360;
      const ctx=canvas.getContext('2d');
      atlas.warm();
      for(const female of [true,false])for(const wrapped of [true,false])
        for(const pose of ['talk','sleep'])
          atlas.drawRigResident(ctx,female,wrapped,'S',pose,0,0,0);
      await Promise.all([...atlas.rigSheets.values()].map(sheet=>sheet.decode()));
      const interaction={active:true,phase:'Interacting'};
      const facility={...interaction,kind:'Civilization',civilizationIntent:'Craft',hasTargetGrid:true,
        targetGridX:64,targetGridY:64,facilityId:'3'};
      const partner={x:65,y:65};
      const directives=[
        ['식사','eat',{...interaction,kind:'Physical',physicalGoal:'Eat'}],
        ['음수','drink',{...interaction,kind:'Physical',physicalGoal:'Drink'}],
        ['씻기','wash',{...interaction,kind:'Physical',physicalGoal:'Wash'}],
        ['건설','build',{...facility,facilityAction:'Work'}],
        ['제작','craft',{...facility,facilityKind:'WorkSurface',facilityAction:'None'}],
        ['경작','tend',{...facility,facilityKind:'CultivatedPlot',facilityAction:'Tend'}],
        ['시설 작업','work',{...facility,facilityAction:'Fuel'}],
        ['대화','talk',{...interaction,kind:'Social',socialIntent:'Talk',targetResidentId:'2'}],
        ['돌봄','care',{...interaction,kind:'Parenting',parentingAction:'Feed',targetResidentId:'2'}],
        ['교육','teach',{...interaction,kind:'KnowledgeTeaching',targetResidentId:'2'}],
        ['수면','sleep',{...interaction,kind:'Physical',physicalGoal:'Sleep'}],
      ];
      ctx.fillStyle='#263c32';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#f2e8d2';ctx.font='17px sans-serif';
      const proof=[];
      for(const [index,[label,pose,presentation]] of directives.entries()){
        const x=50+(index%6)*166,y=139+Math.floor(index/6)*171;
        ctx.fillText(label,x-28,y-113);
        for(const [variant,sex] of ['Female','Male'].entries()){
          const wrapped=sex==='Male';
          const wornGarment=wrapped?{item:'PrimitiveWrap',material:'Fiber',quantity:1,quality:.6,durability:1}:null;
          const resident={id:String(variant+10),sex,alive:true,lifeStage:'Adult',presentation,civilization:{wornGarment}};
          const frame=new FieldResidentMotion().frame(resident,64,64,850,partner);
          window.rigDraws=[];
          drawFieldResident(ctx,resident,x+variant*61,y,64,86,frame,atlas);
          const draw=window.rigDraws.at(-1)??null;
          proof.push({label,pose,actual:frame.pose,sex,wrapped,draw,
            clip:fieldRigActions[pose]??null,index:fieldRigActionClips.indexOf(fieldRigActions[pose])});
        }
      }
      const guarded=['Social','Parenting','KnowledgeTeaching'].map(kind=>
        new FieldResidentMotion().frame({id:'guard',presentation:{...interaction,kind,parentingAction:'Feed'}},64,64,850).pose);
      atlas.dispose();
      return {proof,guarded,image:canvas.toDataURL('image/png')};
    })()`);
    assert.deepEqual(actions.guarded,['idle','idle','idle']);
    for(const item of actions.proof){
      assert.equal(item.actual,item.pose);
      assert.equal(item.draw?.sheet,`${item.pose==='sleep'?'sleep':'action'}-rig-adult-${item.sex.toLowerCase()}${item.wrapped?'-wrap':''}.webp`);
      assert.equal(Math.floor(item.draw.frame/4),item.pose==='sleep'?0:item.index);
      if(item.pose==='sleep')assert([1,2,5,6].includes(item.draw.row));
    }
    writeFileSync(output.replace(/\.json$/,'-actions.png'),Buffer.from(actions.image.split(',')[1],'base64'));
    assert.deepEqual(errors,[]);
    writeFileSync(output,JSON.stringify({...result,cases,gatherCases,actionCases:actions.proof,guarded:actions.guarded,errors},null,2)+'\n');
  }
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
