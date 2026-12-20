#!/usr/bin/env python3
"""D17 #1573 exact LifeLens normal mobile Chromium: natural death, no false old or duplicated event."""
import argparse
import base64
from datetime import datetime,timedelta,timezone
import hashlib
import json
from pathlib import Path
import re
from time import monotonic,sleep
from urllib.parse import urljoin,urlsplit

PINS = {
  "pages": "46f4c9e4aca2749edf385b7a79624e2304e113bd",
  "core": "e79ea98dc8fe2aeced74cd89995a214d728b18d9",
  "reference": "3930e399ba382917799cf55b2709518bb4694708",
  "referenceTree": "28251029e74abfd68740d2de55135525a85cdff8",
  "candidate": "986dac26281c8deeb3a5e9862970dbcda0bbb599",
  "candidateTree": "526b73239f370b1ddfe9ad12c1f9349e64797022",
  "referencePagesEntrySha256": "82cfa61f6c548510d4d5b15051f78d2d65fe76a8711b3aaa9b87c652809d6d18",
  "loader": "d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642",
  "wasm": "5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7",
}
FIXTURES = {
    "2": ("2","Hyunwoo","현우","Drink",22320,
          (352616,"67942693403ebc1b28eba16dcbb8280208cc8dbead3055765b07f49ab4b49080"),
          (352245,"aa31b9992e61ca4cce6e0a9578797b97b21d6d7a5772b475cee91ce195b82b41"),
          (357429,"86b825108a27e63aea740edecc6160b23eb358637aa0d4d0b2eb4fcbaca010e3")),
    "874213955": ("3","Jia","지아","UseToilet",81360,
          (1084291,"4eb3b02a9089f8cbf7e5d56213b245deea17e4b146fb8804d9f4648bbfce6413"),
          (1084010,"bcd3e73dfeb67b02ad02ecb3f9e56eef5f16d26ba5000ddb1c4bd25bf9e30351"),
          (1086362,"dbd932a1101c0299ce2223aeeeea34d5e32bcc80a1d7ec52aac5a23ab14a4ae2")),
}
FIXED_WALL_TIME=datetime(2026,12,20,12,tzinfo=timezone.utc)
ONE_SIM_MINUTE_WALL_MS=84



def check(condition, message):
    if not condition:
        raise AssertionError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def clock_label(minute):
    day, minutes = divmod(minute, 1440)
    hour, minutes = divmod(minutes, 60)
    return f"{day + 1}일차 · {hour:02d}:{minutes:02d}"


def stem_url(url):
    parsed = urlsplit(url)
    if (parsed.scheme not in {"http", "https"} or
        parsed.hostname not in {"localhost", "127.0.0.1", "::1"} or
        parsed.username or parsed.password or parsed.query or parsed.fragment):
        raise ValueError("Only disposable loopback preview URLs, without query/fragment, are allowed")
    return url.rstrip("/") + "/"


def origin(url):
    parsed = urlsplit(url)
    return parsed.scheme, parsed.hostname, parsed.port





