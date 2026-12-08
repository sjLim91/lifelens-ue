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
UNIFIED_TRACK = re.compile(r"^### ([ABCD]) — .+ \((40|30|20|10)%\)$")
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
    if tracks != {"A": 40, "B": 30, "C": 20, "D": 10}:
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


def main():
    root = Path(__file__).resolve().parents[1]
    plan = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_MASTERPLAN_2026-10-20.md").read_text(encoding="utf-8")
    progress = (root / "docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md").read_text(encoding="utf-8")
    counts = verify_masterplan_ledger(plan, progress)
    print(f"LifeLens roadmap tracking PASS: {counts}")
    unified = verify_unified_ledger(progress)
    print(f"LifeLens unified register PASS: {unified}")
    print(f"LifeLens system coverage PASS: {verify_system_coverage(progress)}")


if __name__ == "__main__":
    main()
