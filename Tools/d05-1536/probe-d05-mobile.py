#!/usr/bin/env python3
"""Actual LifeLens source application, normal Chromium trusted touch. No physical contact claims."""
import argparse, base64, hashlib, json, math, re
from datetime import datetime, timezone
from pathlib import Path
from time import monotonic
from urllib.parse import urljoin, urlsplit

CORE={
 'lifelens_core.js':'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 'lifelens_core.wasm':'5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7',
}
TABLE={
 'solo': (846,'4',118970,'595a23844d2037f1c69817054ab870c5a832398f4e2036b419ec9b3bd4bf223c'),
 'adjacent': (879,'1',120474,'2cb65480f938faa6e7b15a0852c5281ace527732a8ce56312ed88db067289b91'),
 'wake': (1022,'4',130214,'fd012eb314e245c8099030d5221b20e888e1a5114be86959ea6c9f059c3e818c'),
}
FIXED=datetime(2026,12,20,12,tzinfo=timezone.utc)
FIELD='section.field-observer-world'
FCT='dialog.mobile-modal-backdrop[open]'
NAME='aside.mobile-resident-observation[aria-label="선택한 주민"] > div > strong'
def check(x,msg):
 if not x: raise AssertionError(msg)
def digest(b): return hashlib.sha256(b).hexdigest()
def origin(url):
 p=urlsplit(url); return p.scheme,p.hostname,p.port
def clock_label(m):
 d,day=divmod(m,1440);h,u=divmod(day,60);return f"{d+1}일차 · {h:02d}:{u:02d}"

# Executed on the intercepted one-off blank same-origin fixture setup route only.
PRIME = """
async ({snapshotBase64, seed, minute}) => {
  if (location.pathname.split('/').pop() !== '__lifelens_fixture_bootstrap__.html')
    throw Error('Not the isolated bootstrap');
  if ((await indexedDB.databases()).some(d => d.name === 'LifeLensContinuingWorld'))
    throw Error('Refusing to replace existing browser world');
  return await new Promise((resolve, reject) => {
    const request = indexedDB.open('LifeLensContinuingWorld', 1);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Fresh IDB open blocked'));
    request.onupgradeneeded = () => request.result.createObjectStore('checkpoints', {keyPath:'key'});
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('checkpoints','readwrite');
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || Error('Fixture write failed')); };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.objectStore('checkpoints').add({key:'active-world',schemaVersion:1, worldSeed:seed, minute,
        savedAtWallMs:Math.floor(Date.now()), snapshotBase64, earthOrigin:null});
    };
  });
}
"""

READ = """
async () => {
  if (!(await indexedDB.databases()).some(d => d.name === 'LifeLensContinuingWorld' && d.version === 1))
    throw Error('Original QA DB not present');
  return await new Promise((resolve,reject) => {
    const r=indexedDB.open('LifeLensContinuingWorld',1);
    r.onerror=()=>reject(r.error);
    r.onupgradeneeded=()=>{r.transaction.abort();reject(Error('Unexpected IDB upgrade'));};
    r.onsuccess=()=>{
      const db=r.result,tx=db.transaction('checkpoints','readonly'),q=tx.objectStore('checkpoints').get('active-world');
      tx.onerror=tx.onabort=()=>{db.close();reject(tx.error || Error('Cannot read the saved QA world'));};
      tx.oncomplete=()=>{db.close();resolve(q.result||null);};
    };
  });
}
"""

# Accept only an actual hit on the real DOM node, not hidden matching strings.
VISIBLE = """
el => {
  const r=el.getBoundingClientRect();
  const x=r.left+r.width/2,y=r.top+r.height/2;
  return x>=0 && x<innerWidth && y>=0 && y<innerHeight && el.contains(document.elementFromPoint(x,y));
}
"""


