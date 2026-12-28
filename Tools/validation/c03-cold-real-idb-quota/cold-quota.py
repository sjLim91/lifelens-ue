from pathlib import Path
import base64,hashlib,time,json,threading,tempfile,http.server
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parent;P=R.parent.parent/'storage-ui-dec28'/'latest-1705-e06'
class H(http.server.SimpleHTTPRequestHandler):
 def translate_path(self,u):return str(P/'product-store.mjs') if u.startswith('/store.mjs') else str(R/'blank.html')
 def log_message(self,*x):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(s.server_port)
data=[base64.b64encode((R.parent/'inputs'/f).read_bytes()).decode()for f in ['founders.bin','natural.bin']]
rawread="""async()=>{let d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});let v=await new Promise((ok,no)=>{let q=d.transaction('checkpoints').objectStore('checkpoints').get('active-world');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});d.close();return v?{m:v.minute,s:v.snapshotBase64}:null}"""
setup="""async()=>{window.mod=await import('/store.mjs');window.ev=[];const og=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(...a){let tx=og.apply(this,a);if(a[1]==='readwrite')for(const n of ['complete','abort','error'])tx.addEventListener(n,e=>ev.push({name:n,tx:tx.error?.name??null,target:e.target?.error?.name??null}));return tx}}"""
rec="""async ([m,t,b64])=>{try{await mod.writePersistedWorld({key:'active-world',schemaVersion:1,worldSeed:'874213954',minute:m,savedAtWallMs:t,snapshotBase64:b64,earthOrigin:null});return {ok:true,events:ev}}catch(e){return {ok:false,name:e.name,message:e.message,events:ev}}}"""
def slim(v):return None if not v else {'minute':v['m'],'sha256':hashlib.sha256(base64.b64decode(v['s'])).hexdigest(),'bytes':len(base64.b64decode(v['s']))}
out={};t=int(time.time()*1000)
with tempfile.TemporaryDirectory(prefix='c03-isolated-profile-')as pf,sync_playwright()as p:
 def launch():
  cx=p.chromium.launch_persistent_context(user_data_dir=pf,executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-first-run']);pg=cx.pages[0] if cx.pages else cx.new_page();pg.goto(origin+'/blank');cd=cx.new_cdp_session(pg);return cx,pg,cd
 cx,pg,cd=launch();pg.evaluate(setup);out['oldCommit']=pg.evaluate(rec,[480,t,data[0]]);out['old']=slim(pg.evaluate(rawread));cx.close()
 cx,pg,cd=launch();cd.send('Storage.overrideQuotaForOrigin',{'origin':origin,'quotaSize':1});out['quotaBeforeAnyWrite']=cd.send('Storage.getUsageAndQuota',{'origin':origin});pg.evaluate(setup);out['restoredOld']=slim(pg.evaluate(rawread));out['zeroQuotaStore']=pg.evaluate(rec,[805680,t+1000,data[1]]);out['retained']=slim(pg.evaluate(rawread));out['quotaAfterAttempt']=cd.send('Storage.getUsageAndQuota',{'origin':origin});cx.close()
 cx,pg,cd=launch();pg.evaluate(setup);out['afterProcessRestart']=slim(pg.evaluate(rawread));cd.send('Storage.overrideQuotaForOrigin',{'origin':origin,'quotaSize':32000000});out['retry']=pg.evaluate(rec,[805680,t+2000,data[1]]);out['final']=slim(pg.evaluate(rawread));out['browser']=cx.browser.version;cx.close()
out['failureReproduced']=not out['zeroQuotaStore']['ok'] and any(x['tx']=='QuotaExceededError' or x['target']=='QuotaExceededError' for x in out['zeroQuotaStore']['events'])
if out['failureReproduced']:assert out['old']==out['restoredOld']==out['retained']==out['afterProcessRestart']
assert out['final']['minute']==805680 and out['retry']['ok'];(R/'cold-quota.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps(out,ensure_ascii=False));s.shutdown()
