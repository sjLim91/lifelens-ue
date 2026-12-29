from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import json,threading,time,os,sys
D=Path(__file__).resolve().parent;os.chdir(D)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
cases=[(r['file'],r['advance']) for r in json.loads((D/'merge12-results.json').read_text())]+[('native_2041_v4.bin',m) for m in (0,1,1440,10080)]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('LIFELENS_CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'],headless=True)
 page=b.new_page(viewport={'width':390,'height':844});err=[];page.on('pageerror',lambda e:err.append(str(e)));page.goto('http://127.0.0.1:%d/replay.html'%srv.server_port);page.wait_for_function('()=>window.ready===true',timeout=180000)
 out={'browser':b.version,'viewport':page.viewport_size,'runtime_commit':(D/'public-wasm/RUNTIME_COMMIT.txt').read_text().strip(),'pages':'eac76af05709af3c2568ede82cc779b8b372aaf8','rows':[]}
 for f,t in cases:
  entry=page.evaluate('a=>window.compareRow(a)',[f,t]);out['rows'].append(entry);out['errors']=err;(D/'browser-current.json').write_text(json.dumps(out,indent=1));print(f,t,entry['output_sha256'][:10],flush=True)
 print('errors',err,flush=True);assert not err;b.close()
srv.shutdown()
