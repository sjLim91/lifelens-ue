#!/usr/bin/env python3
"""Conservative two-lane scheduling for existing long-run acceptance checks."""
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time
import uuid

# Leave ~5 minutes before the existing 45-minute job timeout to settle both
# processes, publish their evidence and cover runner/checkout overhead.
PARALLEL_JOB_SECONDS = 40 * 60
TERMINATION_GRACE_SECONDS = 10
ORCHESTRATOR_PATHS = {
    b".github/workflows/core-tests.yml", b"Tools/core_longrun_lanes.py",
    b"Tools/ci_scope.py", b"Tools/tests/test_ci_scope.py",
}


def optional_root_limit(path, root, default):
    if path.parent == root and not path.exists():
        return default  # Linux hides some controller limits at the real root.
    return path.read_text().strip()


def verified_capacity(proc, cgroup, minimum_mib, affinity):
    if minimum_mib is None or not re.fullmatch(r"[1-9][0-9]{0,8}", minimum_mib):
        return False, "verified combined memory budget is not configured"
    if affinity < 2:
        return False, "CPU affinity grants less than two CPUs"
    # Restrict to the initial Linux cgroup namespace: a private namespace may
    # expose a mount whose "/" hides tighter limits on an ancestor. The stable
    # initial inode is PROC_CGROUP_INIT_INO in Linux include/linux/proc_ns.h.
    if (proc / "self/ns/cgroup").readlink() != Path("cgroup:[4026531835]"):
        return False, "private cgroup namespace can hide ancestor ceilings"
    # Only accept the normal directly mounted unified hierarchy; an unmapped
    # namespace, non-root mount, v1 or absent controller cannot prove capacity.
    roots = []
    for line in (proc / "self/mountinfo").read_text().splitlines():
        fields, sep, fs = line.partition(" - ")
        if sep and fs.split()[0] == "cgroup2":
            roots.append(fields.split()[3:5])
    if ["/", str(cgroup)] not in roots:
        return False, "cannot map the full cgroup v2 controller hierarchy"
    paths = [line[3:] for line in (proc / "self/cgroup").read_text().splitlines()
             if line.startswith("0::")]
    if len(paths) != 1 or not paths[0].startswith("/") or ".." in Path(paths[0]).parts:
        return False, "cannot map runner process to its cgroup"
    available_match = re.search(r"^MemAvailable:\s+(\d+) kB$", (proc / "meminfo").read_text(), re.M)
    if not available_match:
        return False, "host available memory is not observable"
    available = int(available_match[1]) * 1024
    group = cgroup / paths[0].lstrip("/")
    for ancestor in [group, *group.parents]:
        if ancestor != cgroup and cgroup not in ancestor.parents:
            break
        quota, period = optional_root_limit(ancestor / "cpu.max", cgroup, "max 100000").split()
        if int(period) <= 0 or (quota != "max" and int(quota) < 2 * int(period)):
            return False, "cgroup CPU bandwidth grants less than two CPUs"
        hard_limit = optional_root_limit(ancestor / "memory.max", cgroup, "max")
        if hard_limit != "max":
            available = min(available, int(hard_limit) - int((ancestor / "memory.current").read_text()))
        # Treat a soft throttle threshold as a real budget too, if configured.
        high = optional_root_limit(ancestor / "memory.high", cgroup, "max")
        if high != "max":
            available = min(available, int(high) - int((ancestor / "memory.current").read_text()))
    if available < int(minimum_mib) * 1024**2:
        return False, "available memory is below verified combined budget"
    return True, "affinity, cgroup bandwidth and configured verified memory budget meet the gate"


def job_deadline():
    started = int(os.environ["LIFELENS_CORE_JOB_STARTED_NS"]) / 1_000_000_000
    now = time.monotonic()
    if not 0 <= started <= now or now - started >= PARALLEL_JOB_SECONDS:
        raise ValueError("valid long-run job deadline unavailable")
    return started + PARALLEL_JOB_SECONDS


def plan():
    try:
        allowed, reason = verified_capacity(
            Path("/proc"), Path("/sys/fs/cgroup"),
            os.getenv("LIFELENS_LONGRUN_VERIFIED_MIN_MIB"), len(os.sched_getaffinity(0)),
        )
        if allowed:
            job_deadline()
    except (AttributeError, OSError, ValueError, IndexError, KeyError) as error:
        allowed, reason = False, f"runner capacity could not be verified ({type(error).__name__})"
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        print(f"parallel={str(allowed).lower()}", file=output)
    print(f"365-day schedule: {'parallel' if allowed else 'sequential'} ({reason})")
    return 0


