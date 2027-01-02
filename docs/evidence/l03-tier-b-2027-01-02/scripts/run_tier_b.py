#!/usr/bin/env python3
"""L03 Tier B isolated completion-receipt observation orchestration.

Runs the external Tier B harness against the isolated branch LifeLensCore.
Stages: fixtures | matrix | long | pp | sat | suffix | analyze | all
"""
import concurrent.futures as cf
import csv
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path("/workspace/l03-tier-b")
BIN = ROOT / "l03_tier_b"
WORK = ROOT / "work"
FIX = WORK / "fixtures"
RUNS = WORK / "runs"
LONG = WORK / "long"
SUFFIX = WORK / "suffix"
SAT = WORK / "sat"
REPORT = WORK / "results"

PRIMARY = [42, 77, 874213954]
SUPPORT = [17, 76, 27]
ALL = PRIMARY + SUPPORT
MATRIX_GROUPS = ["IDLE", "EAT", "SLEEP", "NOFOOD"]
PP_GROUPS = ["PP_IDLE", "PP_EAT", "PP_NOFOOD"]
CK_MATRIX = [1440, 10080, 43200]
BIRTH_OFFSET = 403200
CK_LONG = [1440, 10080, 43200, BIRTH_OFFSET, BIRTH_OFFSET + 1440,
           BIRTH_OFFSET + 10080, BIRTH_OFFSET + 43200]
LONG_MINUTES = BIRTH_OFFSET + 43200 + 1
MATRIX_MINUTES = 43201


def sh(cmd, timeout=1800, log=None):
    t0 = time.time()
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=timeout)
    dt = time.time() - t0
    if log:
        Path(log).parent.mkdir(parents=True, exist_ok=True)
        with open(log, "w") as f:
            f.write("$ " + " ".join(map(str, cmd)) + "\n")
            f.write(p.stdout)
            f.write(f"\nexit={p.returncode} elapsed={dt:.1f}s\n")
    if p.returncode != 0:
        print("FAILED:", " ".join(map(str, cmd)), "\n", p.stdout[-2000:])
    return p.returncode, p.stdout, dt


def sha_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_checkpoints(path):
    info = {"ck": {}, "next1": {}, "start_minute": None, "start_sha256": None}
    for line in open(path):
        line = line.strip()
        if line.startswith("start_minute="):
            info["start_minute"] = int(line.split("=")[1])
        elif line.startswith("start_sha256="):
            info["start_sha256"] = line.split("=")[1]
        elif line.startswith("ck="):
            d = dict(p.split("=", 1) for p in line.split() if "=" in p)
            info["ck"][int(d["ck"])] = {
                "minute": int(d["minute"]), "sha256": d["sha256"], "bytes": int(d["bytes"])}
        elif line.startswith("next1_"):
            d = dict(p.split("=", 1) for p in line.split() if "=" in p)
            off = int(line.split()[0].split("_")[1])
            info["next1"][off] = {
                "minute": int(d["minute"]), "sha256": d["sha256"], "bytes": int(d["bytes"])}
    return info


def stage_fixtures():
    FIX.mkdir(parents=True, exist_ok=True)
    for s in ALL:
        d = FIX / str(s)
        d.mkdir(parents=True, exist_ok=True)
        if not (d / "base_start.bin").exists():
            sh([BIN, "fixture", str(s), str(d)], log=d / "fixture.log")
        for g in MATRIX_GROUPS:
            if not (d / f"start_{g}.bin").exists():
                sh([BIN, "group-start", str(d / "base_start.bin"), g,
                    str(d / f"start_{g}.bin")], log=d / f"groupstart_{g}.log")
        print(f"fixture seed={s} ready")


def run_one(args):
    family, seed, group, mode, start, outdir, minutes, cks = args
    if (outdir / "summary.json").exists():
        return family, seed, group, mode, 0, 0.0, "cached"
    outdir.mkdir(parents=True, exist_ok=True)
    rc, out, dt = sh([BIN, "run", str(start), group, mode, str(outdir),
                      str(minutes), ",".join(map(str, cks))],
                     log=outdir / "run.log", timeout=1800)
    return family, seed, group, mode, rc, dt, out.strip().splitlines()[-1] if out.strip() else ""


