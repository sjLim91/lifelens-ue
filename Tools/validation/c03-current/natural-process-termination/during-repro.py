import base64,hashlib,http.server,threading,tempfile,pathlib,time,os,signal,subprocess,json,re,contextlib,sys
from urllib.parse import unquote,urlsplit
from playwright.sync_api import sync_playwright
R=pathlib.Path(__file__).resolve().parent;P=R/'public';inputb64=(R/'private-input.b64').read_text().strip();inp=hashlib.sha256(base64.b64decode(inputb64)).hexdigest();assert inp=='0df879eb5d2bd74f7449d0965355b213976c5c5ea7070ed1e3165dc3af6c4ce9'
t0=time.monotonic()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def translate_path(self,s):
  x=unquote(urlsplit(s).path);return str(P/(x[len('/lifelens-ue/'):] or 'index.html')) if x.startswith('/lifelens-ue/') else str(R/'blank.html')
def launch(p,pf):
 f=pf/'DevToolsActivePort';f.unlink(missing_ok=True)
 cmd=[os.environ['LIFELENS_CHROMIUM'],'--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+str(pf),'about:blank']
 proc=subprocess.Popen(cmd,start_new_session=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 for i in range(120):
  if f.exists() and f.read_text().splitlines():break
  assert proc.poll() is None,'isolated Chromium exited'
  time.sleep(.1)
 browser=p.chromium.connect_over_cdp('http://127.0.0.1:'+f.read_text().splitlines()[0]);ctx=browser.contexts[0];pg=ctx.pages[0] if ctx.pages else ctx.new_page();pg.set_viewport_size({'width':390,'height':844});return proc,browser,pg
datajs="""async () => {const d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});let r=await new Promise((ok,no)=>{let q=d.transaction('checkpoints').objectStore('checkpoints').get('active-world');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});d.close();return r?{seed:r.worldSeed,m:r.minute,clock:r.savedAtWallMs,s:r.snapshotBase64}:null}"""
def slim(r):return {'seed':r['seed'],'m':r['m'],'wallMs':r['clock'],'bytes':len(base64.b64decode(r['s'])),'sha256':hashlib.sha256(base64.b64decode(r['s'])).hexdigest()}
def minut(pg):
 t=pg.locator('#timeLabel').inner_text(timeout=5000);dm=re.search(r'(\d+)일차.*?(\d\d):(\d\d)',t)
 if not dm:return -1
 a,b,c=map(int,dm.groups());return (a-1)*1440+b*60+c
def enter(pg,url):
 begin=time.monotonic();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(url+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'&&document.querySelector('#livingOverlay')?.textContent!=='인구 —'",timeout=60000);return {'elapsedMs':round((time.monotonic()-begin)*1000),'visible':minut(pg),'countText':pg.locator('#livingOverlay').inner_text(),'errors':errs}
def owned_kill(proc):
 assert proc.pid>1 and os.getpgid(proc.pid)==proc.pid and proc.poll() is None
 os.killpg(proc.pid,signal.SIGKILL);return proc.wait(timeout=8)
out=[];server=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);server.daemon_threads=True;threading.Thread(target=server.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as p:
 for arm in ['during']:
  pf=pathlib.Path(tempfile.mkdtemp(prefix='profile-only-'+arm+'-',dir=R));proc,b,pg=launch(p,pf);pg.goto(origin+'/probe')
  pg.evaluate("""async x=>{let d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise((ok,no)=>{let tx=d.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({key:'active-world',schemaVersion:1,worldSeed:'874213954',minute:805680,savedAtWallMs:Date.now(),snapshotBase64:x,earthOrigin:null});tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error)});d.close()}""",inputb64)
  pg.add_init_script("""(() => { if(!location.pathname.includes('/lifelens-ue/'))return;
    const initial=805680,orig=IDBObjectStore.prototype.put,obs=window.__llTransactionProbe={putIssued:false,putSucceeded:false,complete:false,aborted:false,heldReads:0};
    IDBObjectStore.prototype.put=function(...args){
     const record=args[0],matches=this.name==='checkpoints'&&record?.key==='active-world'&&record.minute>initial;
     const request=Reflect.apply(orig,this,args);
     if(matches&&!obs.putIssued){obs.putIssued=true;obs.m=record.minute;obs.s=record.snapshotBase64;obs.seed=record.worldSeed;
      this.transaction.addEventListener('complete',()=>{obs.complete=true});this.transaction.addEventListener('abort',()=>{obs.aborted=true});
      request.addEventListener('success',()=>{obs.putSucceeded=true;
       const read=()=>{const r=this.count('active-world');r.addEventListener('success',()=>{++obs.heldReads;read()})};read();
      });
     }
     return request;
    };
  })()""")
  original=pg.evaluate(datajs);assert slim(original)['sha256']==inp;boot=enter(pg,origin);row={'arm':arm,'origin':'pinned product on loopback','chrome':b.version,'wasm':hashlib.sha256((P/'runtime/lifelens_core.wasm').read_bytes()).hexdigest(),'core':(P/'runtime/RUNTIME_COMMIT.txt').read_text().strip(),'original':slim(original),'firstBoot':boot};printed=False
  pg.wait_for_function("()=>window.__llTransactionProbe?.putSucceeded&&window.__llTransactionProbe.heldReads>0&&!window.__llTransactionProbe.complete",timeout=50000)
  live=minut(pg);ob=pg.evaluate('''()=>({...window.__llTransactionProbe})''');assert ob['putIssued'] and ob['putSucceeded'] and ob['heldReads']>0 and not ob['complete'] and not ob['aborted']
  payload=ob.pop('s');q=base64.b64decode(payload);ob['bytes']=len(q);ob['sha256']=hashlib.sha256(q).hexdigest();assert ob['m']>805680 and ob['sha256']!=inp;row['controlledTransaction']=ob;raw=original;m=raw['m']
  row['lastVisible']=live;row['durableBeforeKill']=slim(original);row['exitStatus']=owned_kill(proc);assert row['exitStatus']==-9
  proc2,b2,pg2=launch(p,pf);pg2.goto(origin+'/probe');first=pg2.evaluate(datajs);row['durableFirstRead']=slim(first);assert raw['s']==first['s'] and m==first['m'] and raw['clock']==first['clock'];row['lastVisibleMinusDurable']=live-m
  boot2=enter(pg2,origin);row['reopen']=boot2;assert boot2['visible']>=m and boot2['countText']==boot['countText']
  row['elapsedSeconds']=round(time.monotonic()-t0,3);out.append(row);print(json.dumps(row,ensure_ascii=False),flush=True);(R/('kill-'+arm+'.json')).write_text(json.dumps(row,indent=2,ensure_ascii=False));b2.close();
  try:proc2.wait(timeout=2)
  except subprocess.TimeoutExpired:owned_kill(proc2)
server.shutdown()

