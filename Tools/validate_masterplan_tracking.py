"""Fail-closed structural checks for the canonical 86-unit LifeLens roadmap ledger.

This checks document consistency only, not actual GitHub CI/merge evidence.
"""
from collections import Counter
from pathlib import Path
import re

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
    for line in progress.splitlines():
        if not re.match(r"^\| [KPLEISCD]\d\d \|", line):
            continue
        unit, refs, kind, parents, scope = [x.strip() for x in line.split("|")[1:-1]]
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
    for tier, goals in enumerate(("L09 P18 C03 C04 C13", "E10 L03 E14", "I14 S10 S14 L12 C11 E21")):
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


def design_index(progress):
    tasks, owners, accepted = {}, {}, set()
    classes = Counter()
    for line in progress.splitlines():
        if not re.match(r"^\| [KPLEISCD]\d\d \|", line):
            continue
        unit, refs, kind, deps, scope = [s.strip() for s in line.split("|")[1:-1]]
        if unit in tasks:
            raise ValueError(f"duplicate design task {unit}")
        tasks[unit] = kind
        classes[kind] += 1
        if "전체 인수 근거" in scope:
            if not re.search(r"\[전체 인수 근거\]\(https://github\.com/sjLim91/lifelens-ue/\S+\)", scope):
                raise ValueError(f"missing acceptance evidence {unit}")
            accepted.add(unit)
    expected = {"기준 증거 인수": 1, "보류": 24, "보강": 74, "계약 확장": 38, "검증·계측": 15}
    if classes != expected or tasks.get("K01") != "기준 증거 인수":
        raise ValueError(f"review approved design scope: {classes}")
    active = {u for u, k in tasks.items() if k in ("보강", "계약 확장", "검증·계측")}
    if not accepted <= active:
        raise ValueError("non-active acceptance")
    for line in progress.splitlines():
        if not line.startswith("- MAIN "):
            continue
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
    return active, owners, accepted


def verify_review(progress, spec, active):
    """Bind the dated review to the approved rows, including their dependencies."""
    gates = {}
    for line_no, line in enumerate(spec.splitlines(), 1):
        if not re.match(r"^\| [KPLEISCD]\d\d \| W\d", line):
            continue
        unit, wave, refs, name, deps, gate = [s.strip() for s in line.split("|")[1:-1]]
        if unit in gates or not gate:
            raise ValueError(f"invalid design gate {unit}")
        gates[unit] = (line_no, refs, deps)
    counts, checked = Counter(), set()
    for line in progress.splitlines():
        if not re.match(r"^\| [KPLEISCD]\d\d \|", line):
            continue
        unit, refs, kind, deps, scope = [s.strip() for s in line.split("|")[1:-1]]
        if unit not in active:
            continue
        number, expected_refs, expected_deps = gates[unit]
        markers = re.findall(r"\*\*12/25 대조 · (일부 확인|간접 근거|조건 불일치)\*\*", scope)
        if (len(markers) != 1 or (refs, deps) != (expected_refs, expected_deps)
                or f"final_review.md#L{number})" not in scope or "근거 [" not in scope):
            raise ValueError(f"review evidence missing or mismatched: {unit}")
        counts[markers[0]] += 1
        checked.add(unit)
    if checked != active or len(gates) != 152:
        raise ValueError("incomplete design review")
    return dict(counts)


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
    import subprocess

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


def main():
    root = Path(__file__).resolve().parents[1]
    plan = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md").read_text(encoding="utf-8")
    progress = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")
    import sys

    index = design_index(progress)
    spec = (root / "docs/rearchitecture/LifeLens_rearchitecture_2026-12-10_final_review.md").read_text(encoding="utf-8")
    print("2026-12-25 evidence review:", verify_review(progress, spec, index[0]))
    print("Design scope: active=%d, primary PRs=%d, accepted=%d" %
          (len(index[0]), len(index[1]), len(index[2])))
    if sys.argv[1:2] == ["--priority"]:
        targets, order = effort_plan(progress)
        print("12/25 effort targets (%):", targets)
        for unit, tier, reach, parents in order:
            print(unit, f"P{tier}", "downstream", reach, "needs", ",".join(parents) or "ready")
    if sys.argv[1:2] == ["--main-history"]:
        _, _, pending = report_changes(index, main_history(root, sys.argv[2] if len(sys.argv) > 2 else "HEAD"))
        if pending:
            raise SystemExit("assign new main changes before reporting complete coverage")
    counts = verify_masterplan_ledger(plan, progress)
    print(f"LifeLens roadmap tracking PASS: {counts}")
    unified = verify_unified_ledger(progress)
    print(f"LifeLens unified register PASS: {unified}")
    print(f"LifeLens system coverage PASS: {verify_system_coverage(progress)}")


if __name__ == "__main__":
    main()
