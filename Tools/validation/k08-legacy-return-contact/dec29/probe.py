from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import hashlib,json,threading,os,sys
D=Path(__file__).resolve().parent;os.chdir(D)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
s=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start()
arm=sys.argv[1];inputs=['legacy-solo.bin','legacy-far.bin','legacy-pair.bin','v9-pending.bin','n1-0.bin','native_2041_v4.bin']
out={'arm':arm,'wasm_sha256':hashlib.sha256((D/arm/'lifelens_core.wasm').read_bytes()).hexdigest(),'viewport':{'width':390,'height':844},'rows':[],'errors':[]}
with sync_playwright() as p:
 for name in inputs:
  b=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']);out['chromium']=b.version
  try:
   page=b.new_page(viewport=out['viewport']);page.on('pageerror',lambda e:out['errors'].append(str(e)))
   page.goto('http://127.0.0.1:%d/probe.html?arm=%s'%(s.server_port,arm));page.wait_for_function('()=>window.ready',timeout=90000);r=page.evaluate('f=>window.test(f)',name);out['rows']+=r
   print(name,[x['equal_now'] for x in r],[x['equal_next'] for x in r],flush=True)
   (D/(arm+'.json')).write_text(json.dumps(out,indent=1))
  finally:b.close()
s.shutdown();assert not out['errors'];assert len(out['rows'])==24
