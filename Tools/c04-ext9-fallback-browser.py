#!/usr/bin/env python3
"""C04: exact published client, allowlisted fixture origin and three isolated profiles."""
from __future__ import annotations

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
from urllib.parse import unquote, urlsplit

MAIN="cc5b3a0d6725eb95e682e8c06fdd16294e380c82"
PAGES="53cc1484aa649c374b4f729d0d416c1bd241bc2e"
TREE="d77e09552e202afd0d6984690a745a3e9cfc54b0"
FLOOR="4543e71b3aad26444b0b3567ebfe2b60e49ee177"
CORE="e79ea98dc8fe2aeced74cd89995a214d728b18d9"
INDEX_SHA="e771abee00a4b73e7dbf28dfd212677aa6fe288c34db1d0292fc0979bec46e4d"
ENTRY="assets/index-BApYeMU4.js"
ENTRY_SHA="e0735790de00bb2007d000eeb8d33937a32b81ddd4efd12cba352586e51c9a0c"
LOADER_SHA="d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642"
CURRENT_WASM="5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7"
FLOOR_WASM="93b1c937c80754d5a60c0f353f218ac9d78d1075c47d57b3726cead81e89250e"
ORIGIN="https://c04-ext9-fallback-qa.test"
BASE="/lifelens-ue/"
FIXTURE="__controlled__/input.html"
STAGE_MODULE="__controlled__/ordinary-exit-stage.js"
SIDE="lifelens-exit-checkpoint-v1"
SEED="81249227"
A=(480,8,16438,"ae17f39ce9a2d7babac769b125ba90e29dde0c1fdc70c8325a772a45ee120b7e")
B=(481,9,23132,"2de12c86385b1c5f59ab6f280922eec07db919c77a35d1ea3da728925c61045f")
CUR=("runtime/lifelens_core.js","runtime/lifelens_core.wasm")
OLD=(f"runtime-compat/{FLOOR}/lifelens_core.js",f"runtime-compat/{FLOOR}/lifelens_core.wasm")
VIEWS=("healthy-promotion","fallback","healthy-durable-B-reopen")

class Gate(RuntimeError):
    def __init__(self, reason, receipt=None):
        super().__init__(reason)
        self.receipt=receipt

def need(ok,msg,receipt=None):
    if not ok: raise Gate(msg,receipt)

def sha(v): return hashlib.sha256(v).hexdigest()
def git(tree,*args): return subprocess.check_output(["git","-C",str(tree),*args],text=True).strip()

