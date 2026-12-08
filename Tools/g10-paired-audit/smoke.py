#!/usr/bin/env python3
"""#1235 matched mobile product QA. python3 g10-smoke.py BASE_URL HEAD_URL checkpoint.bin OUTPUT_DIR
Requires playwright + chromium and pillow. Serve package built output, not Vite dev.
Optional CHROMIUM_EXECUTABLE is an explicit local override, else Playwright Chromium.
"""
import os, sys, json, pathlib, hashlib, base64, re
from urllib.parse import urljoin, urlsplit
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright, expect
BASE, HEAD, RAW, OUT = sys.argv[1:]
OUT = pathlib.Path(OUT)
OUT.mkdir(parents=True, exist_ok=True)
RAW_BYTES = pathlib.Path(RAW).read_bytes()
digest = lambda b: hashlib.sha256(b).hexdigest()
START_HASH = '4d08a28fb450455256e019baad87791a85f88b5f991d50434c0108ce95376e89'
WASM_HASH = 'a614b18a70e862807653f176200b241d07884c10d8cf4a3ec28dff325696d357'
assert digest(RAW_BYTES) == START_HASH and int.from_bytes(RAW_BYTES[8:12], 'little') == 8
WALL = 1765000000000
START = {'key':'active-world','schemaVersion':1,'worldSeed':'8','minute':29280,
         'savedAtWallMs':WALL,'snapshotBase64':base64.b64encode(RAW_BYTES).decode(),'earthOrigin':None}
DB = """async ({write}) => {
  const db=await new Promise((ok,fail)=>{
    const q=indexedDB.open('LifeLensContinuingWorld',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
    q.onsuccess=()=>ok(q.result); q.onerror=()=>fail(q.error);
  });
  return await new Promise((ok,fail)=>{
    const t=db.transaction('checkpoints',write?'readwrite':'readonly'), s=t.objectStore('checkpoints');
    const q=write?s.put(write):s.get('active-world');
    t.oncomplete=()=>{db.close(); ok(q.result)}; t.onerror=()=>fail(t.error);
  });
}"""
def save(page):
    s=page.evaluate(DB, {'write':None})
    b=base64.b64decode(s['snapshotBase64'])
    return {'seed':s['worldSeed'],'minute':s['minute'],'bytes':len(b),'sha256':digest(b),
            'v':int.from_bytes(b[8:12],'little')}
def ready(page):
    expect(page.locator('.world-recenter')).to_be_enabled(timeout=45000)
    page.wait_for_function("window.__g10Trace.clear > 0",timeout=45000)
def mobile_btn(page,name):
    return page.locator('.mobile-navigation').get_by_role('button',name=name,exact=True)
def select(page, who):
    mobile_btn(page,'주민').tap()
    cards=page.locator('dialog[open] .resident-card')
    expect(cards.first).to_be_visible()
    known=cards.filter(has=page.locator('.resident-title strong',has_text=re.compile(r'^(지원|Jiwon)$',re.I)))
    expect(known).to_have_count(1)
    target=known if who else cards.filter(has_not=page.locator('.resident-title strong',has_text=re.compile(r'^(지원|Jiwon)$',re.I))).first
    name=target.locator('.resident-title strong').text_content().strip()
    target.tap()
    aside=page.locator('.mobile-resident-observation')
    expect(aside).to_be_visible()
    aside.get_by_role('button',name='상세 보기',exact=True).tap()
    expect(page.locator('dialog[open] #mobile-modal-title')).to_have_text(name)
    return name
def close(page):
    page.locator('dialog[open]').get_by_role('button',name='팝업 닫기').tap()
    expect(page.locator('dialog[open]')).to_have_count(0)
def shot(page,key,canvas=False):
    f=OUT/(key+'.png')
    page.screenshot(path=str(f),animations='disabled',timeout=30000)
    r={'file':f.name,'sha256':digest(f.read_bytes())}
    if canvas:
        b=page.locator('#worldCanvas').evaluate('e=>e.toDataURL()')
        u=OUT/(key+'-canvas.png')
        u.write_bytes(base64.b64decode(b.split(',',1)[1]))
        r.update(canvasFile=u.name,canvasSHA256=digest(u.read_bytes()))
    return r
