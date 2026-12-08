import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const require=createRequire(resolve(process.env.PLAYWRIGHT_ROOT??process.cwd(),'package.json'));
const {chromium}=require('playwright');
const [base,head,fixturePath,truthPath,out]=process.argv.slice(2);
const mode=process.env.RENDER_MODE??'safe';
assert.ok(mode==='field'||mode==='safe');
if(!out)throw Error('node paired.mjs BASE_URL HEAD_URL FIXTURE_JSON TRUTH_JSON OUT_JSONL');
const f=JSON.parse(fs.readFileSync(fixturePath,'utf8'));
const truth=JSON.parse(fs.readFileSync(truthPath,'utf8'));
const index=truth.people.findIndex(p=>String(p.id)===String(truth.chosen));
assert.ok(index>=0);
const eventCount=truth.people[index].lifeHistory.length;
assert.ok(eventCount>=1);
const sha=b=>createHash('sha256').update(b).digest('hex');
const roots={base:new URL(base),head:new URL(head)};
const assets={};
for(const v of ['base','head']){
  assets[v]={};
  for(const p of ['lifelens_core.js','lifelens_core.wasm']){
    const r=await fetch(new URL('runtime/'+p,roots[v]));
    assert.ok(r.ok);
    if(p.endsWith('.wasm'))assert.equal(r.headers.get('content-type'),'application/wasm');
    assets[v][p]=sha(Buffer.from(await r.arrayBuffer()));
  }
}
assert.deepEqual(assets.base,assets.head,'the same supplied Core JS/WASM must anchor both arms');
const chromiumArgs=['--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
process.env.FONTCONFIG_PATH=process.env.FONTCONFIG_PATH??'/etc/fonts';
const browser=await chromium.launch({...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),headless:true,args:chromiumArgs});
const cfg={viewport:{width:412,height:915},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'ko-KR'};
const emit=x=>fs.appendFileSync(out,JSON.stringify(x)+'\n');
fs.writeFileSync(out,'');
emit({kind:'manifest',baseSha:process.env.BASE_SHA??null,headSha:process.env.HEAD_SHA??null,versions:{chromium:browser.version(),node:process.version},cfg,assets,
      seed:f.worldSeed,fixtureMinute:f.minute,fixtureBytesSha:sha(Buffer.from(f.snapshotBase64,'base64')),actor:truth.chosen,eventCount,clockFrozenAtFixtureWallMs:true,
      mode, testProtocol:mode==='field'?'8 reversed-start paired 12s windows and 3s warm-up':'4 alternating 6.5s windows',label:'headless emulation; no claim of physical-device FPS, heavy history, touch quality or long soak'});
async function capture(page,cdp,ms){
  const read=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const prior=await read();
  const data=await page.evaluate(duration=>new Promise(resolve=>{
    const intervals=[],long=[];
    const observer=PerformanceObserver.supportedEntryTypes.includes('longtask')?new PerformanceObserver(list=>long.push(...list.getEntries().map(e=>e.duration))):null;
    observer?.observe({type:'longtask'});
    const start=performance.now();let previous=0;
    const frame=time=>{
      if(previous)intervals.push(time-previous);
      previous=time;
      if(performance.now()-start<duration)requestAnimationFrame(frame);
      else{observer?.disconnect();resolve({intervals,long,elapsed:performance.now()-start});}
    };
    requestAnimationFrame(frame);
  }),ms);
  const end=await read();
  const sorted=[...data.intervals].sort((a,b)=>a-b);
  assert.ok(sorted.length>10);
  const pct=q=>sorted[Math.ceil(q*sorted.length)-1];
  const metrics={sampleMs:data.elapsed,frames:sorted.length,p50Ms:pct(.50),p95Ms:pct(.95),maxMs:sorted.at(-1),
    gapsAbove33_4:sorted.filter(x=>x>33.4).length,gapsAbove50:sorted.filter(x=>x>50).length,
    longTaskCount:data.long.length,longTotalMs:data.long.reduce((a,b)=>a+b,0)};
  for(const k of ['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','LayoutCount','RecalcStyleCount']){
    assert.ok(Number.isFinite(prior[k])&&Number.isFinite(end[k]),'unavailable CDP metric '+k);
    metrics[k]=end[k]-prior[k];
  }
  return metrics;
}
try{
  const pairs=mode==='field'?8:Number(process.env.REPS??4);
  const sample=mode==='field'?12000:Number(process.env.SAMPLE_MS??6500);
  for(let pair=0;pair<pairs;pair++){
    let pairedName;
    for(const v of (pair+(mode==='field'?1:0))%2===0?['base','head']:['head','base']){
      const ctx=await browser.newContext(cfg);
      const page=await ctx.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      try{
        await ctx.route(new URL('fixture-init',roots[v]).href,route=>route.fulfill({body:'<!doctype html><html></html>',contentType:'text/html'}));
        await ctx.addInitScript(ms=>{Date.now=()=>ms;},f.savedAtWallMs);
        await page.goto(new URL('fixture-init',roots[v]).href);
        await page.evaluate(record=>new Promise((pass,fail)=>{
          const open=indexedDB.open('LifeLensContinuingWorld',1);
          open.onupgradeneeded=()=>open.result.createObjectStore('checkpoints',{keyPath:'key'});
          open.onerror=()=>fail(open.error);
          open.onsuccess=()=>{
            const db=open.result, tx=db.transaction('checkpoints','readwrite');
            tx.objectStore('checkpoints').put(record);
            tx.oncomplete=()=>{db.close();pass();};
            tx.onerror=()=>fail(tx.error);
          };
        }),f);
        const url=new URL(roots[v]);url.searchParams.set(mode==='field'?'view':'safe',mode==='field'?'2.5d':'1');
        await page.goto(url.href,{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>document.querySelector('.world-recenter')&&!document.querySelector('.world-recenter').disabled,null,{timeout:60000});
        await page.locator('.mobile-navigation').getByRole('button',{name:'주민',exact:true}).tap();
        const cards=page.locator('dialog[open] .resident-card');
        const target=cards.filter({has:page.locator('.resident-title strong',{hasText:/^(지원|Jiwon)$/i})});
        await target.tap();
        await page.getByRole('button',{name:'상세 보기',exact:true}).tap();
        const name=await page.locator('dialog[open] #mobile-modal-title').innerText();
        if(pairedName===undefined)pairedName=name;else assert.equal(name,pairedName,'different selected resident');
        assert.equal(await page.locator('.resident-life-history').count(),v==='head'?1:0,'unexpected mount count');
        await page.waitForTimeout(mode==='field'?3000:1500);
        const stage=async()=>({
          clock:await page.locator('#timeLabel').first().innerText(),
          dimensions:await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio,document.visibilityState])});
        const start=await stage();
        assert.deepEqual(start.dimensions,[412,915,2,'visible']);
        const cdp=await ctx.newCDPSession(page);
        await cdp.send('Performance.enable');
        const metrics=await capture(page,cdp,sample);
        const finish=await stage();
        assert.equal(errors.length,0);
        emit({kind:'sample',pair,v,name,start,finish,metrics});
        console.error(v,pair,metrics.p95Ms,metrics.TaskDuration);
      }catch(e){
        emit({kind:'failed-arm',pair,v,errors,error:String(e)});
        throw e;
      }finally{await ctx.close();}
    }
  }
}finally{await browser.close();}
