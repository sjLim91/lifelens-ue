#!/usr/bin/env python3
"""#1545 browser-only sidecar gate. Fresh profile, generated public seed, controlled native abort; no private fixture."""
import argparse, hashlib, json, mimetypes, re, subprocess, time
from pathlib import Path
from urllib.parse import unquote, urlsplit

BASE="fead238084a1ded570581fc5139e0fb2955c1b62"
CANDIDATE="4c5068c0fcccb8a2775bc32069d38f59d04c67a7"
CORE="e79ea98dc8fe2aeced74cd89995a214d728b18d9"
PAGES="eeaa455108a05b7e88f2d26ddd9a58c7a4432c2f"
LOADER="d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642"
WASM="5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7"
FLOOR="4543e71b3aad26444b0b3567ebfe2b60e49ee177"
FLOOR_WASM="93b1c937c80754d5a60c0f353f218ac9d78d1075c47d57b3726cead81e89250e"
BASE_ENTRY="435f7e9ab67fa9acf25f7f2db65e73432c1f7b4324a8c2808d7dba25a036be60"
FILES={"web/src/observer-engine.ts":("0e3227f11b9ba70e5aadce8f0c5773580f53c807","a78a7dd702c26b356f7accd2834df3dfff67f88f"),
       "web/tests/runtime-resilience/paused-world.mjs":("3b60db8eaf835d89d4b0763f2a7145e7387173e5","d75297ba01675810e4ab9a9fdaa1194ee9c49b23"),
       "web/src/runtime/offline-world-store.ts":("871e48abd8cdf9b13b7934037f9f1620c23f8072",)*2}
ORIGIN="https://c04-1545-isolated.test"
PREFIX="/lifelens-ue/"
ROOT=ORIGIN+PREFIX
PRIME=ROOT+"setup"
WITNESS=ROOT+"exit-witness"
BOOT=ROOT+"index.html?view=2.5d"
SEED="27"

GEN=r"""async (factory,wasmBinary,seed,fixtureWall)=>{
 const m=await factory({wasmBinary,locateFile:p=>p}),c=new m.LifeLensWebClient();
 const shot=()=>{const snapshotBase64=c.saveSnapshotBase64(), raw=Uint8Array.from(atob(snapshotBase64),x=>x.charCodeAt(0)), d=new DataView(raw.buffer);
   const minute=d.getInt32(16,true),worldSeed=d.getBigUint64(20,true).toString();
   if(new TextDecoder().decode(raw.slice(0,8))!=='LLSNAP01'||d.getUint32(8,true)!==8||worldSeed!==seed)throw Error('not the generated v8 fixture');
   return {key:'active-world',schemaVersion:1,minute,worldSeed,snapshotBase64,earthOrigin:null};
 };
 try {
  if(!c.newGame(seed,'',4))throw Error('public Genesis refused');
  const a=shot(); c.runMinutes(120); const b=shot();
  if(a.minute!==480||b.minute<=a.minute)throw Error('no actual forward state');
  const wall=fixtureWall??(Date.now()-120000);
  return [{...a,savedAtWallMs:wall},{...b,savedAtWallMs:wall+1000}];
 } finally {c.delete();}
}"""

