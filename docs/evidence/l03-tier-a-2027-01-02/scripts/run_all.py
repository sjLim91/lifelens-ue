#!/usr/bin/env python3
"""L03 Phase 2-A Tier A shadow observation orchestrator.
Runs only public Core APIs through the external harness binary.
Usage: python3 scripts/run_all.py [fixtures|matrix|long|pp|verify|report|all]
"""
import concurrent.futures as cf
import csv
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path("/workspace/l03-tier-a")
BIN = ROOT / "build" / "l03_tier_a"
WORK = ROOT / "work"
FIX = WORK / "fixtures"
RUNS = WORK / "runs"
LONG = WORK / "long"
EVID = ROOT / "evidence"
REPORT = WORK / "results"

PRIMARY_SEEDS = [42, 77, 874213954]
SUPP_SEEDS = [17, 76, 27]
ALL_SEEDS = PRIMARY_SEEDS + SUPP_SEEDS
CORE_GROUPS = ["IDLE", "EAT", "SLEEP"]
EXTRA_GROUPS = ["NOFOOD"]
MATRIX_GROUPS = CORE_GROUPS + EXTRA_GROUPS
PP_GROUPS = ["PP_IDLE", "PP_EAT", "PP_NOFOOD"]
CK_MATRIX = [1440, 10080, 43200]
BIRTH_OFFSET = 403200  # conception minute 480; due minute 403680
CK_LONG = [1440, 10080, 43200, BIRTH_OFFSET, BIRTH_OFFSET + 1440, BIRTH_OFFSET + 10080, BIRTH_OFFSET + 43200]
LONG_MINUTES = BIRTH_OFFSET + 43200


def sh(cmd, timeout=600, log=None):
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


def parse_kv(path):
    out = {}
    for line in open(path):
        line = line.strip()
        if "=" in line and " " not in line.split("=")[0]:
            k, v = line.split("=", 1)
            out[k] = v
        elif line.startswith("ck=") or line.startswith("next1_"):
            parts = line.split()
            d = dict(p.split("=", 1) for p in parts if "=" in p)
            key = parts[0].split("=")[0]
            out.setdefault(key, []).append(d)
    return out


def parse_checkpoints(path):
    """Return offset -> {minute, sha256, bytes} and next1 meta; start meta."""
    info = {"ck": {}, "next1": {}, "start_minute": None, "start_sha256": None}
    for line in open(path):
        line = line.strip()
        if line.startswith("start_minute="):
            info["start_minute"] = int(line.split("=")[1])
        elif line.startswith("start_sha256="):
            info["start_sha256"] = line.split("=")[1]
        elif line.startswith("ck="):
            d = dict(p.split("=", 1) for p in line.split() if "=" in p)
            info["ck"][int(d["ck"])] = {"minute": int(d["minute"]), "sha256": d["sha256"], "bytes": int(d["bytes"])}
        elif line.startswith("next1_"):
            d = dict(p.split("=", 1) for p in line.split() if "=" in p)
            off = int(line.split()[0].split("_")[1])
            info["next1"][off] = {"minute": int(d["minute"]), "sha256": d["sha256"], "bytes": int(d["bytes"])}
    return info


# ---------------------------------------------------------------- stage: fixtures
def stage_fixtures():
    (WORK).mkdir(parents=True, exist_ok=True)
    jobs = []
    for s in ALL_SEEDS:
        d = FIX / str(s)
        d.mkdir(parents=True, exist_ok=True)
        rc, out, _ = sh([BIN, "fixture", str(s), str(d)], log=d / "fixture.log")
        jobs.append((s, rc, out.strip()))
        for g in MATRIX_GROUPS:
            rc, out, _ = sh([BIN, "group-start", str(d / "base_start.bin"), g, str(d / f"start_{g}.bin")], log=d / f"groupstart_{g}.log")
            if rc != 0:
                raise SystemExit(f"group-start failed {s} {g}")
    for s, rc, out in jobs:
        print(f"fixture seed={s}: {out}")


