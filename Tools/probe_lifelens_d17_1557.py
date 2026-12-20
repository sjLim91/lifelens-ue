#!/usr/bin/env python3
"""LifeLens #1557, normal local Chromium against exact source builds, no save uploads."""
import argparse
import base64
from collections import Counter
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
from time import monotonic, sleep
from urllib.parse import urljoin, urlsplit


PINS = {
    "pages": "2752aefe36da4dc6e332e9288717dbf73337d3b0",
    "core": "e79ea98dc8fe2aeced74cd89995a214d728b18d9",
    "reference": "6b4faf5949f4298e1c22b488a7ccf01e284bbacd",
    "candidate": "f1e426a82e28c4eee1a51da3d789e0b1b908447d",
    "loader": "d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642",
    "wasm": "5a21656c426345d0fb33a432672470a3a385989d6c6ef88f309446bf4418f2a7",
}
FIXTURE_TABLE = {
    "delivery-pending": (841, "2", "민석"),
    "delivery-paid": (842, "2", "민석"),
    "store-pending": (6031, "1", "서준"),
    "store-paid": (6032, "1", "서준"),
    "alive-sleeping": (971280, "5", "예준"),
    "deceased": (972720, "5", "예준"),
}
NEEDED = tuple(FIXTURE_TABLE)[:4]
TERMINAL = tuple(FIXTURE_TABLE)[4:]
EXPECTED = {
    "delivery-pending": {
        "reference": "원시 저장소에 나무 자재 전달 중",
        "candidate": "원시 저장소 납품 지점 근처 · 나무 자재",
        "forbids": "건설 자재 납품 완료",
    },
    "delivery-paid": {"both": "건설 자재 납품 완료 · 나무 1개"},
    "store-pending": {
        "reference": "공동 저장소에 식물성 먹거리 보관하는 중",
        "candidate": "공동 저장소에 식물성 먹거리 보관 시도 중",
        "forbids": "보관함",
    },
    "store-paid": {"both": "공동 저장소에 식물성 먹거리 1개 보관함"},
    "alive-sleeping": {"both": "야외 취침 중", "historyDeath": False},
    "deceased": {"reference": "대기", "candidate": "사망", "historyDeath": True},
}
ASSET_NAMES = {"lifelens_core.js": "loader", "lifelens_core.wasm": "wasm"}
FIXED_WALL_TIME = datetime(2026, 12, 20, 12, tzinfo=timezone.utc)
# Source clock: 8 real min / baseline 4 / 1440 = 83 1/3 ms at 1x.
# One wall-time step while the actual 1x control is pressed; not a Core call.
ONE_SIM_MINUTE_WALL_MS = 84
KOREAN_DIAGNOSTIC_PREFIX = "[LifeLens 한글 UI] 번역 등록 누락:"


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


def expected(case, arm):
    labels = EXPECTED[case]
    return labels.get(arm, labels.get("both"))


def validate_manifest(path, allow_missing_death=False):
    manifest = json.loads(path.read_text())
    check(manifest["pins"] == PINS, "manifest does not pin the exact #1557 comparison")
    check([manifest["database"], manifest["version"], manifest["store"], manifest["key"]] ==
          ["LifeLensContinuingWorld", 1, "checkpoints", "active-world"], "unexpected IndexedDB schema")
    files = {item["tag"]: item for item in manifest["cases"]}
    allowed = set(FIXTURE_TABLE) if not allow_missing_death else set(NEEDED)
    check(len(files) == len(manifest["cases"]) and set(NEEDED) <= set(files) <= set(FIXTURE_TABLE)
          and allowed <= set(files), "missing/duplicate/unexpected fixture")
    check(not (bool(set(TERMINAL) & set(files)) and not set(TERMINAL) <= set(files)),
          "partial death case pair")
    for tag, item in files.items():
        minute, actor, _ = FIXTURE_TABLE[tag]
        check((item["minute"], item["actor"], item["seed"], item["generation"]) ==
              (minute, actor, "874213954", 4), f"{tag} wrong identity")
        check(item["expected"] == EXPECTED[tag], f"{tag} wrong acceptance labels")
        check(item["file"] == f"{tag}.llsave", f"{tag} not the generated fixture path")
        data = (path.parent / item["file"]).read_bytes()
        check((len(data), digest(data)) == (item["bytes"], item["sha256"]), f"{tag} bad fixture bytes")
    return files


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


