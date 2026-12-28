from pathlib import Path
import sys,os,base64,re,json,hashlib,time,threading,http.server,urllib.parse
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent;arm=sys.argv[1];assert arm in ('base','candidate')
def h(b): return hashlib.sha256(b).hexdigest()
class S(http.server.SimpleHTTPRequestHandler):
 def translate_path(self,url):
  path=urllib.parse.urlsplit(url).path
  if not path.startswith('/lifelens-ue/'):return str(R/'trial.html') if path.endswith('x-existing') else str(R/'blank.html')
  q=path[len('/lifelens-ue/'):] or 'index.html'
  if q in ('runtime/lifelens_core.wasm','runtime/lifelens_core.js') and arm=='candidate': return str(R/'candidate'/q.split('/')[-1])
  return str(R/'ui44'/q)
 def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),S);srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(srv.server_port)
raw=(R.parent/'inputs/natural.bin').read_bytes();expect=h(raw)
read="""async()=>{const d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});let e=await new Promise((ok,no)=>{let r=d.transaction('checkpoints').objectStore('checkpoints').get('active-world');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});d.close();return{m:e.minute,s:e.snapshotBase64}}"""
observe="""{window.obs=[];let old=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(...a){let req=old.apply(this,a);if(this.name==='checkpoints'&&a[0]==='active-world'&&this.transaction.mode==='readonly')req.addEventListener('success',()=>{if(req.result)window.obs.push({m:req.result.minute,s:req.result.snapshotBase64})});return req};}"""
install="""async v=>{let d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise((ok,no)=>{let t=d.transaction('checkpoints','readwrite');t.objectStore('checkpoints').put({key:'active-world',schemaVersion:1,worldSeed:'874213954',minute:805680,savedAtWallMs:Date.now(),snapshotBase64:v,earthOrigin:null});t.oncomplete=()=>ok();t.onerror=()=>no(t.error)});d.close()}"""
ans=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);ctx.add_init_script(observe);pg=ctx.new_page();err=[];pg.on('pageerror',lambda e:err.append(str(e)));pg.goto(origin+'/blank');pg.evaluate(install,base64.b64encode(raw).decode())
 for i in range(2):
  e=pg.evaluate(read); src=h(base64.b64decode(e['s']));assert i or src==expect
  urls=[];fn=lambda response: urls.append((response.url,response.status)) if '/runtime/lifelens_core.' in response.url else None;pg.on('response',fn)
  pg.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'&&document.getElementById('timeLabel')&&document.getElementById('livingOverlay')",timeout=65000)
  o=pg.evaluate('window.obs[0]');assert o['m']==e['m'] and o['s']==e['s'] and pg.locator('#livingOverlay').inner_text()=='인구 5' and not err
  q={'observedMinute':o['m'],'sha256':src,'size':len(base64.b64decode(o['s'])),'visibleTime':pg.locator('#timeLabel').inner_text(),'population':pg.locator('#livingOverlay').inner_text(),'status':pg.locator('.status-copy').inner_text(),'runtimeResponse':urls,'errors':err[:]}
  if i==1:pg.screenshot(path=str(R/('actual-ui-'+arm+'.png')))
  pg.remove_listener('response',fn);pg.goto(origin+'/blank',wait_until='load');pg.wait_for_timeout(250);ans.append(q)
 result={'arm':arm,'inputSha256':expect,'staticPagesSHA':'77b4ed6f430c58e84fa2d956c26a487d56161a81','baseCore':'44e39e85f620fdd8137905c48fd903d031483874','chrome':b.version,'ui':ans,'wasmSha256':h(((R/'candidate' if arm=='candidate' else R/'ui44/runtime')/'lifelens_core.wasm').read_bytes()),'device':'390x844 emulated, not handset'};(R/('actual-ui-'+arm+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False));b.close()
srv.shutdown()