HASH_JS=r"""
const digest = async s => {
 const bytes=Uint8Array.from(atob(s),x=>x.charCodeAt(0));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return {bytes:bytes.length,sha:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')};
};
const summary=async x => x ? {seed:x.worldSeed,minute:x.minute,savedAtWallMs:x.savedAtWallMs,
  ...(await digest(x.snapshotBase64))}:null;
const envelope=async raw=>{
 if(raw===null)return null;
 const x=JSON.parse(raw), buffer=new TextEncoder().encode(raw);
 const hash=await crypto.subtle.digest('SHA-256',buffer);
 return {record:await summary(x.record),base:x.base??null,
   proof:typeof x.baseSnapshotBase64==='string',retryBlocked:x.ordinaryRetryBlocked===true,
   envelopeSha:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')};
};
"""
NATIVE_IDB=r"""
const idb=(record=null)=>new Promise((resolve,reject)=>{
 const open=indexedDB.open('LifeLensContinuingWorld',1);
 open.onupgradeneeded=()=>{if(record)open.result.createObjectStore('checkpoints',{keyPath:'key'})};
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('checkpoints',record?'readwrite':'readonly'),store=tx.objectStore('checkpoints');
   let answer=null;
   const req=record?store.put(record):store.get('active-world');
   req.onsuccess=e=>{if(e.isTrusted&&!record)answer=req.result??null;};
   tx.oncomplete=e=>{db.close();if(e.isTrusted)resolve(record?true:answer);else reject(Error('untrusted native transaction'));};
   tx.onabort=()=>{db.close();reject(tx.error)};
 };
});
"""
PRIME=r"""async({a,b,useStage,stageUrl,key})=>{
""" + HASH_JS + NATIVE_IDB + r"""
 if((await indexedDB.databases()).length||sessionStorage.getItem(key)!==null)throw Error('not a fresh disposable browser context');
 const committed=await idb(a);
 let staged=null;
 if(useStage){
   const module=await import(stageUrl);
   staged=module.stageTabExitCheckpoint(b,a);
 }
 return {committed,staged,durable:await summary(await idb()),pending:await envelope(sessionStorage.getItem(key))};
}"""
# Native observations are pass-through. The exact app is never patched, and
# SHA computation occurs only when later reading the proof, not in a tx callback.
INIT=r"""(() => {
 if(location.origin!=='https://c04-ext9-fallback-qa.test')return;
 const log=window.__c04Ext9={tx:[],reads:[],removed:[]};
 const dbName='LifeLensContinuingWorld',storeName='checkpoints',exitKey='lifelens-exit-checkpoint-v1';
 const txfn=IDBDatabase.prototype.transaction,pfn=IDBObjectStore.prototype.put,gfn=IDBObjectStore.prototype.get;
 const remove=Storage.prototype.removeItem,get=Storage.prototype.getItem, observed=new WeakMap();
 IDBDatabase.prototype.transaction=function(...args){
   const tx=Reflect.apply(txfn,this,args),stores=args[0];
   if(this.name===dbName&&tx.mode==='readwrite'&&(stores===storeName||Array.isArray(stores)&&stores.includes(storeName))){
     const row={puts:[],committed:false,aborted:false,commitAt:null};log.tx.push(row);observed.set(tx,row);
     tx.addEventListener('complete',e=>{if(e.isTrusted){row.committed=true;row.commitAt=performance.now();}});
     tx.addEventListener('abort',e=>{if(e.isTrusted)row.aborted=true});
   }
   return tx;
 };
 IDBObjectStore.prototype.put=function(row,...args){
   const req=Reflect.apply(pfn,this,[row,...args]), t=observed.get(this.transaction);
   if(t&&this.name===storeName){
      const item={row,success:false,putAt:performance.now()};t.puts.push(item);
      req.addEventListener('success',e=>{if(e.isTrusted)item.success=true});
   }
   return req;
 };
 IDBObjectStore.prototype.get=function(key){
   const req=Reflect.apply(gfn,this,[key]);
   if(this.transaction.db.name===dbName&&this.name===storeName&&
     this.transaction.mode==='readonly'&&key==='active-world'){
       req.addEventListener('success',e=>{if(e.isTrusted&&req.result)log.reads.push(req.result)});
   }
   return req;
 };
 Storage.prototype.removeItem=function(key){
   const tracked=this===window.sessionStorage&&key===exitKey;
   const before=tracked?Reflect.apply(get,this,[key]):null;
   const result=Reflect.apply(remove,this,arguments);
   if(tracked&&before!==null)log.removed.push({raw:before,at:performance.now()});
   return result;
 };
})()"""
OBSERVE=r"""async key=>{
""" + HASH_JS + NATIVE_IDB + r"""
 const l=window.__c04Ext9;
 const nativeReads=l.reads.slice(); // Before this probe's own IDB readonly get.
 const durable=await idb();
 return {reads:await Promise.all(nativeReads.map(summary)),
   tx:await Promise.all(l.tx.map(async t=>({committed:t.committed,aborted:t.aborted,commitAt:t.commitAt,
     puts:await Promise.all(t.puts.map(async p=>({success:p.success,putAt:p.putAt,row:await summary(p.row)})))}))),
   removed:await Promise.all(l.removed.map(async r=>({at:r.at,pending:await envelope(r.raw)}))),
   durable:await summary(durable),pending:await envelope(sessionStorage.getItem(key)),
   ageMs:Math.round(performance.now()),
   ready:document.querySelector('#status')?.classList.contains('ready')===true};
}"""

