#!/usr/bin/env python3
"""Retained paired production Canvas QA for G06 sleep arrival and idle wake."""
import base64, hashlib, json, pathlib, re, sys, urllib.parse
from playwright.sync_api import sync_playwright, expect

base,head,fixture,out=sys.argv[1:]
fixture,out=pathlib.Path(fixture),pathlib.Path(out)
out.mkdir(parents=True,exist_ok=True)
truth=json.loads((fixture/'truth.json').read_text())
WALL=1765000000000
def sha(b):return hashlib.sha256(b).hexdigest()
DB="""async record=>{
 const db=await new Promise((ok,fail)=>{const q=indexedDB.open('LifeLensContinuingWorld',1);
 q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
 q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error)});
 return await new Promise((ok,fail)=>{const t=db.transaction('checkpoints',record?'readwrite':'readonly');
 const s=t.objectStore('checkpoints'),r=record?s.put(record):s.get('active-world');
 t.oncomplete=()=>{db.close();ok(r.result)};t.onerror=()=>fail(t.error)});
}"""
PROBE=r"""(()=>{
 let frame;
 const t=window.g06={frames:[],captures:{},phase:'before',capturePoses:[],touches:0};
 window.g06Wall=Number(sessionStorage.getItem('g06-wall'))||1765000000000;
 Date.now=()=>window.g06Wall;
 addEventListener('touchstart',e=>{if(e.isTrusted)t.touches++},{capture:true,passive:true});
 const p=CanvasRenderingContext2D.prototype;
 function completed(ctx){
  if(!frame)return;
  const at=frame.ring;
  if(at){
   const selected=frame.rigs.filter(r=>Math.hypot(r.x-at[0],r.y-at[1])<1);
   if(selected.length===1){
    frame.selected=selected[0];
    const key=frame.phase+'-'+frame.selected.pose;
    // Capture only the first actual completed frame for requested poses.
    if(frame.phase==='step'&&t.capturePoses.includes(frame.selected.pose)&&!t.captures[key]) t.captures[key]=ctx.canvas.toDataURL();
   }
  }
  if(t.frames.length>=500)t.frames.shift();
  t.frames.push(frame);
 }
 const c=p.clearRect;
 p.clearRect=function(...args){
  if(this.canvas.id==='worldCanvas'){
    completed(this);
    frame={phase:t.phase,rigs:[],ring:null,ms:performance.now()};
  }
  return c.apply(this,args);
 };
 const e=p.ellipse;
 p.ellipse=function(...a){
  if(this.canvas.id==='worldCanvas'&&frame&&this.strokeStyle==='#fff2af')frame.ring=[a[0],a[1]];
  return e.apply(this,a);
 };
 const d=p.drawImage;
 p.drawImage=function(image,...args){
  const ret=d.call(this,image,...args);
  if(this.canvas.id==='worldCanvas'&&frame&&args.length===8){
    const path=(image?.src||'').split('/').pop();
    const col=args[0]/96;
    const pose=/^sleep-rig-/.test(path)?'sleep':/^walk-rig-adult-/.test(path)?
      (col===8?'idle':col<8?'walk':'gather'):null;
    if(pose){
      const q=this.getTransform();frame.rigs.push({path,pose,col,row:args[1]/112,x:q.e,y:q.f});
    }
  }
  return ret;
 };
})();"""
def page_time(m):return f'{(m//60)%24:02d}:{m%60:02d}'
def take(page,key):
    p=out/(key+'.png')
    page.screenshot(path=str(p),animations='disabled',timeout=30000)
    return {'name':p.name,'sha256':sha(p.read_bytes())}
def from_capture(page,capture,key):
    v=page.evaluate("(x)=>window.g06.captures[x]||null",capture)
    if not v:return None
    p=out/(key+'.png')
    p.write_bytes(base64.b64decode(v.split(',',1)[1]))
    return {'name':p.name,'sha256':sha(p.read_bytes())}
def seed_state(page,m):
    d=page.evaluate(DB,None)
    return [d['worldSeed'],d['minute'],sha(base64.b64decode(d['snapshotBase64']))]
