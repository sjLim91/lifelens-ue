"""Actual 390x844 app, two exact Core engines, one deterministic UI-clock minute."""
import base64, hashlib, json, os, pathlib, re, sys
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit
CORE_JS='d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642'
CORE_WASM='2fc52dd8d4c88ecc64a3dc2b2f19d538bfcb1064ae259104b94a8a05674c259c'
DRAFT_TREE='2feafaa52ee079d515370ca858f298fbf9d326e7'
DRAFT_HEAD='e677674fae8d68c63bcbf0a2f426c3cdbff84e21'
MAIN='d33daf8ae7f56c029696f8e79b7f11cd8901f099'
MAIN_TREE='c5c026f434d1ca908e018c944cd2513b50b4de82'
NATURAL_IN='889d0f129dd9eb4078ad093d118073dbbead4a200f1a7ebc40ab6ead119f07e3'
NATURAL_OUT='b3b11b1c249cdf38eec858eed05afcc30e5ccdd56756a2f82e648088f6049769'
PENDING='제작품 수리 시도 · 준비 중'
DONE='최근 수리 완료 (세계 시간 1분 전) · 발명품 #16209946516319129142 · 자재 1단위 사용 · 수리 직후 내구도 45%'
FIXTURE='cb42ef6f16b6f1bb0ecf4dc00b9d6b06e5ecf416e12ce071ac271ba2be7fe729'
FINAL='8f7a5831c02d8c4889488009ea3f10aef87135827debc21a136860bfa4d90587'
KNOWN_WARNING='[LifeLens 한글 UI] 번역 등록 누락: 믿음:experienced_action_outcome:civilization:experiment:artifact:18:16209946516319129142'
CLOCK0=datetime(2026,12,20,6,tzinfo=timezone.utc)
FIG='aside.mobile-resident-observation[aria-label="선택한 주민"]'
DETAIL='dialog[open] article.focused-life'
ACTIVE='dialog.mobile-modal-backdrop[open]'
def check(ok,msg):
    if not ok: raise AssertionError(msg)
def h(b):return hashlib.sha256(b).hexdigest()
def origin(url):
    a=urlsplit(url);return (a.scheme,a.netloc)
PRIME="""async ({snapshotBase64,seed,minute})=>{
 if(location.pathname!='/__repair_qa_bootstrap__' || (await indexedDB.databases()).length || localStorage.length)throw Error('profile not fresh');
 const db=await new Promise((ok,bad)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
 try{await new Promise((ok,bad)=>{const t=db.transaction('checkpoints','readwrite');t.objectStore('checkpoints').add({key:'active-world',schemaVersion:1,worldSeed:seed,minute,savedAtWallMs:Date.now(),snapshotBase64,earthOrigin:null});t.onabort=()=>bad(t.error);t.oncomplete=ok;});}finally{db.close();}
 return true;
}"""
READ="""async ()=>{
 const db=await new Promise((ok,bad)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>bad(Error('missing exact existing db'));r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
 try{return await new Promise((ok,bad)=>{const t=db.transaction('checkpoints','readonly'),r=t.objectStore('checkpoints').get('active-world');t.onabort=()=>bad(t.error);t.oncomplete=()=>ok(r.result);});}finally{db.close();}
}"""
VISIBLE="""node => {const r=node.getBoundingClientRect(), cs=getComputedStyle(node);const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&cs.visibility==='visible'&&node.contains(document.elementFromPoint(x,y));}"""
def actual_glyphs(page,cdp,sel,text):
    loc=page.locator(sel)
    loc.scroll_into_view_if_needed()
    check(loc.evaluate(VISIBLE),'target text outside visible UI or covered')
    doc=cdp.send('DOM.getDocument',{'depth':0})['root']['nodeId']
    node=cdp.send('DOM.querySelector',{'nodeId':doc,'selector':sel})['nodeId']
    use=cdp.send('CSS.getPlatformFontsForNode',{'nodeId':node})['fonts']
    korean=len(re.findall('[가-힣]',text))
    proven=sum(f['glyphCount'] for f in use if f.get('postScriptName')=='NotoSansCJKkr-Regular' and not f['isCustomFont'])
    check(korean>0 and proven>=korean,'actual Noto Hangul coverage not confirmed')
    return {'required':korean,'proven':proven,'actualFonts':use}