def file_record(path, proof, wall):
    m,ext,size,digest=proof
    b=path.read_bytes()
    need(len(b)==size and sha(b)==digest,"synthetic record digest mismatch")
    need(b[:8]==b"LLSNAP01" and struct.unpack_from("<I",b,8)==(8,) and struct.unpack_from("<iQ",b,16)==(m,int(SEED)),
         "synthetic outer header mismatch")
    marker=b.index(b"LLCIV001")
    need(marker==b.rindex(b"LLCIV001") and struct.unpack_from("<I",b,marker+8)[0]==ext,
         "synthetic civilization extension mismatch")
    return {"key":"active-world","schemaVersion":1,"worldSeed":SEED,"minute":m,
            "savedAtWallMs":wall,"snapshotBase64":base64.b64encode(b).decode(),"earthOrigin":None}

def exact_summary(record,proof):
    return {"seed":SEED,"minute":proof[0],"savedAtWallMs":record["savedAtWallMs"],
            "bytes":proof[2],"sha":proof[3]}

def pin_pages(pages):
    need(git(pages,"rev-parse","HEAD")==PAGES and git(pages,"rev-parse","HEAD^{tree}")==TREE,"wrong Pages commit/tree")
    need(not git(pages,"status","--porcelain","--untracked-files=no"),"modified published checkout")
    check={"index.html":INDEX_SHA,ENTRY:ENTRY_SHA,
           CUR[0]:LOADER_SHA,CUR[1]:CURRENT_WASM,OLD[0]:LOADER_SHA,OLD[1]:FLOOR_WASM}
    for path,expected in check.items():
        need(not (pages/path).is_symlink() and sha((pages/path).read_bytes())==expected,"unexpected exact published bytes")
    for folder,commit in (("runtime",CORE),(f"runtime-compat/{FLOOR}",FLOOR)):
        need((pages/folder/"RUNTIME_COMMIT.txt").read_text().strip()==commit,"wrong published Core marker")
    return check

def sandbox(browser):
    page=browser.new_page()
    try:
        page.goto("chrome://sandbox/",wait_until="domcontentloaded")
        rows=page.locator("tr").evaluate_all("(rs)=>Object.fromEntries(rs.map(r=>[...r.cells].map(x=>x.innerText.trim())).filter(x=>x.length===2))")
        need(rows.get("Layer 1 Sandbox")=="Namespace" and rows.get("PID namespaces")=="Yes"
             and rows.get("Network namespaces")=="Yes" and rows.get("Seccomp-BPF sandbox")=="Yes",
             "normal Chrome namespaces and seccomp were not verified")
        return {k:rows[k] for k in ("Layer 1 Sandbox","PID namespaces","Network namespaces","Seccomp-BPF sandbox")}
    finally: page.close()

def summary_ok(rows, case, a_rec, b_rec, before_pending):
    need(rows["ready"] and rows["ageMs"]<11500,"not ready before periodic autosave boundary",rows)
    need(not rows["pending"],"expected cleared pending envelope was still present",rows)
    if case=="healthy-promotion":
        need(a_rec in rows["reads"] and rows["durable"]==b_rec,"healthy A-to-B promotion durable evidence missing",rows)
        write=rows["tx"][0] if len(rows["tx"])==1 else {}
        removed=rows["removed"][0] if len(rows["removed"])==1 else {}
        puts=write.get("puts",[])
        put=puts[0] if len(puts)==1 else {}
        need(removed.get("pending")==before_pending and write.get("committed") is True
             and write.get("aborted") is False and put.get("success") is True and put.get("row")==b_rec
             and put.get("putAt") is not None and write.get("commitAt") is not None and removed.get("at") is not None
             and put["putAt"]<=write["commitAt"]<=removed["at"],
             "healthy promotion did not commit exact B once before clearing",rows)
        return "B_DURABLE_AFTER_ONE_NATIVE_COMMIT"
    if case=="fallback":
        need(a_rec in rows["reads"] and not rows["tx"] and rows["durable"]==a_rec,
             "advertised compatible reader did not preserve exact durable A without writes",rows)
        need(len(rows["removed"])==1 and rows["removed"][0].get("pending")==before_pending,
             "observed removal of original pending B missing",rows)
        return "EXACT_A_UNCHANGED_B_PENDING_REMOVED_ZERO_NEW_WRITES"
    need(case=="healthy-durable-B-reopen" and b_rec in rows["reads"] and rows["durable"]==b_rec
         and not rows["tx"] and not rows["removed"],"independent durable B reopen failed",rows)
    return "EXACT_EXISTING_DURABLE_B_READ_WITH_ZERO_WRITES"

