#!/usr/bin/env python3
"""Exact scoped field frame comparison, not a full app/UIs or phone benchmark."""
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
    page.goto(url.rstrip('/')+'/g07-proof.html',wait_until='domcontentloaded')
    page.wait_for_function('window.g07Output || window.g07Error',timeout=75000)
    assert not page.evaluate('window.g07Error'), page.evaluate('window.g07Error')
    result=page.evaluate('window.g07Output')
    assert result['mobile']=={'w':412,'h':915,'dpr':2,'coarse':True}
    assert result['paintReadOnly'] and not errors,errors
    result['screenshots']={}
    for stage,data in page.evaluate('window.g07Captures').items():
      b=base64.b64decode(data.split(',',1)[1])
      f=out/(label+'-'+stage+'.png')
      f.write_bytes(b);result['screenshots'][stage]={'file':f.name,'sha':sha(b)}
    report[label]=result
  except Exception:
    page.screenshot(path=str(out/(label+'-failure.png')))
    (out/(label+'-failure.json')).write_text(json.dumps({'errors':errors,
       'probeError':page.evaluate('window.g07Error||null')}))
    raise
  finally:
    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    context.close()
 browser.close()
a,b=report['base'],report['head']
assert a['wasmSHA']==b['wasmSHA'] and a['samples']==b['samples']
clips=lambda r,k:[f['drawn']['clip'] for f in r[k]]
assert clips(a,'positive')==['rest','run','walk','rest'],clips(a,'positive')
assert clips(b,'positive')==['rest','run','rest','rest'],clips(b,'positive')
assert clips(a,'negative')==['rest','walk','walk','rest'] and a['negative']==b['negative']
assert abs(a['positive'][2]['marker']['y']-b['positive'][2]['marker']['y'])>2
assert b['positive'][2]['marker']==b['positive'][3]['marker']==a['positive'][3]['marker']
print(json.dumps({k:{'positive':clips(v,'positive'),'negative':clips(v,'negative'),
                    'firstRestY':v['positive'][2]['marker']['y'],'stableY':v['positive'][3]['marker']['y'],
                    'capture':v['screenshots']['positive-1441-166']} for k,v in report.items()}))
