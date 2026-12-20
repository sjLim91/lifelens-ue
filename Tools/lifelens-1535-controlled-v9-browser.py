#!/usr/bin/env python3
"""#1535: source-only, generated controlled v9 + v8 + corruption checks in normal Chrome."""
import argparse
import base64
import hashlib
import json
import mimetypes
import re
import struct
import subprocess
import time
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

MAIN = "3930e399ba382917799cf55b2709518bb4694708"
MAIN_TREE = "28251029e74abfd68740d2de55135525a85cdff8"
CANDIDATE = "935e4cabaf4a524ba46e78e5b5987ca31eeb51b4"
CANDIDATE_TREE = "db3ccad3770e4739bc8609fdc4ad3f42a3de3c9d"
CORE = "e79ea98dc8fe2aeced74cd89995a214d728b18d9"
PAGES = "46f4c9e4aca2749edf385b7a79624e2304e113bd"
FLOOR = "4543e71b3aad26444b0b3567ebfe2b60e49ee177"
LOADER = "d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642"
WASM = "5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7"
FLOOR_WASM = "93b1c937c80754d5a60c0f353f218ac9d78d1075c47d57b3726cead81e89250e"
BASE_ENTRY_FILE = "assets/index-CLIP2NQJ.js"
BASE_SCANNER = "246f67c424c864fb8259d8b63ce88471f768d6f789dc34876063280694e846d7"
BASE_ENTRY = "82cfa61f6c548510d4d5b15051f78d2d65fe76a8711b3aaa9b87c652809d6d18"
BASE_INDEX = "4c507f4992b241badd71e44fef854ac656585fd8078601a0f971b46e2890f2b7"
FROZEN = {"web/src/runtime/offline-world-store.ts": ("871e48abd8cdf9b13b7934037f9f1620c23f8072", "c1c4f2ab3f2c853e4a7d15133c3b74260b3084c5"),
          "web/tests/runtime-resilience/offline-world.mjs": ("285200f40710eef97dec501a26da9fb02921ba4b", "f39b3b1dc5260dfbb51861eb09717278d89c08be")}
