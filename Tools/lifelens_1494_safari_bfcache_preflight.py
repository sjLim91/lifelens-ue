#!/usr/bin/env python3
"""One isolated native SafariDriver BFCache/Web Locks capability preflight.
No LifeLens page, user browser profile, browser downloads, or product storage.
Requires an ordinary SafariDriver session already authorized on the test VM.
"""
from __future__ import annotations

import argparse
import contextlib
import html
import http.client
import http.server
import json
import os
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path
from urllib.parse import quote

ROOT_BRANCH = "refs/heads/validation/c04-1494-safari-bfcache-sentinel"
DRIVER = "/usr/bin/safaridriver"
ELEMENT_ID = "element-6066-11e4-a52e-4f735466cecf"
PRODUCT_LOCK = "lifelens-active-core-world"
HOST = "127.0.0.1"

PAGE_JS = r"""
(() => {
  'use strict';
  const lockName = @@LOCK@@;
  const doc = self.crypto?.randomUUID?.() ?? String(Math.random());
  const events = [];
  const note = (kind, details = {}) => events.push({kind, ...details});
  const observe = (kind, event) => note(kind, {
    trusted: event.isTrusted, persisted: event.persisted
  });
  addEventListener('pagehide', event => observe('pagehide', event));
  addEventListener('pageshow', event => observe('pageshow', event));
  const anchor = document.getElementById('to-b');
  if (anchor) anchor.addEventListener('click', event => note('anchor-click', {
    trusted: event.isTrusted
  }));
  const supported = isSecureContext && typeof navigator.locks?.request === 'function'
       && typeof navigator.locks?.query === 'function';
  const state = () => ({
    doc, timeOrigin: performance.timeOrigin,
    secure: isSecureContext, supported,
    view: anchor ? 'A' : 'B', events: [...events]
  });
  async function locks() {
    const info = await navigator.locks.query();
    return {
      held: info.held.filter(record => record.name === lockName).length,
      pending: info.pending.filter(record => record.name === lockName).length
    };
  }
  Object.defineProperty(window, '__lifeLens1494QASentinel', {value: {state, locks}});
  // B deliberately never requests a lock. It only witnesses whether A's live
  // browser-managed lock still exists while A is suspended in the page cache.
  if (!anchor || !supported) return;
  navigator.locks.request(lockName, { mode: 'exclusive', ifAvailable: true },
    lock => {
      if (!lock) { note('grant-missing'); return; }
      note('granted', {
        exactToken: lock.name === lockName, exclusive: lock.mode === 'exclusive'
      });
      // Never resolve in JavaScript. Safari alone must actually release it.
      return new Promise(() => {});
    }).then(
      () => note('unexpected-fulfilment'),
      error => note('request-rejected', {name: String(error?.name ?? 'UnknownError')})
    );
})();
"""


class Blocked(Exception):
    def __init__(self, reason: str, **detail):
        super().__init__(reason)
        self.reason = reason
        self.detail = detail


def require(ok, reason, **detail):
    if not ok:
        raise Blocked(reason, **detail)


def emit(path, stage, **facts):
    record = {
        "stage": stage, "scope": "two synthetic localhost documents only",
        "productOpened": False, "personalProfileUsed": False,
        "productSaveOrLockTouched": False, "iosOrPhysicalDevice": False,
        **facts,
    }
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    print(json.dumps(record, ensure_ascii=False), flush=True)


def pages(lock_name: str, route: str) -> dict[str, bytes]:
    require(lock_name.startswith("lifelens-qa-1494-") and lock_name != PRODUCT_LOCK,
            "isolated lock name invalid")
    require(re.fullmatch(r"/[0-9a-f]{32}", route), "isolated path invalid")
    script = PAGE_JS.replace("@@LOCK@@", json.dumps(lock_name))
    result = {}
    for letter in ("A", "B"):
        anchor = (f'<a id="to-b" href="{html.escape(route)}/b">Next</a>'
                  if letter == "A" else "<p>History sentinel B</p>")
        markup = ("<!doctype html><html><head><meta charset=utf-8>"
                  f"<title>Local BFCache sentinel {letter}</title></head><body>{anchor}"
                  f"<script>{script}</script></body></html>")
        result[f"{route}/{letter.lower()}"] = markup.encode()
    return result