def ready(page,m):
    expect(page.locator('.world-recenter')).to_be_enabled(timeout=45000)
    expect(page.locator('#timeLabel').first).to_contain_text(page_time(m),timeout=30000)
def select_actor(page):
    page.locator('.mobile-navigation').get_by_role('button',name='주민',exact=True).tap()
    panel=page.locator('dialog[open]')
    card=panel.locator('.resident-card').filter(has=page.locator('strong',has_text=re.compile(r'^현우$')))
    expect(card).to_have_count(1)
    card.tap()
    expect(panel).to_have_count(0)
    expect(page.locator('.mobile-resident-observation')).to_contain_text('현우')
def confirm_coords(page,want):
    page.locator('.mobile-resident-observation').get_by_role('button',name='상세 보기',exact=True).tap()
    modal=page.locator('dialog[open]')
    expect(modal.locator('#mobile-modal-title')).to_have_text('현우')
    box=modal.get_by_text(f'현재 좌표 {want[0]}, {want[1]}',exact=True)
    expect(box).to_have_count(1)
    modal.get_by_role('button',name='팝업 닫기').tap()
def phase_traces(page,phase):
    return page.evaluate("(ph)=>g06.frames.filter(f=>f.phase===ph&&f.selected).map(f=>({ms:f.ms,ring:f.ring,...f.selected}))",phase)
def wait_pose(page,phase,pose):
    page.wait_for_function("([p,s])=>g06.frames.some(f=>f.phase===p&&f.selected?.pose===s)",
                           arg=[phase,pose],timeout=20000)
def preload_sleep(page):
    # Prior download/decode of the same local official art, no substitution.
    names=['sleep-rig-adult-male.webp','sleep-rig-adult-male-wrap.webp']
    return page.evaluate("""async names=>await Promise.all(names.map(async name=>{
      const im=new Image();im.src=new URL('field/'+name,document.baseURI).href;
      await im.decode();return [im.naturalWidth,im.naturalHeight]
    }))""",names)