def validate_manifest(path):
    m = json.loads(path.read_text())
    check(m["pins"] == PINS and m["scope"] == "fresh public Core natural cases, no user data",
          "wrong immutable inputs or provenance")
    check([m["database"],m["version"],m["store"],m["key"]] ==
          ["LifeLensContinuingWorld",1,"checkpoints","active-world"], "unexpected IndexedDB schema")
    cases = {spec["seed"]:spec for spec in m["cases"]}
    check(len(m["cases"]) == 2 and set(cases)==set(FIXTURES), "wrong or duplicate natural seeds")
    for seed,spec in cases.items():
        actor,name,ko,activity,minute,pre,one,day = FIXTURES[seed]
        check((spec["actor"],spec["name"],spec["nameKo"],spec["activity"],spec["deathMinute"]) ==
              (actor,name,ko,activity,minute) and spec["chunkedEqualsContinuous"] is True and
              spec["doubleReopenBytes"] is True, "wrong tracked person or missing replay equivalence")
        p,s,d = (spec[k] for k in ("predecessor","step","skip"))
        for row, tag, minute0, pinned, lives, deaths in (
            (p,"predecessor",minute-1,pre,4,0),(s,"one-minute",minute,one,3,1),
            (d,"one-day",minute-1+1440,day,3,1)):
            check((row["tag"],row["actor"],row["seed"],row["minute"],row["bytes"],row["sha256"],
                   row["residentsLiving"],row["residentsDeceased"]) ==
                  (tag,actor,seed,minute0,*pinned,lives,deaths), f"wrong {seed} checkpoint")
            check(len(row["livingIds"]) == len(set(row["livingIds"])) == lives and
                  (actor in row["livingIds"]) == (lives==4), f"wrong {seed} living IDs")
        check(p["selectedActor"]["alive"] is True and p["selectedActor"]["name"] == name and
              p["selectedActor"]["activity"] == activity and p["selectedActor"]["active"] is True
              and p["deaths"] == [], f"wrong {seed} predecessor activity or known history")
        expected_death = [{"actor":actor,"name":name,"nameKo":ko,"minute":minute,"hasDeathEvent":True}]
        for after in (s,d):
            check(after["deaths"]==expected_death and after["selectedActor"]["alive"] is False
                  and after["selectedActor"]["active"] is False,"unexpected Core death identity/history or action")
        check(p["file"]==f"{seed}-predecessor.llsave", "not approved generated predecessor file")
        data=(path.parent / p["file"]).read_bytes()
        check((len(data),digest(data))==pre, "wrong isolated predecessor bytes")
    return cases


# Executed on the intercepted one-off blank same-origin fixture setup route only.
PRIME = """
async ({snapshotBase64, seed, minute}) => {
  if (location.pathname.split('/').pop() !== '__lifelens_fixture_bootstrap__.html')
    throw Error('Not the isolated bootstrap');
  if ((await indexedDB.databases()).some(d => d.name === 'LifeLensContinuingWorld'))
    throw Error('Refusing to replace existing browser world');
  return await new Promise((resolve, reject) => {
    const request = indexedDB.open('LifeLensContinuingWorld', 1);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Fresh IDB open blocked'));
    request.onupgradeneeded = () => request.result.createObjectStore('checkpoints', {keyPath:'key'});
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('checkpoints','readwrite');
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || Error('Fixture write failed')); };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.objectStore('checkpoints').add({key:'active-world',schemaVersion:1, worldSeed:seed, minute,
        savedAtWallMs:Math.floor(Date.now()), snapshotBase64, earthOrigin:null});
    };
  });
}
"""

READ = """
async () => {
  if (!(await indexedDB.databases()).some(d => d.name === 'LifeLensContinuingWorld' && d.version === 1))
    throw Error('Original QA DB not present');
  return await new Promise((resolve,reject) => {
    const r=indexedDB.open('LifeLensContinuingWorld',1);
    r.onerror=()=>reject(r.error);
    r.onupgradeneeded=()=>{r.transaction.abort();reject(Error('Unexpected IDB upgrade'));};
    r.onsuccess=()=>{
      const db=r.result,tx=db.transaction('checkpoints','readonly'),q=tx.objectStore('checkpoints').get('active-world');
      tx.onerror=tx.onabort=()=>{db.close();reject(tx.error || Error('Cannot read the saved QA world'));};
      tx.oncomplete=()=>{db.close();resolve(q.result||null);};
    };
  });
}
"""

# Accept only an actual hit on the real DOM node, not hidden matching strings.
VISIBLE = """
el => {
  const r=el.getBoundingClientRect();
  const x=r.left+r.width/2,y=r.top+r.height/2;
  return x>=0 && x<innerWidth && y>=0 && y<innerHeight && el.contains(document.elementFromPoint(x,y));
}
"""