@contextlib.contextmanager
def local_pages(lock_name, route):
    documents = pages(lock_name, route)

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *_args):
            return  # Do not persist tokenized HTTP paths.

        def do_GET(self):
            wire = documents.get(self.path)
            if wire is None or self.headers.get("Host") != f"{HOST}:{self.server.server_port}":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=UTF-8")
            self.send_header("Content-Length", str(len(wire)))
            # No delay, service worker, unload handler, cache override, or
            # deliberate no-store response; use ordinary history behavior.
            self.end_headers()
            self.wfile.write(wire)

    with http.server.ThreadingHTTPServer((HOST, 0), Handler) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://{HOST}:{server.server_port}{route}"
        finally:
            server.shutdown()
            worker.join(timeout=3)


def free_loopback_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as endpoint:
        endpoint.bind((HOST, 0))
        return endpoint.getsockname()[1]


def without_secrets(value):
    # Only tightly scoped driver error codes are reported, not a raw NSError,
    # session token, authentication prompt, response dump, or filesystem path.
    if not isinstance(value, str):
        return "unknown webdriver response"
    if re.fullmatch(r"[a-z][a-z ]{0,45}", value):
        return value
    return "nonstandard webdriver response"


class SafariDriver:
    def __init__(self, port):
        self.port = port
        self.session = None

    def call(self, method, endpoint, data=None, timeout=8):
        connection = http.client.HTTPConnection(HOST, self.port, timeout=timeout)
        payload = None if data is None else json.dumps(data)
        try:
            connection.request(method, endpoint, body=payload,
                               headers={"Content-Type": "application/json; charset=utf-8"})
            response = connection.getresponse()
            code = response.status
            content = response.read(65537)
        except (OSError, http.client.HTTPException) as error:
            raise Blocked("native SafariDriver local command did not complete",
                          errorType=type(error).__name__) from None
        finally:
            connection.close()
        require(len(content) <= 65536, "unexpected oversized native WebDriver response")
        try:
            obj = json.loads(content)
        except (UnicodeError, ValueError):
            raise Blocked("native SafariDriver returned non-JSON", status=code) from None
        require(isinstance(obj, dict) and "value" in obj, "not a W3C WebDriver response")
        value = obj["value"]
        if not 200 <= code < 300 or (isinstance(value, dict) and "error" in value):
            error = without_secrets(value.get("error")) if isinstance(value, dict) else "unknown"
            message = str(value.get("message", "") if isinstance(value, dict) else "").lower()
            if any(word in message for word in ("remote automation", "not authorized",
                                                "denied", "authentication", "password")):
                category = "preauthorized native Safari automation required; no setup attempted"
            elif "timed out" in message or "connecting to a safari instance" in message:
                category = "native Safari/XPC startup did not become ready"
            else:
                category = "native SafariDriver rejected command"
            raise Blocked(category, status=code, webdriverError=error)
        return value

    def open(self):
        response = self.call("POST", "/session",
                             {"capabilities": {"alwaysMatch": {
                                 "browserName": "safari", "acceptInsecureCerts": False
                             }}}, timeout=23)
        require(isinstance(response, dict), "native Safari session was not created")
        session = response.get("sessionId")
        require(isinstance(session, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,120}", session),
                "native Safari session id missing")
        self.session = session
        cap = response.get("capabilities")
        require(isinstance(cap, dict) and str(cap.get("browserName", "")).lower() == "safari",
                "WebDriver did not identify native Safari")
        require(cap.get("acceptInsecureCerts") is not True,
                "native session reported insecure certificates allowed")
        version = str(cap.get("browserVersion", ""))
        require(re.fullmatch(r"[0-9]+(?:[.][0-9]+){1,4}", version),
                "native Safari version unavailable")
        self.session_call("POST", "/timeouts", {"implicit": 0, "pageLoad": 11000, "script": 3000})
        return version

    def session_call(self, method, suffix, data=None, timeout=8):
        require(self.session is not None, "no owned isolated Safari session")
        return self.call(method, f"/session/{quote(self.session, safe='')}{suffix}",
                         data, timeout=timeout)

    def current(self):
        return self.session_call("GET", "/url")

    def snapshot(self):
        state = self.session_call("POST", "/execute/sync", {
            "script": "return window.__lifeLens1494QASentinel?.state() ?? null;",
            "args": [],
        }, timeout=4)
        require(isinstance(state, dict) and isinstance(state.get("events"), list),
                "expected local sentinel document unavailable")
        return state

    def held(self):
        check = self.session_call("POST", "/execute/async", {
            "script": ("const done=arguments[arguments.length-1]; "
                       "const s=window.__lifeLens1494QASentinel; "
                       "if (!s) return done(null); "
                       "s.locks().then(x=>done(x),()=>done(null));"),
            "args": [],
        }, timeout=4)
        require(isinstance(check, dict)
                and type(check.get("held")) is int and type(check.get("pending")) is int,
                "native navigator.locks.query did not provide counts")
        return {"held": check["held"], "pending": check["pending"]}

    def click_next(self):
        result = self.session_call("POST", "/element", {
            "using": "css selector", "value": "#to-b",
        })
        key = result.get(ELEMENT_ID) if isinstance(result, dict) else None
        require(isinstance(key, str) and bool(key), "expected native anchor unavailable")
        self.session_call("POST", f"/element/{quote(key, safe='')}/click", {}, timeout=13)

    def close(self):
        if self.session:
            try:
                self.session_call("DELETE", "")
            finally:
                self.session = None