def compare(file_a,file_b):
    a=Image.open(OUT/file_a).convert('RGB')
    b=Image.open(OUT/file_b).convert('RGB')
    assert a.size==b.size
    d=ImageChops.difference(a,b)
    means=ImageStat.Stat(d).mean
    changed=sum(max(rgb)>0 for rgb in d.getdata())
    return {'samePixels':changed==0,'size':a.size,'meanAbsRgb':means,
            'changedPixelFraction':changed/(a.width*a.height)}
def check_event(page):
    sec=page.locator('dialog[open] section[aria-label="생애 기록"]')
    expect(sec).to_have_count(1)
    sec.scroll_into_view_if_needed()
    expect(sec.get_by_role('heading',name='생애 기록',exact=True)).to_be_visible()
    row=sec.locator('li')
    expect(row).to_have_count(1)
    expect(row.locator('strong')).to_have_text('상실')
    # m28080 is day 20 at noon. Unresolved related actor is truthfully identified by ID.
    expect(row.locator('span')).to_have_text('20일차 · 12:00')
    expect(row.locator('small')).to_contain_text('#3')
    box=sec.bounding_box()
    assert box and box['x']>=0 and box['x']+box['width']<=413
    return {'heading':row.locator('strong').inner_text(),'at':row.locator('span').inner_text(),
            'related':row.locator('small').inner_text(),'bounds':box}
report={'fixture':{'seed':'8','minute':29280,'actor':'4','type':'Bereavement','eventMinute':28080,
                   'related':'3','oldCheckpointSHA256':START_HASH},'cases':{}}
