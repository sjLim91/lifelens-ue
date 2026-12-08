"""Read-only inventory of tracked blobs. Identical content is not proof of non-use."""
import argparse
from collections import defaultdict
import json
import subprocess


def git(*args):
    return subprocess.check_output(("git", *args))


def inventory(revision):
    commit = git("rev-parse", "--verify", "--end-of-options", revision + "^{commit}").decode().strip()
    totals = defaultdict(lambda: {"files": 0, "bytes": 0})
    by_blob = defaultdict(list)
    special = []
    for row in git("ls-tree", "-r", "-l", "-z", commit).split(b"\0"):
        if not row:
            continue
        header, raw_path = row.split(b"\t", 1)
        mode, kind, oid, size = header.decode().split()
        path = raw_path.decode("utf-8", "surrogateescape")
        if kind != "blob" or mode == "120000":
            special.append(path)
            continue
        if path.startswith("web/public/"):
            scope = "web-public"
        elif path.startswith(("Source/", "Tests/")):
            scope = "core-native"
        elif path.startswith(("Clients/Web/", "web/")):
            scope = "web"
        elif path.startswith((".github/", "Tools/")) or path == "CMakeLists.txt":
            scope = "build-test-ci"
        elif path.startswith(("docs/", "tasks/")):
            scope = "records"
        else:
            scope = "other"
        totals[scope]["files"] += 1
        totals[scope]["bytes"] += int(size)
        by_blob[oid].append(path)
    return {
        "commit": commit,
        "scopes": dict(totals),
        "identical_blobs": {oid: sorted(paths) for oid, paths in by_blob.items() if len(paths) > 1},
        "links_or_submodules": sorted(special),
    }


def compare(baseline, current):
    old, new = baseline["identical_blobs"], current["identical_blobs"]
    return {
        "baseline_commit": baseline["commit"],
        "new_duplicate_paths": {
            oid: sorted(set(paths) - set(old.get(oid, ())))
            for oid, paths in new.items()
            if set(paths) - set(old.get(oid, ()))
        },
        "scope_delta": {
            scope: {
                metric: current["scopes"].get(scope, {}).get(metric, 0)
                - baseline["scopes"].get(scope, {}).get(metric, 0)
                for metric in ("files", "bytes")
            }
            for scope in sorted(set(baseline["scopes"]) | set(current["scopes"]))
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default="HEAD")
    parser.add_argument("--base")
    args = parser.parse_args()
    report = inventory(args.ref)
    report["interpretation"] = (
        "Tracked bytes, not packaged bytes or heap. Identical blobs can have independent "
        "runtime URLs, jobs or historical purposes. No deletion or unused verdict."
    )
    if args.base:
        report["comparison"] = compare(inventory(args.base), report)
    print(json.dumps(report, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
