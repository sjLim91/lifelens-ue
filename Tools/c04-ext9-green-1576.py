#!/usr/bin/env python3
"""C04 #1576: compare recovery in official Chrome on a freshly built exact candidate."""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import mimetypes
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import unquote, urlsplit

CANDIDATE = "7db82ebd73d94bcdbcc844af5057c1d365054d26"
CANDIDATE_TREE = "00740c416183dae8e70c157f4360d625789471bc"
RUN_BASE = "50595120561"
DIR = Path(__file__).resolve().parent
STOCK_HELPER = DIR / "c04-ext9-fallback-browser.py"
STOCK_SHA = "a38ffee4db70e15410ade4ada1c3a7e651f74d9f3b4438703013f614c5555371"
WARNING = "호환 모드에서 더 최신 기록을 열 수 없습니다. 기존 저장과 최신 기록은 그대로 보관했습니다. 이 탭을 새로고침해 다시 시도해 주세요."
KEY = "__c04_protected_exit_validation_only"

def sha(b):
    return hashlib.sha256(b).hexdigest()

if sha(STOCK_HELPER.read_bytes()) != STOCK_SHA:
    raise SystemExit("immutable stock harness digest mismatch")
spec = importlib.util.spec_from_file_location("stock_ext9", STOCK_HELPER)
stock = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stock)
need, Gate = stock.need, stock.Gate

TRACK = r"""(() => {
 if(location.origin !== 'https://c04-ext9-fallback-qa.test') return;
 const original=Storage.prototype.setItem;
 window.__c04Ext9.productEnvelopeSet=0;
 Storage.prototype.setItem=function(key,value) {
   const result=Reflect.apply(original,this,[key,value]);
   if(this===sessionStorage && key==='lifelens-exit-checkpoint-v1') window.__c04Ext9.productEnvelopeSet++;
   return result;
 };
})()"""
HIDE = r"""({handoff,key}) => {
 const initial=sessionStorage.getItem(handoff);
 if(!initial || sessionStorage.getItem(key)!==null) throw Error('fresh untouched handoff required');
 window.addEventListener('pagehide',event=>{
   if(!event.isTrusted)return;
   const log=window.__c04Ext9;
   sessionStorage.setItem(key,JSON.stringify({
     trusted:true, unchanged:sessionStorage.getItem(handoff)===initial,
     tx:log.tx.length,put:log.tx.reduce((n,r)=>n+r.puts.length,0),
     mutations:log.productEnvelopeSet,removals:log.removed.length
   }));
 },{once:true});
}"""
INSPECT = r"""key=>({sets:window.__c04Ext9.productEnvelopeSet,receipt:JSON.parse(sessionStorage.getItem(key)||'null')})"""

def command(cwd,*args):
    return subprocess.check_output(args,cwd=cwd,text=True).strip()

def candidate_bundle(repo,dist,receipt):
    need(command(repo,"git","rev-parse","HEAD")==CANDIDATE
        and command(repo,"git","rev-parse","HEAD^{tree}")==CANDIDATE_TREE,"unexpected exact product checkout")
    need(not command(repo,"git","status","--porcelain","--untracked-files=no"),"tracked candidate changed")
    need(dist == repo/"web"/"dist" and not dist.is_symlink(),"wrong packaged candidate directory")
    html=(dist/"index.html").read_bytes()
    declarations=re.findall(rb'<script\b[^>]*type="module"[^>]*src="\./(assets/index-[A-Za-z0-9_-]+\.js)"',html)
    need(len(declarations)==1,"expected exact primary Vite entry")
    entry=declarations[0].decode()
    pinned={"index.html":sha(html),entry:sha((dist/entry).read_bytes()),
            stock.CUR[0]:stock.LOADER_SHA,stock.CUR[1]:stock.CURRENT_WASM,
            stock.OLD[0]:stock.LOADER_SHA,stock.OLD[1]:stock.FLOOR_WASM}
    for folder,commit in (("runtime",stock.CORE),(f"runtime-compat/{stock.FLOOR}",stock.FLOOR)):
        need((dist/folder/"RUNTIME_COMMIT.txt").read_text().strip()==commit,"published runtime commit changed")
    for k,v in pinned.items():
        need(not (dist/k).is_symlink() and sha((dist/k).read_bytes())==v,"packaged byte pin mismatch")
    # The workflow records this immediately after one locked build; it must
    # match the separately verified object checkout and every served pin.
    expected={"head":CANDIDATE,"tree":CANDIDATE_TREE,"preimageRun":RUN_BASE,
              "headEntry":entry,"hashes":pinned,
              "lockSha":sha((repo/"web"/"package-lock.json").read_bytes())}
    need(json.loads(receipt.read_text())==expected,"build manifest mismatch")
    return entry,pinned