# ---------------------------------------------------------------- stage: matrix runs
def run_one_matrix(args):
    seed, group, mode = args
    start = FIX / str(seed) / f"start_{group}.bin"
    outdir = RUNS / f"{seed}_{group}_{mode}"
    ck = ",".join(map(str, CK_MATRIX))
    rc, out, dt = sh([BIN, "run", str(start), group, mode, str(outdir), "43200", ck],
                     log=outdir / "run.log", timeout=300)
    return seed, group, mode, rc, dt


def stage_matrix():
    jobs = [(s, g, m) for s in ALL_SEEDS for g in MATRIX_GROUPS for m in ("ON", "OFF")]
    t0 = time.time()
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for seed, group, mode, rc, dt in ex.map(run_one_matrix, jobs):
            print(f"matrix seed={seed} group={group} mode={mode} rc={rc} {dt:.1f}s")
    print(f"matrix stage done in {time.time()-t0:.1f}s")


# ---------------------------------------------------------------- stage: long natural runs
def run_long_one(args):
    seed, mode = args
    start = FIX / str(seed) / "start_IDLE.bin"
    outdir = LONG / f"{seed}_{mode}"
    outdir.mkdir(parents=True, exist_ok=True)
    ck = ",".join(map(str, CK_LONG))
    rc, out, dt = sh([BIN, "run", str(start), "IDLE", mode, str(outdir), str(LONG_MINUTES), ck],
                     log=outdir / "run.log", timeout=1200)
    return seed, mode, rc, dt


def stage_long():
    t0 = time.time()
    for mode in ("ON", "OFF"):
        jobs = [(s, mode) for s in PRIMARY_SEEDS]
        with cf.ThreadPoolExecutor(max_workers=3) as ex:
            for seed, m, rc, dt in ex.map(run_long_one, jobs):
                print(f"long seed={seed} mode={m} rc={rc} {dt:.1f}s")
    print(f"long stage done in {time.time()-t0:.1f}s")


# ---------------------------------------------------------------- stage: postpartum branches
def stage_pp():
    targets = PRIMARY_SEEDS
    if os.environ.get("PP_SEEDS"):
        targets = [int(x) for x in os.environ["PP_SEEDS"].split(",")]
    for s in targets:
        birth_ck = LONG / f"{s}_ON" / f"ck_{BIRTH_OFFSET}.bin"
        if not birth_ck.exists():
            print(f"seed {s}: no birth checkpoint, skip PP branches")
            continue
        meta = json.load(open(LONG / f"{s}_ON" / "summary.json"))
        if meta.get("births", 0) < 1:
            print(f"seed {s}: birth count {meta.get('births')} -> skip PP branches")
            continue
        for g in PP_GROUPS:
            out = FIX / str(s) / f"pp_start_{g}.bin"
            rc, o, _ = sh([BIN, "group-start", str(birth_ck), g, str(out)], log=FIX / str(s) / f"pp_groupstart_{g}.log")
            if rc != 0:
                raise SystemExit(f"pp group-start failed {s} {g}")
    jobs = []
    for s in targets:
        if not (FIX / str(s) / "pp_start_PP_IDLE.bin").exists():
            continue
        for g in PP_GROUPS:
            for m in ("ON", "OFF"):
                if (RUNS / f"{s}_{g}_{m}" / "summary.json").exists():
                    continue
                jobs.append((s, g, m))
    print("pp jobs:", jobs)

    def one(args):
        s, g, m = args
        start = FIX / str(s) / f"pp_start_{g}.bin"
        outdir = RUNS / f"{s}_{g}_{m}"
        rc, out, dt = sh([BIN, "run", str(start), g, m, str(outdir), "43200", "1440,10080,43200"],
                         log=outdir / "run.log", timeout=300)
        return s, g, m, rc, dt

    t0 = time.time()
    with cf.ThreadPoolExecutor(max_workers=int(os.environ.get("PP_WORKERS", "4"))) as ex:
        for s, g, m, rc, dt in ex.map(one, jobs):
            print(f"pp seed={s} group={g} mode={m} rc={rc} {dt:.1f}s")
    print(f"pp stage done in {time.time()-t0:.1f}s")