def stage_matrix():
    jobs = []
    for s in ALL:
        for g in MATRIX_GROUPS:
            for m in ("ON", "OFF"):
                jobs.append(("pregnancy_matrix", s, g, m,
                             FIX / str(s) / f"start_{g}.bin",
                             RUNS / f"{s}_{g}_{m}", MATRIX_MINUTES, CK_MATRIX))
    # Coexistence with the existing SleepDiagnostics observer on primary seeds.
    for s in PRIMARY:
        for g in ("EAT", "SLEEP"):
            jobs.append(("coexist_sleep_diag", s, g, "ON_SLEEP",
                         FIX / str(s) / f"start_{g}.bin",
                         RUNS / f"{s}_{g}_ON_SLEEP", MATRIX_MINUTES, CK_MATRIX))
    t0 = time.time()
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for family, s, g, m, rc, dt, tail in ex.map(run_one, jobs):
            print(f"matrix {family} seed={s} group={g} mode={m} rc={rc} {dt:.1f}s {tail[-120:]}")
    print(f"matrix stage done in {time.time()-t0:.1f}s")


def stage_long():
    jobs = []
    for s in PRIMARY:
        for m in ("ON", "OFF"):
            jobs.append(("natural_long", s, "IDLE", m,
                         FIX / str(s) / "start_IDLE.bin",
                         LONG / f"{s}_{m}", LONG_MINUTES, CK_LONG))
    for m in ("ON", "OFF"):
        t0 = time.time()
        batch = [j for j in jobs if j[3] == m]
        with cf.ThreadPoolExecutor(max_workers=3) as ex:
            for family, s, g, mode, rc, dt, tail in ex.map(run_one, batch):
                print(f"long seed={s} mode={mode} rc={rc} {dt:.1f}s {tail[-120:]}")
        print(f"long {m} done in {time.time()-t0:.1f}s")


def stage_pp():
    jobs = []
    for s in PRIMARY:
        birth_ck = LONG / f"{s}_ON" / f"ck_{BIRTH_OFFSET}.bin"
        if not birth_ck.exists():
            print(f"seed {s}: missing birth checkpoint")
            continue
        d = FIX / str(s)
        for g in PP_GROUPS:
            out = d / f"pp_start_{g}.bin"
            if not out.exists():
                sh([BIN, "group-start", str(birth_ck), g, str(out)],
                   log=d / f"pp_groupstart_{g}.log")
        for g in PP_GROUPS:
            for m in ("ON", "OFF"):
                jobs.append(("postpartum", s, g, m, d / f"pp_start_{g}.bin",
                             RUNS / f"{s}_{g}_{m}", MATRIX_MINUTES, CK_MATRIX))
    t0 = time.time()
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for family, s, g, m, rc, dt, tail in ex.map(run_one, jobs):
            print(f"pp seed={s} group={g} mode={m} rc={rc} {dt:.1f}s {tail[-120:]}")
    print(f"pp stage done in {time.time()-t0:.1f}s")


def stage_sat():
    SAT.mkdir(parents=True, exist_ok=True)
    # Branch from a real postpartum state at minute 403950 where the seed42
    # PP_IDLE run issues a Feed; save the pre-Feed checkpoint.
    pre = SAT / "pre_403950.bin"
    if not pre.exists():
        prebase = FIX / "42" / "pp_start_PP_IDLE.bin"
        if not prebase.exists():
            print("missing pp birth fixture for SAT")
            return
        tmp = SAT / "pre_run"
        tmp.mkdir(parents=True, exist_ok=True)
        sh([BIN, "run", str(prebase), "PP_IDLE", "ON", str(tmp), "270", "270"],
           log=tmp / "run.log")
        shutil.copyfile(tmp / "ck_270.bin", pre)
    groups = ["SAT_NORMAL", "SAT_NEAR", "SAT_FULL"]
    for g in groups:
        start = SAT / f"start_{g}.bin"
        if not start.exists():
            sh([BIN, "group-start", str(pre), g, str(start)], log=SAT / f"gs_{g}.log")
        for m in ("ON", "OFF"):
            outdir = SAT / f"run_{g}_{m}"
            if not (outdir / "summary.json").exists():
                sh([BIN, "run", str(start), g, m, str(outdir), "1", "1"],
                   log=outdir / "run.log")
        print(f"sat {g} done")
    # Controlled supply shortage scenario from the birth snapshot.
    if (FIX / "42" / "pp_start_PP_IDLE.bin").exists():
        start = SAT / "start_SUPPLY_SHORT.bin"
        if not start.exists():
            sh([BIN, "group-start", str(FIX / "42" / "pp_start_PP_IDLE.bin"),
                "SUPPLY_SHORT", str(start)], log=SAT / "gs_SUPPLY_SHORT.log")
        for m in ("ON", "OFF"):
            outdir = SAT / f"run_SUPPLY_SHORT_{m}"
            if not (outdir / "summary.json").exists():
                sh([BIN, "run", str(start), "SUPPLY_SHORT", m, str(outdir), "1441", "1440"],
                   log=outdir / "run.log")
        print("sat SUPPLY_SHORT done")


