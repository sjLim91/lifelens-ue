#!/usr/bin/env python3
"""Actual G09 weather QA. BASE/build and HEAD/build served statically.
python g09-weather-smoke.py BASE_URL HEAD_URL EXACT_V8_BIN OUTPUT_DIR
Install playwright and Chromium. See accompanying provenance before reporting.
"""
import base64, hashlib, json, os, pathlib, statistics, sys, urllib.parse
from playwright.sync_api import sync_playwright

base, head, checkpoint, out = sys.argv[1:]
out = pathlib.Path(out); out.mkdir(parents=True,exist_ok=True)
sha=lambda b: hashlib.sha256(b).hexdigest()
raw=pathlib.Path(checkpoint).read_bytes()
assert sha(raw)=='6edaf9d5bdd00913b67688164a6a72f85eaca4a3d10dd4eb8bcc5010914931e3'
record=dict(key='active-world',schemaVersion=1,worldSeed='16616437913577436908',
    minute=1320,savedAtWallMs=1765000000000,snapshotBase64=base64.b64encode(raw).decode(),earthOrigin=None)
probe=r"""(()=>{
 Date.now=()=>1765000000000;
 const P=CanvasRenderingContext2D.prototype, T=window.weatherTrace={frames:[],raf:[],fieldImages:0};
 let frame,prevTime;
 const raf=ts=>{if(prevTime)T.raf.push(ts-prevTime);prevTime=ts;
   if(T.raf.length>1000)T.raf.shift();requestAnimationFrame(raf)};requestAnimationFrame(raf);
 const watched=e=>e.canvas.id==='worldCanvas';
 const mark=e=>watched(e)&&typeof e.strokeStyle==='string'&&e.strokeStyle.replaceAll(' ','')==='rgba(189,220,236,0.43)';
 for(const n of ['clearRect','fillRect','drawImage','moveTo','lineTo','stroke']){
  const f=P[n];
  P[n]=function(...a){
   if(watched(this)){
    if(n==='clearRect'){
      if(frame&&T.frames.length<200)T.frames.push(frame);
      frame={rain:[],tints:[],dpr:this.canvas.width/this.canvas.clientWidth};
    }
    if(n==='drawImage'&&String(a[0]?.src||'').includes('/field/'))T.fieldImages++;
    if(frame&&n==='fillRect'&&a[2]===this.canvas.width&&a[3]===this.canvas.height)
      if(typeof this.fillStyle==='string'&&this.fillStyle.startsWith('rgba(')&&/^(?:rgba\(63, 77, 88,|rgba\(8, 18, 34,)/.test(this.fillStyle))frame.tints.push(this.fillStyle);
    if(frame&&mark(this)){
      if(n==='moveTo')frame.from=a;
      if(n==='lineTo')frame.to=a;
      if(n==='stroke'&&frame.from&&frame.to){
        frame.rain.push({width:this.lineWidth/frame.dpr,dx:(frame.to[0]-frame.from[0])/frame.dpr,
          dy:(frame.to[1]-frame.from[1])/frame.dpr});frame.from=null;frame.to=null;
      }
    }
   }
   return f.apply(this,a);
  }
 }
})();"""
dbinit="""record=>new Promise((ok,bad)=>{
 const q=indexedDB.open('LifeLensContinuingWorld',1);
 q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
 q.onerror=()=>bad(q.error);q.onsuccess=()=>{
   const d=q.result,t=d.transaction('checkpoints','readwrite');
   t.objectStore('checkpoints').put(record);t.oncomplete=()=>{d.close();ok(true)};
   t.onerror=()=>bad(t.error);
 };
})"""
def p95(x): return sorted(x)[round((len(x)-1)*.95)]
report={}
with sync_playwright() as p:
    kw={'executable_path':os.environ['CHROMIUM_EXECUTABLE']} if os.getenv('CHROMIUM_EXECUTABLE') else {}
    browser=p.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'],**kw)
    for lane,url in [('base',base),('head',head)]:
      url=url.rstrip('/')+'/'
      for key,dpr,query in [('field-1',1,'?view=2.5d'),('field-2',2,'?view=2.5d'),('safe-2',2,'?safe=1')]:
        s=lane+'-'+key
        c=browser.new_context(viewport={'width':412,'height':915},device_scale_factor=dpr,
            is_mobile=True,has_touch=True,locale='ko-KR')
        c.route('**/g09-fixture-init',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
        c.add_init_script(probe); t=c.new_page()
        errors=[]; wasm=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.on('response',lambda r:wasm.append(r) if r.ok and urllib.parse.urlsplit(r.url).path.endswith('/lifelens_core.wasm') else None)
        try:
          t.goto(url+'g09-fixture-init'); t.evaluate(dbinit,record)
          t.goto(url+query,wait_until='domcontentloaded')
          # Safe mode has no enabled field camera control; wait for the exact old
          # save's restored clock rather than the field-only recenter button.
          t.wait_for_function("document.querySelector('#timeLabel')?.textContent.includes('22:00')",timeout=45000)
          if key.startswith('field'):
            t.wait_for_function("document.querySelector('.world-recenter')&&!document.querySelector('.world-recenter').disabled",timeout=45000)
          assert t.locator('#timeLabel').first.text_content().find('22:00')>=0
          if key.startswith('field'):
            t.wait_for_function('weatherTrace.fieldImages>0&&weatherTrace.frames.some(f=>f.rain.length>=8)',timeout=30000)
          # Soft renderer metrics are diagnostic. Do not treat software Chromium as a phone.
          t.evaluate("weatherTrace.frames.length=0;weatherTrace.raf.length=0")
          t.wait_for_timeout(10000)
          trace=t.evaluate('weatherTrace')
          file=out/(s+'.png');t.screenshot(path=str(file),animations='disabled')
          canvas=out/(s+'-canvas.png')
          bitmap=t.locator('#worldCanvas').evaluate('e=>e.toDataURL()')
          canvas.write_bytes(base64.b64decode(bitmap.split(',',1)[1]))
          (out/(s+'-trace.json')).write_text(json.dumps(trace))
          rain=[x for f in trace['frames'] if f['rain'] for x in f['rain']]
          counts=[len(x['rain']) for x in trace['frames'] if x['rain']]
          case=dict(dpr=statistics.median(f['dpr'] for f in trace['frames']) if trace['frames'] else None,width=statistics.median(x['width'] for x in rain) if rain else None,
              count=statistics.median(counts) if counts else 0,
              dx=statistics.median(x['dx'] for x in rain) if rain else None,
              dy=statistics.median(x['dy'] for x in rain) if rain else None,
              screenshots={x.name:sha(x.read_bytes()) for x in [file,canvas]},errors=errors,
              wasm=sorted(set(sha(r.body()) for r in wasm)),fieldImages=trace['fieldImages'],
              tints=sorted(set(color for f in trace['frames'] for color in f['tints'])),
              rafP95=p95(trace['raf']) if trace['raf'] else None)
          report[s]=case
          assert not errors and case['wasm'] and len(case['wasm'])==1
          if key=='safe-2':assert not rain and not trace['fieldImages']
          if key.startswith('field'):assert rain and counts and trace['fieldImages']>0
        except Exception as exc:
          (out/(s+'-failure.json')).write_text(json.dumps(dict(error=str(exc),url=t.url,
            console=errors,body=t.locator('body').inner_text(timeout=4000)[:4000])))
          t.screenshot(path=str(out/(s+'-failure.png')),timeout=5000)
          raise
        finally:
          (out/'report.json').write_text(json.dumps(report,indent=2))
          c.close()
    browser.close()
a,b,c,d=[report[key] for key in ('base-field-1','base-field-2','head-field-1','head-field-2')]
assert len({tuple(v['wasm']) for v in report.values()})==1
assert a['tints'] and a['tints']==b['tints']==c['tints']==d['tints']
assert b['dpr']>a['dpr']>0
assert abs(b['width']-1.1/b['dpr'])<.015
assert all(abs(x['width']-1.1)<.015 for x in (a,c,d))
assert c['count']==d['count'] and b['count']>=d['count']
assert abs(c['dx']-d['dx'])<.03 and abs(c['dy']-d['dy'])<.03
print(json.dumps(report,indent=2))