def check_saved_row(row, fixture, stage):
    safe_metadata = None if row is None else {
        key: row.get(key) for key in ("schemaVersion", "key", "earthOrigin", "worldSeed", "minute", "savedAtWallMs")
    }
    check(row and row["schemaVersion"] == 1 and row["key"] == "active-world"
          and row["earthOrigin"] is None and row["worldSeed"] == fixture["seed"]
          and row["minute"] == fixture["minute"],
          f"{stage}: wrong IDB metadata expected seed={fixture['seed']} minute={fixture['minute']}: {safe_metadata}")
    data = base64.b64decode(row["snapshotBase64"], validate=True)
    sha = digest(data)
    check((len(data), sha) == (fixture["bytes"], fixture["sha256"]),
          f"{stage}: actual IndexedDB bytes differ: bytes={len(data)} sha256={sha}")
    return {"seed": row["worldSeed"], "minute": row["minute"], "sha256": sha,
            "bytes": len(data), "savedAtWallMs": row["savedAtWallMs"]}


def readonly_check(page, fixture):
    return check_saved_row(page.evaluate(READ), fixture, "visible UI checkpoint")


BOUNDED_READ = """
async milliseconds => {
  let timer;
  try {
    return await Promise.race([
      (""" + READ + """)(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Readonly IDB poll deadline')), milliseconds);
      }),
    ]);
  } finally { clearTimeout(timer); }
}
"""


def wait_for_durable_next_checkpoint(page, pending, paid, initial_save):
    # Playwright 1.62 wait_for_function treats the Promise object from an
    # async predicate as truthy before the IDB request result is known.
    # Await actual row clones, using a monotonic wall deadline.
    start = monotonic()
    deadline = start + 32.0
    polls = 0
    last_minute = None
    while (remaining := deadline - monotonic()) > 0:
        row = page.evaluate(BOUNDED_READ, max(1, int(remaining * 1000)))
        polls += 1
        last_minute = row.get("minute") if row else None
        if monotonic() >= deadline:
            break
        if last_minute == paid["minute"]:
            result = check_saved_row(row, paid, "first observed durable successor checkpoint")
            check(result["savedAtWallMs"] > initial_save["savedAtWallMs"],
                  "successor row did not prove a later durable write")
            return result, {"reads":polls, "elapsedMs":round((monotonic()-start)*1000),
                            "budgetMs":32000, "firstObservedSuccessorWrite":True}
        check_saved_row(row, pending, "durable predecessor checkpoint while polling")
        sleep(max(0.0, min(0.45, deadline - monotonic())))
    raise AssertionError(f"durable successor IDB checkpoint absent after 32s; expected m{paid['minute']}, "
                         f"last read minute={last_minute}, readonly reads={polls}")


def glyph_check(cdp, selector):
    root = cdp.send("DOM.getDocument", {"depth": 0})["root"]["nodeId"]
    node = cdp.send("DOM.querySelector", {"nodeId": root, "selector": selector})["nodeId"]
    check(node > 0, "status glyph target missing")
    fonts = cdp.send("CSS.getPlatformFontsForNode", {"nodeId": node}).get("fonts", [])
    detail = [{key: row.get(key) for key in ("familyName", "postScriptName", "glyphCount")} for row in fonts]
    check(any(int(row.get("glyphCount") or 0) > 0 and
              re.search(r'(?:notosans(?:mono)?cjkkr|noto\s*sans\s*(?:mono\s*)?cjk\s*kr|notosanskr|noto\s*sans\s*kr)',
                        f"{row.get('familyName')} {row.get('postScriptName')}", flags=re.I)
              for row in detail), "no actual installed Korean Noto font rendered the status")
    return detail


def check_entry(page, response, required_hash):
    check(response and response.ok, "main app HTML load failed")
    entries = page.locator('script[type="module"][src]').evaluate_all("(els) => els.map(n => n.src)")
    # Extra script modules are allowed only if exactly one observed entry hash matches.
    check(entries, "no built Web module entry found")
    check(re.fullmatch(r'[0-9a-f]{64}', required_hash), 'invalid entry hash')
    return entries