SEED = "27"
INPUTS = {
    9: (58320, 19577, "16e8ed3808a319c79a8bcc3797cb7865215cef8c9d41c6db86dc755a24295667"),
    8: (58319, 16220, "1b46715efa3ca3d4fe82dfbfa2cd71ffc923adc8c3f24481f7c2b2a124024472"),
}
ORIGIN, PREFIX = "https://c04-1535-isolated.test", "/lifelens-ue/"
PRIME = ORIGIN + PREFIX + "fixture-only"
WITNESS = "c04-1535-pre-navigation"
TOGGLE = "지역 2.5D 지도 열기"
# Pass-through: neither the return values nor native request scheduling is changed.
# Successful new-document get bytes remain in browser memory and never reach output.
INIT = r"""(() => {
 if (location.origin !== 'https://c04-1535-isolated.test') return;
 const s = window.__save1535 = {origin:performance.timeOrigin,click:null,reads:[],writes:[],scans:[],armed:null};
 const t = () => performance.timeOrigin+performance.now(), db='LifeLensContinuingWorld', name='checkpoints';
 const transaction=IDBDatabase.prototype.transaction, put=IDBObjectStore.prototype.put, get=IDBObjectStore.prototype.get;
 const observed=new WeakMap();
 const charCodeAt = String.prototype.charCodeAt;
 const escapeRx = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
 String.prototype.charCodeAt=function(index){
   const a=s.armed;
   if(a && s.click!==null && index===a.text.length-1 && String(this)===a.text){
     const stack=String(new Error().stack || '');
     const fn=new RegExp('(?:^|\\n)\\s*at (?:Object[.])?'+escapeRx(a.symbol)+' \\('
       +escapeRx(a.entryUrl)+':\\d+:\\d+\\)');
     if(fn.test(stack)) s.scans.push(t());
   }
   return Reflect.apply(charCodeAt,this,arguments);
 };
 IDBDatabase.prototype.transaction=function(...args){
   const tx=Reflect.apply(transaction,this,args), stores=args[0];
   if(this.name===db && tx.mode==='readwrite' && (stores===name || Array.isArray(stores)&&stores.includes(name))){
     const w={opened:t(),puts:[],complete:null,aborted:false}; s.writes.push(w); observed.set(tx,w);
     tx.addEventListener('complete',e=>{if(e.isTrusted)w.complete=t()});
     tx.addEventListener('abort',e=>{if(e.isTrusted)w.aborted=true});
   } return tx;
 };
 IDBObjectStore.prototype.put=function(row,...args){
   const req=Reflect.apply(put,this,[row,...args]), w=observed.get(this.transaction);
   if(w&&this.name===name){
     const record={at:t(),key:row?.key,seed:row?.worldSeed,minute:row?.minute,success:null};
     w.puts.push(record);req.addEventListener('success',e=>{if(e.isTrusted)record.success=t()});
   } return req;
 };
 IDBObjectStore.prototype.get=function(key){
   const req=Reflect.apply(get,this,[key]);
   if(this.name===name&&this.transaction.db.name===db&&this.transaction.mode==='readonly'&&key==='active-world'){
     req.addEventListener('success',e=>{if(e.isTrusted&&req.result)s.reads.push(req.result)});
   } return req;
 };
 window.addEventListener('click',e=>{
   if(e.isTrusted&&e.target.closest?.('button.isometric-view-switch'))s.click??=t();
 },true);
 window.addEventListener('pagehide',e=>{
   if(e.isTrusted&&s.click!==null){
     sessionStorage.setItem('c04-1535-pre-navigation',JSON.stringify(
       {origin:s.origin,click:s.click,writes:s.writes,scans:s.scans,hidden:t(),persisted:e.persisted}));
   }
 },true);
})()"""
IDB = r"""row=>new Promise((resolve,reject)=>{
 const open=indexedDB.open('LifeLensContinuingWorld',1);
 open.onupgradeneeded=()=>{if(row)open.result.createObjectStore('checkpoints',{keyPath:'key'})};
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
   const db=open.result, tx=db.transaction('checkpoints',row?'readwrite':'readonly'), store=tx.objectStore('checkpoints');
   let answer=null;
   if(row)store.put(row);else{const r=store.get('active-world');r.onsuccess=()=>{answer=r.result??null};}
   tx.oncomplete=()=>{db.close();resolve(row?true:answer);};
   tx.onabort=()=>{db.close();reject(tx.error);};
 };
})"""

def need(ok, message):
    if not ok:
        raise RuntimeError(message)

def sha(data): return hashlib.sha256(data).hexdigest()

def git(tree, *args):
    return subprocess.check_output(["git", "-C", str(tree), *args], text=True).strip()

def fixture(path, version):
    need(path.is_file() and not path.is_symlink(), "missing locally generated input")
    minute, size, digest = INPUTS[version]
    need(path.stat().st_size == size, "locally generated input length mismatch")
    payload = path.read_bytes()
    header = payload[:8], struct.unpack_from("<I", payload, 8)[0], struct.unpack_from("<iQ", payload, 16)
    need(header == (b"LLSNAP01", version, (minute, int(SEED))) and sha(payload) == digest,
         "locally generated header or SHA mismatch: STOP, no substitute input")
    return payload

