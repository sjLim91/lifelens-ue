import hashlib,json,pathlib,sys
from playwright.sync_api import sync_playwright
base,head,out=sys.argv[1:]
out=pathlib.Path(out);pair={}
def run(browser,label,url):
 c=browser.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ko-KR')
 p=c.new_page();errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 try:
  with p.expect_response(lambda r:'/assets/world-renderer-' in r.url and r.status==200,timeout=50000) as loaded:
   p.goto(url+'?view=3d',wait_until='domcontentloaded')
  p.wait_for_function("getComputedStyle(document.querySelector('#threeWorldCanvas')).opacity === '1'",timeout=50000)
  entry={'module':loaded.value.url.rsplit('/',1)[-1],'canvasOpacity':'1'}
  p.goto(url+'d06-proof.html',wait_until='domcontentloaded')
  for k in ('completed','active'):
   p.wait_for_function("fixture => window.d06CaptureFixture === fixture || window.d06Error",arg=k,timeout=150000)
   assert not p.evaluate('window.d06Error'),p.evaluate('window.d06Error')
   p.screenshot(path=str(out/(label+'-'+k+'.png')),timeout=35000)
   p.evaluate('fixture => window.d06CapturedFixture=fixture',k)
  p.wait_for_function('window.d06Result || window.d06Error',timeout=40000)
  assert not p.evaluate('window.d06Error'),p.evaluate('window.d06Error')
  r=p.evaluate('window.d06Result');r['entry']=entry
  for k,v in r['cases'].items():
   v['pngSHA']=hashlib.sha256((out/(label+'-'+k+'.png')).read_bytes()).hexdigest()
  (out/(label+'.json')).write_text(json.dumps(r,indent=2,ensure_ascii=False))
  assert not errors,errors
  return r
 except Exception:
  (out/(label+'-failure.json')).write_text(json.dumps({'errors':errors,'probeError':p.evaluate('window.d06Error || null')}))
  p.screenshot(path=str(out/(label+'-failure.png')),timeout=35000)
  raise
 finally:c.close()

with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 for label,url in (('base',base),('head',head)):pair[label]=run(b,label,url)
 b.close()
a,z=(pair[k] for k in ('base','head'))
assert a['wasmSHA']==z['wasmSHA'] and a['mobile']==z['mobile']=={'w':412,'h':915,'dpr':2,'coarse':True}
for k in ('completed','active'):
 x,y=(r['cases'][k] for r in (a,z))
 for metric in ('core','saveSHA','position','active','clip','painterAllowed','propVisible','propVertices'):
  assert x[metric]==y[metric],(k,metric,x[metric],y[metric])
 assert min(x['actorDraws'],y['actorDraws'])>0
 if k=='completed':
  assert x['activeToken']==y['activeToken']=='0'
  assert x['cue']['text']=='식물성 먹거리 채집 중' and x['cue']['visible'] and x['cue']['draws']>0,x['cue']
  assert not y['cue']['visible'] and y['cue']['draws']==0, y['cue']
  assert x['core']['civilizationQuantity']==5 and x['core']['issuedMinute']==2318
 else:
  assert x['activeToken']==y['activeToken']=='284'
  for v in (x,y):
   assert v['cue']['text']=='물 채집 중' and v['cue']['visible'] and v['cue']['draws']>0,v['cue']
   assert v['propDraws']>0 and v['propVertices']==216
  assert x['core']['artifactTool']['id']=='17246528720808737391'
print(json.dumps({lane:{k:{f:v[f] for f in ('active','clip','cue','actorDraws','propDraws','pngSHA','saveSHA')} for k,v in r['cases'].items()} for lane,r in pair.items()},ensure_ascii=False))