def step_once_through_real_ui(page, expect, pending, paid):
    # Confirm a real pending save. No direct WASM calls, app state writes
    # or forced DOM during this episode.
    check(pending["minute"] + 1 == paid["minute"], "transition must be exactly one minute")
    clock = page.locator("#timeLabel")
    expect(clock).to_have_text(clock_label(pending["minute"]))
    initial_save = readonly_check(page, pending)
    nav = page.get_by_role("navigation", name="주요 관찰 메뉴")
    opened = page.locator("dialog.mobile-modal-backdrop[open]")
    nav.get_by_role("button", name="메뉴", exact=True).tap()
    opened.locator(".mobile-menu-grid button").filter(has_text="월드 설정").tap()
    one = opened.locator('button[title="관찰"]')
    one.tap()
    expect(one).to_have_attribute("aria-pressed", "true")
    page.clock.set_fixed_time(FIXED_WALL_TIME + timedelta(milliseconds=ONE_SIM_MINUTE_WALL_MS))
    expect(clock).to_have_text(clock_label(paid["minute"]))
    pause = opened.locator('button[title="일시정지"]')
    pause.tap()
    expect(pause).to_have_attribute("aria-pressed", "true")
    opened.get_by_role("button", name="팝업 닫기", exact=True).tap()
    # Wait for the existing app's 15s autosave. No manual IDB writes.
    settled_save, poll = wait_for_durable_next_checkpoint(page, pending, paid, initial_save)
    expect(clock).to_have_text(clock_label(paid["minute"]))
    return {"pending":initial_save, "savedSuccessor":settled_save, "observedAdvanceMinutes":1,
            "successorSnapshotMatchesExactCoreBytes":True, "durablePoll":poll}





def mobile_dialog(page, expect, area):
    nav = page.get_by_role("navigation", name="주요 관찰 메뉴")
    opened = page.locator("dialog.mobile-modal-backdrop[open]")
    nav.get_by_role("button", name="메뉴", exact=True).tap()
    expect(opened).to_be_visible()
    opened.locator(".mobile-menu-grid button").filter(has_text=area).tap()
    return opened


def close_dialog(opened):
    opened.get_by_role("button", name="팝업 닫기", exact=True).tap()


def pause_ui(page, expect, minute):
    expect(page.locator("#timeLabel")).to_have_text(clock_label(minute))
    opened = mobile_dialog(page,expect,"월드 설정")
    pause = opened.locator('button[title="일시정지"]')
    pause.tap()
    expect(pause).to_have_attribute("aria-pressed","true")
    close_dialog(opened)
    expect(page.locator("#timeLabel")).to_have_text(clock_label(minute))


def screenshot(page, path):
    page.screenshot(path=str(path), animations="disabled", caret="hide", timeout=5000)
    return {"png":path.name,"sha256":digest(path.read_bytes())}


def roster_for_actor(page, expect, spec, checkpoint, select=False):
    opened=mobile_dialog(page,expect,"주민")
    listbox=opened.locator("#residentList")
    cards=listbox.locator("button.resident-card-button")
    expect(cards).to_have_count(checkpoint["residentsLiving"])
    name=spec["nameKo"]
    actor=cards.filter(has=page.get_by_text(name,exact=True))
    observed_count=cards.count()
    expect(actor).to_have_count(1 if select else 0)
    if select:
        actor.tap()
        expect(opened).to_have_count(0)
        focus=page.locator('.mobile-resident-observation[aria-label="선택한 주민"]')
        expect(focus.locator("strong")).to_have_text(name)
        expect(focus.locator("p").first).to_be_visible()
        core_action=checkpoint["selectedActor"]["activity"]
        label=focus.locator("p").first.inner_text()
        words={"Drink":r"마시|음수","UseToilet":r"용변|화장실|위생 장소|배설"}
        check(re.search(words[core_action],label) is not None,
              f"living actor did not display the Core's actual action {core_action}: {label!r}")
        return {"rosterCount":observed_count,"selectedLabel":label,"corePredecessorAction":core_action}
    close_dialog(opened)
    expect(page.locator('.mobile-resident-observation').get_by_text(name,exact=True)).to_have_count(0)
    return {"rosterCount":observed_count,"deadActorInLivingList":False,
            "deadActorSelected":False}