def pin(tree, candidate):
    commit, tree_sha = (CANDIDATE, CANDIDATE_TREE) if candidate else (MAIN, MAIN_TREE)
    need(git(tree, "rev-parse", "HEAD") == commit and git(tree, "rev-parse", "HEAD^{tree}") == tree_sha,
         "wrong exact source commit or tree")
    need(not git(tree, "status", "--porcelain", "--untracked-files=no"), "tracked source is dirty")
    manifest = ("RUNTIME_COMMIT.txt", "SHA256SUMS.txt", "lifelens_core.js", "lifelens_core.wasm")
    allowed = {f"web/public/{folder}/{name}" for folder in ("runtime", f"runtime-compat/{FLOOR}") for name in manifest}
    allowed |= {f"web/public/vendor/characters/{name}" for name in ("character.glb", "ual1.glb", "ual2.glb")}
    need(set(git(tree, "ls-files", "--others", "--exclude-standard").splitlines()) <= allowed,
         "untracked inputs outside the exact build staging allowlist")
    for rel, pins in FROZEN.items():
        need(git(tree,"hash-object","--",rel)==pins[candidate], f"blob mismatch: {rel}")
    dist=tree/"web/dist"
    need(dist.resolve().is_relative_to(tree) and dist.is_dir(), "missing exact local Vite build")
    for folder, commit, expected_wasm in (("runtime",CORE,WASM),(f"runtime-compat/{FLOOR}",FLOOR,FLOOR_WASM)):
        r=dist/folder
        need((r/"RUNTIME_COMMIT.txt").read_text().strip()==commit, "runtime marker mismatch")
        need(sha((r/"lifelens_core.js").read_bytes())==LOADER and sha((r/"lifelens_core.wasm").read_bytes())==expected_wasm, "runtime bytes mismatch")
    index_file=dist/"index.html"
    need(candidate or sha(index_file.read_bytes())==BASE_INDEX,"baseline index must byte-match pinned Pages")
    index=index_file.read_text()
    entries=re.findall(r'<script[^>]+src="(?:[.]/|/lifelens-ue/|/)?(assets/index-[A-Za-z0-9_-]+[.]js)"',index)
    need(len(entries)==1,"exactly one Vite entry required")
    entry=entries[0]
    code=(dist/entry).read_bytes()
    digest=sha(code)
    need(FLOOR.encode() in code and (digest != BASE_ENTRY if candidate else digest==BASE_ENTRY), "entry SHA or reader floor mismatch")
    source=code.decode("utf-8")
    symbol=scan_symbol(source)
    if not candidate:
        need(entry==BASE_ENTRY_FILE and symbol=="jA" and scanner_hash(source,symbol)==BASE_SCANNER,
             "exact baseline entry path or scanner body drifted")
    return dist, entry, digest, symbol

def scanner_hash(code,symbol):
    start=code.index(f"function {symbol}(")
    stop=code.index("}function ",start)+1
    return sha(code[start:stop].encode())

def scan_symbol(code):
    # The underlying exact app keeps this canonical scanner recognizable after
    # minification. Stop rather than guessing the function or changing a build.
    names=re.findall(r"function ([$\w]+)\(([$\w]+)\)\{const ([$\w]+)=\2[.]length,[$\w]+=\2[.]charCodeAt\(\3-1\)===61\?\2[.]charCodeAt\(\3-2\)===61\?2:1:0",code,re.ASCII)
    need(len(names)==1,"cannot identify canonical scanner in exact bundle")
    return names[0][0]

def pause(page):
    page.get_by_role("button",name="메뉴",exact=True).click(timeout=2600)
    page.get_by_role("button",name="월드 설정").click(timeout=2600)
    p=page.locator('dialog[open] button[title="일시정지"]')
    if p.get_attribute("aria-pressed") != "true": p.click(timeout=2600)
    need(p.get_attribute("aria-pressed")=="true","failed to pause actual application")
    page.get_by_role("button",name="팝업 닫기",exact=True).click(timeout=2600)

def verify_chrome_sandbox(browser):
    page=browser.new_page()
    try:
        page.goto("chrome://sandbox/",wait_until="domcontentloaded")
        rows=page.locator("tr").evaluate_all("(rs)=>Object.fromEntries(rs.map(r=>[...r.cells].map(x=>x.innerText.trim())).filter(x=>x.length===2))")
        need(rows.get("Layer 1 Sandbox")=="Namespace" and rows.get("PID namespaces")=="Yes"
             and rows.get("Network namespaces")=="Yes" and rows.get("Seccomp-BPF sandbox")=="Yes","normal Chrome sandbox not independently verified")
        return rows
    finally: page.close()

