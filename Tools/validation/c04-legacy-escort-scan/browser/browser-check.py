from pathlib import Path
import os,http.server,threading,json,time,sys
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent
class H(http.server.SimpleHTTPRequestHandler):
 def translate_path(self,u):
  path=super().translate_path(u);rel=Path(path).relative_to(Path.cwd());return str(R.parent/rel) if rel.parts and rel.parts[0]=='inputs' else str(R/rel)
 def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(srv.server_port)
results=[]
with sync_playwright() as p:
 for pair in range(5):
  for arm in (['base','candidate'] if pair%2==0 else ['candidate','base']):
   b=p.chromium.launch(executable_path=os.getenv('LIFELENS_CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);pg=b.new_page(viewport={'width':390,'height':844});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(origin+'/trial.html?arm='+arm+'&full='+('1'if pair==0 else'0'));pg.wait_for_function('()=>window.result||window.failure',timeout=180000);f=pg.evaluate('window.failure');assert not f,f
   q=pg.evaluate('window.result');q.update({'pair':pair,'engine':b.version,'errors':errs});assert not errs;results.append(q);b.close();print('done',pair,arm,len(q['rows']),flush=True);(R/'chromium.json').write_text(json.dumps(results))
  x,y=results[-2:];assert len(x['rows'])==len(y['rows']);
  for r,s in zip(x['rows'],y['rows']):assert {k:v for k,v in r.items()if k!='timesMs'}=={k:v for k,v in s.items()if k!='timesMs'},(r,s)
srv.shutdown()