def inspect_notice(page,expect,cdp,spec,arm,stage,out,mode):
    opened=mobile_dialog(page,expect,"최근 관찰")
    box=opened.locator(".observation-feed-panel")
    expect(box).to_be_visible()
    phrase=spec["nameKo"]+"가 사망함"
    exact_text=box.get_by_text(phrase,exact=True)
    want = 1 if arm=="candidate" and stage=="live" else 0
    expect(exact_text).to_have_count(want)
    result={"ui":"mobile recent-observation journal","exactTitle":phrase,"exactCount":want}
    if want:
        notice=box.locator(".observation-event").filter(has=page.get_by_text(phrase,exact=True))
        expect(notice).to_have_count(1)
        expect(notice.locator(".observation-kind")).to_have_text("생애")
        expect(notice.locator(".observation-event-heading small")).to_have_text(clock_label(spec["deathMinute"]))
        expect(exact_text).to_be_visible()
        exact_text.scroll_into_view_if_needed()
        check(exact_text.evaluate(VISIBLE), "observed death label covered or outside actual viewport")
        # Query the exact visible rendered node, never a CSS/DOM rewrite.
        index=notice.evaluate("(n) => Array.from(n.parentElement.children).indexOf(n)+1")
        result["fonts"]=glyph_check(cdp,f"dialog.mobile-modal-backdrop[open] .observation-feed-panel > :nth-child({index}) > strong")
        result["originalEventMinute"]=spec["deathMinute"]
    file=out/f"{arm}-seed{spec['seed']}-{mode}-{stage}-journal.png"
    result["screenshot"]=screenshot(page,file)
    close_dialog(opened)
    return result


def one_day_through_real_ui(page,expect,spec,initial,proof_callback,out,arm):
    before,after=spec["predecessor"],spec["skip"]
    clock=page.locator("#timeLabel")
    check(after["minute"]==before["minute"]+1440,"one-day checkpoint incorrect")
    expect(clock).to_have_text(clock_label(before["minute"]))
    opened=mobile_dialog(page,expect,"월드 설정")
    expect(opened.locator('button[title="일시정지"]')).to_have_attribute("aria-pressed","true")
    # Keep the app paused and advance only Date for distinguishing its own durable save.
    # Time is advanced solely by the existing product one-day action, not a clock time jump.
    page.clock.set_fixed_time(FIXED_WALL_TIME+timedelta(milliseconds=ONE_SIM_MINUTE_WALL_MS))
    expect(clock).to_have_text(clock_label(before["minute"]))
    fast=opened.locator(".fast-forward-control")
    fast.get_by_role("spinbutton",name="건너뛸 일수",exact=True).fill("1")
    fast.get_by_role("button",name="이만큼 진행",exact=True).tap()
    summary=fast.locator(".fast-forward-summary")
    expect(summary.get_by_text("1일 진행 완료",exact=True)).to_be_visible(timeout=120000)
    expect(clock).to_have_text(clock_label(after["minute"]))
    expected=spec["nameKo"]
    deaths=summary.locator(".fast-forward-change-group").filter(has=page.get_by_role("heading",name="사망한 주민",exact=True))
    expect(deaths.locator(".fast-forward-chips > span")).to_have_count(1)
    shown=deaths.get_by_text(expected,exact=True)
    expect(shown).to_be_visible()
    shown.scroll_into_view_if_needed()
    check(shown.evaluate(VISIBLE),"game's one-day summary is not visually readable")
    proof_callback("one-day-ui-summary",{"expectedOneDay":True,"name":expected,
        "differentUiFromRecentObservation":True, "before":before["minute"],"after":after["minute"],
        "screenshot":screenshot(page,out/f"{arm}-seed{spec['seed']}-skip-summary.png")})
    summary.get_by_role("button",name="건너뛰기 결과 닫기",exact=True).tap()
    close_dialog(opened)
    saved,poll=wait_for_durable_next_checkpoint(page,before,after,initial)
    expect(clock).to_have_text(clock_label(after["minute"]))
    return {"pending":initial,"savedSuccessor":saved,"observedAdvanceMinutes":1440,"durablePoll":poll}