# ---------------------------------------------------------------- stage: verify determinism
def collect_run(outdir):
    ck = parse_checkpoints(outdir / "checkpoints.txt")
    summary = json.load(open(outdir / "summary.json"))
    return ck, summary, outdir


def verify_cell(family, seed, group, on_dir, off_dir):
    """Compare OFF/ON checkpoint hashes, roundtrip, restore+1."""
    res = {"family": family, "seed": seed, "group": group, "checks": [], "ok": True}
    on_ck = parse_checkpoints(on_dir / "checkpoints.txt")
    off_ck = parse_checkpoints(off_dir / "checkpoints.txt")
    if on_ck["start_sha256"] != off_ck["start_sha256"]:
        res["ok"] = False
        res["start_mismatch"] = True
    for off, onv in on_ck["ck"].items():
        offv = off_ck["ck"].get(off)
        same = offv is not None and offv["sha256"] == onv["sha256"]
        ckfile = on_dir / f"ck_{off}.bin"
        # round trip encode(decode(bytes)) == bytes
        rc, out, _ = sh([BIN, "digest", str(ckfile)])
        rt = (rc == 0 and "byte_identical=1" in out)
        # restore+1 vs continuous next minute
        v_sha = None
        rp = None
        if off in on_ck["next1"]:
            rc2, out2, _ = sh([BIN, "verify", str(ckfile), "1"])
            v_sha = out2.strip().splitlines()[-1].strip() if out2.strip() else ""
            rp = (v_sha == on_ck["next1"][off]["sha256"])
            # OFF checkpoint restore+1 should also equal same next-minute bytes
            rc3, out3, _ = sh([BIN, "verify", str(off_dir / f"ck_{off}.bin"), "1"])
            v_sha_off = out3.strip().splitlines()[-1].strip() if out3.strip() else ""
            rp_off = (v_sha_off == on_ck["next1"][off]["sha256"])
        else:
            rp_off = True
        # verify OFF next1 hash equals ON next1 hash when present
        n1_same = True
        if off in on_ck["next1"] and off in off_ck["next1"]:
            n1_same = on_ck["next1"][off]["sha256"] == off_ck["next1"][off]["sha256"]
        ok = same and rt and (rp is not False) and (rp_off is not False) and n1_same
        if not ok:
            res["ok"] = False
        res["checks"].append({
            "ck_offset": off, "minute": onv["minute"], "on_sha": onv["sha256"], "off_sha": offv["sha256"] if offv else None,
            "off_on_byte_identical": same, "resave_roundtrip_identical": rt,
            "restore_plus1_identical": rp, "restore_plus1_from_off_identical": rp_off,
            "next1_off_on_identical": n1_same,
            "verify_sha": v_sha, "next1_sha": on_ck["next1"].get(off, {}).get("sha256"),
        })
    return res