def checkout_proof():
    pull = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())["pull_request"]
    base, head = pull["base"]["sha"], pull["head"]["sha"]

    def resolve(ref):
        return subprocess.check_output(["git", "rev-parse", ref], text=True).strip()

    actual, actual_tree = resolve("HEAD"), resolve("HEAD^{tree}")
    head_tree = resolve(head + "^{tree}")
    ancestor = subprocess.run(["git", "merge-base", "--is-ancestor", base, head]).returncode
    if ancestor not in {0, 1}:
        raise RuntimeError("could not verify PR checkout provenance")
    matches = head_tree == actual_tree
    paths = set(subprocess.check_output(
        ["git", "diff", "--no-renames", "--name-only", "-z", f"{base}...{head}"]
    ).split(b"\0"))
    strict = bool(paths & ORCHESTRATOR_PATHS)
    exact = ancestor == 0 and matches
    print(json.dumps({"checked_out_commit": actual, "checked_out_tree": actual_tree,
                      "pr_base": base, "pr_head": head, "pr_head_tree": head_tree,
                      "base_is_ancestor_of_head": ancestor == 0,
                      "checkout_tree_equals_pr_head": matches,
                      "orchestrator_diff": strict,
                      "acceptance_basis": "exact-head-tree" if exact else "merged-tree-only"}), flush=True)
    if strict and not exact:
        raise RuntimeError("long-run orchestrator changes require a fresh base and exact head tree")
    return 0


def supervise(processes, deadline, interrupted, grace=TERMINATION_GRACE_SECONDS):
    """Wait both isolated process groups; never block artifact collection indefinitely."""
    def group_alive(process):
        process.poll()  # reap the shell, without forgetting live descendants
        try:
            os.killpg(process.pid, 0)
            return True
        except ProcessLookupError:
            return False

    def signal_groups(signum):
        for process in processes.values():
            try:
                os.killpg(process.pid, signum)
            except ProcessLookupError:
                pass

    def active_until(limit, watch_interrupt=False):
        while any(group_alive(process) for process in processes.values()):
            remaining = limit - time.monotonic()
            if remaining <= 0 or (watch_interrupt and interrupted()):
                return True
            time.sleep(min(0.1, remaining))
        return False

    unfinished = active_until(deadline, watch_interrupt=True)
    if unfinished:
        signal_groups(signal.SIGTERM)
        if active_until(time.monotonic() + grace):
            signal_groups(signal.SIGKILL)
            active_until(time.monotonic() + grace)
    statuses = {lane: p.poll() for lane, p in processes.items()}
    return statuses, unfinished and not interrupted()


def run():
    # Command blocks are defined once, shared with the sequential fallback.
    commands = {"al1": os.environ["LIFELENS_LONGRUN_AL1"],
                "sleep": os.environ["LIFELENS_LONGRUN_SLEEP"]}
    if any(not command.strip() for command in commands.values()):
        raise ValueError("missing acceptance command")
    deadline = job_deadline()
    logs = Path("longrun-lane-logs")
    logs.mkdir()
    processes, statuses = {}, {}
    interrupted = None

    def relay(signum, _frame):
        nonlocal interrupted
        interrupted = signum

    for signum in (signal.SIGINT, signal.SIGTERM):
        signal.signal(signum, relay)
    for lane, command in commands.items():
        try:
            with (logs / f"{lane}.stdout").open("wb") as stdout, (logs / f"{lane}.stderr").open("wb") as stderr:
                p = subprocess.Popen(["bash", "-e", "-o", "pipefail", "-c", command],
                                     stdout=stdout, stderr=stderr, start_new_session=True)
                processes[lane] = p
        except OSError as error:
            print(f"{lane}: failed to start: {error}", file=sys.stderr)
            statuses[lane] = 127
    finished, timed_out = supervise(processes, deadline, lambda: interrupted)
    statuses.update(finished)
    (logs / "status.json").write_text(json.dumps(
        {"lanes": statuses, "timed_out": timed_out, "signal": interrupted},
        sort_keys=True,
    ) + "\n", encoding="utf-8")
    for lane in commands:
        print(f"::group::365-day {lane}: exit {statuses[lane]}", flush=True)
        # Raw file logs are uploaded. Preview only a bounded suffix, with
        # GitHub command parsing disabled while printing arbitrary child output.
        marker = uuid.uuid4().hex
        print(f"::stop-commands::{marker}", flush=True)
        for stream in ("stdout", "stderr"):
            path = logs / f"{lane}.{stream}"
            if not path.is_file():
                continue
            with path.open("rb") as source:
                source.seek(max(0, path.stat().st_size - 65536))
                print(source.read().decode(errors="replace"), flush=True)
        print(f"::{marker}::", flush=True)
        print("::endgroup::", flush=True)
    if interrupted:
        return 128 + interrupted
    if timed_out:
        print("parallel long-run deadline exceeded; see lane evidence", file=sys.stderr)
        return 124

    for lane in commands:
        status = statuses[lane]
        if status:
            return status if status > 0 else 128 - status
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        sys.exit(plan())
    if sys.argv[1:] == ["run"]:
        sys.exit(run())
    if sys.argv[1:] == ["checkout-proof"]:
        sys.exit(checkout_proof())
    sys.exit("expected plan, run or checkout-proof")