def wait_for_durable_payment(page, pending, paid, initial_save):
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
            result = check_saved_row(row, paid, "first observed durable paid checkpoint")
            check(result["savedAtWallMs"] > initial_save["savedAtWallMs"],
                  "paid row did not prove a later durable write")
            return result, {"reads":polls, "elapsedMs":round((monotonic()-start)*1000),
                            "budgetMs":32000, "firstObservedPaidWrite":True}
        check_saved_row(row, pending, "pre-payment durable checkpoint while polling")
        sleep(max(0.0, min(0.45, deadline - monotonic())))
    raise AssertionError(f"durable paid IDB checkpoint absent after 32s; expected m{paid['minute']}, "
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


def inspect_ui(page, expect, cdp, spec, arm, screenshot, stage):
    tag, minute = spec["tag"], spec["minute"]
    _, _, name = FIXTURE_TABLE[tag]
    # A payment receipt is an in-memory observer cue, not durable state.
    restored_payment = tag.endswith("-paid") and stage == "reload"
    label = "대기" if restored_payment else expected(tag, arm)
    clock = page.locator("#timeLabel")
    expect(clock).to_have_text(clock_label(minute))
    expect(page.locator("section.field-observer-world")).to_be_visible()
    expect(page.locator("#worldCanvas")).to_be_visible()
    nav = page.get_by_role("navigation", name="주요 관찰 메뉴")
    opened = page.locator("dialog.mobile-modal-backdrop[open]")
    nav.get_by_role("button", name="메뉴", exact=True).tap()
    opened.locator(".mobile-menu-grid button").filter(has_text="월드 설정").tap()
    pause = opened.locator('button[title="일시정지"]')
    pause.tap()
    expect(pause).to_have_attribute("aria-pressed", "true")
    opened.get_by_role("button", name="팝업 닫기", exact=True).tap()
    expect(clock).to_have_text(clock_label(minute))
    before = readonly_check(page, spec)
    nav.get_by_role("button", name="주민", exact=True).tap()
    card = opened.locator("#residentList button.resident-card-button").filter(
        has=page.get_by_text(name, exact=True))
    expect(card).to_have_count(1)
    expect(card.locator(".resident-title > span")).to_have_text(
        ("여성" if spec["sex"] == "Female" else "남성") + " · " + label)
    card.tap()
    sel = 'aside.mobile-resident-observation[aria-label="선택한 주민"]'
    box = page.locator(sel)
    status = box.locator("div > p").first
    expect(box.locator("strong")).to_have_text(name)
    expect(status).to_have_text(label)
    expect(status).to_be_visible()
    check(status.evaluate(VISIBLE), "visible text is covered by another element")
    bad = EXPECTED[tag].get("forbids")
    if bad:
        expect(status).not_to_have_text(re.compile(re.escape(bad)))
    # Inspect the exact visible label's fonts, and capture only real viewport.
    fonts = glyph_check(cdp, sel + " > div > p:first-of-type")
    page.screenshot(path=str(screenshot), animations="disabled", caret="hide", timeout=15_000)
    box.get_by_role("button", name="상세 보기", exact=True).tap()
    detail = opened.locator("article.focused-life")
    expect(detail.locator(".focused-life-heading strong")).to_have_text(name)
    expect(detail.locator(".focused-life-activity > b")).to_have_text(label)
    if tag in TERMINAL:
        history = detail.locator("section.resident-life-history")
        death = history.locator("li").filter(has=page.get_by_text("사망", exact=True))
        expect(death).to_have_count(1 if EXPECTED[tag]["historyDeath"] else 0)
        if tag == "deceased":
            expect(death.locator("span").first).to_have_text(clock_label(minute))
        expect(detail.get_by_role("meter", name="수면 필요")).to_have_attribute(
            "aria-valuenow", "100" if tag == "deceased" else "83")
        expect(detail.get_by_text("질병·부상 단계 일반", exact=True)).to_have_count(1)
    cognition = detail.locator("details.cognitive-shadow-panel")
    cognition.locator(":scope > summary").tap()
    action = cognition.locator(":scope > p").filter(has_text=re.compile(r"^현재 실제 행동:")).locator("b")
    expect(action).to_be_visible()
    expect(action).to_have_text(label)
    expect(clock).to_have_text(clock_label(minute))
    after = readonly_check(page, spec)
    check(after["sha256"] == before["sha256"], "IDB changed during UI observations")
    return {"case": tag, "label": label, "realUiPause": True, "receiptAfterRestore": False if restored_payment else None, "fonts": fonts,
            "world": after, "pngSha256": digest(screenshot.read_bytes())}


def step_paid_once(page, expect, pending, paid):
    # Confirm a real pending save. No direct WASM calls, app state writes
    # or forced DOM during this episode.
    check(pending["minute"] + 1 == paid["minute"], "paid transition must be exactly one minute")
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
    settled_save, poll = wait_for_durable_payment(page, pending, paid, initial_save)
    expect(clock).to_have_text(clock_label(paid["minute"]))
    return {"pending":initial_save, "savedPaid":settled_save, "observedAdvanceMinutes":1,
            "paidSnapshotMatchesExactLedger":True, "durablePoll":poll}


def compare_localization_by_arm(console):
    cases = sorted({v["tag"] for v in console})
    comparisons = {}
    for tag in cases:
        sides = {}
        stages = {}
        for arm in ("reference", "candidate"):
            found = [v for v in console if v["arm"] == arm and v["tag"] == tag
                     and v["translationDiagnostic"]]
            signatures = Counter((v["level"], v["text"]) for v in found)
            sides[arm] = [{"level":level, "text":value, "count":count}
                          for (level,value),count in sorted(signatures.items())]
            stages[arm] = dict(Counter(v["stage"] for v in found))
        comparisons[tag] = {"reference":sides["reference"],"candidate":sides["candidate"],
                            "exactMessagesAndCountsEqual":sides["reference"]==sides["candidate"],
                            "observedStages":stages}
    return comparisons


def run_case(chrome, expect, app_base, entry_hash, arm, spec, fixture_dir, out, all_fixtures, console):
    context = chrome.new_context(viewport={"width":390,"height":844}, device_scale_factor=1,
                                 is_mobile=True, has_touch=True, locale="ko-KR",
                                 timezone_id="Asia/Seoul", service_workers="block")
    errors, bad_network, denied, resources, localized = [], [], [], [], []
    active_stage = "setup"
    try:
        context.set_default_timeout(13_000)
        bootstrap = urljoin(app_base, "__lifelens_fixture_bootstrap__.html")
        base_origin = origin(app_base)
        def route_request(route):
            req = route.request
            if req.url == bootstrap:
                route.fulfill(status=200, content_type="text/html", body="<!doctype html><title>Isolated QA setup</title>")
            elif origin(req.url) == base_origin:
                route.continue_()
            else:
                denied.append(req.url)
                route.abort("blockedbyclient")
        context.route("**/*", route_request)
        page = context.new_page()
        page.on("pageerror", lambda exc: errors.append("pageerror:" + str(exc)[:400]))
        def log_console(msg):
            if msg.type not in ("error", "warning"):
                return
            where = msg.location or {}
            url = str(where.get("url",""))
            loc = urlsplit(url)
            localized_message = msg.text.startswith(KOREAN_DIAGNOSTIC_PREFIX)
            item = {"arm":arm,"tag":spec["tag"],"stage":active_stage,
                    "level":msg.type,"text":msg.text,
                    "receivedAtUtc":datetime.now(timezone.utc).isoformat(),
                    "script":loc._replace(query="",fragment="").geturl() if url else None,
                    "lineZeroBased":where.get("lineNumber"),"columnZeroBased":where.get("columnNumber"),
                    "translationDiagnostic":localized_message}
            console.append(item)
            if localized_message:
                # Observe the remaining browser stages, but this is still a
                # failing language gate, even when both builds report it.
                localized.append(item)
            elif msg.type == "error":
                errors.append("console:" + msg.text[:400])
        page.on("console", log_console)
        page.on("requestfailed", lambda req: bad_network.append(
            (urlsplit(req.url).path, req.failure)) if origin(req.url) == base_origin else None)
        page.on("response", lambda res: resources.append(res))
        cdp = context.new_cdp_session(page)
        cdp.send("DOM.enable")
        cdp.send("CSS.enable")
        cdp.send("Network.enable")
        cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
        # Keep wall-clock Date constant without stopping real RAF, animation,
        # DOM events, setTimeout or network. Do NOT change Core, app timers or text.
        page.clock.set_fixed_time(FIXED_WALL_TIME)
        check(page.goto(bootstrap, wait_until="load").ok, "empty IDB setup document failed")
        paid_case = spec["tag"].endswith("-paid")
        input_spec = all_fixtures[spec["tag"].removesuffix("-paid") + "-pending"] if paid_case else spec
        encoded = base64.b64encode((fixture_dir / input_spec["file"]).read_bytes()).decode("ascii")
        check(page.evaluate(PRIME, {"snapshotBase64":encoded, "seed":input_spec["seed"], "minute":input_spec["minute"]}),
              "isolated fixture setup failed")
        del encoded
        captures = []
        prior_count = len(resources)
        app_url = app_base + "?view=2.5d"
        for stage in ("fresh","reload"):
            proof_stage = "live-from-pending" if paid_case and stage == "fresh" else stage
            active_stage = proof_stage
            response = page.goto(app_url, wait_until="domcontentloaded") if stage == "fresh" else page.reload(wait_until="domcontentloaded")
            entries = check_entry(page, response, entry_hash)
            if proof_stage == "live-from-pending":
                transition = step_paid_once(page, expect, input_spec, spec)
            shot = out / f"{arm}-{spec['tag']}-{proof_stage}.png"
            evidence = inspect_ui(page, expect, cdp, spec, arm, shot, proof_stage)
            if proof_stage == "live-from-pending":
                evidence["actualTransition"] = transition
            observed = {}
            verified_entry = []
            used = resources[prior_count:]
            for item in used:
                filename = urlsplit(item.url).path.rsplit("/", 1)[-1]
                if filename in ASSET_NAMES:
                    check(item.ok and origin(item.url) == base_origin, "unapproved/missing WASM pair")
                    key = ASSET_NAMES[filename]
                    actual = digest(item.body())
                    check(actual == PINS[key], f"{key} bytes do not match Pages")
                    observed[key] = actual
                if item.url in entries and item.ok:
                    d = digest(item.body())
                    if d == entry_hash:
                        verified_entry.append(item.url)
                if origin(item.url) == base_origin and item.status >= 400:
                    bad_network.append((urlsplit(item.url).path, item.status))
            check(set(observed) == {"loader","wasm"}, "runtime not observed in this navigation")
            check(len(set(verified_entry)) == 1, "wrong build entry asset or ambiguous navigation")
            check(not errors and not bad_network and not denied,
                  f"browser errors={errors}; failed requests={bad_network}; denied origins={len(denied)}")
            captures.append({"stage":proof_stage, "appAsset":urlsplit(verified_entry[0]).path,
                             "entrySha256":entry_hash, "runtime":observed, **evidence})
            prior_count = len(resources)
        return {"arm":arm, "tag":spec["tag"], "cases":captures,
                "translationGatePassed":not localized,"translationDiagnostics":len(localized)}
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--allow-missing-death", action="store_true",
                        help="only 4 Store/Delivery observations; does not pass death UI")
    parser.add_argument("--lint-fixtures", action="store_true")
    parser.add_argument("--reference-url")
    parser.add_argument("--candidate-url")
    parser.add_argument("--reference-entry-sha256")
    parser.add_argument("--candidate-entry-sha256")
    parser.add_argument("--browser", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    files = validate_manifest(args.manifest, allow_missing_death=args.allow_missing_death)
    if args.lint_fixtures:
        print(json.dumps({"scope":"input source/byte integrity only, Chromium not run",
                          "tags":list(files), "pins":PINS}, ensure_ascii=False))
        return
    check(all([args.browser, args.out, args.reference_url, args.candidate_url,
               args.reference_entry_sha256, args.candidate_entry_sha256]),
          "actual browser, empty evidence directory, build URLs and exact entry hashes are required")
    urls = {"reference":stem_url(args.reference_url), "candidate":stem_url(args.candidate_url)}
    check(origin(urls["reference"]) != origin(urls["candidate"]), "give the two builds different origins")
    entries = {"reference":args.reference_entry_sha256,"candidate":args.candidate_entry_sha256}
    check(all(re.fullmatch("[0-9a-f]{64}", d) for d in entries.values())
          and len(set(entries.values())) == 2, "invalid or identical expected Web entry hashes")
    check(args.browser.is_file(), "browser binary does not exist")
    args.out.mkdir()
    from playwright.sync_api import sync_playwright, expect
    all_results, failures, observed_but_failed, console = [], [], [], []
    with sync_playwright() as automation:
        browser = automation.chromium.launch(executable_path=str(args.browser), chromium_sandbox=True, headless=True)
        try:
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
                    (args.out/"sandbox-status.txt").write_text(table)
                finally:
                    security.close()
            finally:
                api.detach()
            for arm in ("reference","candidate"):
                for tag in FIXTURE_TABLE:
                    if tag not in files:
                        continue
                    try:
                        current = run_case(browser,expect,urls[arm],entries[arm],arm,files[tag],
                                           args.manifest.parent,args.out,files,console)
                        if current["translationGatePassed"]:
                            all_results.append(current)
                        else:
                            observed_but_failed.append(current)
                            failures.append({"arm":arm,"tag":tag,"failure":
                                "LifeLens Korean translation gate failed: "
                                +str(current["translationDiagnostics"])+" observed diagnostic(s); see consoleDiagnostics"})
                    except Exception as problem:
                        failures.append({"arm":arm,"tag":tag,"failure":str(problem)})
            version = browser.version
        finally:
            browser.close()
    report = {"scope":"actual local Chromium viewport/real UI/readonly IDB, not physical device",
              "chrome":version, "viewport":[390,844], "pins":PINS, "usedWallClockFreeze":True,
              "controlScope":"all" if set(TERMINAL)<=set(files) else "death-unverified",
              "results":all_results,"failed":failures,
              "observedButTranslationGateFailed":observed_but_failed,
              "consoleDiagnostics":console,
              "localizationCompare":compare_localization_by_arm(console)}
    (args.out/"probe-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(json.dumps({"passes":len(all_results),"failures":len(failures),
                      "controlScope":report["controlScope"]}, ensure_ascii=False))
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
