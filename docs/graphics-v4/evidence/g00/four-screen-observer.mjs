// LifeLens 배포판 조작 검증. Node.js 내장 WebSocket 필요.
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await fs.mkdir('results',{recursive:true});
const sizes=[[360,800,true],[412,915,true],[915,412,true],[1440,900,false]];
const requested=process.argv[2]?sizes.filter(([w])=>w===Number(process.argv[2])):sizes;
const url=process.env.LIFELENS_URL||'https://sjLim91.github.io/lifelens-ue/?view=2.5d';
const tag=()=>new Date().toISOString();
for(const [width,height,mobile] of requested){
  const name=width+'x'+height;
  const profile=await fs.mkdtemp('/tmp/ll-vp-profile-');
  const chrome=spawn(process.env.CHROME_BIN||'chromium',['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  let ws,fontData,stage='boot';
  const errors=[],httpErrors=[],checks=[];
  try{
    let port;
    for(let i=0;i<100&&!port;i++){try{port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);}catch{}if(!port)await sleep(100);}
    assert(port,'Chrome CDP absent');
    const origin='http://127.0.0.1:'+port;
    const pages=await fetch(origin+'/json/list').then(r=>r.json());
    const version=await fetch(origin+'/json/version').then(r=>r.json());
    ws=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
    await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
    const bag=new Map();let id=0;
    ws.onmessage=e=>{
      const msg=JSON.parse(e.data);
      if(msg.id){const p=bag.get(msg.id);if(p){bag.delete(msg.id);clearTimeout(p.t);msg.error?p.j(Error(JSON.stringify(msg.error))):p.r(msg.result);}}
      if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description??msg.params.exceptionDetails.text);
      if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400)httpErrors.push([msg.params.response.status,msg.params.response.url]);
    };
    const c=(method,params={})=>new Promise((r,j)=>{const i=++id;bag.set(i,{r,j,t:setTimeout(()=>{bag.delete(i);j(Error(method+' timed out'));},15000)});ws.send(JSON.stringify({id:i,method,params}));});
    const ev=async expression=>{const x=await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description??x.exceptionDetails.text);return x.result.value;};
    const waitFor=async (expr,label,n=100)=>{
      let v=null;
      for(let i=0;i<n;i++){try{v=await ev(expr);if(v)return v;}catch{}await sleep(180);}
      const x=await ev('({url:location.href,body:document.body?.innerText.slice(0,700),vw:innerWidth,vh:innerHeight})').catch(()=>null);
      throw Error(label+' not observed '+JSON.stringify({v,x}));
    };
    const selector=(s,index=0)=>`document.querySelectorAll(${JSON.stringify(s)})[${index}]`;
    const hits=async(s,index=0)=>ev(`(()=>{
      const e=${selector(s,index)};if(!e)return null;
      const r=e.getBoundingClientRect(),px=r.left+r.width/2,py=r.top+r.height/2;
      const fractions=[[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]];
      const hit=fractions.map(([x,y])=>{const q=document.elementFromPoint(r.left+r.width*x,r.top+r.height*y);return {owns:!!q&&(q===e||e.contains(q)),occluder:q ? (q.id||String(q.className)||q.nodeName) : null};});
      return {label:e.getAttribute('aria-label')||e.textContent?.trim()||'',rect:[r.left,r.top,r.width,r.height].map(x=>+x.toFixed(1)),x:px,y:py,inside:r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,disabled:!!e.disabled,hit};
    })()`);
    const pointer=async(x,y)=>{
      if(mobile){await c('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await c('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
      else{await c('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,x,y});await c('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x,y});}
    };
    const tap=async (key,s,index=0)=>{
      const data=await hits(s,index);
      checks.push({key,...data});
      if(!data?.hit?.[0]?.owns||data.disabled)throw Error(key+' not tappable '+JSON.stringify(data));
      await pointer(data.x,data.y);
    };
    const capture=async n=>{const a=await c('Page.captureScreenshot',{format:'jpeg',quality:76,fromSurface:true,captureBeyondViewport:false});await fs.writeFile('results/'+name+'-'+n+'.jpg',Buffer.from(a.data,'base64'));};
    const save=async()=>ev(`(async()=>{
      const names=await indexedDB.databases(); if(!names.some(x=>x.name==='LifeLensContinuingWorld'))return null;
      return new Promise((ok,bad)=>{const req=indexedDB.open('LifeLensContinuingWorld',1);
        req.onerror=()=>bad(req.error);req.onsuccess=()=>{const db=req.result;
          if(!db.objectStoreNames.contains('checkpoints')){db.close();return ok(null);}
          const read=db.transaction('checkpoints','readonly').objectStore('checkpoints').get('active-world');
          read.onerror=()=>{db.close();bad(read.error)};read.onsuccess=()=>{const r=read.result;db.close();ok(r?{seed:r.worldSeed,minute:r.minute,bytesB64:r.snapshotBase64?.length}:null);};};});
      })()`);
    await c('Runtime.enable');await c('Page.enable');await c('Network.enable');
    await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile,screenWidth:width,screenHeight:height});
    await c('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:mobile?2:1});
    await c('Page.navigate',{url});
    stage='field ready';
    const ready=`!document.querySelector('.error-card:not(.hidden)')&&document.getElementById('status')?.textContent.includes('시뮬레이션 코어 연결됨')&&/인구\\s+[1-9]\\d*/.test(document.querySelector('#livingOverlay')?.textContent||'')&&document.querySelector('#worldCanvas')?.width>100`;
    await waitFor(ready,stage,240);
    const metric=await ev('({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,coarse:matchMedia("(pointer: coarse)").matches,ua:navigator.userAgent,js:[...document.scripts].filter(x=>x.src).map(x=>x.src),css:[...document.querySelectorAll("link[rel=stylesheet]")].map(x=>x.href)})');
    assert.equal(metric.width,width);assert.equal(metric.height,height);
    fontData=metric;
    const save0=await save();
    checks.push({key:'initial save',value:save0});
    await capture('field');
    stage='top bar map';
    await tap(stage,'.earth-topbar-actions button',0);
    await waitFor('document.querySelector(".illustrated-map-footer")?.innerText.match(/관측 청크 [1-9][0-9]*/)?.[0]', 'region overlay data');
    checks.push({key:'region canvas',...(await hits('.illustrated-map-stage canvas'))});
    await tap('region zoom +','[aria-label="지도 확대"]');
    await waitFor('document.querySelector("[aria-label=\\"지도 축소\\"]")&&!document.querySelector("[aria-label=\\"지도 축소\\"]").disabled','region zoom activated');
    await tap('region zoom −','[aria-label="지도 축소"]');
    await waitFor('!!document.querySelector("[aria-label=\\"지도 축소\\"]")?.disabled','region zoom reset');
    await capture('map');
    await tap('map close','[aria-label="지역 지도 닫기"]');
    await waitFor('!document.querySelector(".illustrated-map-stage")','region closed');
    stage='region center selection';
    await tap('reopen regional preview','.earth-topbar-actions button',0);
    await waitFor('document.querySelector(".illustrated-map-footer")?.innerText.match(/관측 청크 [1-9][0-9]*/)?.[0]', 'region reopened');
    await tap('map center selection','.illustrated-map-stage canvas');
    await waitFor('!document.querySelector(".illustrated-map-stage")','center selection returns to field');
    stage='globe';
    await tap('top bar globe','.earth-topbar-actions button',1);
    await waitFor('!!document.querySelector(".earth-globe-dialog")','earth dialog present');
    const globeReady=`(()=>{const e=document.querySelector('.earth-globe-stage canvas');const err=document.querySelector('.earth-globe-stage [role=alert]');return e?.width>10?{width:e.width,height:e.height}:err?.innerText?{error:err.innerText}:null;})()`;
    let g;try{g=await waitFor(globeReady,'earth canvas',100);}catch{g=await ev('({error:document.querySelector(".earth-globe-stage")?.innerText||"not observed"})');}
    checks.push({key:'earth readiness',value:g});
    if(!g?.width)throw Error('actual globe canvas not established: '+JSON.stringify(g));
    checks.push({key:'globe canvas',...(await hits('.earth-globe-stage canvas'))});
    for(let i=1;i<=3;i++)await tap('globe zoom + '+i,'[aria-label="지구본 확대"]');
    const closeScale=await waitFor('document.querySelector(".earth-scale-controls b")?.textContent.includes("지역 자연지리")','globe regional zoom effect');
    await tap('globe zoom −','[aria-label="지구본 축소"]');
    const backScale=await waitFor('document.querySelector(".earth-scale-controls b")?.textContent.trim()==="지역"','globe zoom-out effect');
    checks.push({key:'globe scale change',closeScale,backScale});
    await capture('globe');
    await tap('globe close','[aria-label="지구본 닫기"]');
    await waitFor('!document.querySelector(".earth-globe-dialog")','earth dialog closed');
    stage='saved field to region route';
    const before=await save();
    await tap('field → region','.isometric-view-switch');
    await waitFor(`new URL(location.href).searchParams.get('view')==='region' && (${ready})`,'regional route ready',160);
    const region=await save();
    checks.push({key:'durable field → region',before,value:region});
    stage='saved region to field route';
    await tap('region → field','.isometric-view-switch');
    await waitFor(`new URL(location.href).searchParams.get('view')==='2.5d' && (${ready})`,'field route restored',160);
    const final=await save();
    checks.push({key:'durable region → field',before:region,value:final});
    if(!before||!region||!final||before.seed!==region.seed||region.seed!==final.seed||before.minute>region.minute||region.minute>final.minute)throw Error('save identity/timing did not survive verified transitions');
    if(errors.length)throw Error('browser exceptions '+errors.join(' | '));
    const result={viewport:[width,height,mobile],browser:version.Browser,metric,checks,errors,httpErrors,passed:true};
    await fs.writeFile('results/'+name+'.json',JSON.stringify(result,null,2)+'\n');
    console.log(tag(),name,'PASS',JSON.stringify({globe:g,initial:save0,field:before,region,final,httpErrors}));
  }catch(e){
    await fs.writeFile('results/'+name+'.json',JSON.stringify({viewport:[width,height,mobile],metric:fontData,errors,httpErrors,stage,checks,passed:false,error:String(e)},null,2)+'\n');
    console.error(tag(),name,stage,String(e));
    process.exitCode=1;
  }finally{ws?.close();chrome.kill();}
}
