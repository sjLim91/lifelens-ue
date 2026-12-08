import base64,hashlib,json,math,pathlib,sys
from playwright.sync_api import sync_playwright
url,out=sys.argv[1:]; out=pathlib.Path(out)
def point(row):return row['x'],row['y']
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'])
 c=b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ko-KR')
 p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 try:
  p.goto(url+'d06-proof.html',wait_until='domcontentloaded')
  p.wait_for_function('window.d06Result || window.d06Error',timeout=150000)
  assert not p.evaluate('window.d06Error'),p.evaluate('window.d06Error')
  r=p.evaluate('window.d06Result');r['png']={}
  for k,source in p.evaluate('window.d06Images').items():
   png=base64.b64decode(source.split(',',1)[1]);(out/(k+'.png')).write_bytes(png);r['png'][k]=hashlib.sha256(png).hexdigest()
  (out/'report.json').write_text(json.dumps(r,ensure_ascii=False,indent=2))
  frames={f['time']:f for f in r['frames']}
  f=lambda ms,kind:frames[ms][kind]
  jumps=math.dist(point(f(499,'resident')),point(f(500,'resident')))
  assert not errors and jumps>1
  assert point(f(500,'resident'))==point(f(666,'resident'))==point(f(916,'resident'))
  assert f(500,'resident')['pose']==f(666,'resident')['pose']=='walk' and f(500,'resident')['step']!=f(666,'resident')['step']
  assert f(916,'resident')['pose']=='idle'
  assert math.dist(point(f(500,'hare')),point(f(666,'hare')))>1
  print(json.dumps({'instantResidentAnchorJumpPixels':jumps,'frames':r['frames'],'png':r['png']}))
 except Exception:
  (out/'error.json').write_text(json.dumps({'errors':errors,'probeError':p.evaluate('window.d06Error||null')}))
  p.screenshot(path=str(out/'error.png'))
  raise
 finally:c.close();b.close()
