import base64, functools, hashlib, http.server, json, pathlib, sys, threading
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright
here=pathlib.Path(__file__).resolve().parent
repo=here.parent
mode=sys.argv[1];runtime=pathlib.Path(sys.argv[2]).resolve()
pages=pathlib.Path(sys.argv[3]).resolve() if len(sys.argv)>3 else repo/'dg28-evidence/stock'
chromium=sys.argv[4] if len(sys.argv)>4 else '/tmp/chromium'
fixtures=here/'fixtures'
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*arg):pass
 def translate_path(self,path):
  p=unquote(urlsplit(path).path)
  if p=='/probe':return str(here/'blank.html')
  if p.startswith('/fixtures/'):return str(fixtures/pathlib.Path(p).name)
  if p.startswith('/lifelens-ue/runtime/'):return str(runtime/pathlib.Path(p).name)
  if p.startswith('/lifelens-ue/'):return str(pages/p[len('/lifelens-ue/'):])
  return str(here/'blank.html')
cases=[]
for line in (here/'natural-paid.csv').read_text().splitlines():
 a=line.split(',')
 if a[0]=='case': cases.append(dict(file=a[1],seed=a[2],minute=int(a[3]),actor=a[4],goal=a[5],node=a[6],before=int(a[7]),after=int(a[8]),x=int(a[9]),y=int(a[10])))
assert cases
proof=r"""async (cs)=>{
const raw=await(await fetch('/lifelens-ue/runtime/lifelens_core.wasm')).arrayBuffer();
const m=await(await import('/lifelens-ue/runtime/lifelens_core.js')).default({wasmBinary:new Uint8Array(raw),locateFile:p=>'/lifelens-ue/runtime/'+p});
const u=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const sha=async a=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',a))].map(n=>n.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();const rows=[];
for(const k of cs){
 const input=new Uint8Array(await(await fetch('/fixtures/'+k.file+'.bin')).arrayBuffer());let bin='';
 for(let i=0;i<input.length;i+=16384)bin+=String.fromCharCode(...input.subarray(i,i+16384));
 const c=new m.LifeLensWebClient();if(!c.restoreSnapshotBase64(btoa(bin)))throw Error('bad input '+k.file);
 for(let step=0;step<5;step++){
 const rs=c.residentsJson(),cw=c.civilizationWorldJson(0),w=JSON.parse(cw),actor=JSON.parse(rs).residents.find(r=>r.id===k.actor),node=w.resources.find(n=>n.id===k.node);
 const snap=c.saveSnapshotBase64(),d=new m.LifeLensWebClient();if(!d.restoreSnapshotBase64(snap)||snap!==d.saveSnapshotBase64())throw Error('restore '+k.file+'/'+step);
 if((step===0&&node.quantity!==k.before)||(step===1&&node.quantity!==k.after)||(node.accessGridX!==k.x||node.accessGridY!==k.y))throw Error('quantity/location '+k.file+'/'+step+' '+node.quantity);
 rows.push({file:k.file,step,minute:w.minute,actor:actor.id,goal:actor.presentation.physicalGoal,phase:actor.presentation.phase,direct:actor.presentation.directNaturalWaterSource,stock:node.quantity,node:node.id,x:node.accessGridX,y:node.accessGridY,needs:actor.needs,save:await sha(u(snap)),residents:await sha(enc.encode(rs)),world:await sha(enc.encode(cw))});
 c.runMinutes(1);d.runMinutes(1);if(c.saveSnapshotBase64()!==d.saveSnapshotBase64())throw Error('continue '+k.file+'/'+step);d.delete();
 }c.delete();
}
return {wasm:await sha(raw),rows};}"""
with sync_playwright() as p:
 h=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);h.daemon_threads=True;threading.Thread(target=h.serve_forever,daemon=True).start()
 origin='http://127.0.0.1:'+str(h.server_port);b=p.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(origin+'/probe');data=page.evaluate(proof,cases)
 s=base64.b64encode((fixtures/(cases[0]['file']+'.bin')).read_bytes()).decode()
 page.evaluate("""async a=>{const s=a.save;const d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise((ok,no)=>{const tx=d.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({schemaVersion:1,key:'active-world',worldSeed:a.seed,minute:a.minute,savedAtWallMs:Date.now(),earthOrigin:null,snapshotBase64:s});tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});d.close()}""",dict(save=s,seed=cases[0]["seed"],minute=cases[0]["minute"]))
 page.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');page.wait_for_function("()=>document.querySelector('canvas')&&document.body.innerText.includes('연결됨')&&document.body.innerText.includes('인구 4')",timeout=30000)
 header=page.locator('body').inner_text();page.screenshot(path=str(here/('ko-'+mode+'.png')),timeout=6000)
 data.update(mode=mode,core=(runtime/'RUNTIME_COMMIT.txt').read_text().strip(),chrome=b.version,viewport=page.viewport_size,errors=errors,ui=header[:1200],canvases=page.locator('canvas').count());(here/('chrome-'+mode+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=1));print(mode,data['core'],b.version,'rows',len(data['rows']),'errors',errors)
 ctx.close();b.close();h.shutdown()
