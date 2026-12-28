from pathlib import Path
import sys,os,base64,hashlib,time,threading,json,tempfile,http.server,urllib.parse
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent;raw=(R.parent/'inputs/natural.bin').read_bytes();b64=base64.b64encode(raw).decode();h=lambda b:hashlib.sha256(b).hexdigest()
class H(http.server.SimpleHTTPRequestHandler):
 def translate_path(self,url):
  x=urllib.parse.urlsplit(url).path
  return str(R/'ui44'/(x[len('/lifelens-ue/'):]or'index.html'))if x.startswith('/lifelens-ue/')else str(R/'blank.html')
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(s.server_port)
src=(R/'actual-ui.py').read_text()
def js(name):return src.split(name+'="""',1)[1].split('"""',1)[0]
install,read=js('install'),js('read')
def slim(e):return {'m':e['m'],'size':len(base64.b64decode(e['s'])),'sha256':h(base64.b64decode(e['s']))}
tele="""{window.nativeTx=[];window.startRead=[];let og=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(...a){let tx=og.apply(this,a);if(a[1]==='readwrite')for(const n of ['complete','error','abort'])tx.addEventListener(n,e=>window.nativeTx.push({name:n,tx:tx.error?.name??null,target:e.target?.error?.name??null}));return tx};let gg=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(...a){let r=gg.apply(this,a);if(this.name==='checkpoints'&&a[0]==='active-world'&&this.transaction.mode==='readonly')r.addEventListener('success',()=>{if(r.result)window.startRead.push({m:r.result.minute,s:r.result.snapshotBase64})});return r}}"""
d={'core':'44e39e85f620fdd8137905c48fd903d031483874','pages':'77b4ed6f430c58e84fa2d956c26a487d56161a81','device':'Chromium persistent desktops isolated, viewport390x844; not physical handset'}
def write(): (R/'cold-ui-quota.json').write_text(json.dumps(d,ensure_ascii=False,indent=1))
with tempfile.TemporaryDirectory(prefix='c03-uicold-pf-')as profile,sync_playwright()as p:
 def launch():
  cx=p.chromium.launch_persistent_context(user_data_dir=profile,executable_path='/tmp/chromium',headless=True,viewport={'width':390,'height':844},args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run']);cx.add_init_script(tele);pg=cx.pages[0];pg.set_default_timeout(50000);pg.goto(origin+'/blank');return cx,pg,cx.new_cdp_session(pg)
 cx,pg,cd=launch();pg.evaluate(install,b64);d['original']=slim(pg.evaluate(read));assert d['original']['sha256']==h(raw);cx.close()
 cx,pg,cd=launch();cd.send('Storage.overrideQuotaForOrigin',{'origin':origin,'quotaSize':1});d['quotaBefore']=cd.send('Storage.getUsageAndQuota',{'origin':origin});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'");d['firstBoot']=slim(pg.evaluate('window.startRead[0]'));assert d['firstBoot']==d['original'];d['firstPopulation']=pg.locator('#livingOverlay').inner_text();write()
 pg.wait_for_function('()=>nativeTx.some(r=>r.name==="abort"&&(r.target==="QuotaExceededError"||r.tx==="QuotaExceededError"))',timeout=90000)
 pg.wait_for_function("()=>document.body.innerText.includes('저장 공간이 부족합니다.')",timeout=10000);d['failedTx']=pg.evaluate('nativeTx');d['notice']=pg.evaluate("document.body.innerText.split('\\n').filter(s=>s.includes('저장 공간이 부족합니다.'))");d['whileBlocked']=slim(pg.evaluate(read));d['visibleAtFailure']=pg.locator('#timeLabel').inner_text();assert d['whileBlocked']==d['original'] and d['notice'];pg.screenshot(path=str(R/'cold-ui-quota-failed.png'));write()
 cd.send('Storage.overrideQuotaForOrigin',{'origin':origin,'quotaSize':32000000});pg.wait_for_function("()=>nativeTx.some(r=>r.name==='complete')&&!document.body.innerText.includes('저장 공간이 부족합니다.')",timeout=90000);d['recoverTx']=pg.evaluate('nativeTx');d['afterRetry']=slim(pg.evaluate(read));assert d['afterRetry']['m']>d['original']['m'];d['errors']=errors;assert not errors;pg.screenshot(path=str(R/'cold-ui-quota-recovered.png'));write()
 pg.goto(origin+'/blank',wait_until='load');pg.wait_for_timeout(350);d['afterNavigate']=slim(pg.evaluate(read));cx.close()
 cx,pg,cd=launch();pg.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'&&document.getElementById('livingOverlay')?.textContent==='인구 5'");d['nextProcess']=slim(pg.evaluate('window.startRead[0]'));d['nextVisible']=pg.locator('#timeLabel').inner_text();d['browser']=cx.browser.version;assert d['nextProcess']==d['afterNavigate'];write();cx.close()
print(json.dumps(d,ensure_ascii=False));s.shutdown()