def loopback_listener(pid, port):
    lsof = shutil.which("lsof")
    require(lsof is not None, "cannot confirm the native driver is loopback-only")
    observed = subprocess.run([lsof, "-nP", "-a", "-p", str(pid),
                               "-iTCP", "-sTCP:LISTEN", "-Fn"],
                              capture_output=True, text=True, timeout=2, check=False)
    endpoint = [line[1:] for line in observed.stdout.splitlines()
                if line.startswith("n") and line.endswith(f":{port}")]
    if not endpoint:
        return False
    require(all(value in {f"{HOST}:{port}", f"[::1]:{port}"} for value in endpoint),
            "native SafariDriver listener was not loopback-only")
    return f"{HOST}:{port}" in endpoint


@contextlib.contextmanager
def native_driver():
    require(os.path.isfile(DRIVER) and os.access(DRIVER, os.X_OK),
            "preinstalled Apple SafariDriver unavailable")
    port = free_loopback_port()
    # No enable command, privilege escalation, browser flags, configuration
    # changes, external driver, or fallback. Driver operates only on this VM.
    process = subprocess.Popen([DRIVER, "--port", str(port)],
                               stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL)
    driver = SafariDriver(port)
    try:
        deadline = time.monotonic() + 8
        online = False
        while time.monotonic() < deadline:
            require(process.poll() is None,
                    "preinstalled Apple SafariDriver exited before local readiness")
            if loopback_listener(process.pid, port):
                try:
                    status = driver.call("GET", "/status", timeout=2)
                    online = isinstance(status, dict) and status.get("ready") is True
                except Blocked:
                    online = False
                if online:
                    break
            time.sleep(0.2)
        require(online, "native SafariDriver never became ready on a verified loopback listener")
        yield driver
    finally:
        if process.poll() is None:
            active_failure = sys.exc_info()[0] is not None
            try:
                driver.close()
            except Blocked:
                if not active_failure:
                    raise
            finally:
                process.terminate()
                try:
                    process.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=4)


def wait_counts(driver, expected):
    # Read-only, bounded observation of the same document. No navigation,
    # release, or retry of the native fixture.
    until = time.monotonic() + 1.5
    value = driver.held()
    while value != expected and time.monotonic() < until:
        time.sleep(0.15)
        value = driver.held()
    return value


def native_event(events, name, *, persisted):
    return [i for i, event in enumerate(events)
            if event.get("kind") == name and event.get("trusted") is True
            and event.get("persisted") is persisted]


def adjudicate(first, after, a_held, b_held, final_held):
    require(first["secure"] and first["supported"] and after["secure"] and after["supported"],
            "normal localhost Safari lacks secure-context Web Locks")
    require(first["doc"] == after["doc"] and first["timeOrigin"] == after["timeOrigin"],
            "history back created a different document; real BFCache not observed")
    events = after["events"]
    grant = [i for i, e in enumerate(events)
             if e.get("kind") == "granted" and e.get("exactToken") is True and e.get("exclusive") is True]
    clicks = [i for i, e in enumerate(events)
              if e.get("kind") == "anchor-click" and e.get("trusted") is True]
    initial = native_event(events, "pageshow", persisted=False)
    hid = native_event(events, "pagehide", persisted=True)
    back = native_event(events, "pageshow", persisted=True)
    rejected = [i for i, e in enumerate(events)
                if e.get("kind") == "request-rejected" and e.get("name") == "AbortError"]
    require(len(initial) == len(grant) == len(clicks) == len(hid) == len(back) == 1
            and initial[0] < clicks[0] and grant[0] < clicks[0] < hid[0] < back[0],
            "trusted native grant/click/cache-hide/cache-show sequence not observed")
    require(len(rejected) == 1 and rejected[0] > hid[0],
            "native Web Lock request did not reject exactly once with AbortError after cache hide")
    require(a_held == {"held": 1, "pending": 0}
            and b_held == final_held == {"held": 0, "pending": 0},
            "exclusive lock did not have one holder before cache and zero while/restored")
    require(not any(e.get("kind") in {"grant-missing", "unexpected-fulfilment"} for e in events),
            "unexpected native Web Lock path observed")
    return "after-pageshow" if rejected[0] > back[0] else "after-hide-before-pageshow"