# Diagnostic-only: the pinned minute is encoder/restoration evidence;
# UI time is the exact current Core-derived presentation, not a direct live
# Core API read. The renderer's true canvas visibility is checked separately.
FIELD_PREFLIGHT = r"""expected => {
 const q = new URLSearchParams(location.search), count = s => document.querySelectorAll(s).length;
 const el = document.querySelector('.field-observer-world'), c = el?.querySelector('#worldCanvas');
 const label = document.querySelector('.world-overlay #timeLabel');
 const status = document.querySelector('#status');
 const show = node => {
   if (!node?.getClientRects().length) return false;
   const style = getComputedStyle(node), rect = node.getBoundingClientRect();
   return style.visibility === 'visible' && style.display !== 'none' &&
     Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0 &&
     (typeof node.checkVisibility !== 'function' ||
       node.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}));
 };
 const viewButton = el?.querySelector('button.isometric-view-switch');
 const hits=window.__save1535?.reads;
 const expectedRead = Array.isArray(hits) && hits.some(r =>
   r?.key === expected.key && r.schemaVersion === expected.schemaVersion &&
   r.worldSeed === expected.worldSeed && r.minute === expected.minute &&
   r.savedAtWallMs === expected.savedAtWallMs && r.earthOrigin === null &&
   r.snapshotBase64 === expected.snapshotBase64);
 return {viewParams:q.getAll('view'), safeMode:q.get('safe')==='1',
  visibility:document.visibilityState, runtimeReady:status?.classList.contains('ready')===true,
  runtimeErrorVisible:show(document.querySelector('#errorCard:not(.hidden) #errorText')),
  bootstrapVisible:show(document.querySelector('#lifelens-bootstrap')),
  fieldCount:count('.field-observer-world'), fieldCssVisible:show(el),
  canvasCssVisible:show(c), canvasBackingReady:Boolean(c?.width && c?.height),
  fallbackReported:!!document.querySelector('.render-fallback-banner'),
  timeLabels:count('.world-overlay #timeLabel'), timeLabelVisible:show(label),
  text:label?.innerText.trim()??null,
  exactTrustedFixtureRead:expectedRead, fixtureReadonlyCount:hits?.length??0,
  mapButtonVisible:show(viewButton),
  mapButtonExpected:viewButton?.getAttribute('aria-label')==='지역 2.5D 지도 열기',
  // No raw checkpoint, URL, save record, or arbitrary page content in receipt.
  pageAgeMs:Math.round(performance.now())};
}"""

class FieldPreflightError(RuntimeError):
    def __init__(self, reason, observation):
        super().__init__(reason)
        self.observation = observation

def clock_minute(text):
    if not isinstance(text,str):
        return None
    clock=re.fullmatch(r"([1-9][0-9]*)일차 · ([01][0-9]|2[0-3]):([0-5][0-9])",text)
    if clock is None:
        return None
    day,hour,minute=map(int,clock.groups())
    return (day-1)*1440+hour*60+minute

def read_field_preflight(page, expected, label, arm_name, version, phase,
                         page_errors, console_errors, denied, pause_confirmed):
    d=page.evaluate(FIELD_PREFLIGHT,expected)
    raw_text=d.pop("text")
    observed=clock_minute(raw_text)
    exact_label=raw_text==label
    return {**d,"arm":arm_name,"recordVersion":version,"phase":phase,
            "pinCoreSnapshotMinute":expected["minute"],"displayCoreProjectionMinute":observed,
            "displayExpectedText":exact_label,"liveCoreApiReadDirect":False,
            "pauseConfirmed":pause_confirmed,"pageErrorCount":len(page_errors),
            "consoleErrorCount":len(console_errors),"externalRequestCount":len(denied)}

