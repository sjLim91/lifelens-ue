from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os,json,sys,threading,hashlib,base64
base=Path(__file__).parent.resolve()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**k): super().__init__(*a,directory=str(base),**k)
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
a,b=sys.argv[1:3]
label=sys.argv[3]; out=base/(label+'.jsonl'); days=[int(x) for x in os.environ.get('E14_DAYS','0,1,7,30,100').split(',')]
with sync_playwright() as p:
 br=p.chromium.launch(executable_path=os.environ['E14_CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
 page=br.new_page(viewport={'width':390,'height':844},device_scale_factor=1); errors=[];page.on('pageerror',lambda err: errors.append(str(err)))
 page.goto('http://127.0.0.1:%s/%s/lifelens_core.js'%(server.server_port,a))
 page.evaluate('''async ([a,b])=>{window.mar=[];for(const name of [a,b]){const base='/'+name+'/';let {default:boot}=await import(base+'lifelens_core.js');let core=await boot({wasmBinary:new Uint8Array(await (await fetch(base+'lifelens_core.wasm')).arrayBuffer())});mar.push({core, w:new core.LifeLensWebClient(), r:new core.LifeLensWebClient()})} }''',[a,b])
 print(label,br.version, page.evaluate('({w:innerWidth,h:innerHeight})'),flush=True)
 with out.open('w',buffering=1) as f:
  def save(v): f.write(json.dumps(v,ensure_ascii=False,separators=(',',':'))+'\n')
  save(dict(arm=[a,b],browser=br.version,width=390,height=844,commitA=os.environ.get('BASE'),commitB=os.environ.get('CAND')))
  for seed in ['42','77','874213954']:
   orig=page.evaluate('''seed=>{if(!mar[0].w.newGame(seed,'',4))throw 'newGame failed'; return mar[0].w.saveSnapshotBase64()}''',seed)
   independent=page.evaluate('''([seed,s])=>mar[1].w.newGame(seed,'',4)&&mar[1].w.saveSnapshotBase64()===s''',[seed,orig])
   (base/('seed'+seed+'-start.bin')).write_bytes(base64.b64decode(orig))
   if not page.evaluate('''s=>mar.every(x=>x.w.restoreSnapshotBase64(s))''',orig): raise RuntimeError('start restore')
   prev=0
   for day in days:
    rec=page.evaluate(r'''async ([dt,prev])=>{let observed=[],mismatches=[];const sample=()=>{const v=mar.map(q=>JSON.parse(q.w.residentRuntimeJson()).residents.map(r=>[r.id,r.activityLabel,r.gridX,r.gridY,JSON.stringify(r.presentation)]));if(JSON.stringify(v[0])!==JSON.stringify(v[1]))mismatches.push(prev);for(const row of v[0])if(/hunt/i.test(row[1])||/hunt/i.test(row[4]))observed.push([prev,...row.slice(0,4)]);};for(let t=0;t<dt;){let n=prev<10080?Math.min(60,dt-t):dt-t;for(const x of mar)x.w.runMinutes(n);t+=n;prev+=n;if(prev<=10080)sample()}const saves=mar.map(x=>x.w.saveSnapshotBase64());const hash=async s=>{const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));return [bytes.length,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')]};const restored=mar.map((x,i)=>x.r.restoreSnapshotBase64(saves[i])&&x.r.saveSnapshotBase64()===saves[i]);for(const x of mar)x.r.runMinutes(1);const adv=mar.map(x=>x.r.saveSnapshotBase64()); const residents=mar.map(x=>JSON.parse(x.w.residentRuntimeJson()).residents);return {savedEqual:saves[0]===saves[1],restored,oneMinuteEqual:adv[0]===adv[1],saveHashes:await Promise.all(saves.map(hash)),stepHashes:await Promise.all(adv.map(hash)),observed,mismatches,minute:JSON.parse(mar[0].w.worldOverviewJson()).minute,alive:residents.map(v=>v.filter(r=>r.alive).length),residentDTO:JSON.stringify(residents[0])===JSON.stringify(residents[1])}}''',[day*1440-prev,prev])
    rec.update(seed=seed,day=day,independent=independent);save(rec)
    print(seed,day,rec['savedEqual'],rec['restored'],rec['oneMinuteEqual'],len(rec['observed']),rec['mismatches'][:4],rec['alive'],flush=True);prev=day*1440
  save(dict(errors=errors))
 br.close()
