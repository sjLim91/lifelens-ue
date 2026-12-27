"""Fail-closed structural checks for the canonical 86-unit LifeLens roadmap ledger.

This checks document consistency only, not actual GitHub CI/merge evidence.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess

PLAN_ROW = re.compile(r"^\|\s*(M\d+-\d+)\s*\|")
TRACK_ROW = re.compile(r"^\|\s*\[([ x])\]\s*\|\s*\*\*(M\d+-\d+)\*\*\s*\|")
DONE = "✅ 완료"
IN_REVIEW = "🔎 병합 검토"
IN_PROGRESS = "🚧 진행"
NOT_STARTED = "⬜ 미완"
BLOCKED = "⚠️ 차단"
VALID_STATES = {DONE, IN_REVIEW, IN_PROGRESS, NOT_STARTED, BLOCKED}
PR_BASE = "https://github.com/sjLim91/lifelens-ue/pull/"


def _single_count(text, pattern, label):
    found = re.findall(pattern, text, flags=re.MULTILINE)
    if len(found) != 1:
        raise ValueError(f"{label}: expected one summary, got {len(found)}")
    return int(found[0])


def verify_masterplan_ledger(masterplan: str, progress: str):
    plan_ids = [match.group(1) for line in masterplan.splitlines()
                if (match := PLAN_ROW.match(line))]
    if not plan_ids or len(plan_ids) != len(set(plan_ids)):
        raise ValueError("masterplan units empty or duplicated")
    rows = {}
    for line in progress.splitlines():
        match = TRACK_ROW.match(line)
        if not match:
            continue
        checked, unit = match.groups()
        if unit in rows:
            raise ValueError(f"duplicate tracked unit: {unit}")
        columns = line.strip().strip("|").split("|")
        if len(columns) < 5:
            raise ValueError(f"malformed tracked unit: {unit}")
        state, evidence = columns[-2].strip(), columns[-1].strip()
        if state not in VALID_STATES:
            raise ValueError(f"unrecognized state for {unit}: {state}")
        if (checked == "x") != (state == DONE):
            raise ValueError(f"completion checkbox and status disagree: {unit}")
        if checked == "x" and (PR_BASE not in evidence or "main" not in evidence):
            raise ValueError(f"completed unit has no main/PR citation: {unit}")
        rows[unit] = state

    missing = sorted(set(plan_ids) - set(rows))
    extra = sorted(set(rows) - set(plan_ids))
    if missing or extra:
        raise ValueError(f"roadmap/tracker drift: missing={missing} extra={extra}")

    totals = Counter(rows.values())
    actual = {
        "complete": totals[DONE],
        "review": totals[IN_REVIEW],
        "in_progress": totals[IN_PROGRESS],
        "unfinished": totals[NOT_STARTED] + totals[BLOCKED],
        "total": len(plan_ids),
    }
    expected = {
        "complete": _single_count(progress, r"^- 완료:\s*\*\*(\d+)/\d+\*\*", "complete"),
        "review": _single_count(progress, r"^- 검증 완료·병합 검토:\s*\*\*(\d+)\*\*", "review"),
        "in_progress": _single_count(progress, r"^- 진행:\s*\*\*(\d+)\*\*", "in progress"),
        "unfinished": _single_count(progress, r"^- 미완 또는 미검증:\s*\*\*(\d+)\*\*", "unfinished"),
        "total": _single_count(progress, r"^- 완료:\s*\*\*\d+/(\d+)\*\*", "total"),
    }
    if actual != expected:
        raise ValueError(f"roadmap summary mismatch: actual={actual} declared={expected}")
    return actual


# Unified register checks are separate from the legacy M acceptance counter.
# R/G and child IDs are deliberately not summed into the 86-unit metric.
UNIFIED_TRACK = re.compile(r"^### ([ABCD]) — .+ \(([0-9]{1,3})%\)$")
UNIFIED_ROW = re.compile(r"^\|\s*\*\*((?:R[1-6]|G\d{2}|[ABCD]-\d{2}))\*\*\s*\|")
UNIFIED_STATES = {"진행", "부분 검증", "미검증", "대기", "준비", "검토", "인수 완료", "보류"}
UNIFIED_M_TRACK = {
    **{f"M{i}": "A" for i in (1, 2, 3, 4, 5, 8)},
    "M6": "B", "M7": "B", "M0": "C", "M9": "C", "M11": "C", "M10": "D",
}
REQUIRED_UNIFIED = {
    **{f"R{i}": "A" for i in range(1, 5)}, "R5": "B", "R6": "B",
    **{f"G{i:02}": "D" for i in range(13)},
    **{f"A-{i:02}": "A" for i in range(1, 17)},
    **{f"B-{i:02}": "B" for i in range(1, 13)},
    **{f"C-{i:02}": "C" for i in range(1, 8)},
    **{f"D-{i:02}": "D" for i in range(1, 10)},
}


def effort_plan(progress):
    """Reproduce the 12/25 allocation and order remaining work by prerequisite."""
    from fractions import Fraction

    active, _, accepted = design_index(progress)
    deps, scores, groups = {}, {}, {}
    points = {"일부 확인": 1, "간접 근거": 2, "조건 불일치": 4}
    for _, unit, refs, kind, parents, scope in design_rows(progress):
        if unit not in active:
            continue
        deps[unit] = set(parents.split(", ")) - {"K01"}
        if not deps[unit] <= active:
            raise ValueError(f"unknown or deferred prerequisite: {unit}")
        status = re.findall(r"\*\*12/25 대조 · (.*?)\*\*", scope)
        if len(status) != 1 or status[0] not in points:
            raise ValueError(f"missing evidence class: {unit}")
        scores[unit] = points[status[0]]
        groups[unit] = ("A" if unit[0] in "PLIS" or unit == "K10" else
                        "B" if unit.startswith("E") else
                        "D" if unit.startswith("D") or unit == "K03" else "C")

    ancestors = {}
    while len(ancestors) < len(active):
        ready = [u for u in deps if u not in ancestors and deps[u] <= ancestors.keys()]
        if not ready:
            raise ValueError("design prerequisite cycle")
        for u in ready:
            ancestors[u] = deps[u].union(*(ancestors[p] for p in deps[u]))
    reach = Counter(p for chain in ancestors.values() for p in chain)
    size, weight = Counter(groups.values()), Counter()
    for u in active:
        weight[groups[u]] += scores[u] + int(reach[u] >= 10)
    baseline = dict(A=40, B=30, C=20, D=10)
    raw = {k: Fraction(v * weight[k], size[k]) for k, v in baseline.items()}
    quotas = {k: 100 * v / sum(raw.values()) for k, v in raw.items()}
    if quotas["C"] < 20:
        for k in "ABD":
            quotas[k] = 80 * raw[k] / (sum(raw.values()) - raw["C"])
        quotas["C"] = Fraction(20)
    targets = {k: int(q) for k, q in quotas.items()}
    for k in sorted(quotas, key=lambda k: (targets[k] - quotas[k], k))[:100 - sum(targets.values())]:
        targets[k] += 1

    # Route dependencies to the earliest affected priority without counting them twice.
    tiers = {u: 3 for u in active}
    for tier, goals in enumerate(("L03 L09 P18 C03 C04 C13", "E10 E14", "I14 S10 S14 L12 C11 E21")):
        for goal in goals.split():
            for u in ancestors[goal] | {goal}:
                tiers[u] = min(tiers[u], tier)
    done = set(accepted)
    order = []
    while done != active:
        ready = [u for u in active - done if deps[u] <= done]
        u = min(ready, key=lambda x: (tiers[x], -scores[x], -reach[x], x))
        order.append((u, tiers[u], reach[u], sorted(deps[u] - accepted)))
        done.add(u)
    return targets, order


def verify_unified_ledger(progress: str):
    start = "## 네 분야 통합 목록\n"
    end = "## 기존 개발 이력 (보존)\n"
    if progress.count(start) != 1 or progress.count(end) != 1:
        raise ValueError("missing or duplicated unified ledger boundaries")
    active = progress.split(start, 1)[1].split(end, 1)[0]
    tracks, legacy, rows = {}, set(), {}
    current = None
    for line in active.splitlines():
        if match := UNIFIED_TRACK.match(line):
            current, weight = match.groups()
            if current in tracks:
                raise ValueError(f"duplicate unified track: {current}")
            tracks[current] = int(weight)
        elif match := TRACK_ROW.match(line):
            unit = match.group(2)
            if unit in legacy or UNIFIED_M_TRACK.get(unit.split("-")[0]) != current:
                raise ValueError(f"duplicate or wrong unified M track: {unit}")
            legacy.add(unit)
        elif match := UNIFIED_ROW.match(line):
            unit = match.group(1)
            if unit in rows:
                raise ValueError(f"duplicate unified unit: {unit}")
            owner = REQUIRED_UNIFIED.get(unit)
            if owner is None and re.fullmatch(r"[ABCD]-\d{2}", unit):
                owner = unit[0]
            if owner != current:
                raise ValueError(f"wrong unified track: {unit}")
            cols = [col.strip() for col in line.strip().strip("|").split("|")]
            if len(cols) != 6 or not all(cols) or cols[2] not in UNIFIED_STATES:
                raise ValueError(f"invalid unified row: {unit}")
            if cols[2] == "인수 완료" and PR_BASE not in cols[4]:
                raise ValueError(f"unified acceptance missing PR evidence: {unit}")
            rows[unit] = current
    if tracks != effort_plan(progress)[0]:
        raise ValueError(f"unified effort distribution mismatch: {tracks}")
    all_legacy = {m.group(2) for line in progress.splitlines() if (m := TRACK_ROW.match(line))}
    if legacy != all_legacy:
        raise ValueError("legacy units missing from unified register")
    missing = set(REQUIRED_UNIFIED) - set(rows)
    if missing:
        raise ValueError(f"unified units missing: {sorted(missing)}")
    return {"legacy": len(legacy), "research_graphics": 19, "checkpoints": len(rows) - 19}



SYSTEM_ROW = re.compile(r"^\|\s*([ABCD]S\d+)\s*\|")
PRECISE_MIN = {"A": 5, "B": 5, "C": 3, "D": 5}


def verify_system_coverage(progress: str):
    """One primary system per active unit; exact references for precision rows."""
    active = progress.split("## 네 분야 통합 목록\n", 1)[1].split("## 기존 개발 이력 (보존)\n", 1)[0]
    owners, indexed, systems, dependencies = {}, {}, set(), {}
    current = None
    for line in active.splitlines():
        if match := UNIFIED_TRACK.match(line):
            current = match.group(1)
        elif match := SYSTEM_ROW.match(line):
            system = match.group(1)
            cols = [col.strip() for col in line.strip().strip("|").split("|")]
            if system in systems or system[0] != current or len(cols) != 3 or not all(cols):
                raise ValueError(f"invalid or duplicate system: {system}")
            systems.add(system)
            for unit in cols[2].split(", "):
                if unit in indexed:
                    raise ValueError(f"duplicate system ownership: {unit}")
                indexed[unit] = current
        elif match := TRACK_ROW.match(line):
            owners[match.group(2)] = current
        elif match := UNIFIED_ROW.match(line):
            unit = match.group(1)
            owners[unit] = current
            if re.fullmatch(r"[ABCD]-\d{2}", unit) and int(unit[2:]) >= PRECISE_MIN[unit[0]]:
                cols = [col.strip() for col in line.strip().strip("|").split("|")]
                if len(cols) != 6:
                    raise ValueError(f"invalid precision row: {unit}")
                dependencies[unit] = cols[5].split(", ")
                if not all(re.fullmatch(r"(?:M\d+-\d+|R[1-6]|G\d{2}|[ABCD]-\d{2})", d) for d in dependencies[unit]):
                    raise ValueError(f"invalid precision dependency: {unit}")
    if owners != indexed:
        raise ValueError(f"system coverage mismatch: missing={sorted(set(owners)-set(indexed))} extra={sorted(set(indexed)-set(owners))}")
    for unit, deps in dependencies.items():
        if any(dep not in owners for dep in deps) or unit in deps or len(deps) != len(set(deps)):
            raise ValueError(f"missing, self or duplicate precision dependency: {unit}")
    visiting, visited = set(), set()

    def visit(unit):
        if unit in visiting:
            raise ValueError(f"precision dependency cycle: {unit}")
        if unit in visited:
            return
        visiting.add(unit)
        for dep in dependencies.get(unit, ()):
            if dep in dependencies:
                visit(dep)
        visiting.remove(unit)
        visited.add(unit)

    for unit in dependencies:
        visit(unit)
    return {"systems": len(systems), "classified_units": len(owners), "precision_units": len(dependencies)}


# First-parent changes are delivery events, not design acceptance.
BASE = "44003126930ccb3e4e18298d000e5dab18a6183c"
LEGACY_MERGES = {
    "6caf0de7f63a9bbf31f0df92ab3f8656d0c33962": 1350,
    "1caafd0594cfc01b7e5e8946c97f6d7f7c004a28": 1349,
    "c913d90f14aa64a9ac21835c571b07f096f0bc18": 1258,
    "5cb25cde6365c482c353fd6c842048eba10a52b7": 1352,
    "3b85ce0ef0f09f221541e8909a9a0429cf625d53": 1353,
    "7b8b80a8f1d0524a563d3501027a3a91ce178a14": 1354,
}


LEDGER = "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md"
REPO = "https://github.com/sjLim91/lifelens-ue"
REVIEW = "docs/rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md"
REVIEW_URL = f"{REPO}/blob/89d6586c2474686488f66328dd8a2d7c36a4336c/{REVIEW}"
LINK = re.compile(r"\[([^\[\]]+)\]\(([^()\s]+)\)")
# A single, standalone approval citation at the end of a design row. Never
# infer approval from a PR, a check, a quoted example or surrounding prose.
DECLARATION = re.compile(
    r"\. \[전체 인수 근거\]\((" + re.escape(REPO) +
    r"/(?:(?:issues|pull)/[1-9][0-9]*#issuecomment-[1-9][0-9]*"
    r"|pull/[1-9][0-9]*#pullrequestreview-[1-9][0-9]*))\)\.?$"
)


def design_rows(progress):
    """Parse only the canonical five-column table, preserving file line numbers."""
    header = "| 설계 작업 | 기존 공식 ID 연결 | 승인 분류 | 선행 작업 | 범위 |"
    lines = progress.splitlines()
    if lines.count(header) != 1:
        raise ValueError("missing or duplicate design table")
    start = lines.index(header) + 2
    if lines[start - 1:start] != ["|---|---|---|---|---|"]:
        raise ValueError("malformed design header")
    if lines[start + 152:start + 153] != [""]:
        raise ValueError("expected exactly 152 design rows")
    seen = set()
    for i, line in enumerate(lines):
        if not start <= i < start + 152:
            if re.match(r"^\s*\|\s*[KPLEISCD]\d\d\s*\|", line):
                raise ValueError(f"design row outside table at line {i + 1}")
            continue
        cells = [s.strip() for s in line.split("|")]
        if (len(cells) != 7 or cells[0] or cells[-1] or not all(cells[1:-1])
                or not re.match(r"^\| [KPLEISCD]\d\d \|", line)):
            raise ValueError(f"malformed design row at line {i + 1}")
        unit, refs, kind, deps, scope = cells[1:-1]
        if unit in seen:
            raise ValueError(f"duplicate design task {unit}")
        seen.add(unit)
        yield i + 1, unit, refs, kind, deps, scope


def _design_index(rows, progress):
    tasks, owners, declarations = {}, {}, {}
    citations = set()
    for _, unit, refs, kind, deps, scope in rows:
        tasks[unit] = kind
        if "전체 인수 근거" in scope:
            match = DECLARATION.search(scope)
            if (scope.count("전체 인수 근거") != 1 or not match
                    or re.search(r"전체 인수[^.]{0,20}(?:아님|취소|철회|미완|보류|불가|반려)", scope)):
                raise ValueError(f"ambiguous or invalid acceptance evidence: {unit}")
            # Issue and PR URLs can address the very same conversation comment.
            citation = match[1].split("#")[1]
            if citation in citations or scope.count(f"#{citation})") != 1:
                raise ValueError(f"duplicate acceptance citation: {unit}")
            citations.add(citation)
            declarations[unit] = match[1]
    classes = Counter(tasks.values())
    expected = {"기준 증거 인수": 1, "보류": 24, "보강": 74, "계약 확장": 38, "검증·계측": 15}
    if classes != expected or tasks.get("K01") != "기준 증거 인수":
        raise ValueError(f"review approved design scope: {classes}")
    active = {u for u, k in tasks.items() if k in ("보강", "계약 확장", "검증·계측")}
    if not declarations.keys() <= active:
        raise ValueError("non-active acceptance")
    for line in progress.splitlines():
        if not re.match(r"^\s*-\s+MAIN\b", line):
            continue
        if not re.fullmatch(r"- MAIN \S+(?: [1-9][0-9]*)+ *", line):
            raise ValueError(f"malformed MAIN assignment: {line}")
        unit, *numbers = line[7:].split()
        if unit not in active | {"B-12", "MIXED"} or not numbers:
            raise ValueError(f"invalid primary assignment {unit}")
        for token in numbers:
            number = int(token)
            if number <= 0 or number in owners:
                raise ValueError(f"invalid or repeated PR {number}")
            owners[number] = unit
    if not owners:
        raise ValueError("missing MAIN index")
    return active, owners, declarations


def design_index(progress):
    active, owners, declarations = _design_index(design_rows(progress), progress)
    return active, owners, set(declarations)


def _review_rows(rows, spec, active):
    """Bind the dated review to the approved rows, including their dependencies."""
    gates = {}
    for line_no, line in enumerate(spec.splitlines(), 1):
        if not re.match(r"^\| [KPLEISCD]\d\d \| W\d", line):
            continue
        unit, wave, refs, name, deps, gate = [s.strip() for s in line.split("|")[1:-1]]
        if unit in gates or not gate:
            raise ValueError(f"invalid design gate {unit}")
        gates[unit] = (line_no, refs, deps, name, gate, wave.endswith(("조건", "보류")))
    checked = {}
    for _, unit, refs, kind, deps, scope in rows:
        if unit not in gates:
            raise ValueError(f"unknown design unit: {unit}")
        number, expected_refs, expected_deps, name, gate, deferred = gates[unit]
        if ((refs, deps) != (expected_refs, expected_deps) or not scope.startswith(name)
                or (kind == "보류") != deferred):
            raise ValueError(f"design scope mismatch: {unit}")
        if unit not in active:
            continue
        markers = re.findall(r"\*\*12/25 대조 · (일부 확인|간접 근거|조건 불일치)\*\*", scope)
        if (len(markers) != 1 or scope.count("**12/25 대조 · ") != 1
                or scope.count("[인수 조건]") != 1
                or f"[인수 조건]({REVIEW_URL}#L{number})" not in scope
                or not re.search(r"근거 \[[^\]]+\]\(" + re.escape(REPO) + r"/[^()\s]+\)", scope)):
            raise ValueError(f"review evidence missing or mismatched: {unit}")
        checked[unit] = {"name": name, "gate": gate, "review_2026_12_25": markers[0]}
    if checked.keys() != active or len(gates) != 152:
        raise ValueError("incomplete design review")
    return checked


def verify_review(progress, spec, active):
    review = _review_rows(design_rows(progress), spec, active)
    return dict(Counter(row["review_2026_12_25"] for row in review.values()))


def classify(paths):
    core = any(p.startswith(("Source/LifeLensCore/src/", "Source/LifeLensCore/include/")) for p in paths)
    web = any(p.startswith(("web/src/", "web/public/")) for p in paths)
    if core or web:
        return "both" if core and web else "core" if core else "web"
    if paths and all(p.startswith(("docs/", "tasks/")) for p in paths):
        return "docs"
    return "other"


def report_changes(index, records):
    active, owners, accepted = index
    counts, primary, pending, seen = Counter(), Counter(), [], set()
    for sha, subject, paths in records:
        kind = classify(paths)
        counts[kind] += 1
        match = re.search(r"(?:^Merge pull request #(\d+) |\(#(\d+)\)$)", subject)
        pr = int(match[1] or match[2]) if match else LEGACY_MERGES.get(sha)
        if kind in ("docs", "other"):
            continue
        if pr is None or pr not in owners:
            pending.append((sha, subject))
            continue
        if pr in seen:
            raise ValueError(f"repeated product PR {pr}")
        seen.add(pr)
        primary[owners[pr]] += 1
    if set(owners) - seen:
        raise ValueError(f"unverified product refs: {sorted(set(owners) - seen)}")
    print("Main changes:", dict(counts), "product:", sum(counts[k] for k in ("core", "web", "both")))
    print("Primary assignments:", dict(sorted(primary.items())))
    print("Active with primary changes:", len(active & primary.keys()), "of", len(active))
    print("No primary assignment (not a backlog):", sorted(active - primary.keys()))
    print("Full-scope evidence only:", sorted(accepted))
    for sha, subject in pending:
        print("UNMAPPED", sha, subject)
    return counts, primary, pending


def main_history(root, ref):
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=root, encoding="utf-8").strip()

    tip = git("rev-parse", "--verify", ref + "^{commit}")
    if BASE not in git("rev-list", "--first-parent", tip).splitlines():
        raise ValueError("full main history required from " + BASE)
    log = git("log", "--first-parent", "--diff-merges=first-parent", "--no-renames",
              "--name-only", "--format=@@%H %s", BASE + ".." + tip)
    for block in re.split(r"(?m)^@@(?=[0-9a-f]{40} )", log)[1:]:
        header, *paths = block.splitlines()
        yield header[:40], header[41:], [p for p in paths if p]


def _snapshot(data, plan, spec):
    progress = data.decode("utf-8").replace("\r\n", "\n")
    rows = list(design_rows(progress))
    active, owners, declarations = _design_index(rows, progress)
    review = _review_rows(rows, spec, active)
    verify_masterplan_ledger(plan, progress)
    verify_unified_ledger(progress)
    coverage = verify_system_coverage(progress)
    primary = {}
    for number, owner in sorted(owners.items()):
        primary.setdefault(owner, []).append(number)
    units = {}
    deferred = []
    for line, unit, refs, kind, deps, scope in rows:
        if unit not in active:
            if kind == "보류":
                deferred.append(unit)
            continue
        links = LINK.findall(scope)
        units[unit] = {
            "source_line": line,
            "class": kind,
            "official_ids": refs.split(", "),
            "prerequisites": deps.split(", "),
            "criterion": dict(links)["인수 조건"],
            **review[unit],
            "references": [
                {"label": label, "href": href,
                 "kind": href[len(REPO) + 1:].split("/")[0] if href.startswith(REPO + "/") else "other"}
                for label, href in links if label not in ("인수 조건", "전체 인수 근거")
            ],
            "primary_prs": primary.get(unit, []),
            "full_scope_declaration": declarations.get(unit),
            "implementation": "unknown",
            "execution": "unknown",
            "validation": "unknown",
            "merge": "unknown",
            "deployment": "unknown",
            "independent_acceptance": "unknown",
        }
    return {
        "ledger_sha256": hashlib.sha256(data).hexdigest(),
        "active_count": len(active),
        "excluded": {"deferred": sorted(deferred), "baseline": ["K01"]},
        "coverage": coverage,
        "review_2026_12_25": dict(Counter(row["review_2026_12_25"] for row in units.values())),
        "indexed_product_pr_count": len(owners),
        "outside_active_primary_prs": {u: p for u, p in primary.items() if u not in active},
        "declaration_count": len(declarations),
        "declaration_percent": 100 * len(declarations) / len(active),
        "independent_acceptance_unknown": len(active),
        "final_acceptance_percent": None,
        "units": units,
    }


def _compare(previous, current):
    def cohort(report):
        return {u: (row["class"], row["official_ids"], row["prerequisites"], row["criterion"])
                for u, row in report["units"].items()}

    if cohort(previous) != cohort(current):
        raise ValueError("different design cohort: cannot compare declaration rates")

    def declared(report):
        return {unit: row["full_scope_declaration"] for unit, row in report["units"].items()
                if row["full_scope_declaration"]}

    before, after = declared(previous), declared(current)
    return {
        "previous_ledger_sha256": previous["ledger_sha256"],
        "previous_declarations": before,
        "previous_declaration_percent": previous["declaration_percent"],
        "added": sorted(after.keys() - before.keys()),
        "removed": sorted(before.keys() - after.keys()),
        "changed_citations": sorted(u for u in before.keys() & after.keys() if before[u] != after[u]),
        "declaration_delta_pp": 100 * (len(after) - len(before)) / current["active_count"],
    }


def _checked_main(root, data):
    """Only attribute a ledger to a live main ref if the Git bytes match."""
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=root, timeout=30)

    ref = git("ls-remote", "--exit-code", REPO + ".git", "refs/heads/main")
    match = re.fullmatch(rb"([a-f0-9]{40})\trefs/heads/main\n", ref)
    if not match:
        raise ValueError("cannot resolve exact main SHA")
    sha = match[1].decode("ascii")
    if git("show", f"{sha}:{LEDGER}") != data:
        raise ValueError("ledger differs from main")
    return sha


def acceptance_report(root, previous=None, check_main=False):
    """Audit explicit citations only. The ledger cannot independently verify itself."""
    data = (root / LEDGER).read_bytes()
    plan = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md").read_text(encoding="utf-8")
    spec = (root / REVIEW).read_text(encoding="utf-8")
    report = _snapshot(data, plan, spec)
    main_sha = _checked_main(root, data) if check_main else None
    if main_sha:
        for row in report["units"].values():
            row["source_url"] = f"{REPO}/blob/{main_sha}/{LEDGER}#L{row['source_line']}"
    report.update({
        "scope": "active design rows only; declaration coverage, not product completion",
        "verification": "ledger structure only; links, delivery history and stage outcomes not verified",
        "source": LEDGER,
        "main_sha": main_sha,
        "comparison": None,
    })
    if previous is not None:
        report["comparison"] = _compare(_snapshot(previous.read_bytes(), plan, spec), report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--priority", action="store_true")
    mode.add_argument("--main-history", nargs="?", const="HEAD", metavar="REF")
    mode.add_argument("--acceptance-report", action="store_true", help=(
        "JSON coverage of standalone [전체 인수 근거] links to repository comments or reviews "
        "at the end of a row after a full stop; no independent acceptance inferred"))
    parser.add_argument("--previous-ledger", type=Path, help="compare a previous Markdown ledger in report mode")
    parser.add_argument("--check-main", action="store_true",
                        help="resolve GitHub main and require identical local ledger bytes in report mode")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    if args.acceptance_report:
        try:
            report = acceptance_report(root, args.previous_ledger, args.check_main)
        except (ValueError, OSError, subprocess.SubprocessError) as exc:
            parser.error(str(exc))
        print(json.dumps(report, ensure_ascii=False, sort_keys=True, indent=2))
        return
    if args.previous_ledger or args.check_main:
        parser.error("--previous-ledger and --check-main require --acceptance-report")
    plan = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md").read_text(encoding="utf-8")
    progress = (root / LEDGER).read_text(encoding="utf-8")

    index = design_index(progress)
    spec = (root / REVIEW).read_text(encoding="utf-8")
    print("2026-12-25 evidence review:", verify_review(progress, spec, index[0]))
    print("Design scope: active=%d, primary PRs=%d, accepted=%d (ledger declarations only)" %
          (len(index[0]), len(index[1]), len(index[2])))
    if args.priority:
        targets, order = effort_plan(progress)
        print("12/25 effort targets (%):", targets)
        for unit, tier, reach, parents in order:
            print(unit, f"P{tier}", "downstream", reach, "needs", ",".join(parents) or "ready")
    if args.main_history:
        _, _, pending = report_changes(index, main_history(root, args.main_history))
        if pending:
            raise SystemExit("assign new main changes before reporting complete coverage")
    counts = verify_masterplan_ledger(plan, progress)
    print(f"LifeLens roadmap tracking PASS: {counts}")
    unified = verify_unified_ledger(progress)
    print(f"LifeLens unified register PASS: {unified}")
    print(f"LifeLens system coverage PASS: {verify_system_coverage(progress)}")


if __name__ == "__main__":
    main()