def observe(browser,expect,arm,base,fixture,out,pins,kind):
    repair=kind=='paid-repair'
    seed, before_m, after_m, person = ('1',487,488,'현우') if repair else ('874213954',580,581,'민석')
    input_sha, final_sha = (FIXTURE,FINAL) if repair else (NATURAL_IN,NATURAL_OUT)
    expected=(('제작 · 돌 · 진행 중' if arm=='baseline' else '수리 작업 종료') if repair else '제작 · 진행 중')
    before_time, after_time = ('1일차 · 08:07','1일차 · 08:08') if repair else ('1일차 · 09:40','1일차 · 09:41')
    ctx=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block')
    denied,errors,failures,resources=[],[],[],[]
    try:
        ctx.set_default_timeout(13000)
        boot=base.removesuffix('/lifelens-ue')+'/__repair_qa_bootstrap__'
        def route(r):
            if origin(r.request.url)==origin(base):r.continue_()
            else:denied.append(origin(r.request.url));r.abort('blockedbyclient')
        ctx.route('**/*',route)
        # QA bootstrap is separate from all product documents. It seeds the
        # synthetic m487 or naturally generated m580 only once, never the final save.
        qa=ctx.new_page()
        qa.clock.set_fixed_time(CLOCK0)
        check(qa.goto(boot,wait_until='load').ok and qa.evaluate(PRIME,{'snapshotBase64':base64.b64encode(fixture).decode(),'seed':seed,'minute':before_m}),'exact isolated m487 or m580 fixture')
        def product_page(clock):
            p=ctx.new_page()
            p.on('pageerror',lambda e: errors.append('PAGE:'+str(e)))
            p.on('console',lambda e: errors.append(e.text) if e.type in ('warning','error') else None)
            p.on('requestfailed',lambda q:failures.append(urlsplit(q.url).path) if origin(q.url)==origin(base) else None)
            p.on('response',lambda q:resources.append(q))
            cdp=ctx.new_cdp_session(p)
            for name in ('DOM.enable','CSS.enable','Network.enable'): cdp.send(name)
            cdp.send('Network.setCacheDisabled',{'cacheDisabled':True})
            p.clock.set_fixed_time(clock)
            return p,cdp
        p,cdp=product_page(CLOCK0)
        security=json.loads((out.parent/'pages-headers.json').read_text())['security']
        def check_headers(response):
            actual=response.all_headers()
            check(all(actual.get(k)==v for k,v in security.items()),'product security headers differ from exact Pages')
        def verified_transport():
            transport={}
            part='/lifelens-ue/'
            relevant={part+pins['entry']:pins['entrySha256'],part+'runtime/lifelens_core.js':CORE_JS,part+'runtime/lifelens_core.wasm':CORE_WASM}
            for response in resources:
                k=urlsplit(response.url).path
                if k in relevant:
                    check_headers(response)
                    check(response.ok and h(response.body())==relevant[k],'wrong served bytes '+k);transport[k]=relevant[k]
                if response.status>=400:failures.append(k)
            check(transport==relevant and not failures and not denied,'asset access failed or incorrect runtime')
            return transport
        response=p.goto(base+'/?view=2.5d',wait_until='domcontentloaded')
        check_headers(response)
        check(response.ok and h(response.body())==pins['html'],'exact product entry HTML')
        current=p.locator('#timeLabel');expect(current).to_have_text(before_time)
        expect(p.locator('#worldCanvas')).to_be_visible()
        nav=p.get_by_role('navigation',name='주요 관찰 메뉴')
        opened=p.locator(ACTIVE)
        def settings():
            nav.get_by_role('button',name='메뉴',exact=True).tap()
            opened.locator('.mobile-menu-grid button').filter(has_text='월드 설정').tap()
        def close():
            opened.get_by_role('button',name='팝업 닫기',exact=True).tap()
        def pause_clock():
            pause=opened.locator('button[title="일시정지"]')
            if pause.get_attribute('aria-pressed')!='true':pause.tap()
            expect(pause).to_have_attribute('aria-pressed','true')
        settings();pause_clock();close()
        before=qa.evaluate(READ)
        check((before['worldSeed'],before['minute'],h(base64.b64decode(before['snapshotBase64'])))==(seed,before_m,input_sha),'actual restored IndexedDB row')
        del before
        nav.get_by_role('button',name='주민',exact=True).tap()
        actor=opened.locator('#residentList button.resident-card-button').filter(has=p.get_by_text(person,exact=True))
        expect(actor).to_have_count(1);actor.tap()
        focus=p.locator(FIG)
        status=FIG+' div > p:first-of-type'
        expect(focus.locator('strong')).to_have_text(person)
        if repair:expect(p.locator(status)).to_have_text(PENDING)
        tooltip_before=p.locator(status).inner_text()
        if repair:
            focus.get_by_role('button',name='상세 보기',exact=True).tap()
            expect(p.locator(DETAIL+' .resident-repair-outcome')).to_have_count(0)
            close()
        expect(current).to_have_text(before_time)
        pending=actual_glyphs(p,cdp,status,tooltip_before)
        pending['text']=tooltip_before
        pending['png']=h(p.screenshot(path=str(out/(arm+'-'+kind+'-pending.png'))))
        settings()
        speed=opened.locator('button[title="관찰"]');speed.tap()
        expect(speed).to_have_attribute('aria-pressed','true')
        p.clock.set_fixed_time(CLOCK0+timedelta(milliseconds=84))
        expect(current).to_have_text(after_time)
        pause_clock();close()
        expect(p.locator(status)).to_have_text(expected)
        settled=actual_glyphs(p,cdp,status,expected)
        settled['text']=p.locator(status).inner_text()
        settled['png']=h(p.screenshot(path=str(out/(arm+'-'+kind+'-settled.png'))))
        focus.get_by_role('button',name='상세 보기',exact=True).tap()
        # The mobile caption and actual detailed receipt are distinct elements.
        expect(p.locator(DETAIL+' .focused-life-activity b')).to_have_text(expected)
        outcome=DETAIL+' .resident-repair-outcome'
        receipt=None
        if repair and arm=='candidate':
            expect(p.locator(outcome)).to_have_text(DONE)
            receipt=actual_glyphs(p,cdp,outcome,DONE)
            receipt['text']=p.locator(outcome).inner_text()
            receipt['png']=h(p.screenshot(path=str(out/(arm+'-'+kind+'-receipt.png'))))
        elif not repair:
            expect(p.locator(outcome)).to_have_count(0)
        else:
            receipt={'baselineOutcomeText':p.locator(outcome).all_text_contents()}
        expect(current).to_have_text(after_time)
        # Wait for the real existing 15-second checkpoint timer; never seed
        # the post-action save or write to IndexedDB in the observation arm.
        import time
        deadline=time.monotonic()+18
        while True:
            end=qa.evaluate(READ)
            end_sha=h(base64.b64decode(end['snapshotBase64']))
            if (end['minute'],end_sha)==(after_m,final_sha):break
            check((end['minute'],end_sha)==(before_m,input_sha),'unexpected durable row')
            check(time.monotonic()<deadline,'actual final checkpoint was not committed')
            p.wait_for_timeout(100)
        close()
        expect(current).to_have_text(after_time)
        if arm=='candidate':expect(p.locator(status)).to_have_text(expected)
        # Seal the actual committed row before opening a completely fresh tab.
        transport=verified_transport()
        p.close()
        sealed=qa.evaluate(READ)
        check((sealed['minute'],h(base64.b64decode(sealed['snapshotBase64'])))==(after_m,final_sha),'durable row changed after close')
        (out/(arm+'-'+kind+'-durable.json')).write_text(json.dumps(sealed,ensure_ascii=False,indent=2))
        resources.clear()
        p,cdp=product_page(CLOCK0+timedelta(milliseconds=84))
        response=p.goto(base+'/?view=2.5d',wait_until='domcontentloaded')
        check_headers(response)
        check(response.ok and h(response.body())==pins['html'],'fresh product entry HTML')
        current=p.locator('#timeLabel')
        nav=p.get_by_role('navigation',name='주요 관찰 메뉴')
        opened=p.locator(ACTIVE)
        focus=p.locator(FIG)
        expect(current).to_have_text(after_time)
        settings();pause_clock();close()
        nav.get_by_role('button',name='주민',exact=True).tap()
        actor=opened.locator('#residentList button.resident-card-button').filter(has=p.get_by_text(person,exact=True))
        expect(actor).to_have_count(1);actor.tap()
        expect(p.locator(status)).to_have_text('대기')
        focus.get_by_role('button',name='상세 보기',exact=True).tap()
        if repair:expect(p.locator(outcome)).to_have_text(DONE)
        else:expect(p.locator(outcome)).to_have_count(0)
        reopened=qa.evaluate(READ)
        check((reopened['minute'],h(base64.b64decode(reopened['snapshotBase64'])))==(after_m,final_sha),'actual browser restored different bytes')
        (out/(arm+'-'+kind+'-reopened-save.json')).write_text(json.dumps(reopened,ensure_ascii=False,indent=2))
        close()
        h(p.screenshot(path=str(out/(arm+'-'+kind+'-reopened.png'))))
        reopened_transport=verified_transport()
        return {'arm':arm,'kind':kind,'promptMobileCue':pending,'settledMobileCue':settled,'separateCoreRepairReceipt':receipt,
          'diagnostics':errors,'translationGate':not errors,'assets':transport,'freshTabAssets':reopened_transport,'durableObservation':{'minute':end['minute'],'sha256':end_sha,'actualReloadMatches':True}}
    finally:
        (out/(arm+'-'+kind+'-diagnostics.json')).write_text(json.dumps({'warnings':errors,'failures':failures,'external':denied},ensure_ascii=False,indent=2))
        ctx.close()