def collect_on_runs():
    out = []
    for base in (RUNS, LONG, SAT):
        if not base.exists():
            continue
        for d in sorted(base.iterdir()):
            if not (d / "summary.json").exists():
                continue
            summary = json.load(open(d / "summary.json"))
            if not str(summary.get("mode", "")).startswith("ON"):
                continue
            ck = parse_checkpoints(d / "checkpoints.txt")
            if not ck["ck"]:
                continue
            out.append((d, summary, ck))
    return out


def stage_suffix():
    jobs = []
    seen = set()
    for d, summary, ck in collect_on_runs():
        key = (str(d), summary["mode"])
        if key in seen:
            continue
        seen.add(key)
        for off, meta in ck["ck"].items():
            ckfile = d / f"ck_{off}.bin"
            if not ckfile.exists():
                continue
            # Only offsets where the continuous run actually advanced one more minute.
            if off not in ck["next1"]:
                continue
            outdir = SUFFIX / (d.name + "__" + summary["mode"] + f"__suffix_{off}")
            if (outdir / "summary.json").exists():
                continue
            jobs.append((d, summary, off, ckfile, outdir))
    print(f"suffix jobs={len(jobs)}")
    def one(job):
        d, summary, off, ckfile, outdir = job
        outdir.parent.mkdir(parents=True, exist_ok=True)
        rc, out, dt = sh([BIN, "run", str(ckfile), summary["group"],
                          summary["mode"], str(outdir), "1", "0"],
                         log=outdir.parent / (outdir.name + ".run.log") if False else None, timeout=600)
        return d.name, off, rc, dt
    t0 = time.time()
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for name, off, rc, dt in ex.map(one, jobs):
            print(f"suffix {name} off={off} rc={rc} {dt:.2f}s")
    print(f"suffix stage done in {time.time()-t0:.1f}s")


def load_receipts(path):
    if not path.exists():
        return [], []
    f = open(path, newline="")
    r = csv.DictReader(f)
    rows = list(r)
    f.close()
    return r.fieldnames, rows


def normalize_receipt_row(row, fields):
    return tuple(row[k] for k in fields if k != "sequence")


def stream_receipts(path, keep_minutes=None):
    """Stream receipts.csv; return summary without retaining all rows."""
    count = 0
    counts = Counter()
    kinds = set()
    seq_ok = True
    key_counts = Counter()
    kept = defaultdict(list)
    h = hashlib.sha256()
    fields = None
    with open(path, newline="") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames or []
        norm_fields = [x for x in fields if x != "sequence"]
        for r in reader:
            if int(r["sequence"]) != count:
                seq_ok = False
            count += 1
            counts[(r["kind"], r["outcome"], r["reason"])] += 1
            kinds.add(r["kind"])
            key_counts[(r["minute"], r["kind"], r["outcome"], r["stage"], r["reason"],
                        r["actor"], r["recipient"], r["pending_token"])] += 1
            if keep_minutes is not None and int(r["minute"]) in keep_minutes:
                kept[int(r["minute"])].append(tuple(r[x] for x in norm_fields))
            h.update(("\x1f".join(r[x] for x in norm_fields) + "\n").encode())
    dups = [{"key": list(k), "count": v} for k, v in key_counts.items() if v > 1]
    return {
        "count": count, "counts": counts, "kinds": sorted(kinds), "seq_ok": seq_ok,
        "dups": dups, "kept": kept, "normalized_sha256": h.hexdigest(),
    }


