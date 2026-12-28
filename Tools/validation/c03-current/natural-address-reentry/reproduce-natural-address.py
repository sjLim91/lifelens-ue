import base64,hashlib,http.server,threading,tempfile,pathlib,time,os,signal,subprocess,json,re,contextlib,sys
from urllib.parse import unquote,urlsplit
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parent;P=pathlib.Path(os.environ['LIFELENS_PAGES']).resolve();inputb64=pathlib.Path(os.environ['LIFELENS_INPUT_B64']).read_text().strip();inp=hashlib.sha256(base64.b64decode(inputb64)).hexdigest();assert inp=='0df879eb5d2bd74f7449d0965355b213976c5c5ea7070ed1e3165dc3af6c4ce9'
t0=time.monotonic()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def translate_path(self,s):
  x=unquote(urlsplit(s).path)
  
  return str(P/(x[len('/lifelens-ue/'):] or 'index.html')) if x.startswith('/lifelens-ue/') else str(R/'blank.html')
datajs="""async () => {const d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});let r=await new Promise((ok,no)=>{let q=d.transaction('checkpoints').objectStore('checkpoints').get('active-world');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});d.close();return r?{seed:r.worldSeed,m:r.minute,clock:r.savedAtWallMs,s:r.snapshotBase64}:null}"""
def slim(r):return {'seed':r['seed'],'m':r['m'],'wallMs':r['clock'],'bytes':len(base64.b64decode(r['s'])),'sha256':hashlib.sha256(base64.b64decode(r['s'])).hexdigest()}
def minut(pg):
 t=pg.locator('#timeLabel').inner_text(timeout=5000);dm=re.search(r'(\d+)일차.*?(\d\d):(\d\d)',t)
 if not dm:return -1
 a,b,c=map(int,dm.groups());return (a-1)*1440+b*60+c
def enter(pg,url):
 begin=time.monotonic();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(url+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'",timeout=60000);print('READY',pg.url,pg.evaluate("document.body.innerText")[:1300],pg.evaluate("Array.from(document.querySelectorAll('[id]')).map(n=>n.id).slice(0,30)"),flush=True);pg.wait_for_function("()=>document.getElementById('timeLabel')&&document.getElementById('livingOverlay')",timeout=10000);return {'elapsedMs':round((time.monotonic()-begin)*1000),'visible':minut(pg),'countText':pg.locator('#livingOverlay').inner_text(),'errors':errs}
import hashlib
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);server.daemon_threads=True;threading.Thread(target=server.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(server.server_port)
def telemetry(page):
 return page.evaluate('''()=>{let t=window.__LLaddr;return t?{put:t.put,reads:t.reads.map(x=>[x.m,x.s.length]),events:t.events}:null}''')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('LIFELENS_CHROMIUM','chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 ctx.add_init_script('''{const t=window.__LLaddr={put:0,reads:[],events:[]};for(const k of ['pagehide','pageshow','visibilitychange'])window.addEventListener(k,e=>t.events.push([k,document.visibilityState]));const get=IDBObjectStore.prototype.get,put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.get=function(...args){const req=get.apply(this,args);if(this.name==='checkpoints'&&args[0]==='active-world'&&this.transaction.mode==='readonly')req.addEventListener('success',()=>{const r=req.result;if(r)t.reads.push({m:r.minute,s:r.snapshotBase64})});return req};IDBObjectStore.prototype.put=function(...args){if(this.name==='checkpoints')++t.put;return put.apply(this,args)}}''')
 pg=ctx.new_page();pg.goto(origin+'/probe');pg.evaluate("""async x=>{let d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise((ok,no)=>{let tx=d.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({key:'active-world',schemaVersion:1,worldSeed:'874213954',minute:805680,savedAtWallMs:Date.now(),snapshotBase64:x,earthOrigin:null});tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error)});d.close()}""",inputb64)
 original=slim(pg.evaluate(datajs)); assert original['sha256']==inp; a=enter(pg,origin)
 other=ctx.new_page();other.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded')
 other.wait_for_function("()=>document.body.innerText.includes('다른 탭에서 LifeLens 월드를 실행 중입니다')",timeout=40000)
 contested=telemetry(other); assert contested['put']==0 and contested['reads']==[],contested
 deadline=time.monotonic()+45
 while True:
  beforeSwitch=slim(pg.evaluate(datajs))
  if 'after' not in sys.argv or beforeSwitch['m']>original['m']:break
  assert time.monotonic()<deadline,'periodic commit not observed yet'
  time.sleep(.15)
 if 'after' in sys.argv:other.screenshot(path=str(R/'address-contention-after.png'))
 live=minut(pg);pg.goto(origin+'/probe',wait_until='load')
 aExit=pg.evaluate('''()=>({handoff:sessionStorage.getItem('lifelens-exit-checkpoint-v1'),location:location.pathname})''');assert aExit['handoff'] is None
 # Both pages are alive, but the original writer has navigated away. From this point no other product writer is active until reload below.
 independent=ctx.new_page();independent.goto(origin+'/probe');d1=independent.evaluate(datajs);time.sleep(.3);d2=independent.evaluate(datajs)
 assert d1==d2 and d2['m']>=beforeSwitch['m'] and d2['m']<=live+60,(slim(d1),slim(d2),live)
 # Reload the previously refused tab; intercept only a successful DB read, not the Core.
 boot=enter(other,origin);received=other.evaluate('''()=>window.__LLaddr.reads[0]''');assert received['s']==d2['s'] and received['m']==d2['m'];assert boot['visible']>=d2['m'] and boot['countText']==a['countText']=='인구 5'
 locks=other.evaluate('''async()=>{let s=await navigator.locks.query();return {held:s.held.map(x=>x.name),pending:s.pending.map(x=>x.name)}}''');assert locks['held'].count('lifelens-active-core-world')==1 and not locks['pending']
 r={'pages':'489cf16eecb9f9fd316788ed8f51056722874770','core':(P/'runtime/RUNTIME_COMMIT.txt').read_text().strip(),'wasm':hashlib.sha256((P/'runtime/lifelens_core.wasm').read_bytes()).hexdigest(),'chrome':b.version,'input':original,'initialBoot':a,'blockedWriter':contested,'blockedMessage':'다른 탭에서 LifeLens 월드를 실행 중입니다','beforeSwitch':beforeSwitch,'lastVisible':live,'addressExit':aExit,'stableDurableAfterAddress':slim(d2),'afterReentryRead':{'m':received['m'],'sha256':hashlib.sha256(base64.b64decode(received['s'])).hexdigest(),'base64Length':len(received['s'])},'afterReentryUI':boot,'finalLocks':locks,'indexSha256':hashlib.sha256((P/'index.html').read_bytes()).hexdigest(),'physicalDevice':False}
 print(json.dumps(r,ensure_ascii=False),flush=True);(R/('address-reentry-after.json' if 'after' in sys.argv else 'address-reentry.json')).write_text(json.dumps(r,ensure_ascii=False,indent=1));other.screenshot(path=str(R/('address-resumed-after.png' if 'after' in sys.argv else 'address-resumed.png')));b.close();server.shutdown()