def expect_frozen(app,before,exactA,extra):
    need(app["ready"] is False and app["durable"]==exactA and exactA in app["reads"]
         and app["pending"]==before and app["tx"]==[] and app["removed"]==[] and extra["sets"]==0,
         "fallback modified durable A or the exact same-tab B, or entered online authority",
         {"app":app,"extra":extra})

def candidate_arm(browser, dist, pinned, entry, stage, a, b, mode):
    may_retry=mode=="protected-retry"
    phase={"name":"floor"}
    seen={"floor":set(),"retry":set()}; controlled=set()
    errors={"floor":[],"retry":[]}; cues={"floor":[],"retry":[]}; denied=[]
    ctx=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,
                            device_scale_factor=1,locale="ko-KR",service_workers="block")
    expected_a,expected_b=stock.exact_summary(a,stock.A),stock.exact_summary(b,stock.B)
    try:
        def route(r):
            u=urlsplit(r.request.url)
            if u.scheme+"://"+u.netloc!=stock.ORIGIN or not u.path.startswith(stock.BASE):
                denied.append("outside-controlled-origin")
                return r.abort()
            name=unquote(u.path[len(stock.BASE):])
            if name==stock.FIXTURE:
                return r.fulfill(status=200,content_type="text/html",body="<!doctype html><title>isolated setup only</title>")
            if name==stock.STAGE_MODULE:
                return r.fulfill(status=200,content_type="text/javascript",body=stage)
            if phase["name"]=="floor" and name in stock.CUR:
                controlled.add(name)
                return r.fulfill(status=503,content_type="text/plain",body="controlled isolated primary runtime unavailable")
            if name not in {"index.html","launch.html","launch.svg"} and name.partition("/")[0] not in {
                    "assets","earth","field","g02-review","runtime","runtime-compat","vendor"}:
                denied.append("unlisted-local-path")
                return r.abort()
            p=(dist/name).resolve()
            if not p.is_relative_to(dist) or not p.is_file():
                denied.append("missing-local-asset")
                return r.fulfill(status=404,body="fixture asset absent")
            payload=p.read_bytes()
            if name in pinned:
                need(sha(payload)==pinned[name],"served candidate byte digest changed")
                seen[phase["name"]].add(name)
            return r.fulfill(status=200,content_type="application/wasm" if name.endswith(".wasm")
                             else mimetypes.guess_type(name)[0] or "application/octet-stream",body=payload)
        ctx.route("**/*",route)
        ctx.add_init_script(stock.INIT+";\n"+TRACK)
        page=ctx.new_page()
        page.on("pageerror",lambda e:errors[phase["name"]].append("unexpected-page-error"))
        def notice(e):
            t=e.text
            if phase["name"]=="floor" and e.type=="error" and "status of 503" in t:
                cues["floor"].append("controlled-local-runtime-503")
            elif phase["name"]=="floor" and may_retry and "invalid civilization snapshot extension" in t:
                cues["floor"].append("confirmed-ext9-rejection")
            elif phase["name"]=="floor" and may_retry and e.type=="error" and "LifeLensCore boot failed" in t and WARNING in t:
                cues["floor"].append("resolved-into-protective-error")
            elif e.type=="error":
                errors[phase["name"]].append("unexpected-console-error")
        page.on("console",notice)
        page.goto(stock.ORIGIN+stock.BASE+stock.FIXTURE,wait_until="domcontentloaded",timeout=13000)
        setup=page.evaluate(stock.PRIME,{"a":a,"b":b,"useStage":may_retry,
                            "stageUrl":stock.ORIGIN+stock.BASE+stock.STAGE_MODULE,"key":stock.SIDE})
        before=setup["pending"]
        need(setup["committed"] and setup["durable"]==expected_a,"actual native A setup failed")
        if may_retry:
            need(setup["staged"] and before["record"]==expected_b and before["base"]==
                 {"worldSeed":stock.SEED,"minute":stock.A[0],"savedAtWallMs":a["savedAtWallMs"],"earthOrigin":None}
                 and not before["proof"] and not before["retryBlocked"],"actual ordinary B setup failed")
        else:
            need(before is None and setup["staged"] is None,"A-only got a sidecar")
        page.goto(stock.ORIGIN+stock.BASE+"index.html?view=2.5d",wait_until="domcontentloaded",timeout=13000)
        if not may_retry:
            page.locator("#status.ready").wait_for(timeout=9000)
            app=page.evaluate(stock.OBSERVE,stock.SIDE)
            need(app["ready"] and expected_a in app["reads"] and app["durable"]==expected_a
                 and app["pending"] is None and app["tx"]==[] and app["removed"]==[],"A-only fallback changed")
            need(not errors["floor"] and not denied and controlled==set(stock.CUR)
                 and {"index.html",entry,*stock.OLD}.issubset(seen["floor"])
                 and not seen["floor"].intersection(stock.CUR),"A-only floor not proven")
            return {"case":mode,"A":app["durable"],"verifiedPending":False,"actualNativePuts":0,
                    "served":sorted(seen["floor"]),"controlledUnavailable":sorted(controlled)}
        page.locator("#errorCard:not(.hidden)").wait_for(timeout=9000)
        need(page.locator("#errorText").inner_text()==WARNING,"wrong user-facing protective message")
        first=page.evaluate(stock.OBSERVE,stock.SIDE)
        expect_frozen(first,before,expected_a,page.evaluate(INSPECT,KEY))
        start=time.monotonic()
        page.wait_for_timeout(16100)
        elapsed=time.monotonic()-start
        need(elapsed>=16.0 and page.locator("#errorCard").is_visible(),"real 16-second protection boundary absent")
        held=page.evaluate(stock.OBSERVE,stock.SIDE)
        expect_frozen(held,before,expected_a,page.evaluate(INSPECT,KEY))
        need(not errors["floor"] and not denied and controlled==set(stock.CUR)
             and {"index.html",entry,*stock.OLD}.issubset(seen["floor"]) and not seen["floor"].intersection(stock.CUR)
             and "confirmed-ext9-rejection" in cues["floor"] and "resolved-into-protective-error" in cues["floor"],
             "exact compatible floor and safe error missing",
             {"served":sorted(seen["floor"]),"errors":errors,"cues":cues,"denied":denied,"app":held})
        # After the app's own handler is installed, capture a real pagehide
        # receipt using a separate test key, then click the actual product UI.
        page.evaluate(HIDE,{"handoff":stock.SIDE,"key":KEY})
        phase["name"]="retry"
        with page.expect_navigation(wait_until="domcontentloaded",timeout=13000):
            page.get_by_role("button",name="다시 연결",exact=True).click()
        page.locator("#status.ready").wait_for(timeout=9000)
        recovered=page.evaluate(stock.OBSERVE,stock.SIDE)
        obs=page.evaluate(INSPECT,KEY)
        need(obs=={"sets":0,"receipt":{"trusted":True,"unchanged":True,"tx":0,"put":0,"mutations":0,"removals":0}},
             "old document close or new ready document rewrote the exact pending record",obs)
        need(not errors["retry"] and not denied and {"index.html",entry,*stock.CUR}.issubset(seen["retry"])
             and not seen["retry"].intersection(stock.OLD),"full current reader not observed on actual retry")
        result=stock.summary_ok(recovered,"healthy-promotion",expected_a,expected_b,before)
        return {"case":mode,"holdSeconds":round(elapsed,3),"blockedStatusText":WARNING,"protected":held,
                "next":recovered,"sameWindowButton":"다시 연결","nativePagehide":obs["receipt"],
                "outcome":result,"served":{k:sorted(v) for k,v in seen.items()},"cues":cues,
                "controlledUnavailable":sorted(controlled),"outOfScopeRequests":denied}
    finally:
        ctx.close()

