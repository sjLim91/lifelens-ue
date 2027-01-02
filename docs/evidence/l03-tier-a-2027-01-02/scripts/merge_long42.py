#!/usr/bin/env python3
"""Merge segmented long natural run (seed 42) into work/long/42_ON and work/long/42_OFF.
Segments were executed as byte-identical restore continuations after each segment's
final snapshot (restore identity proven in verify stage). Preserves original offsets."""
import json, shutil, os
from pathlib import Path

ROOT = Path("/workspace/l03-tier-a")
SEG = ROOT / "work" / "long" / "42_seg"
OUT = ROOT / "work" / "long"

# segment dir name suffix, start offset (relative to original base start minute 480), mapping seg ck offset -> original offset
# next1 of segment-final snapshot maps to next1 of that original offset.
SEGMENTS = [
    ("A", 0, {1440: 1440, 10080: 10080, 43200: 43200, 100000: 100000}, [1440, 10080, 43200, 100000]),
    ("B", 100000, {100000: 200000}, [100000]),
    ("C1", 200000, {50000: 250000}, [50000]),
    ("C2", 250000, {50000: 300000}, [50000]),
    ("D1", 300000, {50000: 350000}, [50000]),
    ("D2", 350000, {53200: 403200}, [53200]),
    ("E", 403200, {1440: 404640, 10080: 413280, 43200: 446400}, [1440, 10080, 43200]),
]


def parse_ckfile(path):
    info = {"start_minute": None, "start_sha256": None, "ck": {}, "next1": {}}
    for line in open(path):
        line = line.strip()
        if line.startswith("start_minute="):
            info["start_minute"] = int(line.split("=")[1])
        elif line.startswith("start_sha256="):
            info["start_sha256"] = line.split("=")[1]
        elif line.startswith("ck="):
            d = dict(p.split("=", 1) for p in line.split() if "=" in p)
            info["ck"][int(d["ck"])] = d
        elif line.startswith("next1_"):
            d = dict(p.split("=", 1) for p in line.split() if "=" in p)
            off = int(line.split()[0].split("_")[1])
            info["next1"][off] = d
    return info


def diag_totals(summary):
    sd = summary.get("sleep_diag", {})
    return {
        "rec": list(sd.get("recovery_minutes", [0, 0, 0])),
        "starts": sd.get("session_starts", 0),
        "closed": sd.get("session_closed", 0),
        "gross": sd.get("gross_recovery_sum", 0.0),
        "ends": dict(sd.get("session_ends", {})),
        "failed": dict(sd.get("failed_plans_by_goal", {})),
        "replans": sd.get("replans", 0),
        "backoff": sd.get("backoff_rest_starts", 0),
    }