IO=r"""row=>new Promise((resolve,reject)=>{
 const open=indexedDB.open('LifeLensContinuingWorld',1);
 open.onupgradeneeded=()=>{if(row)open.result.createObjectStore('checkpoints',{keyPath:'key'});};
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('checkpoints',row?'readwrite':'readonly'),s=tx.objectStore('checkpoints');
   let r=null;if(row)s.put(row);else{const req=s.get('active-world');req.onsuccess=()=>{r=req.result??null};}
   tx.oncomplete=()=>{db.close();resolve(row?true:r)};tx.onabort=()=>{db.close();reject(tx.error)};
 };
})"""
HASH=r"""async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof text==='string' ? new TextEncoder().encode(text) : text)),x=>x.toString(16).padStart(2,'0')).join('')"""
SETUP=r"""async ({seed,holdConfirmationForReopen,fixtureWall})=>{
 if((await indexedDB.databases()).length!==0)throw Error('not a fresh profile');
 const {default:factory}=await import('./runtime/lifelens_core.js');
 const fetcher=await fetch('./runtime/lifelens_core.wasm');if(!fetcher.ok)throw Error('runtime not available');
 const {stageTabExitCheckpoint}=await import('./fixture-stager.mjs');
 const [a,b]=await (GEN)(factory,new Uint8Array(await fetcher.arrayBuffer()),seed,fixtureWall);
 const desc=async r=>({minute:r.minute,seed:r.worldSeed,sha:await (HASH)(Uint8Array.from(atob(r.snapshotBase64),x=>x.charCodeAt(0)))});
 if(await (IO)(a)!==true||!stageTabExitCheckpoint(b,a))throw Error('native IDB seed/production handoff setup failed');
 sessionStorage.setItem('c04-1545-proof-policy',JSON.stringify({minute:b.minute,seed:b.worldSeed,holdConfirmationForReopen}));
 return {a:await desc(a),b:await desc(b)};
}"""
SETUP=SETUP.replace("(GEN)","("+GEN+")").replace("(HASH)","("+HASH+")").replace("(IO)","("+IO+")")
READ=r"""async ()=>{
 const k='lifelens-exit-checkpoint-v1',text=sessionStorage.getItem(k), row=text?JSON.parse(text):null, durable=await (IO)(null);
 const desc=async r=>r?{minute:r.minute,seed:r.worldSeed,sha:await (HASH)(Uint8Array.from(atob(r.snapshotBase64),x=>x.charCodeAt(0)))}:null;
 return {blocked:row?.ordinaryRetryBlocked===true,slot:await desc(row?.record),envelope:text?await (HASH)(text):null,
  durable:await desc(durable),events:JSON.parse(sessionStorage.getItem('c04-1545-events')||'[]')};
}"""
READ=READ.replace("(HASH)","("+HASH+")").replace("(IO)","("+IO+")")
HOOK=r"""(()=>{
 if(location.origin!=='https://c04-1545-isolated.test')return;
 const POLICY='c04-1545-proof-policy',KEY='lifelens-exit-checkpoint-v1',EVENTS='c04-1545-events';
 const set=Storage.prototype.setItem, put=IDBObjectStore.prototype.put;
 const transaction=IDBDatabase.prototype.transaction;
 let holdOneReadonlyDelivery=false;
 const parse=(k)=>JSON.parse(sessionStorage.getItem(k)||'null');
 function event(kind,extra={}){const a=parse(EVENTS)||[];a.push({kind,...extra});set.call(sessionStorage,EVENTS,JSON.stringify(a));}
 Storage.prototype.setItem=function(key,value){
   if(this===sessionStorage&&key===KEY){
     const env=JSON.parse(value), p=parse(POLICY);
     if(p && env.record?.worldSeed===p.seed && env.record?.minute===p.minute && typeof env.baseSnapshotBase64==='string'){
       event('controlled-proof-quota',{minute:p.minute});
       throw new DOMException('isolated #1545 proof quota','QuotaExceededError');
     }
   }
   const result=Reflect.apply(set,this,[key,value]);
   if(this===sessionStorage&&key===KEY){
     const env=JSON.parse(value),p=parse(POLICY);
     if(p?.holdConfirmationForReopen && env.ordinaryRetryBlocked===true
        && env.record?.minute===p.minute && env.record?.worldSeed===p.seed)
       holdOneReadonlyDelivery=true;
   }
   return result;
 };
 IDBDatabase.prototype.transaction=function(...args){
   const tx=Reflect.apply(transaction,this,args),stores=args[0];
   if(!holdOneReadonlyDelivery||this.name!=='LifeLensContinuingWorld'||tx.mode!=='readonly'
       || !(stores==='checkpoints'||Array.isArray(stores)&&stores.includes('checkpoints')))return tx;
   holdOneReadonlyDelivery=false;
   // Native readonly completion still fires. Only its product callback is
   // withheld in the outgoing unready document; the new document has no latch.
   const descriptor=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');
   if(typeof descriptor?.set!=='function')throw Error('missing native readonly completion setter');
   Object.defineProperty(tx,'oncomplete',{
     configurable:true,
     set(handler){
       if(typeof handler!=='function'){descriptor.set.call(tx,handler);return;}
       descriptor.set.call(tx,function(e){
         if(e.isTrusted)event('held-confirmation-native-complete',{origin:performance.timeOrigin});
       });
     }
   });
   return tx;
 };
 IDBObjectStore.prototype.put=function(row,...args){
   const r=Reflect.apply(put,this,[row,...args]),t=this.transaction;
   if(t.db.name!=='LifeLensContinuingWorld'||this.name!=='checkpoints'||row?.key!=='active-world')return r;
   const p=parse(POLICY),minute=row.minute, hit=p&&p.minute===minute&&p.seed===row.worldSeed;
   r.addEventListener('success',e=>{
     if(!e.isTrusted)return;
     event(hit?'promotion-put-success':'unforced-put-success',{minute});
     if(hit)t.abort();
   },{once:true});
   t.addEventListener('abort',e=>{if(e.isTrusted)event(hit?'promotion-abort':'unforced-abort',{minute});},{once:true});
   t.addEventListener('complete',e=>{if(e.isTrusted)event(hit?'promotion-complete':'unforced-complete',{minute});},{once:true});
   return r;
 };
 window.addEventListener('pagehide',e=>{if(e.isTrusted&&location.pathname.endsWith('/index.html'))event('browser-pagehide',{persisted:e.persisted,origin:performance.timeOrigin});},true);
})()"""
CLOCK=r"""()=>{
 const m=document.querySelector('.world-overlay #timeLabel')?.textContent?.trim().match(/^(\d+)일차\s*·\s*(\d\d):(\d\d)$/);
 return m ? (Number(m[1])-1)*1440+Number(m[2])*60+Number(m[3]) : null;
}"""