def check_saved_row(row, fixture, stage):
    safe_metadata = None if row is None else {
        key: row.get(key) for key in ("schemaVersion", "key", "earthOrigin", "worldSeed", "minute", "savedAtWallMs")
    }
    check(row and row["schemaVersion"] == 1 and row["key"] == "active-world"
          and row["earthOrigin"] is None and row["worldSeed"] == fixture["seed"]
          and row["minute"] == fixture["minute"],
          f"{stage}: wrong IDB metadata expected seed={fixture['seed']} minute={fixture['minute']}: {safe_metadata}")
    data = base64.b64decode(row["snapshotBase64"], validate=True)
    sha = digest(data)
    check((len(data), sha) == (fixture["bytes"], fixture["sha256"]),
          f"{stage}: actual IndexedDB bytes differ: bytes={len(data)} sha256={sha}")
    return {"seed": row["worldSeed"], "minute": row["minute"], "sha256": sha,
            "bytes": len(data), "savedAtWallMs": row["savedAtWallMs"]}


def readonly_check(page, fixture):
    return check_saved_row(page.evaluate(READ), fixture, "visible UI checkpoint")




def files(args):
 manifest=json.loads(args.manifest.read_text())
 check(manifest['format']=='D05-public-e79-1536','fixture manifest scope')
 results={r['tag']:r for r in manifest['cases']}
 check(len(manifest['cases'])==len(results)==3 and set(results)==set(TABLE),'exact case set')
 for tag,s in results.items():
  check((s['minute'],s['actor'],s['bytes'],s['sha256'])==TABLE[tag],'exact fixture digest/size table')
  check(s['seed']=='42' and s['generation']==4 and s['file']==tag+'.llsave','fixture source scope')
  raw=(args.manifest.parent/s['file']).read_bytes()
  check((len(raw),digest(raw))==(s['bytes'],s['sha256']),'fixture bytes differ')
 return results

def identity(arm): return "reference" if arm=="reference" else "candidate"
def byid(rows,item): return next((r for r in rows if str(r["id"])==item),None)
def picklike(m,x,y):
 return math.hypot(m['x']-x,max(0,y-m['y'],m['y']-(m.get('bodyHeight') or 0)-y))<=m['radius']-1
def mark(frame,who):
 m=byid([r for r in frame['markers'] if r['kind']=='resident'],who)
 check(m is not None,f'no painted resident marker #{who}');return m
def bymask(frame,who,pose=None):
 m=mark(frame,who)
 bodies=[q for q in frame["bodies"] if (pose is None or q['pose']==pose)
         and q["success"] and q["masks"]
         and abs(q["origin"][0]-m["x"])<=1.25 and abs(q["origin"][1]-(m["y"]+6))<=1.25]
 check(len(bodies)==1,f"cannot uniquely match real raster to resident #{who}: {[(s['method'],s['pose'],s['origin']) for s in bodies]}")
 check(len(bodies[0]['masks'])==1,'no unique actual body raster')
 return bodies[0]

