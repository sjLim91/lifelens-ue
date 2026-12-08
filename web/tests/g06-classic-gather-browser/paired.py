import hashlib,json,pathlib,sys
from playwright.sync_api import sync_playwright
url,out=sys.argv[1:]
out=pathlib.Path(out)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 c=b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True,locale='ko-KR')
 page=c.new_page()
 no=[]
 page.on('pageerror',lambda e:no.append(str(e)))
 try:
  with page.expect_response(lambda r:'/assets/world-renderer-' in r.url and r.status==200,timeout=45000) as loaded:
   page.goto(url+'?view=3d',wait_until='domcontentloaded')
  page.wait_for_function("getComputedStyle(document.querySelector('#threeWorldCanvas')).opacity === '1'",timeout=45000)
  page.screenshot(path=str(out/'accepted-3d-entry.png'),timeout=30000)
  entry={'module':loaded.value.url.rsplit('/',1)[-1],'canvasOpacity':'1'}
  page.goto(url+'d06-proof.html',wait_until='domcontentloaded')
  for fixture in ('completed','active'):
   page.wait_for_function("fixture => window.d06CaptureFixture === fixture || window.d06Error",arg=fixture,timeout=120000)
   assert not page.evaluate('window.d06Error'), page.evaluate('window.d06Error')
   page.screenshot(path=str(out/(fixture+'.png')),timeout=30000,animations='allow')
   page.evaluate('fixture => window.d06CapturedFixture=fixture',fixture)
  page.wait_for_function('window.d06Result || window.d06Error',timeout=30000)
  assert not page.evaluate('window.d06Error'), page.evaluate('window.d06Error')
  report=page.evaluate('window.d06Result');report['entry']=entry
  for f,row in report['cases'].items():row['pngSHA']=hashlib.sha256((out/(f+'.png')).read_bytes()).hexdigest()
  (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
  assert not no,no
  completed,active=(report['cases'][k] for k in ('completed','active'))
  assert completed['activeToken']=='0' and completed['active']=='harvest' and not completed['propVisible'],completed
  assert active['activeToken']=='284' and active['active']=='interact' and active['propVisible'] and active['propVertices'] > 0 and active['core']['artifactTool']['id']=='17246528720808737391',active
  print(json.dumps({k:{a:v[a] for a in ('active','clip','actualDraws','painterAllowed','pngSHA','saveSHA')} for k,v in report['cases'].items()}))
 except Exception:
  (out/'failure.json').write_text(json.dumps({'errors':no,'probeError':page.evaluate('window.d06Error || null')}))
  page.screenshot(path=str(out/'failure.png'),timeout=30000)
  raise
 finally:
  c.close()
  b.close()