def verify_sandbox(browser,out):
    api = browser.new_browser_cdp_session()
    try:
        ids = [int(item["id"]) for item in api.send("SystemInfo.getProcessInfo")["processInfo"] if item["type"] == "browser"]
        check(len(ids) == 1 and ids[0] > 1, "one pinned local browser process required")
        args_seen = (Path("/proc") / str(ids[0]) / "cmdline").read_bytes().decode("utf-8").split("\x00")
        check(not any(x == "--no-sandbox" or x == "--disable-setuid-sandbox" or x == "--disable-namespace-sandbox" or x == "--disable-seccomp-filter-sandbox" for x in args_seen), "Chromium security sandbox flags disabled")
        security = browser.new_page()
        try:
            security.goto("chrome://sandbox", wait_until="load")
            table = security.locator("body").inner_text()
            check(any(line.strip() == "You are adequately sandboxed." for line in table.splitlines()), "Chrome sandbox status was not verified")
            (out/"sandbox-status.txt").write_text(table)
        finally:
            security.close()
    finally:
        api.detach()



def verify_resources(responses, page, entry_hash, entries, allowed_origin, record):
    asset_names={"lifelens_core.js":"loader","lifelens_core.wasm":"wasm"}
    observed, verified_entry = {}, []
    for item in responses:
        name=urlsplit(item.url).path.rsplit("/",1)[-1]
        if name in asset_names:
            k=asset_names[name]
            check(item.ok and origin(item.url)==allowed_origin and digest(item.body())==PINS[k],
                  f"wrong or unapproved runtime {name}")
            observed[k]=PINS[k]
        if item.url in entries and item.ok and digest(item.body())==entry_hash:
            verified_entry.append(item.url)
        if origin(item.url)==allowed_origin and item.status>=400:
            record("http-status",{"path":urlsplit(item.url).path,"status":item.status})
    check(set(observed)=={"loader","wasm"},"both exact Core assets were not read in the browser")
    check(len(set(verified_entry))==1,"no unique actual browser entry matching the pinned build")
    return {"entry":urlsplit(verified_entry[0]).path,"entrySha256":entry_hash,"runtime":observed,"url":page.url}