def is_opaque(mask,x,y):
 a,b,c,d,e,f=mask['transform'];det=a*d-b*c
 if abs(det)<1e-9:return False
 px,py=x-e,y-f
 u,v=((d*px-c*py)/det,(-b*px+a*py)/det)
 rx,ry,w,h=mask['dst'];w0,h0=mask['w'],mask['h']
 i,j=math.floor((u-rx)/w*w0),math.floor((v-ry)/h*h0)
 if not (0<=i<w0 and 0<=j<h0):return False
 k=i+w0*j;bits=mask.get('_bytes') or base64.b64decode(mask['mask']);mask['_bytes']=bits
 return bool(bits[k//8]&(1<<(k%8)))
def all_masks(frame):
 return [m for b in frame['bodies'] for m in b['masks']]
def box_css(frame,x,y):
 l,t,cw,ch,w,h=frame['viewport'];return [l+x/w*cw,t+y/h*ch]
def inside_safe(frame,x,y):
 a,b=box_css(frame,x,y); return 20<=a<=370 and 72<=b<=750
def sample(frame,who,kind,baseline=None,reference_who=None):
 m=mark(frame,who);body=bymask(frame,who,'sleep' if kind in ('above','sleep-body') else None)['masks'][0]
 around=[r for r in frame['markers'] if r['kind']=='resident' and str(r['id'])!=who]
 if kind=='above' and baseline is not None:
  x,y=baseline['x'],baseline['y']
  check(not any(is_opaque(z,x,y) for z in all_masks(frame)),'candidate sample must remain blank in all actual resident rasters')
  check(not any(picklike(z,x,y) for z in [m]+around),'candidate blank sample currently still qualifies as a resident')
  return [x,y]
 if kind=='anchor':
  return [m['x'],m['y']]
 for dy in range(3,max(5,math.floor(m.get('bodyHeight') or 0))-2):
  for dx in [0,2,-2,4,-4,7,-7,10,-10,14,-14,18,-18,23,-23,28,-28]:
   x,y=m['x']+dx,m['y']-dy
   if not inside_safe(frame,x,y) or not picklike(m,x,y):continue
   leaders=sorted([z for z in [m]+around if picklike(z,x,y)],key=lambda z:math.hypot(z['x']-x,z['y']-y))
   if not leaders or leaders[0]['id']!=who:continue
   if kind=='above':
    if dy<m['bodyHeight']*.65 or any(is_opaque(z,x,y) for z in all_masks(frame)):continue
   elif kind=='neighbor-body':
    if not is_opaque(body,x,y) or is_opaque(bymask(frame,reference_who,'sleep')['masks'][0],x,y):continue
   elif not is_opaque(body,x,y):continue
   elif kind in ('wake','legacy') and dy<m['bodyHeight']*.53:continue
   return [x,y]
 raise AssertionError(f'no faithful actual-raster control point for {kind}; no alternate synthetic actor inserted')

def meta_frame(frame):
 return {'seq':frame['seq'],'minute':frame['minute'],'viewport':frame['viewport'],'zoom':frame['zoom'],
  'selected':frame['selected'],'markers':frame['markers'],'residents':frame['residents'],
  'bodyProof':[{'method':b['method'],'pose':b['pose'],'legacyFrame':b['legacyFrame'],'origin':b['origin'],
    'masks':[dict({k:v for k,v in s.items() if k not in ('mask','_bytes')},maskSHA256=digest(base64.b64decode(s['mask']))) for s in b['masks']]} for b in frame['bodies']]}

def focused(page,expect,s):
 before=page.evaluate("(id) => __d05.arm(id)",s["actor"])
 nav=page.get_by_role("navigation",name="주요 관찰 메뉴"); nav.get_by_role("button",name="주민",exact=True).tap()
 dialog=page.locator(FCT)
 button=dialog.locator("#residentList button.resident-card-button").filter(has=page.get_by_text(s['name'],exact=True))
 expect(button).to_have_count(1);button.tap()
 expect(page.locator(NAME)).to_have_text(s['name'])
 # Wait for the actual close-up frame, not a frame drawn while the menu was open.
 page.wait_for_function("([seq,id])=>{const f=__d05.frame();return f?.seq>seq && f.selected===id}",arg=[before,s['actor']],timeout=3500)
 fr=page.evaluate("() => __d05.frame()")
 check(fr['minute']==s['minute'] and fr['paused'] and fr['zoom']==3.6,'wrong paused close-up or simulated time drift')
 check(list(byid(fr['residents'],s['actor'])['grid'])==s['grid'],'render resident differs from fixed Core cell')
 return fr

def glyphs(cdp):
 root=cdp.send("DOM.getDocument",{"depth":0})["root"]["nodeId"]
 ident=cdp.send("DOM.querySelector",{"nodeId":root,"selector":NAME})["nodeId"]
 check(ident>0,"actual selected resident name is absent")
 fonts=cdp.send("CSS.getPlatformFontsForNode",{"nodeId":ident})["fonts"]
 check(any(z.get("glyphCount",0)>0 and re.search(r"Noto\s*Sans\s*(?:Mono\s*)?(?:CJK\s*)?KR",
          str(z.get("familyName",""))+" "+str(z.get("postScriptName","")),flags=re.I) for z in fonts),
       "actual selected Korean name not rendered with pinned CJK font")
 return fonts

def pause(page,expect,s):
 expect(page.locator(FIELD)).to_be_visible()
 expect(page.locator('#worldCanvas')).to_be_visible()
 tick=page.locator("#timeLabel");expect(tick).to_have_text(clock_label(s['minute']))
 nav=page.get_by_role("navigation",name="주요 관찰 메뉴");nav.get_by_role("button",name="메뉴",exact=True).tap()
 modal=page.locator(FCT);modal.locator(".mobile-menu-grid button").filter(has_text="월드 설정").tap()
 button=modal.locator('button[title="일시정지"]');button.tap()
 expect(button).to_have_attribute("aria-pressed","true")
 modal.get_by_role("button",name="팝업 닫기",exact=True).tap()
 expect(tick).to_have_text(clock_label(s['minute']))

VITE_EXACT_MODULE_PATHS=(
 '/src/render/field-observer-renderer.ts',
 '/src/render/field-asset-atlas.ts',
 '/src/state/observer-store.ts',
)
def actual_source_module_responses(root,responses):
 observed=[]
 for path in VITE_EXACT_MODULE_PATHS:
  options={}
  for response in responses:
   item=urlsplit(response.url)
   if origin(response.url)!=origin(root) or item.path!=path or item.fragment:
    continue
   if response.status!=200 or response.request.resource_type!='script':
    continue
   content_type=response.headers.get('content-type','')
   if not re.match(r'(?:application|text)/(?:x-)?javascript(?:;|$)',content_type,re.I):
    continue
   body=response.body()
   check(body,f'No served bytes for actual product module {path}')
   row={'url':response.url,'path':path,'status':response.status,
        'resourceType':response.request.resource_type,'contentType':content_type,
        'bytes':len(body),'sha256':digest(body)}
   check(response.url not in options or options[response.url]==row,'same module URL presented different response bytes')
   options[response.url]=row
  if len(options)!=1:
   seen=sorted({urlsplit(r.url).path for r in responses if origin(r.url)==origin(root) and '/src/' in urlsplit(r.url).path})
   raise AssertionError(f'expected one exact actual app script URL for {path}; found {len(options)}; same-origin source paths {seen[:80]}')
  observed.append(next(iter(options.values())))
 return observed

def trial(browser,expect,root,out,scope,arm,s,hook,prior,raws,diagnostics):
 legacy=scope=='legacy'
 ctx=browser.new_context(viewport={"width":390,"height":844},device_scale_factor=1,is_mobile=True,has_touch=True,
  locale="ko-KR",timezone_id="Asia/Seoul",service_workers="block")
 try:
  page=ctx.new_page();page.set_default_timeout(10500)
  boot=urljoin(root,"__lifelens_fixture_bootstrap__.html")
  errors=[];pages=[];blocked=[];services={}
  def pr(route):
   u=route.request.url
   if u==boot:route.fulfill(status=200,content_type="text/html",body="<!doctype html><title>Cold isolated D05 profile</title>")
   elif origin(u)==origin(root):route.continue_()
   else:blocked.append(u);route.abort("blockedbyclient")
  ctx.route("**/*",pr)
  page.on("pageerror",lambda e:errors.append(str(e)))
  page.on("console",lambda m:diagnostics.append({"scope":scope,"arm":arm,"level":m.type,"message":m.text,"position":m.location}) if m.type in ["error","warning"] else None)
  page.on("response",lambda v:pages.append(v))
  page.clock.set_fixed_time(FIXED)
  check(page.goto(boot,wait_until="load").ok,'isolated fixture origin missing')
  value=base64.b64encode((raws/s['file']).read_bytes()).decode()
  check(page.evaluate(PRIME,{"worldSeed":'42',"seed":'42',"minute":s['minute'],"snapshotBase64":value}),"fresh profile staging failed")
  del value
  response=page.goto(root+"?view=2.5d"+("&residentWalk=legacy" if legacy else ""),wait_until="domcontentloaded")
  check(response and response.ok,"actual LifeLens app unavailable")
  pause(page,expect,s)
  module_evidence=actual_source_module_responses(root,pages)
  before_import=len(pages)
  check(page.evaluate(hook,module_evidence),"read-only observation could not attach to actual app source modules")
  exact_urls={e['url'] for e in module_evidence}
  check(not any(r.url in exact_urls for r in pages[before_import:]),
        'passive inspection created a new module request instead of joining the actual app module instance')
  (out/f"{arm}-{scope}-module-sources.json").write_text(json.dumps(module_evidence,indent=2))
  cdp=ctx.new_cdp_session(page)
  cdp.send("DOM.enable");cdp.send("CSS.enable")
  before=readonly_check(page,s)
  trials=[('above',s['actor']),('sleep-body',s['actor']),('anchor',s['actor'])] if scope=='solo' else (
         [('neighbor-body',s['neighbor']['id'])] if scope=='adjacent' else [(scope,s['actor'])])
  rows=[]
  for kind,who in trials:
   fr=focused(page,expect,s)
   font_proof=glyphs(cdp)
   if s['asleep'] and not legacy:
    actor=bymask(fr,s['actor'],'sleep')
    check(actor['method']=='drawRigResident','default did not visibly paint resident sleep rig')
   if legacy:
    actor=bymask(fr,s['actor'])
    check(actor['method']=='drawResidentFrame','actual legacy branch not painted; fallback unchecked')
   if scope=='adjacent':
    check(byid(fr['residents'],who)['grid']==s['neighbor']['grid'],'visible distinct neighbor Core coordinates changed')
   if arm=='candidate':
    ev=prior[kind]
    check(fr['viewport']==ev['frame']['viewport'] and fr['zoom']==ev['frame']['zoom'],'unequal camera/displays')
    rm=byid(ev['frame']['markers'],s['actor']);cm=mark(fr,s['actor'])
    for k in ('x','y','radius'):check(abs(rm[k]-cm[k])<1e-5,'real anchor/radius changed')
    ratio=.42 if s['asleep'] and not legacy else 1
    check(abs(rm['bodyHeight']*ratio-cm['bodyHeight'])<1e-5,'active marker shrink not confined to actual default sleep rig')
    chosen=bymask(fr,who,'sleep' if kind in ('above','sleep-body') else None)['masks'][0]
    check(digest(base64.b64decode(chosen['mask']))==ev['rasterSha'],'actual actor body raster changed')
    xx,yy=ev['canvas']
    if kind=='above':sample(fr,who,kind,baseline={'x':xx,'y':yy})
    if kind in ('sleep-body','wake','legacy','neighbor-body'):check(is_opaque(chosen,xx,yy),'before/after control no longer on same real painted actor pixel')
   else:xx,yy=sample(fr,who,kind,reference_who=s['actor'])
   x,y=box_css(fr,xx,yy)
   check(inside_safe(fr,xx,yy) and page.locator('#worldCanvas').evaluate('(c,[x,y]) => document.elementFromPoint(x,y)===c',[x,y]),'actual test point obstructed by other DOM')
   actual_kind=kind if kind!='anchor' else 'ground-anchor'
   chosen=bymask(fr,who,'sleep' if kind in ('above','sleep-body') else None)['masks'][0]
   show=out/f"{arm}-{scope}-{actual_kind}-before.png";page.screenshot(path=str(show),animations='disabled')
   prior_pick=page.evaluate("()=>__d05.read().pickSeq")
   page.touchscreen.tap(x,y)
   wanted=None if kind=='above' and arm=='candidate' else who
   page.wait_for_function("([want,n])=>{const s=__d05.read();return s.pickSeq>n && s.resident===want}",arg=[wanted,prior_pick],timeout=3000)
   hit=page.evaluate("()=>__d05.read()")
   check(hit['minute']==s['minute'] and hit['picks'] and hit['picks'][-1]['result']==wanted,'actual app resident picker mismatch')
   check(len(hit['touches'])>=2 and all(z['trusted'] and z['pointer']=='touch' for z in hit['touches'][-2:]) and abs(hit['touches'][-1]['x']-x)<2 and abs(hit['touches'][-1]['y']-y)<2,'no matching trusted canvas touch')
   done=out/f"{arm}-{scope}-{actual_kind}-after.png";page.screenshot(path=str(done),animations='disabled')
   rows.append({"kind":kind,"canvas":[xx,yy],"css":[x,y],"pick":wanted,"hit":hit,"frame":meta_frame(fr),
    "fontProof":font_proof,"rasterSha":digest(base64.b64decode(chosen['mask'])),
    "beforePng":digest(show.read_bytes()),"afterPng":digest(done.read_bytes())})
  after=readonly_check(page,s)
  check(before['sha256']==after['sha256'],'observer taps changed durable simulation state')
  for item in pages:
   name=urlsplit(item.url).path.rsplit('/',1)[-1]
   if name in CORE and item.ok:services[name]=digest(item.body())
  check(services==CORE,'actual Core runtime JS/WASM hashes differ')
  check(not errors and not blocked,'page exception/foreign request:'+str(errors+blocked))
  return {"scope":scope,"arm":arm,"rows":rows,"save":after,"runtime":services}
 finally:ctx.close()

def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--manifest',type=Path,required=True);p.add_argument('--hook',type=Path)
 p.add_argument('--reference');p.add_argument('--candidate');p.add_argument('--browser',type=Path)
 p.add_argument('--out',type=Path);p.add_argument('--check-inputs',action='store_true');a=p.parse_args()
 s=files(a)
 if a.check_inputs:
  print(json.dumps({"cases":[x["tag"] for x in s.values()],"scope":"input/bytes only; no browser"}));return
 check(a.hook and a.browser and a.browser.is_file() and a.out and a.reference and a.candidate,'requires two loopback exact-source URLs, explicit real Chrome binary, new output and probe')
 roots={"reference":a.reference.rstrip('/')+'/',"candidate":a.candidate.rstrip('/')+'/'}
 check(origin(roots['reference'])!=origin(roots['candidate']),'test worlds must be independent')
 for rt in roots.values():
  u=urlsplit(rt);check(u.scheme=='http' and u.hostname=='127.0.0.1' and not u.query and not u.username and not u.fragment,'only exact disposable local validation origins')
 source=a.hook.read_text().replace('export async function installD05Probe(observedModules)', 'async function installD05Probe(observedModules)',1)
 hook=f"async (observedModules) => {{{source}\n return await installD05Probe(observedModules); }}"
 a.out.mkdir()
 from playwright.sync_api import sync_playwright, expect
 results=[]; failures=[];console=[]
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=str(a.browser),chromium_sandbox=True,headless=True)
  try:
   session=browser.new_browser_cdp_session()
   ids=[i['id'] for i in session.send("SystemInfo.getProcessInfo")["processInfo"] if i['type']=='browser']
   check(len(ids)==1,'exact local Chrome process cannot be verified')
   flags=(Path('/proc')/str(ids[0])/'cmdline').read_bytes().split(b'\x00')
   check(not any(f.startswith((b'--no-sandbox',b'--disable-setuid-sandbox',b'--disable-namespace-sandbox',b'--disable-seccomp-filter-sandbox')) for f in flags),'sandbox flags changed')
   tab=browser.new_page();tab.goto('chrome://sandbox'); ss=tab.locator('body').inner_text();tab.close()
   check('You are adequately sandboxed.' in ss and all(re.search(re.escape(k)+r'\s+Yes',ss) for k in ('PID namespaces','Network namespaces','Seccomp-BPF sandbox')),'normal sandbox unverified')
   (a.out/'sandbox-status.txt').write_text(ss)
   for scope in ('solo','adjacent','wake','legacy'):
    spec=s['solo' if scope=='legacy' else scope];prior=None
    for arm in ('reference','candidate'):
     if arm=='candidate' and prior is None:
      failures.append({"arm":arm,"scope":scope,"failure":"no faithful baseline to compare"});continue
     try:
      row=trial(browser,expect,roots[arm],a.out,scope,arm,spec,hook,prior,a.manifest.parent,console);results.append(row)
      if arm=='reference':prior={z['kind']:z for z in row['rows']}
     except Exception as x:failures.append({"arm":arm,"scope":scope,"failure":str(x)})
  finally:browser.close()
 if console:failures.append({"failure":"browser warning/error captured; see consoleDiagnostics","count":len(console)})
 report={"scope":"actual source app mobile-sized Chromium, trusted taps only; not a phone, body collision or movement test","cases":results,
   "unverified":["physical phone","resident collision/contact","alt LOD","default loading fallback"],
   "failed":failures,"consoleDiagnostics":console,"pass":len(results)==8 and not failures}
 (a.out/'probe-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
 if not report["pass"]:raise SystemExit(1)
if __name__=="__main__":main()