def run(path):
    require(platform.system() == "Darwin" and platform.machine() == "arm64",
            "an ordinary standard macos-15 arm64 runner is required")
    require(os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == "sjLim91/lifelens-ue"
            and os.environ.get("GITHUB_REF") == ROOT_BRANCH
            and os.environ.get("ImageOS") == "macos15"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
            "refusing non-isolated or unapproved runner")
    event_path = os.environ.get("GITHUB_EVENT_PATH")
    require(os.environ.get("GITHUB_EVENT_NAME") == "push" and bool(event_path),
            "not an isolated initial-push run")
    event = json.loads(Path(event_path).read_text(encoding="utf-8"))
    require(event.get("created") is True and event.get("ref") == ROOT_BRANCH
            and event.get("repository", {}).get("private") is False,
            "not the initial public validation ref creation")
    emit(path, "NATIVE_HOST", macOS=platform.mac_ver()[0], arch=platform.machine())
    nonce = secrets.token_hex(16)
    lock_name = "lifelens-qa-1494-" + nonce
    with local_pages(lock_name, "/" + nonce) as root, native_driver() as driver:
        version = driver.open()
        emit(path, "NATIVE_SESSION_OPEN", safariVersion=version, settingsChanged=False)
        driver.session_call("POST", "/url", {"url": root + "/a"}, timeout=13)
        require(driver.current() == root + "/a", "driver did not open local document A")
        first = driver.snapshot()
        require(first.get("view") == "A" and first.get("supported") is True
                and first.get("secure") is True,
                "normal localhost Safari lacks secure-context Web Locks")
        a_held = wait_counts(driver, {"held": 1, "pending": 0})
        require(a_held == {"held": 1, "pending": 0}, "initial isolated lock was not held exactly once")
        emit(path, "NATIVE_A_GRANTED", initialLock=a_held, isolatedRandomLock=True)

        driver.click_next()  # W3C Element Click; not JavaScript click or dispatchEvent.
        require(driver.current() == root + "/b", "trusted navigation to local document B did not complete")
        second = driver.snapshot()
        require(second.get("view") == "B" and second.get("doc") != first["doc"]
                and second.get("secure") is True and second.get("supported") is True,
                "unexpected local document B or Web Locks unavailable")
        b_held = wait_counts(driver, {"held": 0, "pending": 0})
        emit(path, "NATIVE_B_OBSERVED", whileAwayLock=b_held)

        driver.session_call("POST", "/back", {}, timeout=13)  # one normal native history back
        require(driver.current() == root + "/a", "native history back did not return to local document A")
        after = driver.snapshot()
        require(after.get("doc") == first["doc"] and after.get("timeOrigin") == first["timeOrigin"],
                "native back reached a new document; no true BFCache", sameDocument=False)
        require(native_event(after["events"], "pageshow", persisted=True),
                "actual returned pageshow.persisted=true not observed")
        # At most one 2-second observation window; no second navigation or
        # test attempt if the genuine lock rejection still does not surface.
        limit = time.monotonic() + 2
        while not any(x.get("kind") == "request-rejected" for x in after["events"]):
            if time.monotonic() >= limit:
                break
            time.sleep(0.15)
            after = driver.snapshot()
        final_held = driver.held()
        order = adjudicate(first, after, a_held, b_held, final_held)
    emit(path, "PASS_NATIVE_BFCACHE_LOCK_PREFLIGHT", safariVersion=version,
         sameDocument=True, hideTrustedPersisted=True, showTrustedPersisted=True,
         nativeAbortError=True, nativeRejectOrder=order,
         before=a_held, whileAway=b_held, after=final_held,
         oneNormalBack=True, appAcceptance=False)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, required=True)
    args = ap.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.open("x", encoding="utf-8").close()
    try:
        run(args.output)
    except Blocked as error:
        emit(args.output, "STOPPED", reason=error.reason, **error.detail)
        raise SystemExit(1)
    except (OSError, subprocess.SubprocessError, KeyError, ValueError, TypeError) as error:
        emit(args.output, "STOPPED", reason="bounded native fixture prerequisite failed",
             errorType=type(error).__name__)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