def stage_verify():
    REPORT.mkdir(parents=True, exist_ok=True)
    results = []
    # matrix cells
    cells = []
    for s in ALL_SEEDS:
        for g in MATRIX_GROUPS:
            on_d, off_d = RUNS / f"{s}_{g}_ON", RUNS / f"{s}_{g}_OFF"
            if (on_d / "summary.json").exists() and (off_d / "summary.json").exists():
                cells.append(("pregnancy_matrix", s, g, on_d, off_d))
    for s in PRIMARY_SEEDS:
        for g in PP_GROUPS:
            on_d, off_d = RUNS / f"{s}_{g}_ON", RUNS / f"{s}_{g}_OFF"
            if (on_d / "summary.json").exists() and (off_d / "summary.json").exists():
                cells.append(("postpartum", s, g, on_d, off_d))
    for fam, s, g, on_d, off_d in cells:
        r = verify_cell(fam, s, g, on_d, off_d)
        results.append(r)
        print(f"verify {fam} seed={s} group={g} ok={r['ok']}")
    # long natural runs
    for s in PRIMARY_SEEDS:
        on_d, off_d = LONG / f"{s}_ON", LONG / f"{s}_OFF"
        if (on_d / "summary.json").exists() and (off_d / "summary.json").exists():
            r = verify_cell("natural_long_gestation_postpartum", s, "IDLE", on_d, off_d)
            results.append(r)
            print(f"verify long seed={s} ok={r['ok']}")
    # cross-check: birth snapshot branch equals continuous long run
    cross = []
    for s in PRIMARY_SEEDS:
        if not (RUNS / f"{s}_PP_IDLE_ON" / "summary.json").exists():
            continue
        long_on = parse_checkpoints(LONG / f"{s}_ON" / "checkpoints.txt")
        br_on = parse_checkpoints(RUNS / f"{s}_PP_IDLE_ON" / "checkpoints.txt")
        birth_sha = long_on["ck"][BIRTH_OFFSET]["sha256"]
        pp_start_sha = br_on["start_sha256"]
        m = {}
        for pp_off, long_off in [(1440, BIRTH_OFFSET + 1440), (10080, BIRTH_OFFSET + 10080), (43200, BIRTH_OFFSET + 43200)]:
            m[pp_off] = (br_on["ck"][pp_off]["sha256"] == long_on["ck"][long_off]["sha256"])
        cross.append({"seed": s, "birth_snapshot_sha": birth_sha, "pp_branch_start_sha": pp_start_sha,
                      "branch_start_equals_birth_snapshot": birth_sha == pp_start_sha,
                      "branch_checkpoints_equal_continuous_long": m})
    json.dump({"cells": results, "cross_checks": cross}, open(REPORT / "determinism_checks.json", "w"), indent=1)
    all_ok = all(r["ok"] for r in results)
    print("ALL DETERMINISM CELLS OK =", all_ok, "cells=", len(results))
    return results, cross


# ---------------------------------------------------------------- stage: report/aggregate
def summarize_ledger(path, start_minute, offsets):
    """Aggregate observable metrics from minute ledger between start and start+offset."""
    out = {}
    sums = {o: {} for o in offsets}
    maxs = {o: {"max_hunger": 0.0, "max_thirst": 0.0, "max_sleep": 0.0,
                "urgent_hunger_min": 0, "urgent_thirst_min": 0, "urgent_sleep_min": 0} for o in offsets}
    lanes = {o: {} for o in offsets}
    last = {}
    with open(path, newline="") as f:
        r = csv.DictReader(f)
        for row in r:
            m = int(row["minute"])
            rel = m - start_minute
            if rel <= 0:
                continue
            for o in offsets:
                if rel <= o:
                    def add(k, v):
                        sums[o][k] = sums[o].get(k, 0) + v
                    add("meals", int(row["meal_event"]))
                    add("drinks", int(row["drink_event"]))
                    add("wake_events", int(row["wake_event"]))
                    add("care_mother_events", int(row["care_event"]))
                    add("feed_mother_events", int(row["feed_event"]))
                    add("care_reject_mother_events", int(row["care_reject_event"]))
                    add("sleep_min", int(row["sleep_rec_delta"]))
                    add("sleep_protected_min", int(row["sleep_protected_delta"]))
                    add("sleep_outdoor_min", int(row["sleep_outdoor_delta"]))
                    add("sleep_exposed_min", int(row["sleep_exposed_delta"]))
                    add("failedplan_events", int(row["failedplan_delta"]))
                    lane = row["lane"]
                    if lane == "Work" and row["pres_phase"] == "Interacting":
                        lane = "WorkInteracting"
                    elif lane == "Work":
                        lane = "WorkMoving"
                    lanes[o][lane] = lanes[o].get(lane, 0) + 1
                    try:
                        h = float(row["h"]); t = float(row["thirst"]); s = float(row["sleep"])
                    except ValueError:
                        h = t = s = 0.0
                    mx = maxs[o]
                    mx["max_hunger"] = max(mx["max_hunger"], h)
                    mx["max_thirst"] = max(mx["max_thirst"], t)
                    mx["max_sleep"] = max(mx["max_sleep"], s)
                    if h >= 0.70: mx["urgent_hunger_min"] += 1
                    if t >= 0.70: mx["urgent_thirst_min"] += 1
                    if s >= 0.70: mx["urgent_sleep_min"] += 1
                    last[o] = {
                        "h": row["h"], "thirst": row["thirst"], "sleep": row["sleep"],
                        "bladder": row["bladder"], "hygiene": row["hygiene"], "hs": row["hs"],
                        "preg_active": row["preg_active"], "preg_stage": row["preg_stage"],
                        "preg_health": row["preg_health"], "preg_fatigue": row["preg_fatigue"],
                        "preg_nutrition": row["preg_nutrition"], "preg_stress": row["preg_stress"],
                        "food_cnt": row["food_cnt"], "water_cnt": row["water_cnt"],
                        "water_node_stock": row["water_node_stock"], "food_node_stock": row["food_node_stock"],
                    }
    for o in offsets:
        out[o] = {"sums": sums[o], "max": maxs[o], "lanes": lanes[o], "last_row": last.get(o, {})}
    return out