report={'truth':truth,'cases':{}}
with sync_playwright() as p:
 browser=p.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'])
 report['chromium']=browser.version
 for lane,url0 in [('base',base),('head',head)]:
  url0=url0.rstrip('/')+'/'
  for arm,before,mode in [('arrival',1588,'?view=2.5d'),('wake',1802,'?view=2.5d'),
                           ('safe',1588,'?safe=1')]:
   label=lane+'-'+arm
   c=browser.new_context(viewport={'width':412,'height':915},device_scale_factor=2,
        is_mobile=True,has_touch=True,locale='ko-KR')
   c.route('**/g06-init',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
   c.add_init_script(PROBE)
   page=c.new_page();page.set_default_timeout(15000)
   wasm=[];errors=[];failures=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('requestfailed',lambda r:failures.append([r.url,r.failure]))
   page.on('response',lambda r:wasm.append(r) if r.ok and urllib.parse.urlsplit(r.url).path.endswith('/lifelens_core.wasm') else None)
   q=report['cases'][label]={'arm':arm,'start':before,'errors':errors,'requestFailures':failures}
   try:
    raw=(fixture/(str(before)+'.bin')).read_bytes()
    page.goto(url0+'g06-init')
    page.evaluate(DB,{'key':'active-world','schemaVersion':1,'worldSeed':'2','minute':before,
                      'savedAtWallMs':WALL,'snapshotBase64':base64.b64encode(raw).decode(),
                      'earthOrigin':None})
    page.goto(url0+mode,wait_until='domcontentloaded')
    ready(page,before)
    q['beforeSave']=seed_state(page,before)
    assert q['beforeSave']==['2',before,truth['cases'][str(before)]['sha']]
    q['mobile']=page.evaluate("({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches})")
    assert q['mobile']=={'w':412,'h':915,'dpr':2,'coarse':True}
    if arm!='safe':
      q['sleepAssetSize']=preload_sleep(page)
      assert q['sleepAssetSize']==[[96,896],[96,896]]
      select_actor(page)
      wait_pose(page,'before','idle' if arm=='arrival' else 'sleep')
      q['beforeFrames']=phase_traces(page,'before')
      assert all(f['pose']!='walk' for f in q['beforeFrames'])
      confirm_coords(page,[truth['cases'][str(before)]['x'],truth['cases'][str(before)]['y']])
    q['beforeScreenshot']=take(page,label+'-before')
    page.evaluate("""poses=>{window.g06.capturePoses=poses;window.g06.phase='step';window.g06Wall+=84;
                      sessionStorage.setItem('g06-wall',String(window.g06Wall))}""",
                  ['walk','sleep'] if arm=='arrival' else ['idle'] if arm=='wake' else [])
    ready(page,before+1)
    if arm=='arrival':
      if lane=='base': wait_pose(page,'step','walk')
      wait_pose(page,'step','sleep')
    if arm=='wake': wait_pose(page,'step','idle')
    page.wait_for_timeout(650)
    q['stepFrames']=phase_traces(page,'step')
    q['allCanvasFrames']=page.evaluate("g06.frames.length")
    if arm=='arrival':
      kinds=[f['pose'] for f in q['stepFrames']]
      assert 'sleep' in kinds and (('walk' in kinds)==(lane=='base')),kinds
      if lane=='base':assert kinds.index('walk')<kinds.index('sleep')
      actual='walk' if lane=='base' else 'sleep'
      q['firstContactCanvas']=from_capture(page,'step-'+actual,label+'-first-contact-canvas')
      assert q['firstContactCanvas']
    elif arm=='wake':
      kinds=[f['pose'] for f in q['stepFrames']]
      assert 'idle' in kinds and 'walk' not in kinds,kinds
      q['firstIdleCanvas']=from_capture(page,'step-idle',label+'-wake-idle-canvas')
      assert q['firstIdleCanvas']
    else:
      assert not page.evaluate("g06.frames.some(f=>f.rigs.length)")
    q['afterScreenshot']=take(page,label+'-after')
    if arm!='safe':
      assert page.evaluate("g06.touches")>=3
      confirm_coords(page,[truth['cases'][str(before+1)]['x'],truth['cases'][str(before+1)]['y']])
    page.evaluate("dispatchEvent(new Event('pagehide'))")
    page.wait_for_function("""async want=>{const q=indexedDB.open('LifeLensContinuingWorld',1);
      const d=await new Promise(ok=>q.onsuccess=()=>ok(q.result));
      return await new Promise(ok=>{const t=d.transaction('checkpoints');
      const r=t.objectStore('checkpoints').get('active-world');
      t.oncomplete=()=>{d.close();ok(r.result?.minute===want)};})}""",arg=before+1,timeout=15000)
    q['afterSave']=seed_state(page,before+1)
    assert q['afterSave']==['2',before+1,truth['cases'][str(before+1)]['sha']],q['afterSave']
    q['wasm']=sorted(set(sha(r.body()) for r in wasm))
    assert q['wasm']==[truth['coreWasm']] and not errors and not failures,(errors,failures,q['wasm'])
   except Exception:
    q['errorScreenshot']=take(page,label+'-failure')
    q['traceAtFailure']=page.evaluate("g06.frames.map(({rigs,...f})=>({...f,rigCount:rigs.length}))")
    raise
   finally:
    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
    c.close()
 browser.close()
a,b=(report['cases'][x+'-arrival'] for x in ('base','head'))
first_a=next(f for f in a['stepFrames'] if f['pose']=='walk')
first_b=next(f for f in b['stepFrames'] if f['pose']=='sleep')
assert all(abs(u-v)<1 for u,v in zip(first_a['ring'],first_b['ring'])),[first_a,first_b]
print(json.dumps({k:{'start':v['beforeSave'],'end':v['afterSave'],'poseSequence':list(dict.fromkeys(f['pose'] for f in v['stepFrames']))} for k,v in report['cases'].items()},ensure_ascii=False))