def main():
    p=argparse.ArgumentParser(__doc__)
    p.add_argument("--check-source",action="store_true")
    for key in ["source","published","fixture","chrome","build-manifest"]:
        p.add_argument("--"+key,type=Path)
    opt=p.parse_args()
    for js in (TRACK,HIDE,INSPECT):
        subprocess.run(["node","--check"],input="("+js.rstrip().rstrip(";")+")",text=True,check=True)
    required=[opt.source,opt.published,opt.fixture,opt.chrome,opt.build_manifest]
    if opt.check_source:
        need(not any(required),"source check must not require application files")
        print("SOURCE_SYNTAX_ONLY: no browser or saved world opened")
        return
    need(all(required),"requires pinned runner inputs")
    src=opt.source.resolve(strict=True)
    published=opt.published.resolve(strict=True)
    fixture=opt.fixture.resolve(strict=True)
    stock.pin_pages(published) # validate stock artifact frozen at reproduced RED
    entry,pins=candidate_bundle(src,src/"web"/"dist",opt.build_manifest.resolve(strict=True))
    stage=(fixture/"ordinary-exit-stage.js").read_bytes()
    need(len(stage)<100000 and sha(stage)=="c080c7ceb075d911121b7286f953990b03083a78de2cb4046a706b3a04aa44fe",
         "ordinary staging differs from exact stock product source")
    wall=int(time.time()*1000)-120000
    a=stock.file_record(fixture/"A.sim",stock.A,wall)
    b=stock.file_record(fixture/"B.sim",stock.B,wall+1)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as w:
        c=w.chromium.launch(executable_path=str(opt.chrome.resolve(strict=True)),chromium_sandbox=True,headless=True)
        try:
            print(json.dumps({"stage":"NORMAL_SANDBOX","checks":stock.sandbox(c),"version":c.version,
                 "productHead":CANDIDATE,"productTree":CANDIDATE_TREE,"candidatePins":pins,"stockRun":RUN_BASE}),flush=True)
            for mode in ("protected-retry","a-only"):
                print(json.dumps({"stage":"OBSERVED",**candidate_arm(c,src/"web"/"dist",pins,entry,stage,a,b,mode)},
                    ensure_ascii=False),flush=True)
            print(json.dumps({"stage":"SCOPED_RESULT","browser":"isolated normal Chrome",
                  "realUserData":False,"publicPageInteracted":False,"naturallyStagedSidecar":False,
                  "recoveredExactlyPreservedB":True,"protectedBeyondPeriodicSaveSeconds":16,
                  "historicalBaselineNotRerun":True,
                  "notClaimed":["real outage","closing tab clears sessionStorage","another tab modified A","physical phone"]}),flush=True)
        finally:
            c.close()

if __name__=="__main__":
    try:
        main()
    except Exception as error:
        row={"stage":"STOPPED","errorType":type(error).__name__,
             "reason":str(error) if isinstance(error,Gate) else "browser/fixture prerequisite failed; raw exception suppressed"}
        if isinstance(error,Gate) and error.receipt is not None:
            row["receipt"]=error.receipt
        print(json.dumps(row,ensure_ascii=False),flush=True)
        sys.exit(1)
