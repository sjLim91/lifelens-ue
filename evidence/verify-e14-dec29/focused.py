import base64,json,sys,os,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading
base=Path(__file__).parent.resolve()
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**k):super().__init__(*a,directory=str(base),**k)
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
a,b,label=sys.argv[1:4]
with zipfile.ZipFile(next(base.glob('LifeLens_E14_33304b63*.zip'))) as z:
 natural=json.loads(z.read('settlements.json'));fixtures={n:base64.b64encode(z.read('fixtures/'+n+'.bin')).decode() for n in ['wet','dry','water','blocked-route','moving']}
with sync_playwright() as p,(base/(label+'.jsonl')).open('w',buffering=1) as f:
 br=p.chromium.launch(executable_path=os.environ['E14_CHROME'],args=['--no-sandbox','--disable-dev-shm-usage']);pg=br.new_page(viewport={'width':390,'height':844});errors=[];pg.on('pageerror',lambda err:errors.append(str(err)))
 pg.goto('http://127.0.0.1:%s/%s/lifelens_core.js'%(srv.server_port,a));pg.evaluate('''async urls=>{ window.v=[];for(const u of urls){const {default:init}=await import('/'+u+'/lifelens_core.js');const m=await init({wasmBinary:await(await fetch('/'+u+'/lifelens_core.wasm')).arrayBuffer()});v.push({w:new m.LifeLensWebClient(), r:new m.LifeLensWebClient()})}window.eq=async (actor,anchor,target)=>{const s=v.map(x=>x.w.saveSnapshotBase64()),r=v.map(x=>JSON.parse(x.w.residentsJson()).residents.find(r=>r.id===actor)),c=v.map(x=>JSON.parse(x.w.civilizationWorldJson(0))),p=r[0].presentation;const animals=JSON.parse(v[0].w.terrainWindowJson(anchor?anchor[0]:Math.floor(r[0].gridX/32),anchor?anchor[1]:Math.floor(r[0].gridY/32),1)).wildlife.animals,prey=animals.filter(x=>x.id.endsWith(':'+target)).map(x=>[x.id,x.species,x.gridX,x.gridY]);const restored=v.map((x,i)=>x.r.restoreSnapshotBase64(s[i])&&x.r.saveSnapshotBase64()===s[i]);for(const x of v)x.r.runMinutes(1);const sameNext=v[0].r.saveSnapshotBase64()===v[1].r.saveSnapshotBase64();const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(s),c=>c.charCodeAt(0)))),v=>v.toString(16).padStart(2,'0')).join('');return {m:c[0].minute,save:s[0]===s[1],restored,sameNext,core:JSON.stringify(r[0])===JSON.stringify(r[1])&&JSON.stringify(c[0])===JSON.stringify(c[1]),sha:await Promise.all(s.map(hash)),actor,token:p.contextActionToken,intent:p.civilizationIntent,target:p.civilizationResourceNode,quantity:p.civilizationQuantity,phase:p.phase,hunger:r[0].needs.hunger,stock:r[0].civilization.totalInventoryUnits,inventory:r[0].civilization.inventory,position:[r[0].gridX,r[0].gridY],prey}}}''',[a,b])
 def save(row):
  f.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n');print(row.get('case','meta'),row.get('m'),row.get('save'),flush=True)
 save(dict(arms=[a,b],browser=br.version,size=pg.evaluate('[innerWidth,innerHeight]'),commits=[os.environ.get('BASE'),os.environ.get('CAND')]))
 for name,encoded in fixtures.items():
  assert pg.evaluate('s=>v.every(x=>x.w.restoreSnapshotBase64(s))',encoded)
  target=pg.evaluate('()=>JSON.parse(v[0].w.residentsJson()).residents[0].presentation.civilizationResourceNode')
  for minute in range(11):
   d=pg.evaluate('target=>eq("1",null,target)',target);save(dict(case=name,**d))
   pg.evaluate('()=>v.forEach(x=>x.w.runMinutes(1))')
 for seed in [874213954,77]:
  assert pg.evaluate('seed=>v.every(x=>x.w.newGame(String(seed),"",4))',seed)
  t=480
  for row in (r for r in natural if r['seed']==seed):
   m=row['before']['m'];pg.evaluate('dt=>v.forEach(x=>x.w.runMinutes(dt))',m-t);t=m
   for when in ['before','after']:
    if when=='after':pg.evaluate('()=>v.forEach(x=>x.w.runMinutes(1))');t+=1
    d=pg.evaluate('([actor,anchor,target])=>eq(actor,anchor,target)',[row['actor'],row['chunkAnchor'],row['speciesId']]);save(dict(case='natural',seed=seed,expectedToken=row['token'],when=when,**d))
 save(dict(errors=errors))
 br.close()