def need(ok,why):
    if not ok: raise RuntimeError(why)
def sha(b): return hashlib.sha256(b).hexdigest()
def git(tree,*args):
    return subprocess.check_output(["git","-C",str(tree),*args],text=True).strip()
def runtime(r,uid,want):
    need((r/"RUNTIME_COMMIT.txt").read_text().strip()==uid,"runtime source pin mismatch")
    need(sha((r/"lifelens_core.js").read_bytes())==LOADER and sha((r/"lifelens_core.wasm").read_bytes())==want,"runtime byte pin mismatch")
def pins(tree,index):
    need(git(tree,"rev-parse","HEAD")==[BASE,CANDIDATE][index] and not git(tree,"status","--porcelain","--untracked-files=no"),"tracked checkout must be clean and at exact head")
    staged = {f"web/public/{root}/{name}" for root in ("runtime", f"runtime-compat/{FLOOR}")
              for name in ("RUNTIME_COMMIT.txt", "SHA256SUMS.txt", "lifelens_core.js", "lifelens_core.wasm")}
    staged.update({"web/public/vendor/characters/character.glb", "web/public/vendor/characters/ual1.glb", "web/public/vendor/characters/ual2.glb"})
    untracked = set(git(tree,"ls-files","--others","--exclude-standard").splitlines())
    need(not (untracked-staged), "unexpected untracked path: "+str(sorted(untracked-staged)))
    for p,blobs in FILES.items():
        need(git(tree,"hash-object","--",p)==blobs[index],"source blob mismatch: "+p)
    if index:
        need(set(git(tree,"diff","--no-renames","--name-only",BASE,CANDIDATE).splitlines())==set(list(FILES)[:2]),"unexpected product diff")
    dist=tree/"web/dist"
    runtime(dist/"runtime",CORE,WASM);runtime(dist/"runtime-compat"/FLOOR,FLOOR,FLOOR_WASM)
    html=(dist/"index.html").read_bytes()
    names=re.findall(rb'<script[^>]+src="(?:[.]/|/lifelens-ue/|/)?(assets/index-[A-Za-z0-9_-]+[.]js)"',html)
    need(len(names)==1,"expected one Vite entry")
    name=names[0].decode();entry=(dist/name).read_bytes();h=sha(entry)
    need((h!=BASE_ENTRY if index else h==BASE_ENTRY) and FLOOR.encode() in entry,"unexpected app entry or reader floor")
    return dist,{name:h,"index.html":sha(html),"runtime/lifelens_core.js":LOADER,"runtime/lifelens_core.wasm":WASM}