def field_preflight_gate(d):
    # Deliberately compute every boundary first: all data is retained even if
    # both view and time are wrong. No post-failure retry and no widened time.
    problems=[]
    if d["runtimeErrorVisible"] or d["pageErrorCount"] or d["consoleErrorCount"] or d["externalRequestCount"]:
        problems.append("APPLICATION_ERROR_OR_REQUEST")
    if not d["runtimeReady"] or d["bootstrapVisible"]:
        problems.append("BOOT_READY_MISSING")
    if not d["pauseConfirmed"]:
        problems.append("PAUSE_NOT_CONFIRMED")
    if not (d["viewParams"]==["2.5d"] and not d["safeMode"] and d["visibility"]=="visible"
            and d["fieldCount"]==1 and d["fieldCssVisible"] and d["canvasCssVisible"]
            and d["canvasBackingReady"] and d["mapButtonVisible"] and d["mapButtonExpected"]
            and not d["fallbackReported"]):
        problems.append("2_5D_VIEW_NOT_VISIBLE")
    if not d["exactTrustedFixtureRead"]:
        problems.append("PINNED_FIXTURE_READ_NOT_OBSERVED")
    if not (d["timeLabels"]==1 and d["timeLabelVisible"] and d["displayExpectedText"]
            and d["displayCoreProjectionMinute"]==d["pinCoreSnapshotMinute"]):
        problems.append("PINNED_PRESENTATION_MINUTE_MISMATCH")
    return problems

def arm(browser, pair, data, version, candidate, corrupt=False):
    dist,entry,digest,symbol=pair
    minute,size,fixture_sha=INPUTS[version]
    label=f"{minute//1440+1}일차 · {(minute%1440)//60:02d}:{minute%60:02d}"
    encoded=base64.b64encode(data).decode("ascii")
    # charCodeAt(last) is also used by the scan loop for unpadded Base64.
    # Both exact synthetic inputs have a single pad, so the loop never
    # touches that index; do not generalize this counter to other saves.
    need(encoded.endswith("=") and not encoded.endswith("=="),
         "canonical scan marker requires exactly one Base64 pad")
    # One deliberate *Web grammar* corruption (not a changed Core version or a
    # substitute save). Deliberate fixture setup uses genuine IDB only.
    if corrupt: encoded="!"+encoded[1:]
    expected={"key":"active-world","schemaVersion":1,"worldSeed":SEED,"minute":minute,
              "savedAtWallMs":int(time.time()*1000)-120000,"snapshotBase64":encoded,"earthOrigin":None}
    errors, console_errors, denied, seen=[], [], [], {}
    ctx=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1,locale="ko-KR",service_workers="block")
    try:
        def route(r):
            u=urlsplit(r.request.url)
            if u.scheme+"://"+u.netloc != ORIGIN or not u.path.startswith(PREFIX):
                denied.append(u.scheme+"://"+u.netloc); return r.abort()
            if r.request.url==PRIME:
                return r.fulfill(status=200,content_type="text/html",body="<!doctype html><title>fixture only</title>")
            name=unquote(u.path[len(PREFIX):]); path=(dist/name).resolve()
            if not path.is_relative_to(dist) or not path.is_file():
                return r.fulfill(status=404,body="missing pinned asset")
            content=path.read_bytes()
            if name in (entry,"runtime/lifelens_core.js","runtime/lifelens_core.wasm"):
                seen[name]=sha(content)
            return r.fulfill(status=200,content_type="application/wasm" if name.endswith(".wasm") else mimetypes.guess_type(name)[0] or "application/octet-stream",body=content)
        ctx.route("**/*",route); ctx.add_init_script(INIT)
        p=ctx.new_page(); p.on("pageerror",lambda e:errors.append(str(e)))
        p.on("console",lambda e:console_errors.append(True) if e.type=="error" else None)
        p.goto(PRIME,wait_until="domcontentloaded")
        need(p.evaluate("indexedDB.databases()")==[],"profile is not empty")
        need(p.evaluate(IDB,expected) is True,"fixture native insert incomplete")
        p.goto(ORIGIN+PREFIX+"index.html?view=2.5d",wait_until="domcontentloaded")
        if corrupt:
            broken=p.locator("#errorCard:not(.hidden) #errorText")
            broken.wait_for(timeout=8500)
            need("저장된 월드 형식이 손상되었습니다." in broken.inner_text(timeout=2200),
                 "application did not report expected native read rejection")
            before_get=p.evaluate("window.__save1535")
            need(not before_get["writes"] and p.evaluate(IDB,None)==expected and
                 p.evaluate("window.__save1535.writes.length")==0 and not errors and not denied,
                 "corrupt row was touched, or the browser reported an unexpected error")
            need(any(r==expected for r in before_get["reads"]),"no trusted product read of the corrupt row")
            return {"corruptWebGrammarRejected":True,"trustedCommit":0,
                    "preservedExactCorruptRow":True,"notAValidSave":True}
        # Presence of ready/pause alone is not proof of a visible field view
        # or an unchanged pinned minute. Keep the same actual UI steps and
        # existing time requirement, logging the boundaries independently.
        from playwright.sync_api import Error as PlaywrightError
        arm_name="candidate" if candidate else "baseline"
        phase="waiting-ready"
        pause_confirmed=False
        try:
            p.locator("#status.ready").wait_for(timeout=8500)
            phase="waiting-pause"
            pause(p)
            pause_confirmed=True
            phase="paused-pre-click"
        except (PlaywrightError,RuntimeError) as error:
            observation=read_field_preflight(p,expected,label,arm_name,version,phase,
                                             errors,console_errors,denied,pause_confirmed)
            observation["driverErrorType"]=type(error).__name__
            observation["problems"]=field_preflight_gate(observation)
            raise FieldPreflightError("ready or pause prerequisite not met",observation) from error

        observation=read_field_preflight(p,expected,label,arm_name,version,phase,
                                         errors,console_errors,denied,pause_confirmed)
        observation["problems"]=field_preflight_gate(observation)
        if observation["problems"]:
            raise FieldPreflightError("first field preflight prerequisite not met",observation)
        need(p.evaluate(IDB,None)==expected and p.evaluate("performance.now()")<11500 and
             p.evaluate("window.__save1535.writes.length")==0,"checkpoint changed/timed autosave may overlap")
        p.evaluate("o=>{window.__save1535.armed=o}",{"text":encoded,"symbol":symbol,"entryUrl":ORIGIN+PREFIX+entry})
        p.get_by_role("button",name=TOGGLE,exact=True).click(timeout=2500,no_wait_after=True)
        p.wait_for_url(lambda url:parse_qs(urlsplit(url).query).get("view")==["region"],wait_until="domcontentloaded",timeout=6000)
        p.locator("#status.ready").wait_for(timeout=6500)
        witness=p.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k)||'null')",WITNESS)
        # Capture application reads before the probe's own verification get.
        next_doc=p.evaluate("window.__save1535")
        durable=p.evaluate(IDB,None)
        stats=gate_write(witness,next_doc,durable,expected,candidate)
        need(p.evaluate("window.__save1535.writes.length")==0 and
             p.locator(".world-overlay #timeLabel").inner_text(timeout=2200).strip()==label,
             "new app document advanced or wrote before verification")
        need(not errors and not denied and seen=={entry:digest,"runtime/lifelens_core.js":LOADER,"runtime/lifelens_core.wasm":WASM}, "unexpected browser error, request, or runtime")
        return {**stats,"fieldPreflight":observation,"recordVersion":version,"recordBytes":size,"recordSha256":fixture_sha,
                "seed":SEED,"minute":minute,"wasm":WASM,"entry":digest}
    finally: ctx.close()