def run_case(browser,expect,url,entry_hash,arm,spec,mode,fixture_dir,out,diagnostics,partial):
    context=browser.new_context(viewport={"width":390,"height":844},device_scale_factor=1,
        is_mobile=True,has_touch=True,locale="ko-KR",timezone_id="Asia/Seoul",service_workers="block")
    where={"arm":arm,"seed":spec["seed"],"mode":mode,"stage":"opening"}
    evidence={}
    def remember(name,data):
        evidence[name]=data
        partial.append({**where,"checkpoint":name,**data})
    def raw_diag(kind,data):
        diagnostics.append({**where,"kind":kind,"receivedAtUtc":datetime.now(timezone.utc).isoformat(),**data})
    page=None
    try:
        context.set_default_timeout(16000)
        bootstrap=urljoin(url,"__lifelens_fixture_bootstrap__.html")
        allowed_origin=origin(url)
        def route_request(route):
            req=route.request
            if req.url==bootstrap:
                route.fulfill(status=200,content_type="text/html",body="<!doctype html><title>Isolated QA setup</title>")
            elif origin(req.url)==allowed_origin:
                route.continue_()
            else:
                raw_diag("outside-origin",{"url":req.url})
                route.abort("blockedbyclient")
        context.route("**/*",route_request)
        page=context.new_page()
        responses=[]
        def record_console(msg):
            if msg.type in ("warning","error"):
                loc = msg.location or {}
                raw_diag("console",{"level":msg.type,"text":msg.text,
                    "script":loc.get("url"),"lineZeroBased":loc.get("lineNumber"),"columnZeroBased":loc.get("columnNumber")})
        page.on("console",record_console)
        page.on("pageerror",lambda exc:raw_diag("pageerror",{"text":str(exc)}))
        page.on("requestfailed",lambda req:raw_diag("requestfailed",{"url":req.url,"failure":req.failure}))
        page.on("response",lambda response:responses.append(response))
        cdp=context.new_cdp_session(page)
        cdp.send("DOM.enable")
        cdp.send("CSS.enable")
        cdp.send("Network.enable")
        cdp.send("Network.setCacheDisabled",{"cacheDisabled":True})
        page.clock.set_fixed_time(FIXED_WALL_TIME)
        check(page.goto(bootstrap,wait_until="load").ok,"fresh loopback setup failed")
        p=spec["predecessor"]
        data=base64.b64encode((fixture_dir/p["file"]).read_bytes()).decode("ascii")
        check(page.evaluate(PRIME,{"snapshotBase64":data,"seed":p["seed"],"minute":p["minute"]}),
              "fresh no-overwrite fixture setup failed")
        del data
        before_responses=len(responses)
        where["stage"]="predecessor"
        response=page.goto(url+"?view=2.5d",wait_until="domcontentloaded")
        entries=check_entry(page,response,entry_hash)
        expect(page.locator("section.field-observer-world")).to_be_visible()
        expect(page.locator("#worldCanvas")).to_be_visible()
        pause_ui(page,expect,p["minute"])
        initial=readonly_check(page,p)
        remember("originalPredecessor",initial)
        remember("predecessorNoGhost",inspect_notice(page,expect,cdp,spec,arm,"predecessor",out,mode))
        remember("actualLivingActor",roster_for_actor(page,expect,spec,p,select=True))
        remember("predecessorSelectedScreenshot",screenshot(page,out/f"{arm}-seed{spec['seed']}-{mode}-predecessor-selected.png"))
        where["stage"]="live"
        if mode=="step":
            transition=step_once_through_real_ui(page,expect,p,spec["step"])
        else:
            transition=one_day_through_real_ui(page,expect,spec,initial,remember,out,arm)
        remember("actualDurableTransition",transition)
        post=spec[mode]
        remember("liveAfterNoDeadSelection",roster_for_actor(page,expect,spec,post))
        remember("actualObservation",inspect_notice(page,expect,cdp,spec,arm,"live",out,mode))
        # Reopening the journal in the same live page must not duplicate the event.
        remember("liveJournalOpenAgain",inspect_notice(page,expect,cdp,spec,arm,"live",out,mode+"-again"))
        remember("liveResourceProof",verify_resources(responses[before_responses:],page,entry_hash,entries,allowed_origin,raw_diag))
        check(readonly_check(page,post)["sha256"]==transition["savedSuccessor"]["sha256"],"post-observation save changed bytes")
        before_responses=len(responses)
        where["stage"]="reload"
        response=page.reload(wait_until="domcontentloaded")
        entries=check_entry(page,response,entry_hash)
        expect(page.locator("section.field-observer-world")).to_be_visible()
        pause_ui(page,expect,post["minute"])
        remember("restoredDurableRow",readonly_check(page,post))
        remember("restoredNoDeadSelection",roster_for_actor(page,expect,spec,post))
        remember("restoredNoRebroadcast",inspect_notice(page,expect,cdp,spec,arm,"reload",out,mode))
        remember("reloadResourceProof",verify_resources(responses[before_responses:],page,entry_hash,entries,allowed_origin,raw_diag))
        check(readonly_check(page,post)["sha256"]==transition["savedSuccessor"]["sha256"],"reload changed durable bytes")
        return {**where,"scope":"naturally reached checkpoints, controlled fresh loopback restore","evidence":evidence}
    except Exception:
        if page is not None:
            try:
                remember("failureScreenshot",screenshot(page,out/f"{arm}-seed{spec['seed']}-{mode}-{where['stage']}-failure.png"))
            except Exception:
                pass
        raise
    finally:
        context.close()


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--manifest",type=Path,required=True)
    ap.add_argument("--lint-fixtures",action="store_true")
    ap.add_argument("--reference-url")
    ap.add_argument("--candidate-url")
    ap.add_argument("--reference-entry-sha256")
    ap.add_argument("--candidate-entry-sha256")
    ap.add_argument("--browser",type=Path)
    ap.add_argument("--out",type=Path)
    args=ap.parse_args()
    cases=validate_manifest(args.manifest)
    if args.lint_fixtures:
        print(json.dumps({"scope":"input provenance and exact bytes only; Chromium not launched",
                          "naturalSeeds":list(cases),"pins":PINS},ensure_ascii=False))
        return
    check(all((args.browser,args.out,args.reference_url,args.candidate_url,
               args.reference_entry_sha256,args.candidate_entry_sha256)),
          "normal browser, fresh evidence directory, two exact loopback builds and hashes required")
    urls={"reference":stem_url(args.reference_url),"candidate":stem_url(args.candidate_url)}
    check(origin(urls["reference"])!=origin(urls["candidate"]),"each build requires a separate loopback origin")
    hashes={"reference":args.reference_entry_sha256,"candidate":args.candidate_entry_sha256}
    check(all(re.fullmatch("[0-9a-f]{64}",h) for h in hashes.values()) and
          hashes["reference"]==PINS["referencePagesEntrySha256"] and len(set(hashes.values()))==2,
          "unverified/identical build entries or reference bytes differ from deployed Pages")
    check(args.browser.is_file(),"browser binary absent")
    args.out.mkdir()
    from playwright.sync_api import sync_playwright,expect
    results,failures,diagnostics,partial=[],[],[],[]
    version=None
    try:
        with sync_playwright() as automation:
            browser=automation.chromium.launch(executable_path=str(args.browser),chromium_sandbox=True,headless=True)
            try:
                version=browser.version
                verify_sandbox(browser,args.out)
                for arm in ("reference","candidate"):
                    for spec in cases.values():
                        for mode in ("step","skip"):
                            try:
                                results.append(run_case(browser,expect,urls[arm],hashes[arm],arm,
                                    spec,mode,args.manifest.parent,args.out,diagnostics,partial))
                            except Exception as exc:
                                failures.append({"arm":arm,"seed":spec["seed"],"mode":mode,"failure":str(exc)})
            finally:
                browser.close()
    except Exception as exc:
        failures.append({"failure":str(exc),"stage":"Chromium launch/sandbox verification"})
    if diagnostics:
        failures.append({"stage":"browser diagnostics","failure":f"{len(diagnostics)} diagnostics; none excluded"})
    report={"scope":"isolated real 390x844 Chromium, not public live browser/physical phone",
            "pins":PINS,"version":version,"viewport":[390,844],"nativeTouch":True,
            "expectedScenarios":8,"actualScenarios":results,"partialCheckpoints":partial,
            "gatesFailed":failures,"rawDiagnostics":diagnostics,
            "acceptancePassed":not failures and len(results)==8}
    (args.out/"probe-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(json.dumps({"expected":8,"observed":len(results),"errors":len(diagnostics),
                      "failures":len(failures),"acceptancePassed":report["acceptancePassed"]},ensure_ascii=False))
    if not report["acceptancePassed"]:
        raise SystemExit(1)

if __name__=="__main__":
    main()

