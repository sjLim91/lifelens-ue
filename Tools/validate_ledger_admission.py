"""Read the trusted target tree. Treat the PR as metadata and Git objects only."""
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote, urlencode

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from validate_masterplan_tracking import LEDGER, classify, design_index, design_rows

REPO = "sjLim91/lifelens-ue"
REPO_ID = 1367871952
OWNER_ID = 218888152
API = f"/repos/{REPO}"
ISSUE = f"https://github.com/{REPO}/issues/1179"
CONTROL = {
    "Tools/validate_ledger_admission.py", "Tools/validate_masterplan_tracking.py",
    "Tools/tests/test_ledger_admission.py", ".github/workflows/preflight.yml",
    ".github/workflows/ledger-admission.yml",
}

# Frozen open main PRs observed on 2026-12-29. Never add new assignments here.
# Only the original changes (path, mode and blob), or a subset after main merges.
SNAPSHOT = "afe5999f62b4971c6e7925a3e7630ff28b0089f6"
TRANSITION = {
    1765: ("dot/s03-observer-inventory-total-overflow", "ecd6482f18ed266f9c1f77a29a2593fcddb35110"),
    1764: ("dot/k07-expired-hunt-route-owner-dec29", "e4d7cec70680cd5d634460a40c80f2eb25f58cd0"),
    1763: ("dot/l08-sleeping-dependent-play-1229", "fe12f5ea9d6f2a7fdc17648c6e7fbda7957618c9"),
    1761: ("dot/d09-invalid-bed-sleep-pose-dec29", "df1ee0dea4bc68af813113828a88e4dd441ea571"),
    1758: ("dot/e11-dry-fish-feeding-authority-dec29", "8aab8f624c936f528ec8b9384694e91dd9fd027b"),
    1753: ("dot/e21-water-transfer-representability-dec29", "26fae080f2f14dc3796427eec98c19ae5eec18f8"),
    1752: ("dot/p18-stale-bed-destination-1229", "bb908455f09b5f4e96f56dca4066b17d28d760fa"),
    1750: ("dot/d11-3d-rest-tail-current", "d2931a1d2bb63914e02473c31aeb8994461dd0ae"),
    1747: ("dot/e09-midnight-plant-settlement-20261229", "2924bb62a7be52576fee6182d30e0f44971bbef4"),
    1746: ("dot/e07-actual-felling-minute-dec29", "099924d929723ad922d117db1fc98ab87102462b"),
    1743: ("dot/p11-interrupted-bed-outcome-1229", "96f46d561e2ab1bea22903ce5efa39a1638d15b5"),
    1726: ("dot/e09-dry-flee-side-step-20261228", "f141bd4d7e47c44290200c6a24c5f9dd43b6369a"),
    1723: ("dot/k07-legacy-toilet-bed-contact-20261228", "ccfc557422b17481d2e60c2e436e7ea5be3a1ba6"),
    1722: ("dot/e14-human-hunt-local-danger", "0d067a7dd7f890293b4dbd15b5c17f127f7957f4"),
    1709: ("dot/b06-c04-live-water-bank-lookup", "ca821c61d91baaf8c98abe90bfeab447124f6967"),
    1699: ("dot/d22-mobile-modal-touch-48", "9cf0f8b95ebb920b891a75c220325470bee782e2"),
    1687: ("dot/g02-v4-original-dry-pigment", "09506b1a041cd3b807f130d8273e2e22e5a3c970"),
    1685: ("dot/e21-reachable-cropland-site", "f5c939be80a623d7e4da3c9e148a43e0a38a108b"),
    1680: ("dot/c05-diagonal-terrain-first-visit", "a7eaa15b2bb6b555c64ec6c1f6a93249ce531f6c"),
    1679: ("dot/e03-e21-cropland-actual-ground", "813774a921db7573a387ecc387c4f8aa4cc48db7"),
    1656: ("dot/g08-d14-observed-depot-plant-food", "76340676b2997248237de00d9208287fed9f40b6"),
    1650: ("dot/k07-stop-expired-comfort-approach", "8696a21a64ee7703c94b7d5acc82a846f0379bd3"),
    1646: ("dot/e06-a08-stack-1226", "696539c95bd53ca107dbb693b8443c00b91e6160"),
    1629: ("dot/integration-e06-e09-canonical-plant-20261225", "f6155ec99c6fa1297b35fdcb02ca81bb4ba89cb2"),
    1627: ("dot/d03-stream-bank-product-20261225", "1ea190fc9291611d641a2cd6c9556e6163949f63"),
    1623: ("dot/e09-wildlife-canonical-plant-20261225", "70244a8ff47585dcd56fe8207dcbf7af69751b48"),
    1622: ("dot/g07-end-land-rest-motion", "8dd3fd78a78f9b0e8f35897d4c8dd03d2e815824"),
    1615: ("dot/a02-k07-expired-work-20261225", "2e9722990171aabe1d135e3ac2fa0d92bfe591ae"),
    1476: ("fix/c6-local-sanitation-designation", "942a79b50de80e3be029df5fbbca702fbf3790e6"),
    1145: ("review/g02-opt-in-terrain-20261203", "d83359f75721c5a615d2e9fd416f00bcf06ca273"),
}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def valid_path(path):
    require(isinstance(path, str) and path.isprintable() and "\\" not in path
            and all(part not in ("", ".", "..") and part == part.strip()
                    for part in path.split("/")), "Invalid repository path")
    return path


