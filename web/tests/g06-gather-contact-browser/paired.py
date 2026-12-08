#!/usr/bin/env python3
"""Exact scoped field contact comparison, not whole app/UI or phone benchmark."""
import base64, hashlib, json, pathlib, sys
from playwright.sync_api import sync_playwright
base,head,out=sys.argv[1:]
out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True)
report={}
def sha(b):return hashlib.sha256(b).hexdigest()
with sync_playwright() as pw:
 browser=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage'])
 for label,url in [('base',base),('head',head)]:
  context=browser.new_context(viewport={'width':412,'height':915},device_scale_factor=2,
      is_mobile=True,has_touch=True,locale='ko-KR')
  page=context.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  try:
    page.goto(url.rstrip('/')+'/d06-proof.html',wait_until='domcontentloaded')
    page.wait_for_function('window.d06Result || window.d06Error',timeout=75000)
    assert not page.evaluate('window.d06Error'), page.evaluate('window.d06Error')
    result=page.evaluate('window.d06Result')
    assert result['mobile']=={'w':412,'h':915,'dpr':2,'coarse':True}
    assert not errors,errors
    result['screenshots']={}
    for stage,data in page.evaluate('window.d06Images').items():
      b=base64.b64decode(data.split(',',1)[1])
      f=out/(label+'-'+stage+'.png')
      f.write_bytes(b);result['screenshots'][stage]={'file':f.name,'sha':sha(b)}
    report[label]=result
  except Exception:
    page.screenshot(path=str(out/(label+'-failure.png')))
    (out/(label+'-failure.json')).write_text(json.dumps({'errors':errors,
       'probeError':page.evaluate('window.d06Error||null')}))
    raise
  finally:
    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    context.close()
 browser.close()
a,b=report['base'],report['head']
assert a['wasmSHA']==b['wasmSHA']
for k in ('completed','active'):
    for metric in ('saveSHA','core','marker','anchor'):
        assert a['cases'][k][metric]==b['cases'][k][metric],(k,metric)
assert a['cases']['completed']['actualPose']=='gather' and b['cases']['completed']['actualPose']=='idle'
assert not a['cases']['completed']['renderedTool'] and not b['cases']['completed']['renderedTool']
active=a['cases']['active']
assert active==b['cases']['active'] and active['actualPose']=='gather' and active['renderedTool']
assert active['selectedTool']=='17246528720808737391'
print(json.dumps({lane:{k:{'pose':case['actualPose'],'tool':case['selectedTool'],'paintedTool':case['renderedTool'],
     'saveSHA':case['saveSHA'],'png':v['screenshots'][k]} for k,case in v['cases'].items()} for lane,v in report.items()}))
