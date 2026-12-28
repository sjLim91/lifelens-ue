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
cases=[dict(file='spent-'+str(s),actor='1',q=2,minute=480,spent=s) for s in (0,1,2)]
for line in (here/'natural-settlements.jsonl').read_text().splitlines():
 for x in json.loads(line)['ends']:cases.append({**x,'spent':-1})
proof=r"""async (cases)=>{
const raw=await(await fetch('/lifelens-ue/runtime/lifelens_core.wasm')).arrayBuffer();
const m=await(await import('/lifelens-ue/runtime/lifelens_core.js')).default({wasmBinary:new Uint8Array(raw),locateFile:p=>'/lifelens-ue/runtime/'+p});
const b64=arr=>{let out=''; for(let i=0;i<arr.length;i+=16384)out+=String.fromCharCode(...arr.subarray(i,i+16384));return btoa(out)};
const sha=async arr=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',arr))].map(x=>x.toString(16).padStart(2,'0')).join('');
const count=(inv,k)=>inv.filter(x=>k==='water'?x.item==='RawMaterial'&&x.material==='Water':x.item==='SimpleContainer').reduce((x,y)=>x+y.quantity,0);
const rows=[];
for(const x of cases){const bytes=new Uint8Array(await(await fetch('/fixtures/'+x.file+'.bin')).arrayBuffer()),c=new m.LifeLensWebClient();
if(!c.restoreSnapshotBase64(b64(bytes)))throw Error('input '+x.file);
for(let step=0;step<=3;step++){const r=JSON.parse(c.residentsJson()).residents.find(v=>v.id===x.actor),w=JSON.parse(c.civilizationWorldJson(0));
const s=w.storages.find(v=>v.id===(x.storage??'501'));const bag=r.civilization.inventory,warehouse=s.inventory, save=c.saveSnapshotBase64();
const replay=new m.LifeLensWebClient();if(!replay.restoreSnapshotBase64(save)||save!==replay.saveSnapshotBase64())throw Error('restore '+x.file+step);
rows.push({file:x.file,step,minute:w.minute,token:r.presentation.contextActionToken,intent:r.presentation.civilizationIntent,q:r.presentation.civilizationQuantity,held:count(bag,'water'),heldVessels:count(bag,'container'),bank:count(warehouse,'water'),bankVessels:count(warehouse,'container'),storage:s.id,actor:r.id,sha:await sha(Uint8Array.from(atob(save),x=>x.charCodeAt(0))),inputSHA:await sha(bytes),residentDTO:await sha(new TextEncoder().encode(c.residentsJson())),stockDTO:await sha(new TextEncoder().encode(c.civilizationWorldJson(0)))});
c.runMinutes(1);replay.runMinutes(1);if(c.saveSnapshotBase64()!==replay.saveSnapshotBase64())throw Error('divergence '+x.file+step);replay.delete();}
c.delete();}
return {wasm:await sha(raw),rows};
}"""
with sync_playwright() as p:
 h=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);h.daemon_threads=True;threading.Thread(target=h.serve_forever,daemon=True).start()
 origin='http://127.0.0.1:'+str(h.server_port);b=p.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(origin+'/probe');data=page.evaluate(proof,cases)
 for c in cases[:3]:
  rows=[z for z in data['rows'] if z['file']==c['file']];assert rows[0]['held']==4-c['spent'] and rows[0]['token']=='1'
  moved=2 if mode=='base' or not c['spent'] else 0
  for z in rows[1:]:assert z['bank']==moved and z['held']==4-c['spent']-moved and z['heldVessels']==4-moved and z['bankVessels']==moved,(c,z)
 s=base64.b64encode((fixtures/'spent-1.bin').read_bytes()).decode()
 page.evaluate("""async s=>{const d=await new Promise((ok,no)=>{let r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise((ok,no)=>{const tx=d.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({schemaVersion:1,key:'active-world',worldSeed:'42',minute:480,savedAtWallMs:Date.now(),earthOrigin:null,snapshotBase64:s});tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});d.close()}""",s)
 page.goto(origin+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');page.wait_for_function("()=>document.querySelector('canvas')&&document.body.innerText.includes('연결됨')&&document.body.innerText.includes('인구 4')",timeout=30000)
 header=page.locator('body').inner_text();page.screenshot(path=str(here/('ko-'+mode+'.png')),timeout=6000)
 data.update(mode=mode,core=(runtime/'RUNTIME_COMMIT.txt').read_text().strip(),chrome=b.version,viewport=page.viewport_size,errors=errors,ui=header[:1200],canvases=page.locator('canvas').count());(here/('chrome-'+mode+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=1));print(mode,data['core'],b.version,'rows',len(data['rows']),'errors',errors)
 ctx.close();b.close();h.shutdown()