def verification(path):
    # MAIN attribution stays narrow. Never exempt a MAIN file by suffix.
    if classify([path]) in ("core", "web"):
        return False
    return (path.startswith(("docs/", "tasks/", "Source/LifeLensCore/tests/",
                             "Source/LifeLensCore/harness/", "web/tests/", "web/docs/",
                             "Tools/tests/", "Tools/research/"))
            or ("/" not in path and path.endswith(".md"))
            or path in ("web/README.md", "Clients/Web/README.md", "Source/LifeLensCore/README.md")
            or path.startswith(("Tools/audit_", "Tools/analyze_", "Tools/benchmark_",
                                "Tools/verify_", "Tools/test_", "Tools/validate_",
                                "Tools/report_", "Tools/probe_", "Tools/check_")))


def field(text, name):
    lines = [line for line in text.splitlines()
             if re.search(rf"(?i)\b{re.escape(name)}\s*[:：]", line)]
    require(len(lines) == 1 and lines[0].startswith(name + ": "), f"Expected one {name} line")
    prefix = text[:text.index(lines[0])]
    require(prefix.count("<!--") == prefix.count("-->")
            and len(re.findall(r"(?m)^ {0,3}(?:```|~~~)", prefix)) % 2 == 0,
            "Hidden or fenced metadata")
    return lines[0][len(name) + 2:]


def assignment(ledger, branch, unit):
    label = f"[배정: {branch}]"
    rows = [(key, scope) for _, key, _, _, _, scope in design_rows(ledger) if label in scope]
    labels = re.findall(r"\[배정:\s*" + re.escape(branch) + r"\s*\]", ledger)
    require(len(labels) == 1 and len(rows) == 1 and rows[0][0] == unit,
            "Expected one exact base assignment in the primary row")
    pattern = (re.escape(label + "(" + ISSUE + "#issuecomment-") +
               r"([1-9][0-9]*)\) 소유: (`[^`]+`(?:, `[^`]+`)*)\.(?= |$)")
    match = re.search(pattern, rows[0][1])
    require(match, "Expected #1179 assignment and explicit owned files")
    link = re.escape(f"({ISSUE}#issuecomment-{match[1]})")
    require(len(re.findall(r"\[배정: [^\]]+\]" + link, ledger)) == 1, "Reused assignment link")
    files = match[2][1:-1].split("`, `")
    require(len(set(files)) == len(files) and all(valid_path(p) and not set("*?[]").intersection(p)
                                                  for p in files), "Invalid ownership")
    return int(match[1]), files


def valid_branch(branch):
    require(re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9._/-]*", branch)
            and ".." not in branch and all(part and not part.startswith(".")
                                           and not part.endswith((".", ".lock"))
                                           for part in branch.split("/")), "Invalid branch")


def validate(ledger, branch, body, paths):
    """Return the registration to authenticate, or None for verification only."""
    require(paths and all(valid_path(p) for p in paths), "Missing changes")
    require(not CONTROL.intersection(paths), "Admission control files require separate maintenance")
    if all(verification(p) for p in paths):
        return None
    require(LEDGER not in paths, "Register separately on main before product work")
    valid_branch(branch)
    active, _, accepted = design_index(ledger)
    unit = field(body or "", "Ledger-ID")
    require(unit in active - accepted, "Expected an active, unaccepted primary ID")
    comment, files = assignment(ledger, branch, unit)
    require(set(paths) <= set(files), "Changes outside assigned files")
    return unit, comment, files


def git(*args):
    return subprocess.check_output(["git", *args], timeout=180)


def changes(base, head):
    """Union all merge bases, including both sides of moves and mode changes."""
    bases = git("merge-base", "--all", base, head).decode("ascii").splitlines()
    require(bases, "Missing common ancestor")
    result = {}
    for ancestor in bases:
        raw = git("diff", "--raw", "--no-abbrev", "--no-renames", "-z", ancestor, head, "--")
        parts = raw.decode("utf-8").split("\0")
        require(parts.pop() == "" and len(parts) % 2 == 0, "Incomplete Git diff")
        for meta, path in zip(parts[::2], parts[1::2]):
            old, mode, _, blob, status = meta.split()
            require(status in ("A", "M", "D") and mode in ("100644", "100755", "000000")
                    and old in (":100644", ":100755", ":000000"), "Unsupported file type")
            result[valid_path(path)] = (mode, blob)
    require(result, "Empty Git diff")
    return result