def stager(tree):
    source=(tree/"web/src/runtime/offline-world-store.ts").read_bytes()
    return subprocess.check_output(["node","--disable-warning=ExperimentalWarning","--input-type=module","-e",
        "import fs from 'node:fs';import {stripTypeScriptTypes as s} from 'node:module';process.stdout.write(s(fs.readFileSync(0,'utf8'),{mode:'transform'}));"],input=source)
def sandbox(browser):
    p=browser.new_page()
    try:
        p.goto("chrome://sandbox/",wait_until="domcontentloaded")
        f=p.locator("tr").evaluate_all("(r)=>Object.fromEntries(r.map(x=>[...x.cells].map(c=>c.innerText.trim())).filter(c=>c.length===2))")
        need(f.get("Layer 1 Sandbox")=="Namespace" and all(f.get(k)=="Yes" for k in ("PID namespaces","Network namespaces","Seccomp-BPF sandbox")),"normal Chrome sandbox not verified")
    finally: p.close()
def arm(b,dist,pinned,stage,index,kind,fixture_wall):
    ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,locale="ko-KR",service_workers="block")
    served={};denied=[];errors=[]
    try:
        def route(r):
            u=urlsplit(r.request.url)
            if u.scheme+"://"+u.netloc!=ORIGIN or not u.path.startswith(PREFIX):
                denied.append(u.scheme+"://"+u.netloc);return r.abort()
            if r.request.url in (PRIME,WITNESS):
                return r.fulfill(status=200,content_type="text/html",body="<!doctype html><title>isolated verification</title>")
            n=unquote(u.path[len(PREFIX):])
            if n=="fixture-stager.mjs":
                need(r.request.frame.url==PRIME,"fixture setup is only callable on the dedicated setup page")
                return r.fulfill(status=200,content_type="text/javascript",body=stage)
            a=(dist/n).resolve()
            if not a.is_relative_to(dist.resolve()) or not a.is_file():return r.fulfill(status=404,body="unknown local asset")
            data=a.read_bytes()
            if n in pinned: served[n]=sha(data)
            return r.fulfill(status=200,content_type="application/wasm" if a.suffix==".wasm" else mimetypes.guess_type(a.name)[0] or "application/octet-stream",body=data)
        ctx.route("**/*",route);ctx.add_init_script(HOOK);p=ctx.new_page()
        p.on("pageerror",lambda e:errors.append(type(e).__name__))
        p.goto(PRIME,wait_until="domcontentloaded")
        setup=p.evaluate(SETUP,{"seed":SEED,"holdConfirmationForReopen":kind=="reopen","fixtureWall":fixture_wall})
        # The real product boot must produce the compact hold in both arms.
        p.goto(BOOT,wait_until="domcontentloaded")
        old_doc=None
        if kind=="reopen":
            old_doc=p.evaluate("performance.timeOrigin")
            p.wait_for_function("""origin=>JSON.parse(sessionStorage.getItem('c04-1545-events')||'[]')
                .some(e=>e.kind==='held-confirmation-native-complete'&&e.origin===origin)""",arg=old_doc,timeout=8500)
            need(p.locator("#status.ready").count()==0,"the first document had already become authoritative")
        else:
            p.locator("#status.ready").wait_for(timeout=8500)
        before=p.evaluate(READ);A,B=setup["a"],setup["b"]
        need(before["blocked"] and before["slot"]==B and before["durable"]==A,"actual abort/quota fallback did not hold B or preserve A")
        for k in ("promotion-put-success","promotion-abort","controlled-proof-quota"):
            need(sum(e["kind"]==k and e["minute"]==B["minute"] for e in before["events"])==1,"missing native/controlled proof "+k)
        need(not any(e["kind"]=="promotion-complete" for e in before["events"]),"promotion unexpectedly committed")
        p.evaluate("sessionStorage.removeItem('c04-1545-proof-policy')")
        reopen_control=None
        if kind=="reopen":
            confirmations=[e for e in before["events"] if e["kind"]=="held-confirmation-native-complete"]
            need(len(confirmations)==1 and confirmations[0]["origin"]==old_doc and p.locator("#status.ready").count()==0,
                 "require one withheld native readonly completion and an unready first document")
            # Genuine same-tab refresh before recovery is ready. No reseed or
            # hold reinsertion; the ready-live reload remains a different case.
            p.goto(BOOT,wait_until="domcontentloaded");p.locator("#status.ready").wait_for(timeout=8500)
            resumed=p.evaluate(READ)
            new_doc=p.evaluate("performance.timeOrigin")
            need(new_doc!=old_doc and resumed["blocked"] and resumed["slot"]==B
                 and resumed["envelope"]==before["envelope"] and resumed["durable"]==A,
                 "controlled reopen needs exact compact hold and unchanged durable predecessor")
            transit=resumed["events"][len(before["events"]):]
            need(any(e["kind"]=="browser-pagehide" and e["origin"]==old_doc and e["persisted"] is False for e in transit),
                 "the unready first document's trusted browser pagehide was not observed")
            need(not any(e["kind"]!="browser-pagehide" for e in transit),
                 "unexpected write, duplicate promotion or reused latch during the transition")
            reopen_control={"kind":"controlled-refresh-before-recovery-ready","firstDocumentReady":False,
                            "nativeReadonlyCompleted":True,"firstTrustedPagehide":True,
                            "reinsertedHold":False,"heldBefore":before["envelope"],"heldAfterReload":resumed["envelope"],
                            "durableBefore":before["durable"],"durableAfterReload":resumed["durable"]}
            before=resumed
        p.wait_for_function("(a)=>{const f="+CLOCK+";const v=f();return v!==null && v>a;}",arg=A["minute"],timeout=4000)
        observed=p.evaluate(CLOCK)
        need(A["minute"]<observed<B["minute"] and p.evaluate("performance.now()")<11500,"real clock did not provide an earlier active state without periodic autosave overlap")
        origin=p.evaluate("performance.timeOrigin")
        p.goto(WITNESS,wait_until="domcontentloaded")
        after=p.evaluate(READ)
        need(any(v["kind"]=="browser-pagehide" and v["origin"]==origin for v in after["events"]),"trusted document exit was not observed")
        if index:
            need(after["blocked"] and after["slot"]==B and after["envelope"]==before["envelope"],"candidate dropped or replaced the exact held record")
        else:
            slot=after["slot"]
            need(not after["blocked"] and slot is not None and slot["seed"]==SEED
                 and A["minute"]<slot["minute"]<B["minute"] and slot["sha"]!=B["sha"],"base did not reproduce older sidecar replacement")
        need(served==pinned and not errors and not denied,"missing exact bundle, page errors, or external requests")
        print(json.dumps({"stage":"PRESERVED" if index else "REPLACED_OLDER","case":kind,"setup":setup,
                          "observedBeforeExit":observed,"sidecarAfter":after["slot"],"durableObservedAfter":after["durable"],
                          "eventsAfterPreExitRead":after["events"][len(before["events"]):],
                          "reopenControl":reopen_control,
                          "scope":"trusted pagehide + exact same-tab sidecar; controlled reopen before recovery ready, not previously-ready reload; no claim about unobserved exit writes or real devices"},ensure_ascii=False),flush=True)
        return {'setup':setup,'exactInitialHold':None if reopen_control is None else reopen_control['heldBefore']}
    finally: ctx.close()