def main(argv):
    if argv==['--self-test']:
        check(re.findall('[가-힣]',PENDING),'Hangul gate');check(not '돌' in DONE,'existing receipt names no material')
        check('진행 중' in '제작 · 돌 · 진행 중','known generic status')
        print('assertion preflight only, not a browser');return
    chrome,reference,candidate,repair_file,natural_file,manifest,out,head=argv
    check(os.getuid()!=0 and os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('GITHUB_EVENT_NAME') in ('push','workflow_dispatch') and os.environ.get('GITHUB_REF')=='refs/heads/validation/d17-1572-product-browser'
      and os.environ.get('GITHUB_REPOSITORY')=='sjLim91/lifelens-ue','normal authorized manual runner only')
    check(origin(reference)==('http','127.0.0.1:4194') and origin(candidate)==('http','127.0.0.1:4195'),'separate QA origins only')
    m=json.loads(pathlib.Path(manifest).read_text())
    check(m['baseline']['commit']==MAIN and m['baseline']['tree']==MAIN_TREE
          and m['candidate']['commit']==head and m['candidate']['tree']==DRAFT_TREE,'wrong exact clean product source trees')
    check(head==DRAFT_HEAD,'exact candidate head required')
    check(all(re.fullmatch('[0-9a-f]{64}', m[arm][v]) for arm in ['baseline','candidate'] for v in ['html','entrySha256']),'invalid manifest hash')
    check(all(re.fullmatch(r'assets/index-[a-zA-Z0-9_-]+\.js',m[arm]['entry']) for arm in ['baseline','candidate']),'unexpected entry')
    repair=pathlib.Path(repair_file).read_bytes();check((len(repair),h(repair))==(22736,FIXTURE),'only source-generated m487')
    natural=pathlib.Path(natural_file).read_bytes();check((len(natural),h(natural))==(55938,NATURAL_IN),'only exact prior natural m580')
    out=pathlib.Path(out);out.mkdir()
    from playwright.sync_api import sync_playwright,expect
    with sync_playwright() as pw:
        chrome=pw.chromium.launch(executable_path=chrome,chromium_sandbox=True,headless=True,args=['--enable-automation'],env={
          k:os.environ[k] for k in ('PATH','HOME','TMPDIR','LANG','LC_ALL','XDG_DATA_HOME','XDG_CACHE_HOME') if k in os.environ})
        try:
            check(chrome.version=='159.0.8154.58','fixed previously proven official Chrome not available')
            cdp=chrome.new_browser_cdp_session()
            flags=cdp.send('Browser.getBrowserCommandLine')['arguments']
            check('--enable-automation' in flags,'normal automation diagnostics unavailable')
            check(not any(x in flags for x in ('--no-sandbox','--disable-setuid-sandbox','--disable-namespace-sandbox','--disable-seccomp-filter-sandbox')),'Chrome sandbox disabled')
            page=chrome.new_page();page.goto('chrome://sandbox/')
            info=page.locator('body').inner_text()
            flat=' '.join(info.lower().split())
            for expected in ('you are adequately sandboxed.','pid namespaces yes','network namespaces yes','seccomp-bpf sandbox yes','seccomp-bpf sandbox supports tsync yes'):
                check(expected in flat,'normal Chrome sandbox attestation required')
            (out/'sandbox.txt').write_text(info);page.close()
            rows=[];fail=[]
            for arm,url in [('baseline',reference),('candidate',candidate)]:
                for kind,fixture in [('paid-repair',repair),('ordinary-plan',natural)]:
                    try:rows.append(observe(chrome,expect,arm,url.rstrip('/'),fixture,out,m[arm],kind))
                    except Exception as exc:fail.append({'arm':arm,'kind':kind,'error':str(exc)})
                    report={'scope':'#1572 candidate e677674f/tree2feafaa5, same 2fc52dd8 #1593 E14 official Core and fresh tab durable restore; actual mobile-sized Chromium, bounded clock, separate receipt and save; not physical phone or deployed candidate',
                      'version':chrome.version,'rows':rows,'buildPins':m,'failures':fail}
                    (out/'readout.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
            check(len(rows)==4 and not fail,'missing genuine cases, read original evidence')
            check(all(r['translationGate'] for r in rows if r['arm']=='candidate'),'candidate translation gate failed; preserve screens, no acceptance. Baseline diagnostics remain in original results.')
        finally:chrome.close()
if __name__=='__main__':main(sys.argv[1:])