def analyze():
    REPORT.mkdir(parents=True, exist_ok=True)
    determinism = []
    receipt_summaries = []
    exact_once = []
    suffix_results = []

    pairs = []
    for s in ALL:
        for g in MATRIX_GROUPS:
            pairs.append(("pregnancy_matrix", s, g))
        if s in PRIMARY:
            for g in PP_GROUPS:
                pairs.append(("postpartum", s, g))
    for s in PRIMARY:
        pairs.append(("natural_long", s, "IDLE"))

    for family, s, g in pairs:
        if family == "natural_long":
            on_dir, off_dir = LONG / f"{s}_ON", LONG / f"{s}_OFF"
        else:
            on_dir, off_dir = RUNS / f"{s}_ON" if False else RUNS / f"{s}_{g}_ON", RUNS / f"{s}_{g}_OFF"
        if not (on_dir / "summary.json").exists() or not (off_dir / "summary.json").exists():
            continue
        on_s, off_s = json.load(open(on_dir / "summary.json")), json.load(open(off_dir / "summary.json"))
        on_ck, off_ck = parse_checkpoints(on_dir / "checkpoints.txt"), parse_checkpoints(off_dir / "checkpoints.txt")
        cks = []
        for off, meta in sorted(on_ck["ck"].items()):
            om = off_ck["ck"].get(off)
            n1_on = on_ck["next1"].get(off, {}).get("sha256")
            n1_off = off_ck["next1"].get(off, {}).get("sha256")
            cks.append({
                "offset": off, "minute": meta["minute"],
                "on_sha": meta["sha256"], "off_sha": om["sha256"] if om else None,
                "identical": bool(om and om["sha256"] == meta["sha256"]),
                "next1_identical": n1_on is not None and n1_on == n1_off,
            })
        row = {
            "family": family, "seed": s, "group": g,
            "start_identical": on_ck["start_sha256"] == off_ck["start_sha256"],
            "end_snapshot_identical": on_s["end_snapshot_sha256"] == off_s["end_snapshot_sha256"],
            "logs_sha_identical": on_s.get("logs_sha256") == off_s.get("logs_sha256"),
            "rng_state_sha_identical": on_s.get("rng_state_sha256") == off_s.get("rng_state_sha256"),
            "events_equal": on_s.get("events") == off_s.get("events"),
            "checkpoints": cks,
            "all_identical": bool(on_ck["start_sha256"] == off_ck["start_sha256"]
                                  and on_s["end_snapshot_sha256"] == off_s["end_snapshot_sha256"]
                                  and on_s.get("logs_sha256") == off_s.get("logs_sha256")
                                  and on_s.get("rng_state_sha256") == off_s.get("rng_state_sha256")
                                  and all(c["identical"] and c["next1_identical"] for c in cks)),
        }
        determinism.append(row)

        ck_minutes = set(m["minute"] for m in on_ck["ck"].values())
        st = stream_receipts(on_dir / "receipts.csv", ck_minutes)
        receipt_summaries.append({
            "family": family, "seed": s, "group": g, "mode": "ON",
            "receipt_count": st["count"],
            "distinct_kinds": st["kinds"],
            "counts": [{"kind": k[0], "outcome": k[1], "reason": k[2], "count": v}
                       for k, v in sorted(st["counts"].items())],
        })
        exact_once.append({
            "run": on_dir.name, "mode": "ON", "receipt_count": st["count"],
            "sequence_contiguous_from_zero": st["seq_ok"],
            "duplicate_event_key_count": len(st["dups"]),
            "duplicate_event_keys": st["dups"][:20],
        })
        # suffix comparison against restored +1 run
        for off, meta in sorted(on_ck["ck"].items()):
            if off not in on_ck["next1"]:
                continue
            sdir = SUFFIX / (on_dir.name + "__ON__suffix_" + str(off))
            if not (sdir / "summary.json").exists():
                continue
            ss = json.load(open(sdir / "summary.json"))
            sst = stream_receipts(sdir / "receipts.csv", {meta["minute"]})
            ck_minute = meta["minute"]
            cont = st["kept"].get(ck_minute, [])
            rest = sst["kept"].get(ck_minute, [])
            suffix_results.append({
                "run": on_dir.name, "mode": "ON", "offset": off,
                "minute": ck_minute, "continuous_rows": len(cont), "restored_rows": len(rest),
                "suffix_equal_ignoring_sequence": cont == rest,
                "restored_end_snapshot_matches_continuous_next1":
                    ss["end_snapshot_sha256"] == on_ck["next1"][off]["sha256"],
            })
        # coexistence ON_SLEEP
        coexist_dir = RUNS / f"{s}_{g}_ON_SLEEP"
        if coexist_dir.exists() and (coexist_dir / "summary.json").exists():
            cs = json.load(open(coexist_dir / "summary.json"))
            cst = stream_receipts(coexist_dir / "receipts.csv")
            receipt_summaries.append({
                "family": "coexist_sleep_diag", "seed": s, "group": g, "mode": "ON_SLEEP",
                "receipt_count": cst["count"],
                "receipts_equal_to_ON_ignoring_sequence":
                    st["normalized_sha256"] == cst["normalized_sha256"],
                "snapshot_equal_to_OFF": cs["end_snapshot_sha256"] == off_s["end_snapshot_sha256"],
                "counts": [{"kind": k[0], "outcome": k[1], "reason": k[2], "count": v}
                           for k, v in sorted(cst["counts"].items())],
            })

    for g in ("SAT_NORMAL", "SAT_NEAR", "SAT_FULL", "SUPPLY_SHORT"):
        on_dir, off_dir = SAT / f"run_{g}_ON", SAT / f"run_{g}_OFF"
        if not (on_dir / "summary.json").exists() or not (off_dir / "summary.json").exists():
            continue
        a, b = json.load(open(on_dir / "summary.json")), json.load(open(off_dir / "summary.json"))
        determinism.append({
            "family": "controlled", "seed": 42, "group": g,
            "start_identical": a["start_sha256"] == b["start_sha256"],
            "end_snapshot_identical": a["end_snapshot_sha256"] == b["end_snapshot_sha256"],
            "logs_sha_identical": a.get("logs_sha256") == b.get("logs_sha256"),
            "rng_state_sha_identical": a.get("rng_state_sha256") == b.get("rng_state_sha256"),
            "events_equal": a.get("events") == b.get("events"),
            "checkpoints": [], "all_identical": all([
                a["start_sha256"] == b["start_sha256"],
                a["end_snapshot_sha256"] == b["end_snapshot_sha256"],
                a.get("logs_sha256") == b.get("logs_sha256"),
                a.get("rng_state_sha256") == b.get("rng_state_sha256")]),
        })
        st = stream_receipts(on_dir / "receipts.csv")
        receipt_summaries.append({
            "family": "controlled", "seed": 42, "group": g, "mode": "ON",
            "receipt_count": st["count"],
            "distinct_kinds": st["kinds"],
            "counts": [{"kind": k[0], "outcome": k[1], "reason": k[2], "count": v}
                       for k, v in sorted(st["counts"].items())],
        })
        exact_once.append({
            "run": on_dir.name, "mode": "ON", "receipt_count": st["count"],
            "sequence_contiguous_from_zero": st["seq_ok"],
            "duplicate_event_key_count": len(st["dups"]),
            "duplicate_event_keys": st["dups"][:20],
        })

    # ON_SLEEP-only short runs (SAT etc.) exact-once not needed; matrix ones handled above.
    births = []
    for s in PRIMARY:
        d = LONG / f"{s}_ON"
        if not (d / "summary.json").exists():
            continue
        sm = json.load(open(d / "summary.json"))
        births.append({"seed": s, "births": sm.get("births"), "birth_records": sm.get("birth_records")})

    for name, grp in (("feed_reject", "RejectIneligible"), ("feed_reject_unavail", "RejectUnavailable")):
        on_dir, off_dir = WORK / "controlled" / f"{name}_ON", WORK / "controlled" / f"{name}_OFF"
        if not (on_dir / "summary.json").exists() or not (off_dir / "summary.json").exists():
            continue
        a, b = json.load(open(on_dir / "summary.json")), json.load(open(off_dir / "summary.json"))
        determinism.append({
            "family": "controlled_fixture", "seed": 42, "group": grp,
            "start_identical": a["start_sha256"] == b["start_sha256"],
            "end_snapshot_identical": a["end_snapshot_sha256"] == b["end_snapshot_sha256"],
            "logs_sha_identical": a.get("logs_sha256") == b.get("logs_sha256"),
            "rng_state_sha_identical": a.get("rng_state_sha256") == b.get("rng_state_sha256"),
            "events_equal": a.get("events") == b.get("events"),
            "checkpoints": [], "all_identical": all([
                a["start_sha256"] == b["start_sha256"],
                a["end_snapshot_sha256"] == b["end_snapshot_sha256"],
                a.get("logs_sha256") == b.get("logs_sha256"),
                a.get("rng_state_sha256") == b.get("rng_state_sha256")]),
        })
        st = stream_receipts(on_dir / "receipts.csv")
        receipt_summaries.append({
            "family": "controlled_fixture", "seed": 42, "group": grp, "mode": "ON",
            "receipt_count": st["count"], "distinct_kinds": st["kinds"],
            "counts": [{"kind": k[0], "outcome": k[1], "reason": k[2], "count": v}
                       for k, v in sorted(st["counts"].items())],
        })
        exact_once.append({
            "run": on_dir.name, "mode": "ON", "receipt_count": st["count"],
            "sequence_contiguous_from_zero": st["seq_ok"],
            "duplicate_event_key_count": len(st["dups"]),
            "duplicate_event_keys": st["dups"][:20],
        })

    coverage = Counter()
    for base in (RUNS, LONG, SAT, WORK / "controlled"):
        if not base.exists():
            continue
        for d in sorted(base.iterdir()):
            if not (d / "summary.json").exists():
                continue
            sm = json.load(open(d / "summary.json"))
            if not str(sm.get("mode", "")).startswith("ON"):
                continue
            with open(d / "receipts.csv", newline="") as f:
                for r in csv.DictReader(f):
                    coverage[(r["kind"], r["outcome"], r["reason"])] += 1

    result = {
        "determinism": determinism,
        "receipt_summaries": receipt_summaries,
        "exact_once": exact_once,
        "suffix": suffix_results,
        "births": births,
        "coverage": [{"kind": k[0], "outcome": k[1], "reason": k[2], "count": v}
                     for k, v in sorted(coverage.items())],
        "summary": {
            "determinism_cells": len(determinism),
            "determinism_all_identical": all(x["all_identical"] for x in determinism),
            "exact_once_runs": len(exact_once),
            "exact_once_all_ok": all(x["sequence_contiguous_from_zero"] and
                                     x["duplicate_event_key_count"] == 0 for x in exact_once),
            "suffix_checks": len(suffix_results),
            "suffix_all_equal": all(x["suffix_equal_ignoring_sequence"] and
                                    x["restored_end_snapshot_matches_continuous_next1"]
                                    for x in suffix_results),
            "coexist_all_equal": all(x.get("receipts_equal_to_ON_ignoring_sequence", True) and
                                     x.get("snapshot_equal_to_OFF", True)
                                     for x in receipt_summaries if x.get("mode") == "ON_SLEEP"),
        },
    }
    json.dump(result, open(REPORT / "analysis.json", "w"), indent=1)
    print(json.dumps(result["summary"], indent=1))
    print("coverage:")
    for k, v in sorted(coverage.items()):
        print(f"  {k}: {v}")


def main():
    stage = sys.argv[1] if len(sys.argv) > 1 else "all"
    if stage in ("fixtures", "all"):
        stage_fixtures()
    if stage in ("matrix", "all"):
        stage_matrix()
    if stage in ("long", "all"):
        stage_long()
    if stage in ("pp", "all"):
        stage_pp()
    if stage in ("sat", "all"):
        stage_sat()
    if stage in ("suffix", "all"):
        stage_suffix()
    if stage in ("analyze", "all"):
        analyze()


if __name__ == "__main__":
    main()