def preflight(d):
    # Read the same published JS/WASM and execute only the short fixture generator without Chromium.
    runtime(d,CORE,WASM)
    node=r"""import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
globalThis.window=globalThis;globalThis.document={currentScript:null};
const d=process.argv[1], js=await readFile(d+'/lifelens_core.js'), wasm=await readFile(d+'/lifelens_core.wasm');
const {default:factory}=await import('data:text/javascript;base64,'+js.toString('base64'));
const rows=await (GEN)(factory,wasm,'27');
for(const r of rows){const b=Buffer.from(r.snapshotBase64,'base64');console.log(JSON.stringify({format:b.readUInt32LE(8),seed:r.worldSeed,minute:r.minute,bytes:b.length,sha:createHash('sha256').update(b).digest('hex'),browser:false,kind:'generated v8; controlled start, no upload'}));}
""".replace("(GEN)","("+GEN+")")
    subprocess.run(["node","--input-type=module","-e",node,str(d)],check=True)
def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument("--base",type=Path);a.add_argument("--candidate",type=Path);a.add_argument("--chrome",type=Path)
    a.add_argument("--preflight-runtime",type=Path);a.add_argument("--include-reopen",action="store_true")
    args=a.parse_args()
    for js in (GEN,HOOK,READ,SETUP,IO,CLOCK):
        subprocess.run(["node","--check"],input="("+js+")",text=True,check=True)
    if args.preflight_runtime:preflight(args.preflight_runtime)
    print(json.dumps({"stage":"SOURCE_CHECK_PASS","base":BASE,"candidate":CANDIDATE,"pages":PAGES,"core":CORE,"browser":False}),flush=True)
    if not any((args.base,args.candidate,args.chrome)):return
    need(all((args.base,args.candidate,args.chrome)),"requires both separate built checkouts and a normal Chrome executable")
    need(subprocess.check_output(["node","--version"],text=True).strip()=="v24.22.3","use the exact workflow Node")
    b,c=args.base.resolve(strict=True),args.candidate.resolve(strict=True)
    prepared=[pins(b,0),pins(c,1)];stage=stager(b)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path=str(args.chrome.resolve(strict=True)),headless=True,chromium_sandbox=True,args=["--disable-background-networking"])
        try:
            sandbox(browser); print(json.dumps({"stage":"NORMAL_SANDBOX","browser":browser.version}),flush=True)
            for kind in (["first","reopen"] if args.include_reopen else ["first"]):
                # Shared past save metadata only for this controlled input;
                # the real progression and pagehide clocks are not mocked.
                fixture_wall=int(time.time()*1000)-120000 if kind=="reopen" else None
                a,b=(arm(browser,*data,stage,i,kind,fixture_wall) for i,data in enumerate(prepared))
                need(a==b,"fresh Core inputs or exact initial compact hold differed between arms")
            print(json.dumps({"stage":"BROWSER_GATE_PASS","publicSite":False}),flush=True)
        finally:browser.close()
if __name__=="__main__":
    try:main()
    except Exception as exc:
        print(json.dumps({"stage":"STOPPED","reason":str(exc) if type(exc) is RuntimeError else type(exc).__name__}),flush=True)
        raise SystemExit(1)
