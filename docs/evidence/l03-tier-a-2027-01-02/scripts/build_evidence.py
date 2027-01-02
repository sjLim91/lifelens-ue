#!/usr/bin/env python3
import csv, gzip, hashlib, json, os, shutil, subprocess
from pathlib import Path

ROOT = Path("/workspace/l03-tier-a")
WORK = ROOT / "work"
E = ROOT / "evidence"
RES = WORK / "results"

PRIMARY_SEEDS = [42, 77, 874213954]
SUPP_SEEDS = [17, 76, 27]
ALL_SEEDS = PRIMARY_SEEDS + SUPP_SEEDS
MATRIX_GROUPS = ["IDLE", "EAT", "SLEEP", "NOFOOD"]
PP_GROUPS = ["PP_IDLE", "PP_EAT", "PP_NOFOOD"]


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    if E.exists():
        shutil.rmtree(E)
    (E / "results").mkdir(parents=True)
    (E / "hashes").mkdir()
    (E / "raw" / "summaries").mkdir(parents=True)
    (E / "raw" / "checkpoints").mkdir(parents=True)

    # 1. Phase 1 design doc (verbatim copy)
    design = ROOT.parent / "l03-design" / "L03_UNIFIED_DESIGN_2027-01-02.md"
    shutil.copyfile(design, E / "L03_UNIFIED_DESIGN_2027-01-02.md")

    # 2. result tables
    for fn in ["pregnancy_matrix_all.csv", "postpartum_summary.csv", "determinism_checks.csv", "determinism_checks.json"]:
        shutil.copyfile(RES / fn, E / "results" / fn)

    # 3. raw summaries + checkpoints for every run dir
    ck_rows = []
    sum_index = {}
    for fam, seeds, groups, base in [
        ("pregnancy_matrix", ALL_SEEDS, MATRIX_GROUPS, WORK / "runs"),
        ("postpartum", PRIMARY_SEEDS, PP_GROUPS, WORK / "runs"),
        ("natural_long", PRIMARY_SEEDS, ["IDLE"], WORK / "long"),
    ]:
        for s in seeds:
            for g in groups:
                for m in ("ON", "OFF"):
                    if fam == "pregnancy_matrix":
                        d = base / f"{s}_{g}_{m}"
                    elif fam == "postpartum":
                        d = base / f"{s}_{g}_{m}"
                    else:
                        d = base / f"{s}_{m}"
                    if not (d / "summary.json").exists():
                        continue
                    key = f"{fam}|{s}|{g}|{m}"
                    sum_index[key] = json.load(open(d / "summary.json"))
                    (E / "raw" / "summaries" / f"{fam}_{s}_{g}_{m}.json").write_text(json.dumps(sum_index[key], indent=1))
                    ckf = d / "checkpoints.txt"
                    if ckf.exists():
                        for line in open(ckf):
                            line = line.strip()
                            if line.startswith("ck="):
                                dd = dict(p.split("=", 1) for p in line.split() if "=" in p)
                                ck_rows.append({"family": fam, "seed": s, "group": g, "mode": m, "type": "ck",
                                                "offset": dd["ck"], "minute": dd["minute"], "sha256": dd["sha256"], "bytes": dd["bytes"]})
                            elif line.startswith("next1_"):
                                parts = line.split()
                                dd = dict(p.split("=", 1) for p in parts if "=" in p)
                                off = parts[0].split("_")[1]
                                ck_rows.append({"family": fam, "seed": s, "group": g, "mode": m, "type": "next1",
                                                "offset": off, "minute": dd["minute"], "sha256": dd["sha256"], "bytes": dd["bytes"]})
    with open(E / "raw" / "checkpoints_all.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["family", "seed", "group", "mode", "type", "offset", "minute", "sha256", "bytes"])
        w.writeheader()
        w.writerows(ck_rows)
    (E / "raw" / "summaries_index.json").write_text(json.dumps(sorted(sum_index.keys()), indent=1))

    # 4. fixture manifests
    fix_rows = []
    for s in ALL_SEEDS:
        d = WORK / "fixtures" / str(s)
        for fn in sorted(d.glob("*.bin")):
            fix_rows.append(f"{sha(fn)}  {fn.name}  seed={s}")
        meta = d / "base_meta.txt"
        if meta.exists():
            shutil.copyfile(meta, E / "raw" / f"fixture_{s}_meta.txt")
    (E / "hashes" / "fixtures.sha256").write_text("\n".join(fix_rows) + "\n")

    # 5. build info
    repo = ROOT / "repo"
    def cmd(c):
        try:
            return subprocess.check_output(c, shell=True, text=True, stderr=subprocess.STDOUT).strip()
        except Exception as e:
            return f"ERR {e}"
    info = []
    info.append("# L03 Tier A build / source manifest (2027-01-02 KST)")
    info.append(f"product_source_checkout_commit={cmd('cd /workspace/l03-tier-a/repo && git rev-parse HEAD')}")
    info.append("phase1_baseline_main=bd0728a8abaf8f8f731381e36d10bd69bb06218c")
    info.append("main_at_evidence_time=f4de66d5d1a31148100e1337ecdd1d73de5ccd65")
    info.append("source_diff_between_baseline_and_evidence_time=docs/AUTONOMOUS_ARTIFICIAL_LIFE_PROGRESS.md,tasks/WORK_STATE.md (product source files identical)")
    info.append(f"compiler={cmd('/workspace/.tools/k02toolchain/bin/g++ --version | head -1')}")
    info.append(f"cmake={cmd('/workspace/.tools/k02toolchain/bin/cmake --version | head -1')}")
    info.append("build_type=Release (-O1) - std=c++17 -ffp-contract=off")
    info.append(f"liblifelens_core.a_sha256={sha(ROOT/'build'/'liblifelens_core.a')}")
    info.append(f"harness_source_sha256={sha(ROOT/'harness'/'l03_tier_a.cpp')}")
    info.append(f"harness_binary_sha256={sha(ROOT/'build'/'l03_tier_a')}")
    for f in ["Pregnancy.h", "Simulation.h", "Birth.h", "PostpartumRecovery.h", "Parenting.h", "SimulationSleepDiagnostics.h"]:
        p = repo / "Source/LifeLensCore/include/lifelens" / f
        info.append(f"source_sha256 {f}={sha(p)}")
    info.append(f"source_sha256 Simulation.cpp={sha(repo/'Source/LifeLensCore/src/Simulation.cpp')}")
    info.append(f"source_sha256 ContextActionRuntime.cpp={sha(repo/'Source/LifeLensCore/src/ContextActionRuntime.cpp')}")
    (E / "hashes" / "build_info.txt").write_text("\n".join(info) + "\n")

    # 6. overall summary artifact
    det = json.load(open(RES / "determinism_checks.json"))
    allchecks = [ch for c in det["cells"] for ch in c["checks"]]
    summary = {
        "generated_at_kst": "2027-01-02",
        "source_baseline": {"phase1_main": "bd0728a8abaf8f8f731381e36d10bd69bb06218c",
                            "evidence_time_main": "f4de66d5d1a31148100e1337ecdd1d73de5ccd65",
                            "checkout": cmd("cd /workspace/l03-tier-a/repo && git rev-parse HEAD"),
                            "product_source_identical": True},
        "harness": {"path": "/workspace/l03-tier-a/harness/l03_tier_a.cpp",
                    "sha256": sha(ROOT / "harness" / "l03_tier_a.cpp"),
                    "library_sha256": sha(ROOT / "build" / "liblifelens_core.a"),
                    "compiler": "g++-14 (Ubuntu 14.2.0-4ubuntu2~24.04.2) 14.2.0"},
        "cells_total": len(det["cells"]),
        "cells_all_ok": all(c["ok"] for c in det["cells"]),
        "families": {"pregnancy_matrix": 24, "postpartum": 9, "natural_long_gestation_postpartum": 3},
        "checkpoint_comparisons": len(allchecks),
        "off_on_byte_identical": sum(1 for ch in allchecks if ch["off_on_byte_identical"]),
        "resave_roundtrip_identical": sum(1 for ch in allchecks if ch["resave_roundtrip_identical"]),
        "restore_plus1_checked": sum(1 for ch in allchecks if ch["restore_plus1_identical"] is not None),
        "restore_plus1_identical": sum(1 for ch in allchecks if ch["restore_plus1_identical"] is True),
        "cross_checks": det["cross_checks"],
        "unobservable_marked_unknown": ["body_weight_g", "food_mass_g", "water_ml", "energy_intake_kJ",
                                        "energy_expenditure_kJ", "nutrient_composition", "milk_volume_mL", "fetal_state"],
    }
    (E / "results" / "summary_summary.json").write_text(json.dumps(summary, indent=1))
    print("evidence skeleton written to", E)


if __name__ == "__main__":
    main()
