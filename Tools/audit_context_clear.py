"""K02: compare native Core token clears with the reviewed source locations."""
from collections import Counter
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CORE = ROOT / "Source/LifeLensCore"
EVIDENCE = ROOT / "docs/evidence/k02-context-clear.md"
TESTS = (
    "test_determinism", "test_cognitive_causal_journal", "test_resident_production_plan",
    "test_context_action_completion", "test_context_action_competing_parenting",
    "test_snapshot_codec", "test_civilization_spatial_targets", "test_knowledge_teaching_budget",
    "test_wildlife_subsistence", "test_dependent_escort_continuation",
    "test_dependent_deprivation_mortality", "test_resident_gather_goal_failure",
    "test_intersettlement_trade", "test_al2_survival_cognition_resume",
    "test_resident_gather_assessment",
)
LOCATION = re.compile(r"^\s*\[(.+?):(\d+):(\d+)\] ")
HELPER = re.compile(r"&(?:cancelOwnedContext|rejectCompetingEscort)\b")
CLEAR = "lifelens::PendingContextAction::clear ("


def calls(lines, core):
    """Use resolved C++ type, not the spelling of the receiver or a nearby clear()."""
    for line in lines:
        if CLEAR not in line and "::operator() (" not in line:
            continue
        match = LOCATION.match(line)
        statement = line[match.end():] if match else line.lstrip()
        if statement.startswith(CLEAR):
            kind = "clear"
        elif ("::<lambda" in statement and "::operator() (" in statement
              and '"' not in statement and (helper := HELPER.search(statement))):
            kind = helper[0][1:]
        else:
            continue
        if not match:
            raise ValueError("missing compiler location: " + line.strip())
        path = Path(match[1]).resolve().relative_to(core)
        yield (path.as_posix(), int(match[2]), int(match[3]), kind)


def inventory(build, core):
    target = build / "CMakeFiles/lifelens_core.dir"
    objects = {p.relative_to(target).as_posix() for p in target.rglob("*.o")}
    entries = json.loads((build / "compile_commands.json").read_text(encoding="utf-8"))
    expected = {Path(row["output"]).relative_to(target.relative_to(build)).as_posix()
                for row in entries if row["output"].startswith("CMakeFiles/lifelens_core.dir/")}
    if not expected or expected != objects:
        raise ValueError(f"incomplete Core objects: {sorted(expected ^ objects)}")
    sites = set()
    for obj in sorted(objects):
        path = target / obj
        dumps = list(path.parent.glob(path.stem + ".*.gimple"))
        if len(dumps) != 1 or not dumps[0].stat().st_size:
            raise ValueError(f"missing or ambiguous GIMPLE for {obj}")
        with dumps[0].open(encoding="utf-8") as stream:
            sites.update(calls(stream, core))
    if not sites:
        raise ValueError("no token sites found")
    return sorted(objects), sorted(sites)


def verify(sites, evidence, core):
    reviewed = set()
    for row in evidence.splitlines():
        if not row.startswith("| src/"):
            continue
        fields = [s.strip() for s in row.split("|")[1:-1]]
        if len(fields) != 5 or not all(fields) or fields[2] not in {"해제", "조건부", "없음", "위임"}:
            raise ValueError("incomplete review: " + row)
        path, line, column = fields[0].rsplit(":", 2)
        key = (path, int(line), int(column), fields[1])
        if (fields[1] != "clear") != (fields[2] == "위임"):
            raise ValueError("incorrect helper classification: " + row)
        if key in reviewed:
            raise ValueError(f"duplicate review: {key}")
        reviewed.add(key)
    if not reviewed or reviewed != set(sites):
        raise ValueError(f"unreviewed: {sorted(set(sites) - reviewed)}, "
                         f"stale: {sorted(reviewed - set(sites))}")
    # A changed ownership guard can leave every call in the same position.
    hashes = re.findall(r"^([0-9a-f]{64})  (\S+)$", evidence, re.MULTILINE)
    paths = {s[0] for s in sites} | {"include/lifelens/ContextAction.h", "src/CognitiveCausalJournal.cpp"}
    if len(hashes) != len(paths) or {p for _, p in hashes} != paths:
        raise ValueError("incomplete or duplicate reviewed source hashes")
    for digest, path in hashes:
        if hashlib.sha256((core / path).read_bytes()).hexdigest() != digest:
            raise ValueError(f"source changed, review required: {path}")


def run(*args, cwd):
    subprocess.run(args, cwd=cwd, stdout=sys.stderr, check=True)


def exercise(build, sites):
    run("cmake", "--build", ".", "--target", *TESTS, "-j2", cwd=build)
    run("ctest", "-R", "^(" + "|".join(TESTS) + ")$", "--output-on-failure",
        "--output-junit", "k02.xml", cwd=build)
    verify_tests(build / "k02.xml")
    return line_counts(build, sites)


def verify_tests(report):
    cases = ET.parse(report).findall("testcase")
    if Counter(c.get("name") for c in cases) != Counter(TESTS):
        raise ValueError("incomplete native test suite")
    for case in cases:
        if case.get("status") != "run" or any(case.find(tag) is not None
                                               for tag in ("failure", "error", "skipped")):
            raise ValueError(f"incomplete native test: {case.get('name')}")


def line_counts(build, sites):
    counts = Counter()
    for path in sorted({s[0] for s in sites}):
        obj = build / "CMakeFiles/lifelens_core.dir" / (path + ".o")
        if not obj.with_suffix(".gcda").is_file():
            raise ValueError(f"no fresh coverage for {path}")
        raw = subprocess.check_output(["gcov", "-jt", str(obj)], cwd=build)
        for source in json.loads(raw)["files"]:
            if Path(source["file"]).resolve() == CORE / path:
                for row in source["lines"]:
                    counts[path, row["line_number"]] += row["count"]
    if any(s[:2] not in counts for s in sites):
        raise ValueError("missing gcov line information")
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exercise", action="store_true", help="run focused CTest and collect line counts")
    args = parser.parse_args()
    flags = "-O0 -fdump-tree-gimple-lineno"
    if args.exercise:
        flags += " --coverage -fprofile-filter-files=LifeLensCore/src/"
    with tempfile.TemporaryDirectory(prefix="lifelens-k02-") as directory:
        build = Path(directory)
        run("cmake", "-S", str(CORE), "-B", ".", "-G", "Unix Makefiles",
            "-DCMAKE_CXX_COMPILER=g++", "-DCMAKE_EXPORT_COMPILE_COMMANDS=ON",
            "-DCMAKE_CXX_FLAGS=" + flags, cwd=build)
        run("cmake", "--build", ".", "--target", "lifelens_core", "-j2", cwd=build)
        objects, sites = inventory(build, CORE)
        verify(sites, EVIDENCE.read_text(encoding="utf-8"), CORE)
        counts = exercise(build, sites) if args.exercise else {}
        print(json.dumps({
            "objects": objects, "counts": Counter(s[3] for s in sites),
            "tests_passed": TESTS if args.exercise else [],
            "sites": [{"path": p, "line": n, "column": c, "kind": k,
                       "gcov_line_count": counts.get((p, n))} for p, n, c, k in sites],
        }, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(f"K02 audit failed: {error}")