def count_outcomes(path, start_minute, offsets):
    """All-caregiver parenting outcomes cumulative by offset."""
    out = {o: {"parenting_performed": 0, "parenting_feed": 0, "parenting_rejected": 0,
               "other_outcomes": 0} for o in offsets}
    if not Path(path).exists():
        return out
    with open(path, newline="") as f:
        for row in csv.DictReader(f):
            m = int(row["minute"])
            rel = m - start_minute
            if rel <= 0:
                continue
            for o in offsets:
                if rel <= o:
                    code = row["code"]
                    if code == "parenting-performed":
                        out[o]["parenting_performed"] += 1
                        if row["parenting_action"] == "0":
                            out[o]["parenting_feed"] += 1
                    elif code in ("parenting-rejected","parenting-core-rejected"):
                        out[o]["parenting_rejected"] += 1
                    else:
                        out[o]["other_outcomes"] += 1
    return out


def stage_report():
    REPORT.mkdir(parents=True, exist_ok=True)
    det = json.load(open(REPORT / "determinism_checks.json"))
    det_map = {(c["family"], c["seed"], c["group"]): c for c in det["cells"]}

    rows = []
    for s in ALL_SEEDS:
        for g in MATRIX_GROUPS:
            on_d, off_d = RUNS / f"{s}_{g}_ON", RUNS / f"{s}_{g}_OFF"
            if not (on_d / "summary.json").exists():
                continue
            on_sum = json.load(open(on_d / "summary.json"))
            ledger = on_d / "minute_ledger.csv"
            start_minute = on_sum["start_minute"]
            agg = summarize_ledger(ledger, start_minute, CK_MATRIX)
            d = det_map.get(("pregnancy_matrix", s, g), {})
            for off in CK_MATRIX:
                ck = on_sum["checkpoints"][f"ck_{off}"]
                a = agg[off]
                row = {
                    "family": "pregnancy_matrix",
                    "seed": s,
                    "seed_tier": "primary" if s in PRIMARY_SEEDS else "supplemental",
                    "group": g,
                    "day": off // 1440,
                    "minute": ck["minute"],
                    "ck_sha256": ck["sha256"],
                    "off_on_identical": d.get("ok") if off in [c["ck_offset"] for c in d.get("checks", [])] else None,
                    "meals": a["sums"].get("meals", 0),
                    "drinks": a["sums"].get("drinks", 0),
                    "sleep_min": a["sums"].get("sleep_min", 0),
                    "sleep_protected_min": a["sums"].get("sleep_protected_min", 0),
                    "sleep_outdoor_min": a["sums"].get("sleep_outdoor_min", 0),
                    "sleep_exposed_min": a["sums"].get("sleep_exposed_min", 0),
                    "wake_events": a["sums"].get("wake_events", 0),
                    "work_interacting_min": a["lanes"].get("WorkInteracting", 0),
                    "work_moving_min": a["lanes"].get("WorkMoving", 0),
                    "care_min": a["lanes"].get("Care", 0),
                    "teaching_min": a["lanes"].get("Teaching", 0),
                    "social_min": a["lanes"].get("Social", 0),
                    "trade_min": a["lanes"].get("Trade", 0),
                    "idle_min": a["lanes"].get("Idle", 0),
                    "drink_goal_min": a["lanes"].get("Drink", 0),
                    "sleep_goal_min": a["lanes"].get("Sleep", 0),
                    "toilet_min": a["lanes"].get("UseToilet", 0),
                    "wash_min": a["lanes"].get("Wash", 0),
                    "max_hunger": round(a["max"]["max_hunger"], 6),
                    "max_thirst": round(a["max"]["max_thirst"], 6),
                    "max_sleep": round(a["max"]["max_sleep"], 6),
                    "urgent_hunger_min": a["max"]["urgent_hunger_min"],
                    "urgent_thirst_min": a["max"]["urgent_thirst_min"],
                    "urgent_sleep_min": a["max"]["urgent_sleep_min"],
                    "failedplan_events": a["sums"].get("failedplan_events", 0),
                    "mother_hunger_at_ck": ck["hunger"],
                    "mother_thirst_at_ck": ck["thirst"],
                    "mother_sleep_at_ck": ck["sleep"],
                    "mother_health_stage": ck["health_stage"],
                    "preg_active": ck["preg_active"],
                    "preg_stage": ck["preg_stage"],
                    "preg_health": ck["preg_health"],
                    "preg_fatigue": ck["preg_fatigue"],
                    "preg_nutrition": ck["preg_nutrition"],
                    "preg_stress": ck["preg_stress"],
                    "sleep_session_starts_ck": ck.get("sleep_session_starts"),
                    "sleep_session_closed_ck": ck.get("sleep_session_closed"),
                    "sleep_gross_recovery_sum_ck": ck.get("sleep_gross_recovery_sum"),
                    "sleep_end_UrgentNeed_ck": ck.get("sleep_end_UrgentNeed"),
                    "sleep_end_Budget_ck": ck.get("sleep_end_Budget"),
                    "sleep_end_Failure_ck": ck.get("sleep_end_Failure"),
                    "failed_plans_total_ck": ck.get("failed_plans_total"),
                    "failed_plans_Sleep_ck": ck.get("failed_plans_Sleep"),
                    "failed_plans_UseToilet_ck": ck.get("failed_plans_UseToilet"),
                    "births": ck["births"], "alive": ck["alive"], "chars": ck["chars"],
                    "mother_alive": ck["mother_alive"],
                    "unobservable_body_weight_g": "unknown",
                    "unobservable_food_mass_g": "unknown",
                    "unobservable_water_ml": "unknown",
                    "unobservable_energy_intake_kJ": "unknown",
                    "unobservable_energy_expenditure_kJ": "unknown",
                    "unobservable_nutrient_composition": "unknown",
                }
                rows.append(row)
    write_csv(REPORT / "pregnancy_matrix_all.csv", rows)

    # postpartum branch + natural long summary
    pp_rows = []
    for s in PRIMARY_SEEDS:
        # long natural run: birth and post-birth windows relative to birth offset
        long_sum = json.load(open(LONG / f"{s}_ON" / "summary.json"))
        birth_ck = long_sum["checkpoints"].get(f"ck_{BIRTH_OFFSET}")
        if birth_ck is None:
            pp_rows.append({"family": "natural_long", "seed": s, "group": "IDLE_LONG", "day_after_birth": None,
                            "note": "no birth checkpoint (mother died or no birth); see summary"})
            continue
        # aggregate windows from long ledger relative to birth minute
        birth_minute = birth_ck["minute"]
        agg = summarize_ledger(LONG / f"{s}_ON" / "minute_ledger.csv", birth_minute, [1440, 10080, 43200])
        outc = count_outcomes(LONG / f"{s}_ON" / "outcomes.csv", birth_minute, [1440, 10080, 43200])
        for off in (1440, 10080, 43200):
            ck = long_sum["checkpoints"][f"ck_{BIRTH_OFFSET + off}"]
            a = agg[off]
            pp_rows.append({
                "family": "natural_long_gestation", "seed": s, "group": "IDLE_LONG",
                "day_after_birth": off // 1440, "minute": ck["minute"],
                "birth_minute": birth_minute, "births": ck["births"], "alive": ck["alive"], "chars": ck["chars"],
                "postpartum_phase": ck["postpartum_phase"], "postpartum_blocks": ck["postpartum_blocks"],
                "postpartum_elapsed": ck["postpartum_elapsed"],
                "postpartum_urgent_hunger": ck["postpartum_urgent_hunger"],
                "postpartum_urgent_thirst": ck["postpartum_urgent_thirst"],
                "postpartum_urgent_sleep": ck["postpartum_urgent_sleep"],
                "postpartum_acute_health": ck["postpartum_acute_health"],
                "mother_alive": ck["mother_alive"], "mother_health_stage": ck["health_stage"],
                "mother_hunger_at_ck": ck["hunger"], "mother_thirst_at_ck": ck["thirst"], "mother_sleep_at_ck": ck["sleep"],
                "child_id": ck.get("source_child_id"), "child_alive": ck.get("child_alive"),
                "child_life_stage": ck.get("child_life_stage"), "child_hunger": ck.get("child_hunger"),
                "child_thirst": ck.get("child_thirst"), "child_sleep": ck.get("child_sleep"),
                "child_health_stage": ck.get("child_health_stage"),
                "meals": a["sums"].get("meals", 0), "drinks": a["sums"].get("drinks", 0),
                "sleep_min": a["sums"].get("sleep_min", 0),
                "care_mother_events": a["sums"].get("care_mother_events", 0),
                "feed_mother_events": a["sums"].get("feed_mother_events", 0),
                "care_reject_mother_events": a["sums"].get("care_reject_mother_events", 0),
                "all_parenting_performed": outc[off]["parenting_performed"],
                "all_parenting_feed": outc[off]["parenting_feed"],
                "all_parenting_rejected": outc[off]["parenting_rejected"],
                "work_interacting_min": a["lanes"].get("WorkInteracting", 0),
                "work_moving_min": a["lanes"].get("WorkMoving", 0),
                "care_min": a["lanes"].get("Care", 0),
                "sleep_protected_min": a["sums"].get("sleep_protected_min", 0),
                "sleep_outdoor_min": a["sums"].get("sleep_outdoor_min", 0),
                "failedplan_events": a["sums"].get("failedplan_events", 0),
                "unobservable_body_weight_g": "unknown", "unobservable_food_mass_g": "unknown",
                "unobservable_water_ml": "unknown", "unobservable_energy_intake_kJ": "unknown",
                "unobservable_energy_expenditure_kJ": "unknown", "unobservable_nutrient_composition": "unknown",
                "unobservable_milk_volume_mL": "unknown", "unobservable_fetal_state": "unknown",
            })
        for g in PP_GROUPS:
            on_d = RUNS / f"{s}_{g}_ON"
            if not (on_d / "summary.json").exists():
                continue
            psum = json.load(open(on_d / "summary.json"))
            start_minute = psum["start_minute"]
            agg = summarize_ledger(on_d / "minute_ledger.csv", start_minute, [1440, 10080, 43200])
            outc = count_outcomes(on_d / "outcomes.csv", start_minute, [1440, 10080, 43200])
            d = det_map.get(("postpartum", s, g), {})
            for off in (1440, 10080, 43200):
                ck = psum["checkpoints"][f"ck_{off}"]
                a = agg[off]
                pp_rows.append({
                    "family": "postpartum_branch", "seed": s, "group": g,
                    "day_after_birth": off // 1440, "minute": ck["minute"],
                    "start_sha256": psum["start_sha256"], "ck_sha256": ck["sha256"],
                    "off_on_identical": d.get("ok"),
                    "births": ck["births"], "alive": ck["alive"], "chars": ck["chars"],
                    "postpartum_phase": ck["postpartum_phase"], "postpartum_blocks": ck["postpartum_blocks"],
                    "postpartum_elapsed": ck["postpartum_elapsed"],
                    "postpartum_urgent_hunger": ck["postpartum_urgent_hunger"],
                    "postpartum_urgent_thirst": ck["postpartum_urgent_thirst"],
                    "postpartum_urgent_sleep": ck["postpartum_urgent_sleep"],
                    "postpartum_acute_health": ck["postpartum_acute_health"],
                    "mother_alive": ck["mother_alive"], "mother_health_stage": ck["health_stage"],
                    "mother_hunger_at_ck": ck["hunger"], "mother_thirst_at_ck": ck["thirst"], "mother_sleep_at_ck": ck["sleep"],
                    "child_id": ck.get("source_child_id"), "child_alive": ck.get("child_alive"),
                    "child_life_stage": ck.get("child_life_stage"), "child_hunger": ck.get("child_hunger"),
                    "child_thirst": ck.get("child_thirst"), "child_sleep": ck.get("child_sleep"),
                    "child_health_stage": ck.get("child_health_stage"),
                    "meals": a["sums"].get("meals", 0), "drinks": a["sums"].get("drinks", 0),
                    "sleep_min": a["sums"].get("sleep_min", 0),
                    "care_mother_events": a["sums"].get("care_mother_events", 0),
                    "feed_mother_events": a["sums"].get("feed_mother_events", 0),
                    "care_reject_mother_events": a["sums"].get("care_reject_mother_events", 0),
                    "all_parenting_performed": outc[off]["parenting_performed"],
                    "all_parenting_feed": outc[off]["parenting_feed"],
                    "all_parenting_rejected": outc[off]["parenting_rejected"],
                    "work_interacting_min": a["lanes"].get("WorkInteracting", 0),
                    "work_moving_min": a["lanes"].get("WorkMoving", 0),
                    "care_min": a["lanes"].get("Care", 0),
                    "sleep_protected_min": a["sums"].get("sleep_protected_min", 0),
                    "sleep_outdoor_min": a["sums"].get("sleep_outdoor_min", 0),
                    "failedplan_events": a["sums"].get("failedplan_events", 0),
                    "unobservable_body_weight_g": "unknown", "unobservable_food_mass_g": "unknown",
                    "unobservable_water_ml": "unknown", "unobservable_energy_intake_kJ": "unknown",
                    "unobservable_energy_expenditure_kJ": "unknown", "unobservable_nutrient_composition": "unknown",
                    "unobservable_milk_volume_mL": "unknown", "unobservable_fetal_state": "unknown",
                })
    write_csv(REPORT / "postpartum_summary.csv", pp_rows)

    # determinism csv
    drows = []
    for c in det["cells"]:
        for ch in c["checks"]:
            drows.append({
                "family": c["family"], "seed": c["seed"], "group": c["group"], "ok": c["ok"],
                **{k: ch.get(k) for k in ["ck_offset", "minute", "on_sha", "off_sha", "off_on_byte_identical",
                                          "resave_roundtrip_identical", "restore_plus1_identical",
                                          "restore_plus1_from_off_identical", "next1_off_on_identical"]}
            })
    write_csv(REPORT / "determinism_checks.csv", drows)
    print("report written:", REPORT)


def write_csv(path, rows):
    if not rows:
        open(path, "w").write("")
        return
    keys = []
    for r in rows:
        for k in r:
            if k not in keys:
                keys.append(k)
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=keys)
        w.writeheader()
        for r in rows:
            w.writerow(r)


if __name__ == "__main__":
    stage = sys.argv[1] if len(sys.argv) > 1 else "all"
    for s in ["fixtures", "matrix", "long", "pp", "verify", "report"]:
        if stage == s or stage == "all":
            print(f"\n===== STAGE {s} =====")
            globals()["stage_" + s]()
