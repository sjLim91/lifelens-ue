"""Optional actual normal product Chrome check, after official head-specific WASM gate.
No state injection into product app, no simulation rules changed. The isolated
bootstrap only creates a prior native test world's durable row; actual UI time,
resident coordinates, activity, IndexedDB write and reload are then observed.
Real runner requires exact Web build/asset manifests and CSP/security headers.
This script is prepared but not executed in the local host (normal sandboxed
Chromium previously unavailable). Do not count syntax checking as browser proof.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

CLOCK = datetime(2026, 12, 24, 0, 0, tzinfo=timezone.utc)
ACTIVE = 'dialog.mobile-modal-backdrop[open]'
FOCUS = 'aside.mobile-resident-observation[aria-label="선택한 주민"]'
DETAIL = 'dialog[open] article.focused-life'
PRIME = """async ({snapshotBase64,seed,minute})=>{
 if(location.pathname!='/__repair_qa_bootstrap__' || (await indexedDB.databases()).length || localStorage.length)throw Error('profile not fresh');
 const db=await new Promise((ok,bad)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
 try{await new Promise((ok,bad)=>{const t=db.transaction('checkpoints','readwrite');t.objectStore('checkpoints').add({key:'active-world',schemaVersion:1,worldSeed:seed,minute,savedAtWallMs:Date.now(),snapshotBase64,earthOrigin:null});t.onabort=()=>bad(t.error);t.oncomplete=ok;});}finally{db.close();}
 return true;
}"""
READ = """async ()=>{
 const db=await new Promise((ok,bad)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>bad(Error('missing actual db'));r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
 try{return await new Promise((ok,bad)=>{const t=db.transaction('checkpoints','readonly'),r=t.objectStore('checkpoints').get('active-world');t.onabort=()=>bad(t.error);t.oncomplete=()=>ok(r.result);});}finally{db.close();}
}"""

def check(ok, label):
    if not ok:
        raise AssertionError(label)

def h(binary):
    return hashlib.sha256(binary).hexdigest()

def origin(url):
    parsed = urlsplit(url)
    return parsed.scheme, parsed.netloc

def world_time(m):
    d, minute = divmod(m, 1440)
    hr, mi = divmod(minute, 60)
    return f'{d+1}일차 · {hr:02d}:{mi:02d}'

def rowhash(row):
    return h(base64.b64decode(row['snapshotBase64']))

def observe(browser, expect, url, arm, scenario, manifest, proof, fixture, security, out):
    settings = {
        'expired-standard': ('10','민서'),
        'live-contact': ('874213954','태윤'),
    }
    seed, person = settings[scenario]
    result = proof['arms'][arm]['measurements'][scenario]
    pre, post = result['snapshots'][:2]
    raw = fixture.read_bytes()
    check(h(raw)==result['inputSHA'], 'exact saved natural input')
    check(manifest['runtimeJsSha256']==proof['arms'][arm]['jsSHA'], 'JS artifact binding')
    check(manifest['runtimeWasmSha256']==proof['arms'][arm]['wasmSHA'], 'WASM artifact binding')
    expected_transport = {
        '/lifelens-ue/'+manifest['entry']:manifest['entrySha256'],
        '/lifelens-ue/runtime/lifelens_core.js':manifest['runtimeJsSha256'],
        '/lifelens-ue/runtime/lifelens_core.wasm':manifest['runtimeWasmSha256'],
    }
    ctx=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,
        is_mobile=True,has_touch=True,locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block')
    errors, failures, denied, resources = [],[],[],[]
    p=None
    try:
        ctx.set_default_timeout(18000)
        def route(r):
            if origin(r.request.url)==origin(url):r.continue_()
            else:denied.append(r.request.url);r.abort('blockedbyclient')
        ctx.route('**/*',route)
        qa=ctx.new_page();qa.clock.set_fixed_time(CLOCK)
        boot=url.removesuffix('/lifelens-ue')+'/__repair_qa_bootstrap__'
        check(qa.goto(boot,wait_until='load').ok,'isolated bootstrap response')
        check(qa.evaluate(PRIME,{'snapshotBase64':base64.b64encode(raw).decode(),'seed':seed,'minute':pre['minute']}),'fresh test row')
        def create_page(clock):
            nonlocal p
            resources.clear()
            p=ctx.new_page()
            p.clock.set_fixed_time(clock)
            p.on('pageerror',lambda e:errors.append('PAGE:'+str(e)))
            p.on('console',lambda e:errors.append(e.text) if e.type in ('warning','error') else None)
            p.on('requestfailed',lambda q:failures.append(urlsplit(q.url).path) if origin(q.url)==origin(url) else None)
            p.on('response',lambda q:resources.append(q))
            cdp=ctx.new_cdp_session(p)
            cdp.send('Network.enable');cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
            return p
        def headers(response):
            got=response.all_headers()
            check(all(got.get(k)==v for k,v in security.items()),'production header parity')
        def integrity():
            readback={}
            for response in resources:
                name=urlsplit(response.url).path
                if name in expected_transport:
                    headers(response)
                    check(response.ok and h(response.body())==expected_transport[name], 'actual asset bytes '+name)
                    readback[name]=expected_transport[name]
                elif response.status>=400:failures.append(name)
            check(readback==expected_transport,'primary supplied JS/WASM not loaded')
            check(not failures and not denied,'unexpected network failure')
            check(not any(x.startswith('PAGE:') for x in errors),'page runtime error')
            return readback
        def navigate(expected_time):
            response=p.goto(url+'/?view=2.5d',wait_until='domcontentloaded')
            headers(response);check(response.ok and h(response.body())==manifest['html'],'exact product entry HTML')
            expect(p.locator('#timeLabel')).to_have_text(world_time(expected_time))
            expect(p.locator('#worldCanvas')).to_be_visible()
        def menu():
            p.get_by_role('navigation',name='주요 관찰 메뉴').get_by_role('button',name='메뉴',exact=True).tap()
            p.locator(ACTIVE+' .mobile-menu-grid button').filter(has_text='월드 설정').tap()
        def close_dialog():
            p.locator(ACTIVE).get_by_role('button',name='팝업 닫기',exact=True).tap()
        def pause():
            button=p.locator(ACTIVE+' button[title="일시정지"]')
            if button.get_attribute('aria-pressed')!='true':button.tap()
            expect(button).to_have_attribute('aria-pressed','true')
        def focus_teacher(pos):
            p.get_by_role('navigation',name='주요 관찰 메뉴').get_by_role('button',name='주민',exact=True).tap()
            card=p.locator(ACTIVE+' #residentList button.resident-card-button').filter(has=p.get_by_text(person,exact=True))
            expect(card).to_have_count(1)
            expect(card.locator('.resident-card-footer')).to_contain_text(f'좌표 {pos[0]}, {pos[1]}')
            card.tap()
            expect(p.locator(FOCUS+' strong')).to_have_text(person)
        def detail_snapshot(tag, state, enforce_cue):
            status=p.locator(FOCUS+' div > p:first-of-type').inner_text()
            if enforce_cue:
                directive=state['presentation']
                expected_moving=directive['kind']=='KnowledgeTeaching' and directive['phase']=='Moving'
                check(('가르치러 이동 중' in status)==expected_moving,'actual Korean cue disagrees with Core stage')
            shot=p.screenshot(path=str(out/f'{arm}-{tag}.png'))
            p.locator(FOCUS).get_by_role('button',name='상세 보기',exact=True).tap()
            coordinate=p.get_by_text(f'현재 좌표 {state["position"][0]}, {state["position"][1]}',exact=True)
            expect(coordinate).to_have_count(1)
            coordinate.scroll_into_view_if_needed()
            expect(coordinate).to_be_visible()
            shot2=p.screenshot(path=str(out/f'{arm}-{tag}-coordinate.png'))
            text=p.locator(DETAIL+' .focused-life-activity b').inner_text()
            close_dialog()
            return {'cue':status,'detailCue':text,'coordinate':state['position'],'png':h(shot),'coordinatePNG':h(shot2)}
        create_page(CLOCK);navigate(pre['minute'])
        menu();pause();close_dialog()
        focus_teacher(pre['position']);before=detail_snapshot('before',pre,True)
        saved=qa.evaluate(READ)
        check(saved['worldSeed']==seed and saved['minute']==pre['minute'] and rowhash(saved) in {result['inputSHA'],result['canonicalInputSHA']},'actual restored prior row')
        menu()
        speed=p.locator(ACTIVE+' button[title="관찰"]');speed.tap()
        expect(speed).to_have_attribute('aria-pressed','true')
        p.clock.set_fixed_time(CLOCK+timedelta(milliseconds=84))
        expect(p.locator('#timeLabel')).to_have_text(world_time(post['minute']))
        pause();close_dialog()
        after=detail_snapshot('after',post,True)
        final=result['wasmRoundtripSHA'][0]
        deadline=time.monotonic()+18
        while True:
            saved=qa.evaluate(READ)
            got=(saved['minute'],rowhash(saved))
            if got==(post['minute'],final):break
            check(got[0]==pre['minute'] and got[1] in {result['inputSHA'],result['canonicalInputSHA']},'unexpected durable row')
            check(time.monotonic()<deadline,'actual periodic save not committed')
            p.wait_for_timeout(100)
        assets=integrity()
        p.close()
        sealed=qa.evaluate(READ)
        check((sealed['minute'],rowhash(sealed))==(post['minute'],final),'post-close exact durable bytes')
        create_page(CLOCK+timedelta(milliseconds=84));navigate(post['minute'])
        menu();pause();close_dialog();focus_teacher(post['position'])
        reopened=detail_snapshot('reopened',post,False)
        last=qa.evaluate(READ)
        check((last['minute'],rowhash(last))==(post['minute'],final),'fresh real tab restore differs')
        reopened_assets=integrity()
        return {'before':before,'after':after,'reopened':reopened,'actualIndexedDBSHA':final,
            'actualFreshTabRestore':True,'transport':assets,'reopenedTransport':reopened_assets,
            'warnings':errors,'errors':failures,'scope':'390x844 actual normal UI; no device-performance or natural-world rate claim'}
    finally:
        (out/f'{arm}-diagnostics.json').write_text(json.dumps({'warnings':errors,'requestFailures':failures,'externalDenied':denied},ensure_ascii=False,indent=2))
        ctx.close()

def main(argv):
    if argv==['--self-test']:
        assert world_time(21780)=='16일차 · 03:00'
        assert world_time(141926)=='99일차 · 13:26'
        assert origin('http://127.0.0.1:4194/lifelens-ue')==('http','127.0.0.1:4194')
        print('Only static/time/URL preflight; no actual browser run')
        return
    chrome,stock,candidate,pins_file,report_file,headers_file,fixture_file,out_file,base_head,candidate_head=argv
    check(os.getuid()!=0 and os.getenv('GITHUB_ACTIONS')=='true'
        and os.getenv('GITHUB_REPOSITORY')=='sjLim91/lifelens-ue'
        and os.getenv('GITHUB_REF','').startswith('refs/heads/validation/'),'normal authorized validation runner only')
    check(origin(stock)==('http','127.0.0.1:4194') and origin(candidate)==('http','127.0.0.1:4195'),'isolated origins')
    manifest=json.loads(Path(pins_file).read_text())
    proof=json.loads(Path(report_file).read_text())
    check(proof['stage'] in ('1561','1418') and manifest['stock']['commit']==base_head and manifest['candidate']['commit']==candidate_head,'exact requested two source commits')
    check(all(manifest[arm].get('tree') for arm in ('stock','candidate')),'source tree receipts required')
    scenario='expired-standard' if proof['stage']=='1561' else 'live-contact'
    security=json.loads(Path(headers_file).read_text())['security']
    check(isinstance(security,dict) and 'strict-transport-security' in security, 'actual frozen Pages security headers required')
    # Any CSP present in actual headers is compared verbatim; embedded policies
    # are protected by exact entry bytes. Never impose or relax a fake policy.
    out=Path(out_file);out.mkdir(exist_ok=False)
    from playwright.sync_api import sync_playwright,expect
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=chrome,chromium_sandbox=True,headless=True,args=['--enable-automation'],
            env={k:os.environ[k] for k in ('PATH','HOME','TMPDIR','LANG','LC_ALL','XDG_DATA_HOME','XDG_CACHE_HOME') if k in os.environ})
        try:
            flags=browser.new_browser_cdp_session().send('Browser.getBrowserCommandLine')['arguments']
            check('--enable-automation' in flags and not any(x in flags for x in ('--no-sandbox','--disable-setuid-sandbox','--disable-namespace-sandbox','--disable-seccomp-filter-sandbox')),'no sandbox relaxation')
            page=browser.new_page();page.goto('chrome://sandbox/')
            attestation=page.locator('body').inner_text();page.close()
            flat=' '.join(attestation.lower().split())
            for label in ('you are adequately sandboxed.','pid namespaces yes','network namespaces yes','seccomp-bpf sandbox yes','seccomp-bpf sandbox supports tsync yes'):
                check(label in flat,'sandbox attestation')
            (out/'sandbox.txt').write_text(attestation)
            rows={};fail={}
            for arm,url in (('stock',stock),('candidate',candidate)):
                try:rows[arm]=observe(browser,expect,url.rstrip('/'),arm,scenario,manifest[arm],proof,Path(fixture_file),security,out)
                except Exception as e:fail[arm]=repr(e)
                (out/'result.json').write_text(json.dumps({'stage':proof['stage'],'browser':browser.version,'rows':rows,'failures':fail},ensure_ascii=False,indent=2))
            check(len(rows)==2 and not fail, 'failed/missing normal product scenario; see evidence')
        finally:browser.close()

if __name__=='__main__':
    main(sys.argv[1:])
