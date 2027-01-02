#!/usr/bin/env python3
"""Assemble the L03 Tier B evidence-only package into the evidence worktree.

Full raw receipts are large because SleepMinuteCredit emits one row per
resident-minute. This package preserves:
  * exact SHA-256/size manifest for every ON/ON_SLEEP full receipts.csv,
  * all non-SleepMinuteCredit receipt rows (gzip) for every ON/ON_SLEEP run,
  * full raw receipts for the small controlled/SAT runs,
  * every run's summary.json/checkpoints.txt,
  * analysis results, harness, probe, scripts, fixtures and reproduction steps.
Full raw receipts can be regenerated bit-identically with run_tier_b.py.
"""
import csv
import gzip
import hashlib
import json
import os
import shutil
from pathlib import Path

ROOT = Path("/workspace/l03-tier-b")
WORK = ROOT / "work"
OUT = Path("/workspace/l03-tier-b/evidencework/docs/evidence/l03-tier-b-2027-01-02")
HEADER_EXCLUDE = {"SleepMinuteCredit"}


def sha_file(path, buf=1 << 20):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            b = f.read(buf)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def copy_clean(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        dst.unlink()
    shutil.copyfile(src, dst)


def run_dirs():
    out = []
    for base, family in ((WORK / "runs", "matrix_or_pp"),
                         (WORK / "long", "long"),
                         (WORK / "sat", "sat"),
                         (WORK / "controlled", "controlled")):
        if not base.exists():
            continue
        for d in sorted(base.iterdir()):
            if d.is_dir() and (d / "summary.json").exists():
                out.append((family, d))
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for sub in ("harness", "scripts", "results", "raw/summaries",
                "raw/receipts_non_sleep", "raw/receipts_full_small"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)

    # Harness, probe, scripts, build metadata.
    copy_clean(ROOT / "harness/l03_tier_b.cpp", OUT / "harness/l03_tier_b.cpp")
    copy_clean(ROOT / "harness/wasm_probe.cpp", OUT / "harness/wasm_probe.cpp")
    copy_clean(ROOT / "scripts/run_tier_b.py", OUT / "scripts/run_tier_b.py")
    copy_clean(ROOT / "scripts/build_evidence.py", OUT / "scripts/build_evidence.py")
    copy_clean(ROOT / "l03_tier_b", OUT / "harness/l03_tier_b") if False else None
    copy_clean(ROOT / "work/results/analysis.json", OUT / "results/analysis.json")

    # Build metadata.
    build_info = []
    for label, path in (
        ("harness_sha256", ROOT / "harness/l03_tier_b.cpp"),
        ("wasm_probe_sha256", ROOT / "harness/wasm_probe.cpp"),
        ("scripts_run_tier_b_sha256", ROOT / "scripts/run_tier_b.py"),
        ("native_lib_sha256", ROOT / "build/liblifelens_core.a"),
        ("wasm_lib_sha256", ROOT / "build-web/liblifelens_core.a"),
        ("wasm_js_sha256", ROOT / "build-web/web/lifelens_core.js"),
        ("wasm_wasm_sha256", ROOT / "build-web/web/lifelens_core.wasm"),
    ):
        if path.exists():
            build_info.append(f"{label}={sha_file(path)} bytes={path.stat().st_size}")
    build_info.append("toolchain=GCC 14.2 /workspace/.tools/k02toolchain Release -O1 -ffp-contract=off")
    build_info.append("wasm_toolchain=Emscripten 7.0.5 (upstream 0c579737e35d4ae5609d3984dbda51ac113f7dff)")
    build_info.append("headless_chromium=Chromium 141.0.7390.37 viewport 390x844")
    (OUT / "harness/build_info.txt").write_text("\n".join(build_info) + "\n")

    # Copy WASM probe outputs.
    for name in ("node_eat_30d.jsonl", "node_sleep_30d.jsonl", "node_pp_idle_30d.jsonl"):
        src = ROOT / "wasm_node" / name
        if src.exists():
            copy_clean(src, OUT / "results" / name)
    for name in ("chromium_playwright.log", "chromium_eat_repeats.log"):
        src = ROOT / "wasm_web" / name
        if src.exists():
            copy_clean(src, OUT / "results" / name)

    # Summaries/checkpoints + manifest + non-sleep filtered receipts.
    manifest = []
    coverage_sleep = []
    for family, d in run_dirs():
        sm_path = d / "summary.json"
        ck_path = d / "checkpoints.txt"
        sm = json.load(open(sm_path))
        mode = sm.get("mode", "")
        rel = d.name
        copy_clean(sm_path, OUT / "raw/summaries" / rel / "summary.json")
        if ck_path.exists():
            copy_clean(ck_path, OUT / "raw/summaries" / rel / "checkpoints.txt")
        manifest.append(f"{sha_file(sm_path)} {sm_path.stat().st_size} {family}/{rel}/summary.json")
        if ck_path.exists():
            manifest.append(f"{sha_file(ck_path)} {ck_path.stat().st_size} {family}/{rel}/checkpoints.txt")
        rp = d / "receipts.csv"
        if not rp.exists():
            continue
        manifest.append(f"{sha_file(rp)} {rp.stat().st_size} {family}/{rel}/receipts.csv")
        if not str(mode).startswith("ON"):
            continue
        filtered = OUT / "raw/receipts_non_sleep" / (rel + "__non_sleep.csv.gz")
        sleep_rows = 0
        kept_rows = 0
        sleep_actor = {}
        with open(rp, newline="") as f, gzip.open(filtered, "wt", newline="", compresslevel=6) as g:
            reader = csv.DictReader(f)
            writer = csv.DictWriter(g, fieldnames=reader.fieldnames)
            writer.writeheader()
            for r in reader:
                if r["outcome"] == "SleepMinuteCredit":
                    sleep_rows += 1
                    a = r["actor"]
                    if a not in sleep_actor:
                        sleep_actor[a] = [0, 0.0, 0.0, 0, 0]
                    sleep_actor[a][0] += 1
                    sleep_actor[a][1] += float(r["sleep_recovery_gross"])
                    sleep_actor[a][2] += float(r["sleep_recovery_applied"])
                    sleep_actor[a][3] += 1 if r["protected_sleep"] == "1" else 0
                    sleep_actor[a][4] += 1 if r["exposed_emergency_only"] == "1" else 0
                else:
                    writer.writerow(r)
                    kept_rows += 1
        coverage_sleep.append({
            "run": rel, "family": family,
            "full_receipts_sha256": sha_file(rp),
            "full_receipts_bytes": rp.stat().st_size,
            "full_rows": sleep_rows + kept_rows,
            "non_sleep_rows": kept_rows,
            "sleep_minute_credit_rows": sleep_rows,
            "sleep_actor_totals": sleep_actor,
            "non_sleep_filtered_gz": str(filtered.relative_to(OUT)),
        })
        if family in ("sat", "controlled") and rp.stat().st_size < 5_000_000:
            fullgz = OUT / "raw/receipts_full_small" / (rel + ".csv.gz")
            with open(rp, "rb") as f_in, gzip.open(fullgz, "wb", compresslevel=6) as g:
                while True:
                    b = f_in.read(1 << 20)
                    if not b:
                        break
                    g.write(b)
    (OUT / "raw/manifest_sha256.txt").write_text("\n".join(manifest) + "\n")
    json.dump(coverage_sleep, open(OUT / "results/sleep_credit_totals.json", "w"), indent=1)

    # Fixtures tarball + hashes.
    fixtures = WORK / "fixtures"
    tar = OUT / "raw/fixtures.tgz"
    import tarfile
    with tarfile.open(tar, "w:gz") as tf:
        tf.add(fixtures, arcname="fixtures")
    fx = []
    for p in sorted(fixtures.rglob("*")):
        if p.is_file():
            fx.append(f"{sha_file(p)} {p.stat().st_size} {p.relative_to(fixtures)}")
    (OUT / "raw/fixtures_sha256.txt").write_text("\n".join(fx) + "\n")

    # Compact derived CSV summaries from analysis.json.
    a = json.load(open(OUT / "results/analysis.json"))
    with open(OUT / "results/determinism_summary.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["family", "seed", "group", "start_identical", "end_snapshot_identical",
                    "logs_sha_identical", "rng_state_sha_identical", "checkpoint_count",
                    "checkpoints_all_identical", "all_identical"])
        for x in a["determinism"]:
            cks = x.get("checkpoints", [])
            w.writerow([x["family"], x["seed"], x["group"], x["start_identical"],
                        x["end_snapshot_identical"], x["logs_sha_identical"],
                        x["rng_state_sha_identical"], len(cks),
                        all(c["identical"] and c["next1_identical"] for c in cks),
                        x["all_identical"]])
    with open(OUT / "results/suffix_summary.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["run", "mode", "offset", "minute", "continuous_rows", "restored_rows",
                    "suffix_equal_ignoring_sequence", "restored_end_snapshot_matches_continuous_next1"])
        for x in a["suffix"]:
            w.writerow([x["run"], x["mode"], x["offset"], x["minute"], x["continuous_rows"],
                        x["restored_rows"], x["suffix_equal_ignoring_sequence"],
                        x["restored_end_snapshot_matches_continuous_next1"]])
    with open(OUT / "results/exact_once_summary.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["run", "mode", "receipt_count", "sequence_contiguous_from_zero",
                    "duplicate_event_key_count"])
        for x in a["exact_once"]:
            w.writerow([x["run"], x["mode"], x["receipt_count"],
                        x["sequence_contiguous_from_zero"],
                        x["duplicate_event_key_count"]])
    with open(OUT / "results/coverage.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["kind", "outcome", "reason", "count"])
        for x in a["coverage"]:
            w.writerow([x["kind"], x["outcome"], x["reason"], x["count"]])
    print("evidence root", OUT)
    print("manifest entries", len(manifest), "receipt runs", len(coverage_sleep))


if __name__ == "__main__":
    main()