def arm(browser, pages, pinned, stage, case, a, b):
    old = case=="fallback"
    use_stage=case!="healthy-durable-B-reopen"
    wanted_a,wanted_b=exact_summary(a,A),exact_summary(b,B)
    ctx=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,
                            device_scale_factor=1,locale="ko-KR",service_workers="block")
    sampled=set(); controlled_failure=set(); denied=[]; page_errors=[]; console=[]
    try:
        def route(r):
            u=urlsplit(r.request.url)
            if u.scheme+"://"+u.netloc!=ORIGIN or not u.path.startswith(BASE):
                denied.append("outside-fixture-origin-path")
                return r.abort()
            name=unquote(u.path[len(BASE):])
            if name==FIXTURE:
                return r.fulfill(status=200,content_type="text/html",body="<!doctype html><title>isolated setup only</title>")
            if name==STAGE_MODULE:
                return r.fulfill(status=200,content_type="text/javascript",body=stage)
            if old and name in CUR:
                controlled_failure.add(name)
                return r.fulfill(status=503,content_type="text/plain",body="controlled isolated primary runtime unavailable")
            if name not in {"index.html","launch.html","launch.svg"} and name.partition("/")[0] not in {
                    "assets","earth","field","g02-review","runtime","runtime-compat","vendor"}:
                denied.append("unlisted-local-path")
                return r.abort()
            p=(pages/name).resolve()
            if not p.is_relative_to(pages) or not p.is_file():
                denied.append("missing-pinned-local-asset")
                return r.fulfill(status=404,body="fixture asset absent")
            payload=p.read_bytes()
            if name in pinned:
                need(sha(payload)==pinned[name],"served asset digest changed")
                sampled.add(name)
            return r.fulfill(status=200,content_type="application/wasm" if name.endswith(".wasm")
                             else mimetypes.guess_type(name)[0] or "application/octet-stream",body=payload)
        ctx.route("**/*",route);ctx.add_init_script(INIT)
        page=ctx.new_page()
        page.on("pageerror",lambda e:page_errors.append(True))
        def notice(e):
            t=e.text
            if "invalid civilization snapshot extension" in t:
                console.append("core-extension-unsupported")
            elif old and e.type=="error" and "status of 503" in t:
                console.append("controlled-local-runtime-503")
            elif e.type=="error":
                console.append("unexpected-console-error")
        page.on("console",notice)
        page.goto(ORIGIN+BASE+FIXTURE,wait_until="domcontentloaded")
        fixture=page.evaluate(PRIME,{"a":a if use_stage else b,"b":b,"useStage":use_stage,
                   "stageUrl":ORIGIN+BASE+STAGE_MODULE,"key":SIDE})
        pending=fixture["pending"]
        need(fixture["committed"] is True and fixture["durable"]==(wanted_a if use_stage else wanted_b),
             "controlled native IDB prime not exact",{"case":case,"fixture":fixture})
        if use_stage:
            need(fixture["staged"] is True and pending["record"]==wanted_b and pending["base"]==
                 {"worldSeed":SEED,"minute":A[0],"savedAtWallMs":a["savedAtWallMs"],"earthOrigin":None}
                 and not pending["proof"] and not pending["retryBlocked"],
                 "exact production stage API did not produce ordinary pending B",{"case":case,"fixture":fixture})
        else: need(fixture["staged"] is None and pending is None,"unexpected pending state in separate reopen")
        from playwright.sync_api import TimeoutError as PlaywrightTimeout
        try:
            page.goto(ORIGIN+BASE+"index.html?view=2.5d",wait_until="domcontentloaded",timeout=13000)
            page.locator("#status.ready").wait_for(timeout=9000)
        except PlaywrightTimeout:
            raise Gate("exact product did not reach ready before the observation boundary",
                {"case":case,"setup":fixture,"pinnedAssetsServed":sorted(sampled),
                 "controlledUnavailable":sorted(controlled_failure),"consoleSignals":console,
                 "unexpectedPageErrorCount":len(page_errors),"outOfScopeRequests":denied}) from None
        result=page.evaluate(OBSERVE,SIDE)
        meta={"case":case,"setup":fixture,"app":result,"served":sorted(sampled),
              "controlledUnavailable":sorted(controlled_failure),"consoleSignals":console,
              "unexpectedPageErrorCount":len(page_errors),"outOfScopeRequests":denied}
        need(not page_errors and not denied and "unexpected-console-error" not in console,
             "unexpected application error or request",meta)
        need({"index.html",ENTRY}.issubset(sampled),"exact app entry not observed",meta)
        if old:
            need(controlled_failure==set(CUR) and set(OLD).issubset(sampled) and not sampled.intersection(CUR)
                 and "core-extension-unsupported" in console,
                 "exact compatible floor boot and native B rejection not proven",meta)
        else:
            need(set(CUR).issubset(sampled) and not sampled.intersection(OLD) and not controlled_failure
                 and "core-extension-unsupported" not in console,
                 "exact current public runtime boot not proven",meta)
        meta["observedOutcome"]=summary_ok(result,case,wanted_a,wanted_b,pending)
        return meta
    finally:
        ctx.close()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check-source",action="store_true")
    ap.add_argument("--pages",type=Path);ap.add_argument("--fixture",type=Path);ap.add_argument("--chrome",type=Path)
    ap.add_argument("--stage-sha256")
    args=ap.parse_args()
    for js in (INIT,PRIME,OBSERVE):
        subprocess.run(["node","--check"],input="("+js.rstrip().rstrip(";")+")",text=True,check=True)
    if args.check_source:
        need(not any((args.pages,args.fixture,args.chrome,args.stage_sha256)),"source mode must not inspect inputs")
        print("SOURCE_SYNTAX_ONLY: no browser, fixtures or product startup")
        return
    need(all((args.pages,args.fixture,args.chrome,args.stage_sha256)),"exact Pages, temporary synthetic fixtures and Chrome required")
    pages=args.pages.resolve(strict=True); fi=args.fixture.resolve(strict=True)
    pinned=pin_pages(pages);stage=(fi/"ordinary-exit-stage.js").read_bytes()
    need(len(stage) < 100_000 and b"stageTabExitCheckpoint" in stage
         and sha(stage)==args.stage_sha256,"exact temporary stage helper unavailable")
    wall=int(time.time()*1000)-120000
    a=file_record(fi/"A.sim",A,wall);b=file_record(fi/"B.sim",B,wall+1)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path=str(args.chrome.resolve(strict=True)),
                                  chromium_sandbox=True,headless=True)
        try:
            print(json.dumps({"stage":"NORMAL_SANDBOX","version":browser.version,"checks":sandbox(browser)}),flush=True)
            for case in VIEWS:
                result=arm(browser,pages,pinned,stage,case,a,b)
                print(json.dumps({"stage":"OBSERVED",**result}),flush=True)
            print(json.dumps({"stage":"SCOPED_RESULT","cases":list(VIEWS),
               "browserOrigin":"isolated fixture only","normalSandbox":True,
               "realUserData":False,"publicPageInteracted":False,
               "naturallyStagedSidecar":False,"irreversibleLossProven":False,
               "savedAUnchangedInFallback":True,"separateReopenIsNotRecoveryOfDroppedB":True,
               "notThe1545PromotionAbort":True}),flush=True)
        finally: browser.close()

if __name__=="__main__":
    try: main()
    except Exception as error:
        row={"stage":"STOPPED","errorType":type(error).__name__,
             "reason":str(error) if isinstance(error,Gate) else "browser/fixture prerequisite failed; raw exception suppressed"}
        if isinstance(error,Gate) and error.receipt is not None: row["receipt"]=error.receipt
        print(json.dumps(row),flush=True)
        raise SystemExit(1)
