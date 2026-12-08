import base64,hashlib,json,pathlib,sys
from playwright.sync_api import sync_playwright
url,out=sys.argv[1:]; out=pathlib.Path(out)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'])
 c=b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ko-KR')
 p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 try:
  p.goto(url+'d06-proof.html',wait_until='domcontentloaded')
  p.wait_for_function('window.d06Result || window.d06Error',timeout=120000)
  assert not p.evaluate('window.d06Error'),p.evaluate('window.d06Error')
  r=p.evaluate('window.d06Result')
  for k,d in p.evaluate('window.d06Images').items():
   png=base64.b64decode(d.split(',',1)[1]);(out/(k+'.png')).write_bytes(png)
   r['cases'][k]['pngSHA']=hashlib.sha256(png).hexdigest()
  (out/'report.json').write_text(json.dumps(r,ensure_ascii=False,indent=2))
  x=r['cases']['work']
  assert x['actualPose']=='build' and x['actualFacing']=='S' and x['core']['expectedFacing']=='NE',x
  assert not x['renderedTool'] and not errors
  print(json.dumps(x,ensure_ascii=False))
 except Exception:
  (out/'error.json').write_text(json.dumps({'errors':errors,'probeError':p.evaluate('window.d06Error||null')}))
  p.screenshot(path=str(out/'error.png'))
  raise
 finally:c.close();b.close()