def merge_mode(mode):
    mdir = OUT / f"42_{mode}"
    if mdir.exists():
        shutil.rmtree(mdir)
    mdir.mkdir(parents=True)
    ck_lines = []
    merged_ck = {}
    prev = None
    events = {}
    lanes = {}
    caregivers = {}
    sd_tot = {"recovery_minutes": [0, 0, 0], "session_starts": 0, "session_closed": 0,
              "gross_recovery_sum": 0.0, "session_ends": {}, "failed_plans_by_goal": {},
              "replans": 0, "backoff_rest_starts": 0}
    start_meta = None
    end_summary = None
    for name, start_off, mapping, _ in SEGMENTS:
        sdir = SEG / f"{name}_{mode}"
        summ = json.load(open(sdir / "summary.json"))
        ckf = parse_ckfile(sdir / "checkpoints.txt")
        if name == "A":
            start_meta = ckf
            end_min = summ["end_minute"]
            ck_lines.append(f"start_minute={summ['start_minute']}\n")
            ck_lines.append(f"start_sha256={summ['start_sha256']}\n")
            ck_lines.append(f"merged_from_segments=12 ON={summ.get('minutes')} mode={mode}\n")
        elif name == "E":
            end_summary = summ
        # accumulators
        for k, v in summ.get("events", {}).items():
            events[k] = events.get(k, 0) + v
        for k, v in summ.get("lanes", {}).items():
            lanes[k] = lanes.get(k, 0) + v
        for k, v in summ.get("all_caregivers", {}).items():
            caregivers[k] = caregivers.get(k, 0) + v
        sdt = diag_totals(summ)
        for i in range(3):
            sd_tot["recovery_minutes"][i] += sdt["rec"][i]
        sd_tot["session_starts"] += sdt["starts"]
        sd_tot["session_closed"] += sdt["closed"]
        sd_tot["gross_recovery_sum"] += sdt["gross"]
        for k, v in sdt["ends"].items():
            sd_tot["session_ends"][k] = sd_tot["session_ends"].get(k, 0) + v
        for k, v in sdt["failed"].items():
            sd_tot["failed_plans_by_goal"][k] = sd_tot["failed_plans_by_goal"].get(k, 0) + v
        sd_tot["replans"] += sdt["replans"]
        sd_tot["backoff_rest_starts"] += sdt["backoff"]

        # copy files & build ck_lines
        for seg_off, orig_off in mapping.items():
            src = sdir / f"ck_{seg_off}.bin"
            dst = mdir / f"ck_{orig_off}.bin"
            shutil.copyfile(src, dst)
            d = ckf["ck"][seg_off]
            ck_lines.append(f"ck={orig_off} minute={d['minute']} sha256={d['sha256']} bytes={d['bytes']}\n")
            if seg_off in ckf["next1"]:
                nd = ckf["next1"][seg_off]
                ck_lines.append(f"next1_{orig_off} minute={nd['minute']} sha256={nd['sha256']} bytes={nd['bytes']}\n")
                nsrc = sdir / f"next1_{seg_off}.bin"
                if mode == "ON" and nsrc.exists():
                    shutil.copyfile(nsrc, mdir / f"next1_{orig_off}.bin")
            if mode == "ON" and f"ck_{seg_off}" in summ.get("checkpoints", {}):
                ck = dict(summ["checkpoints"][f"ck_{seg_off}"])
                ck["segment"] = name
                ck["segment_start_offset"] = start_off
                # adjust diag counters to original cumulative values
                if prev:
                    ck["sleep_recovery_minutes_bucket"] = [a + b for a, b in zip(ck.get("sleep_recovery_minutes_bucket", [0, 0, 0]), prev["rec"])]
                    ck["sleep_session_starts"] = ck.get("sleep_session_starts", 0) + prev["starts"]
                    ck["sleep_session_closed"] = ck.get("sleep_session_closed", 0) + prev["closed"]
                    ck["sleep_gross_recovery_sum"] = ck.get("sleep_gross_recovery_sum", 0.0) + prev["gross"]
                    for kk, pv in prev["ends"].items():
                        key = f"sleep_end_{kk}"
                        ck[key] = ck.get(key, 0) + pv
                    for kk, pv in prev["failed"].items():
                        key = f"failed_plans_{kk}"
                        ck[key] = ck.get(key, 0) + pv
                    ck["failed_plans_total"] = ck.get("failed_plans_total", 0) + sum(prev["failed"].values())
                merged_ck[f"ck_{orig_off}"] = ck
        # update prev cumulative diag sums (for next segment)
        prev = {"rec": [sd_tot["recovery_minutes"][i] for i in range(3)], "starts": sd_tot["session_starts"],
                "closed": sd_tot["session_closed"], "gross": sd_tot["gross_recovery_sum"],
                "ends": dict(sd_tot["session_ends"]), "failed": dict(sd_tot["failed_plans_by_goal"])}
    open(mdir / "checkpoints.txt", "w").writelines(ck_lines)
    if mode == "ON":
        es = end_summary
        out = {
            "seed": 42, "group": "IDLE", "mode": "ON", "start_minute": 480, "end_minute": es["end_minute"],
            "minutes": 446400, "start_sha256": start_meta["start_sha256"],
            "end_snapshot_sha256": es["end_snapshot_sha256"], "merged_segments": [s[0] for s in SEGMENTS],
            "mother_alive": es["mother_alive"], "mother_health_stage": es["mother_health_stage"],
            "alive": es["alive"], "chars": es["chars"], "births": es["births"],
            "events": events, "lanes": lanes, "all_caregivers": caregivers,
            "sleep_diag": sd_tot, "birth_records": es.get("birth_records", []),
            "end_mother": es.get("end_mother", {}),
            "unobservable": es.get("unobservable", {}),
            "checkpoints": merged_ck,
        }
        json.dump(out, open(mdir / "summary.json", "w"), indent=1)
        # also combined events/outcomes for reporting? copy outcomes & events from segments appended
        for fn in ["outcomes.csv", "events_filtered.log"]:
            with open(mdir / fn, "w") as o:
                first = True
                for name, _, _, _ in SEGMENTS:
                    p = SEG / f"{name}_ON" / fn
                    if not p.exists():
                        continue
                    for line in open(p):
                        if fn == "outcomes.csv" and first:
                            first = False
                            o.write(line)
                            continue
                        if fn == "outcomes.csv" and line.startswith("minute,"):
                            continue
                        o.write(line)
                if fn == "outcomes.csv" and first:
                    o.write("minute,actor,target,kind,code,parenting_action\n")
    else:
        # minimal OFF summary for verification existence
        out = {"seed": 42, "group": "IDLE", "mode": "OFF", "start_minute": 480,
               "end_minute": end_summary["end_minute"], "start_sha256": start_meta["start_sha256"],
               "end_snapshot_sha256": end_summary["end_snapshot_sha256"], "checkpoints": {}}
        json.dump(out, open(mdir / "summary.json", "w"), indent=1)
    print("merged", mode, "checkpoints:", sorted(merged_ck.keys()) if mode == "ON" else "see checkpoints.txt")


if __name__ == "__main__":
    merge_mode("ON")
    merge_mode("OFF")
