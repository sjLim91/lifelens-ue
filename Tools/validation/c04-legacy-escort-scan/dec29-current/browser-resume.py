from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import json,threading,time,os,sys
D=Path(__file__).resolve().parent;os.chdir(D)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
def mem():return int([l for l in Path('/proc/meminfo').read_text().splitlines() if l.startswith('MemAvailable:')][0].split()[1])
srv=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
cases=[(r['file'],r['advance']) for r in json.loads((D/'merge12-results.json').read_text())]+[('native_2041_v4.bin',m) for m in (0,1,1440,10080)]
out=json.loads((D/'browser-current.json').read_text());done={(r['file'],r['minutes']) for r in out['rows']};out.setdefault('resume_attempts',[])
with sync_playwright() as p:
 for f,t in cases:
  if (f,t) in done:continue
  # Do not make a browser run compete with all resident Core compilers when shared RAM is scarce.
  while mem()<1800000:time.sleep(5)
  mem0=mem(); b=None
  try:
   b=p.chromium.launch(executable_path=os.getenv('LIFELENS_CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'],headless=True);page=b.new_page(viewport={'width':390,'height':844});err=[];page.on('pageerror',lambda e:err.append(str(e)));page.goto('http://127.0.0.1:%d/replay.html'%srv.server_port);page.wait_for_function('()=>window.ready===true',timeout=180000);row=page.evaluate('a=>window.compareRow(a)',[f,t]);out['rows'].append(row);out['errors']+=err;assert not err;status='pass'
  except Exception as e:status=str(e);print(f,t,'failure',status,flush=True)
  finally:
   if b:
    try:b.close()
    except Exception:pass
   out['resume_attempts'].append({'file':f,'minutes':t,'memory_kib_before':mem0,'status':status});(D/'browser-current.json').write_text(json.dumps(out,indent=1));print(f,t,status,flush=True)
srv.shutdown()
