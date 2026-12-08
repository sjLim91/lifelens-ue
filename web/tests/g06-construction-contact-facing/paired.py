import base64,hashlib,json,pathlib,sys
from playwright.sync_api import sync_playwright
base,head,out=sys.argv[1:]; out=pathlib.Path(out);pair={}
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'])
 for label,url in (('base',base),('head',head)):
  c=b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ko-KR')
  p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  try:
   p.goto(url+'d06-proof.html',wait_until='domcontentloaded')
   p.wait_for_function('window.d06Result || window.d06Error',timeout=120000)
   assert not p.evaluate('window.d06Error'),p.evaluate('window.d06Error')
   r=p.evaluate('window.d06Result')
   assert r['mobile']=={'w':412,'h':915,'dpr':2,'coarse':True}
   for k,d in p.evaluate('window.d06Images').items():
    png=base64.b64decode(d.split(',',1)[1]);(out/(label+'-'+k+'.png')).write_bytes(png)
    r['cases'][k]['pngSHA']=hashlib.sha256(png).hexdigest()
   (out/(label+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2))
   assert not errors,errors
   pair[label]=r
  except Exception:
   (out/(label+'-error.json')).write_text(json.dumps({'errors':errors,'probeError':p.evaluate('window.d06Error||null')}))
   p.screenshot(path=str(out/(label+'-error.png')))
   raise
  finally:c.close()
 b.close()
x,y=(pair[z] for z in ('base','head'))
assert x['wasmSHA']==y['wasmSHA']
for k in ('work','idle'):
 a,b=(side['cases'][k] for side in (x,y))
 for m in ('core','saveSHA','marker','anchor','actualPose','renderedTool','selectedTool'):assert a[m]==b[m],(k,m)
 assert not a['renderedTool']
 if k=='work':
  assert a['actualPose']=='build' and a['actualFacing']=='S' and b['actualFacing']=='NE'
  assert a['pngSHA']!=b['pngSHA']
 else:
  assert a['actualPose']=='idle' and a['actualFacing']==b['actualFacing']=='S'
  assert a['pngSHA']==b['pngSHA'],(k,a['pngSHA'],b['pngSHA'])
print(json.dumps({lane:{k:{m:v[m] for m in ('actualPose','actualFacing','anchor','saveSHA','pngSHA')} for k,v in r['cases'].items()} for lane,r in pair.items()}))
