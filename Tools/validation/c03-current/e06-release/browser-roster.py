from datetime import datetime,timezone,timedelta
import time as rt
import json,threading,pathlib,http.server,base64,argparse
from urllib.parse import urlsplit,unquote
from playwright.sync_api import sync_playwright
ap=argparse.ArgumentParser();ap.add_argument('--web-root',required=True);ap.add_argument('--runtime-root',required=True);ap.add_argument('--inputs',required=True);ap.add_argument('--out',required=True);ap.add_argument('--chromium',required=True);ap.add_argument('--label',required=True);opt=ap.parse_args()
P,R,U,O=map(pathlib.Path,[opt.web_root,opt.inputs,opt.runtime_root,opt.out]);O.mkdir(exist_ok=True,parents=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def translate_path(self,x):
  path=unquote(urlsplit(x).path)
  if path=='/probe':return str(pathlib.Path(__file__).with_name('blank.html'))
  if path.startswith('/lifelens-ue/runtime/'):return str(U/path.split('/')[-1])
  if path.startswith('/lifelens-ue/'):return str(P/(path[len('/lifelens-ue/'):] or 'index.html'))
  return str(P/path.lstrip('/'))
for mode in [opt.label]:
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);server.mode=mode;server.daemon_threads=True
 threading.Thread(target=server.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(server.server_port);allRows=[]
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=opt.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for seed,anchor,id in [('42',1920,4),('874213954',43680,1)]:
   c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True);page=c.new_page();errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.goto(origin+'/probe')
   t=datetime.now(timezone.utc);page.clock.install(time=t);page.clock.pause_at(t+timedelta(seconds=1))
   # Load a real wasm-generated pre-state, six minutes before the stale point. The ordinary application then owns the simulation.
   start=anchor-6
   page.evaluate("""async args=>{let db=await new Promise((ok,no)=>{let o=indexedDB.open('LifeLensContinuingWorld',1);o.onupgradeneeded=()=>o.result.createObjectStore('checkpoints',{keyPath:'key'});o.onsuccess=()=>ok(o.result);o.onerror=()=>no(o.error)});await new Promise((ok,no)=>{let tx=db.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({schemaVersion:1,key:'active-world',worldSeed:args.seed,minute:args.start,savedAtWallMs:Date.now(),earthOrigin:null,snapshotBase64:args.s});tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});db.close()}""",{'seed':seed,'start':start,'s':base64.b64encode((R/f'pre-{seed}-{start}.bin').read_bytes()).decode()})
   page.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded')
   found=False
   for _ in range(240):
    if page.evaluate("document.querySelector('.status-copy')?.textContent||''")=='연결됨':found=True;break
    rt.sleep(.06);page.clock.run_for(8)
   assert found,str((page.url,page.evaluate("document.body.innerText")[:900],errs))
   page.get_by_role('button',name='주민',exact=True).dispatch_event('click')
   for _ in range(25):
    if page.locator('.resident-card').count()==4:break
    rt.sleep(.05);page.clock.run_for(4)
   assert page.locator('.resident-card').count()==4
   rows=[]
   for i in range(200):
    tm=page.locator('#timeLabel').inner_text();r=page.locator('.resident-card .resident-title').nth(id-1).inner_text()
    if not rows or rows[-1][1:]!=[tm,r]: 
     rows.append([i*20,tm,r])
     if tm.endswith('08:00') or tm.endswith('08:01'):
      target=page.locator('.resident-card').nth(id-1)
      target.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
      page.screenshot(path=str(O/f'visible-{mode}-{seed}-0800.png'),timeout=6000)
      target.screenshot(path=str(O/f'card-{mode}-{seed}-0800.png'),timeout=6000)
    if tm.endswith('08:06') or len(rows)>8:break
    page.clock.run_for(20);rt.sleep(.01)
   allRows.append({'seed':seed,'start':start,'actor':id,'mode':mode,'rows':rows,'errors':errs});print(mode,seed,rows,flush=True)
   c.close()
  b.close()
 (O/f'visible-{mode}.json').write_text(json.dumps(allRows,ensure_ascii=False,indent=1));server.shutdown()