def gate_write(witness,next_doc,durable,expected,candidate):
    need(witness and witness["persisted"] is False and witness["origin"]!=next_doc["origin"],
         "no trusted pagehide and new-document witness")
    need(len(witness["writes"])==1 and len(next_doc["writes"])==0,"not exactly one real write transaction")
    tx=witness["writes"][0]
    need(not tx["aborted"] and len(tx["puts"])==1,"missing native put or unexpected abort")
    put=tx["puts"][0]
    need(put["success"] is not None and tx["complete"] is not None
        and witness["click"]<=tx["opened"]<=put["at"]<=put["success"]<=tx["complete"]<=witness["hidden"],
        "trusted put/commit did not precede pagehide")
    need((put["key"],put["seed"],put["minute"])==("active-world",SEED,expected["minute"]),"wrong committed state")
    need(durable and durable["savedAtWallMs"]>expected["savedAtWallMs"]
        and {**durable,"savedAtWallMs":expected["savedAtWallMs"]}==expected,"durable bytes or authority changed")
    need(any(r==durable for r in next_doc["reads"]),"new app document did not restore the committed bytes")
    scans=witness["scans"]
    initial=sum(witness["click"]<=i<tx["opened"] for i in scans)
    transaction=sum(tx["opened"]<=i<=put["at"] for i in scans)
    # Same snapshot value for incoming and current in this route: chronology
    # separates prevalidation from in-transaction scans without rewriting app.
    need(initial==1 and transaction==(1 if candidate else 2) and len(scans)==initial+transaction,
         f"canonical scan counts unsupported: pre={initial}, tx={transaction}, total={len(scans)}")
    return {"trustedPut":True,"trustedCommit":1,"nativeNewDocument":True,"appReadMatches":True,
            "newDocumentWritesBeforeVerification":0,
            "canonicalScanScope":"pinned-synthetic-one-pad-only",
            "canonicalScanStarts":{"initial":initial,"transaction":transaction,"total":len(scans)}}

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check-source",action="store_true")
    for key in ("v9","v8","base-tree","candidate-tree","chrome"):
        ap.add_argument("--"+key,type=Path)
    a=ap.parse_args()
    for js in (INIT,"("+IDB+")","("+FIELD_PREFLIGHT+")"):
        subprocess.run(["node","--check"],input=js,text=True,check=True)
    if a.check_source:
        need(not any((a.v9,a.v8,a.base_tree,a.candidate_tree,a.chrome)),"source-only mode precludes inputs")
        print('SOURCE_SYNTAX_ONLY: no generated or private fixture read; no browser')
        return
    need(all((a.v9,a.v8,a.base_tree,a.candidate_tree,a.chrome)),"both generated inputs, prepared exact trees and Chrome required")
    data={v:fixture(path.resolve(strict=True),v) for v,path in ((9,a.v9),(8,a.v8))}
    need(subprocess.check_output(["node","--version"],text=True).strip()=="v24.22.3","exact production Node required")
    chrome=a.chrome.resolve(strict=True)
    subprocess.run([str(chrome),"--version"],capture_output=True,check=True)
    stock,candidate=pin(a.base_tree.resolve(strict=True),False),pin(a.candidate_tree.resolve(strict=True),True)
    need(stock[0]!=candidate[0] and stock[2]!=candidate[2],"identical compiled app entry")
    print(json.dumps({"stage":"LOCALLY_GENERATED_INPUT_PINS_PASS","base":MAIN,"candidate":CANDIDATE,
                      "pages":PAGES,"core":CORE,"cases":INPUTS,"privateOriginalRead":False}),flush=True)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path=str(chrome),headless=True,chromium_sandbox=True)
        try:
            print(json.dumps({"stage":"SANDBOX_PASS","browser":b.version,"checks":verify_chrome_sandbox(b)}),flush=True)
            for name,pair in (("baseline",stock),("candidate",candidate)):
                for v in (9,8):
                    print(json.dumps({"stage":"FUNCTIONAL_PASS","arm":name,**arm(b,pair,data[v],v,name=="candidate")}),flush=True)
                print(json.dumps({"stage":"CORRUPT_CONTROL_PASS","arm":name,
                                  **arm(b,pair,data[9],9,name=="candidate",corrupt=True)}),flush=True)
            print(json.dumps({"stage":"BROWSER_GATE_PASS","controlledSyntheticOnly":True,
                             "priorApprovedV9Verified":False,"publicPagesInteraction":False,
                             "memoryOrLatencyMeasured":False,"realPhone":False}),flush=True)
        finally: b.close()

if __name__ == "__main__":
    try: main()
    except Exception as error:
        # Driver errors could include arguments. No raw checkpoint logging.
        row={"stage":"STOPPED","type":type(error).__name__,
             "reason":str(error) if type(error) is RuntimeError or isinstance(error,FieldPreflightError)
                else "generated input, runtime or browser precondition failed; no acceptance"}
        if isinstance(error,FieldPreflightError):
            row["fieldPreflight"]=error.observation
        print(json.dumps(row),flush=True)
        raise SystemExit(1)