def unchanged(number, branch, head, diff):
    if number not in TRANSITION:
        return False
    original_branch, original = TRANSITION[number]
    if branch != original_branch:
        return False
    ancestry = subprocess.run(["git", "merge-base", "--is-ancestor", original, head], timeout=30)
    require(ancestry.returncode in (0, 1), "Cannot verify original PR head")
    if ancestry.returncode:
        return False
    initial = changes(SNAPSHOT, original)
    return diff.items() <= initial.items()


def api(path):
    # Fixed origin; never follow redirects or print HTTP bodies, headers or PR text.
    client = http.client.HTTPSConnection("api.github.com", timeout=30)
    try:
        client.request("GET", API + path, headers={
            "User-Agent": "LifeLens-ledger-admission",
            "Authorization": "Bearer " + os.environ["GH_TOKEN"],
            "Accept": "application/vnd.github+json",
        })
        response = client.getresponse()
        require(response.status == 200, f"GitHub lookup failed ({response.status})")
        return json.load(response)
    finally:
        client.close()


def identity(pr, number):
    require(type(pr["number"]) is int and pr["number"] == number and pr["state"] == "open"
            and pr["base"]["ref"] == "main", "Unexpected PR or target")
    for side in (pr["base"], pr["head"]):
        require(side["repo"]["full_name"] == REPO and side["repo"]["id"] == REPO_ID
                and re.fullmatch("[0-9a-f]{40}", side["sha"]), "Invalid repository or commit")
    branch = pr["head"]["ref"]
    valid_branch(branch)
    return pr["base"]["sha"], pr["head"]["sha"], branch, pr["body"], pr["created_at"]


def authenticate(number, branch, created, registration):
    unit, comment_id, files = registration
    query = urlencode(dict(state="all", head="sjLim91:" + branch, per_page=2))
    pulls = api("/pulls?" + query)
    require(isinstance(pulls, list) and len(pulls) == 1 and pulls[0]["number"] == number, "Reused PR branch")
    comment = api(f"/issues/comments/{comment_id}")
    continuing = number in TRANSITION and TRANSITION[number][0] == branch
    require(comment["id"] == comment_id and comment["user"]["id"] == OWNER_ID
            and comment["issue_url"] == "https://api.github.com" + API + "/issues/1179"
            and comment["html_url"] == f"{ISSUE}#issuecomment-{comment_id}"
            and (comment["created_at"] <= created or continuing), "Invalid #1179 assignment provenance")
    text = comment["body"]
    require(field(text, "Ledger-ID") == unit and field(text, "Ledger-Branch") == branch
            and field(text, "Ledger-Files") == ", ".join(files), "Mismatched assignment comment")


def check(event):
    number = event["number"]
    require(type(number) is int and number > 0, "Invalid PR number")
    expected = identity(event["pull_request"], number)
    reported, head, branch, body, created = expected
    base = git("rev-parse", "HEAD").decode("ascii").strip()

    def current():
        require(api("/branches/main")["commit"]["sha"] == base
                and identity(api(f"/pulls/{number}"), number) == expected
                and api("/git/ref/heads/" + quote(branch, safe="/"))["object"]["sha"] == head,
                "Stale base, PR metadata or head; refresh the PR")

    current()
    # Pull metadata can retain an older comparison base. Never read its ledger.
    git("merge-base", "--is-ancestor", reported, base)
    git("fetch", "--no-tags", "--no-recurse-submodules", "--filter=blob:none",
        f"https://github.com/{REPO}.git", f"refs/pull/{number}/head")
    require(git("rev-parse", "FETCH_HEAD").decode().strip() == head, "Head moved during fetch")
    diff = changes(base, head)
    print(f"PR #{number} base={base} head={head} files={len(diff)} MAIN={classify(diff)}")
    require(not CONTROL.intersection(diff), "Admission control files require separate maintenance")
    if unchanged(number, branch, head, diff):
        result = "existing PR within snapshot"
    else:
        ledger = git("show", f"{base}:{LEDGER}").decode("utf-8")
        registration = validate(ledger, branch, body, diff)
        if registration:
            authenticate(number, branch, created, registration)
            result = f"registered {registration[0]} comment={registration[1]}"
        else:
            result = "documentation or verification only"
    current()
    print("Ledger admission PASS:", result)


if __name__ == "__main__":
    try:
        check(json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8")))
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError, http.client.HTTPException) as exc:
        sys.exit(str(exc) if type(exc) is ValueError else f"Admission failed: {type(exc).__name__}")