with sync_playwright() as p:
    args=['--no-sandbox','--disable-dev-shm-usage']
    kw={'executable_path':os.environ['CHROMIUM_EXECUTABLE']} if os.getenv('CHROMIUM_EXECUTABLE') else {}
    browser=p.chromium.launch(headless=True,args=args,**kw)
    report['chromium']=browser.version
    for lane,url0 in [('base',BASE),('head',HEAD)]:
        # Input URLs are the fully served app entry prefix ending in slash.
        url0=url0.rstrip('/')+'/'
        for mode,query in [('field','?view=2.5d'),('safe','?safe=1')]:
            key=lane+'-'+mode
            c=browser.new_context(viewport={'width':412,'height':915},device_scale_factor=2,
                                  is_mobile=True,has_touch=True,locale='ko-KR')
            c.route('**/g10-fixture-init',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
            c.add_init_script("""globalThis.__g10Wall=Number(sessionStorage.getItem('g10-wall'))||1765000000000;
              Date.now=()=>globalThis.__g10Wall;
              globalThis.__g10Trace={clear:0,field:0,touch:0};
              addEventListener('touchstart',e=>{if(e.isTrusted)__g10Trace.touch++},{capture:true,passive:true});
              const clear=CanvasRenderingContext2D.prototype.clearRect;
              CanvasRenderingContext2D.prototype.clearRect=function(...a){
                if(this.canvas.id==='worldCanvas') __g10Trace.clear++;
                return clear.apply(this,a)
              };
              const draw=CanvasRenderingContext2D.prototype.drawImage;
              CanvasRenderingContext2D.prototype.drawImage=function(img,...a){
                if(this.canvas.id==='worldCanvas'&&String(img?.src||'').includes('/field/')) __g10Trace.field++;
                return draw.call(this,img,...a)
              };""")
            page=c.new_page()
            page.set_default_timeout(15000)
            errors=[]; warnings=[]; failed=[]; wasm=[]; http=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console',lambda m:warnings.append(m.text) if m.type in ('warning','error') else None)
            page.on('requestfailed',lambda r:failed.append([r.url,r.failure]))
            def response(r):
                if r.url.startswith(url0) and r.status >= 400: http.append([r.status,r.url])
                if urlsplit(r.url).path.endswith('/lifelens_core.wasm') and r.ok:
                    wasm.append(r)
            page.on('response',response)
            case={'mode':mode,'url':url0+query,'errors':errors,'warnings':warnings,
                  'requestFailures':failed,'httpErrors':http}
            report['cases'][key]=case
            try:
                page.goto(urljoin(url0,'g10-fixture-init'))
                page.evaluate(DB,{'write':START})
                page.goto(url0+query,wait_until='domcontentloaded')
                ready(page)
                case['mobile']=page.evaluate("({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches})")
                assert case['mobile']=={'w':412,'h':915,'dpr':2,'coarse':True}
                if mode=='field': page.wait_for_function('window.__g10Trace.field>10',timeout=30000)
                case['start']=save(page)
                assert (case['start']['seed'],case['start']['minute'],case['start']['sha256'])==('8',29280,START_HASH)
                assert wasm and {digest(x.body()) for x in wasm}=={WASM_HASH}
                case['wasmSHA256']=WASM_HASH
                case['before']=shot(page,key+'-world',canvas=True)
                case['selectedActor']=select(page,True)
                if lane=='head': case['event']=check_event(page)
                else: expect(page.locator('dialog[open] section[aria-label="생애 기록"]')).to_have_count(0)
                case['selected']=shot(page,key+'-selected')
                close(page)
                case['otherActor']=select(page,False)
                assert case['otherActor']!=case['selectedActor']
                if lane=='head':
                    expect(page.locator('dialog[open] section[aria-label="생애 기록"]')).to_contain_text(
                        '이 주민에게 기록된 생애 사건이 없습니다.')
                close(page)
                assert select(page,True)==case['selectedActor']
                if lane=='head':
                    repeat=check_event(page)
                    assert {k:v for k,v in repeat.items() if k!='bounds'}=={k:v for k,v in case['event'].items() if k!='bounds'}
                close(page)
                case['afterObservation']=save(page)
                assert case['afterObservation']==case['start']
                # Update the normal wall-clock input only; step via product's normal simulation clock.
                # pagehide event drives product checkpoint persistence before real browser reload.
                page.evaluate("""window.__g10Wall+=500;sessionStorage.setItem('g10-wall',String(window.__g10Wall))""")
                expect(page.locator('#timeLabel').first).not_to_contain_text('08:00',timeout=10000)
                page.wait_for_timeout(550)
                page.evaluate("dispatchEvent(new Event('pagehide'))")
                page.wait_for_function("""async ()=>{const q=indexedDB.open('LifeLensContinuingWorld',1);
                    const d=await new Promise(ok=>q.onsuccess=()=>ok(q.result));
                    return await new Promise(ok=>{const t=d.transaction('checkpoints');
                      const r=t.objectStore('checkpoints').get('active-world');
                      t.oncomplete=()=>{d.close();ok(r.result?.minute===29286)};
                    })}""",timeout=15000)
                case['updated']=save(page)
                assert case['updated']['seed']=='8' and case['updated']['minute']==29286
                page.reload(wait_until='domcontentloaded')
                ready(page)
                case['restoredAfterUpdate']=save(page)
                assert case['restoredAfterUpdate']==case['updated']
                assert select(page,True)==case['selectedActor']
                if lane=='head':
                    r=check_event(page);case['restoredEvent']=r
                    assert {k:v for k,v in r.items() if k!='bounds'}=={k:v for k,v in case['event'].items() if k!='bounds'}
                case['plot']=page.evaluate('window.__g10Trace')
                assert case['plot']['touch']>0 and case['plot']['clear']>0
                if mode=='safe': assert case['plot']['field']==0
                assert not errors,errors
                assert not any('same key' in x or 'unique "key"' in x for x in warnings),warnings
                # Other optional requests are diagnostic; WASM and product interactions themselves are required above.
            finally:
                (OUT/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
                c.close()
    browser.close()
for mode in ['field','safe']:
    a,b=(report['cases'][lane+'-'+mode] for lane in ('base','head'))
    assert a['updated']==b['updated'] and a['restoredAfterUpdate']==b['restoredAfterUpdate']
    visual=compare(a['before']['canvasFile'],b['before']['canvasFile'])
    assert max(visual['meanAbsRgb'])<6,visual  # coarse guard, not exact frame parity; weather animation is allowed.
    report.setdefault('visual',{})[mode]={'worldCanvas':visual,'normalScreenshots':[a['before'],b['before']],
                                          'detailScreenshots':[a['selected'],b['selected']]}
(OUT/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
print(json.dumps(report['visual'],ensure_ascii=False))
