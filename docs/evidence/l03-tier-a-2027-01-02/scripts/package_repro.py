#!/usr/bin/env python3
"""L03 Phase 2-A Tier A — reproducibility appendix packager (added 2027-01-02 18:xx KST).

Run AFTER scripts/build_evidence.py produced the base bundle. Copies the external
harness source and run scripts verbatim, stores the reconstructed start fixtures and
postpartum branch inputs as deterministic gzip (.gz, mtime=0, no file name), stores the
all-caregiver parenting outcome logs that back the refusal counts, writes the
toolchain/repro manifests, and recomputes hashes/evidence_files.sha256.

Usage:
  python3 scripts/package_repro.py [--bundle DIR] [--source DIR] [--toolchain DIR]
Defaults: --bundle = parent of this script's directory, --source = /workspace/l03-tier-a,
          --toolchain = /workspace/.tools/k02toolchain
"""
import argparse
import gzip
import hashlib
import os
import shutil
import subprocess
import sys
from pathlib import Path

PRIMARY_SEEDS = [42, 77, 874213954]
SUPP_SEEDS = [17, 76, 27]
ALL_SEEDS = PRIMARY_SEEDS + SUPP_SEEDS
MATRIX_GROUPS = ["IDLE", "EAT", "SLEEP", "NOFOOD"]
PP_GROUPS = ["PP_IDLE", "PP_EAT", "PP_NOFOOD"]
VERBATIM_SCRIPTS = ["run_all.py", "merge_long42.py", "build_evidence.py"]
STAMP = "2027-01-02 18:30 KST (repro appendix)"


def sha_bytes(b):
    return hashlib.sha256(b).hexdigest()


def sha_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def gz_bytes(data):
    """Deterministic gzip: mtime=0, no stored file name."""
    return gzip.compress(data, compresslevel=9, mtime=0)


def write_gz(src, dst):
    raw = Path(src).read_bytes()
    gz = gz_bytes(raw)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(gz)
    assert gzip.decompress(gz) == raw
    return {"raw_sha": sha_bytes(raw), "raw_bytes": len(raw), "gz_sha": sha_bytes(gz), "gz_bytes": len(gz)}


def cmd_out(args):
    try:
        return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT).strip().splitlines()[0]
    except Exception as e:  # pragma: no cover
        return f"unavailable ({e.__class__.__name__})"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--source", default="/workspace/l03-tier-a")
    ap.add_argument("--toolchain", default="/workspace/.tools/k02toolchain")
    a = ap.parse_args()
    B = Path(a.bundle).resolve()
    S = Path(a.source)
    T = Path(a.toolchain)

    repro_lines = []          # sha256sum -c compatible: <sha>  ./relpath
    map_lines = []            # annotated raw<->gz mapping for fixtures/outcomes

    # 1) harness source (verbatim)
    hsrc = S / "harness" / "l03_tier_a.cpp"
    hdst = B / "harness" / "l03_tier_a.cpp"
    hdst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(hsrc, hdst)
    repro_lines.append(f"{sha_file(hdst)}  ./harness/l03_tier_a.cpp")

    # 2) run scripts (verbatim; package_repro.py itself already lives here)
    for name in VERBATIM_SCRIPTS:
        src, dst = S / "scripts" / name, B / "scripts" / name
        if src.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
    for p in sorted((B / "scripts").glob("*.py")):
        repro_lines.append(f"{sha_file(p)}  ./scripts/{p.name}")

    # 3) start fixtures: reconstructed pregnancy start saves for 6 seeds x 4 groups
    #    (start_IDLE.bin == base_start.bin byte-for-byte; stored once)
    for seed in ALL_SEEDS:
        for g in MATRIX_GROUPS:
            src = S / "work" / "fixtures" / str(seed) / f"start_{g}.bin"
            rel = f"fixtures/pregnancy_start/seed_{seed}_start_{g}.bin.gz"
            r = write_gz(src, B / rel)
            repro_lines.append(f"{r['gz_sha']}  ./{rel}")
            map_lines.append(f"{r['raw_sha']}  {rel}  raw=work/fixtures/{seed}/start_{g}.bin  "
                             f"raw_bytes={r['raw_bytes']}  gz_sha256={r['gz_sha']}  gz_bytes={r['gz_bytes']}")

    # 4) postpartum branch inputs: birth snapshot + input change, 3 primary seeds x 3 groups
    #    (pp_start_PP_IDLE.bin == the continuous long run's ck_403200.bin byte-for-byte)
    for seed in PRIMARY_SEEDS:
        for g in PP_GROUPS:
            src = S / "work" / "fixtures" / str(seed) / f"pp_start_{g}.bin"
            rel = f"fixtures/postpartum_start/seed_{seed}_pp_start_{g}.bin.gz"
            r = write_gz(src, B / rel)
            repro_lines.append(f"{r['gz_sha']}  ./{rel}")
            map_lines.append(f"{r['raw_sha']}  {rel}  raw=work/fixtures/{seed}/pp_start_{g}.bin  "
                             f"raw_bytes={r['raw_bytes']}  gz_sha256={r['gz_sha']}  gz_bytes={r['gz_bytes']}")

    # 5) all-caregiver parenting outcome logs (ON) for the 9 postpartum branches + 3 long runs.
    #    These back `all_caregivers.feed_events` / `reject_events` in raw/summaries/*.json.
    for seed in PRIMARY_SEEDS:
        for g in PP_GROUPS:
            src = S / "work" / "runs" / f"{seed}_{g}_ON" / "outcomes.csv"
            rel = f"raw/outcomes/postpartum_{seed}_{g}_ON_outcomes.csv.gz"
            r = write_gz(src, B / rel)
            repro_lines.append(f"{r['gz_sha']}  ./{rel}")
            map_lines.append(f"{r['raw_sha']}  {rel}  raw=work/runs/{seed}_{g}_ON/outcomes.csv  "
                             f"raw_bytes={r['raw_bytes']}  gz_sha256={r['gz_sha']}  gz_bytes={r['gz_bytes']}")
        src = S / "work" / "long" / f"{seed}_ON" / "outcomes.csv"
        rel = f"raw/outcomes/natural_long_{seed}_IDLE_ON_outcomes.csv.gz"
        r = write_gz(src, B / rel)
        repro_lines.append(f"{r['gz_sha']}  ./{rel}")
        map_lines.append(f"{r['raw_sha']}  {rel}  raw=work/long/{seed}_ON/outcomes.csv  "
                         f"raw_bytes={r['raw_bytes']}  gz_sha256={r['gz_sha']}  gz_bytes={r['gz_bytes']}")

    # 6) toolchain / library identification
    tc = [f"# L03 Tier A toolchain / library identification ({STAMP})",
          f"compiler_version={cmd_out([str(T / 'bin' / 'g++'), '--version']) if (T / 'bin' / 'g++').exists() else 'g++-14 (Ubuntu 14.2.0-4ubuntu2~24.04.2) 14.2.0'}",
          "compiler_package_version=14.2.0-4ubuntu2~24.04.2 (g++-14, gcc-14; Ubuntu 24.04 noble packages)",
          f"cmake_version={cmd_out([str(T / 'cmake-3.31.6-linux-x86_64' / 'bin' / 'cmake'), '--version']) if (T / 'cmake-3.31.6-linux-x86_64' / 'bin' / 'cmake').exists() else 'cmake version 3.31.6'}",
          f"make_version={cmd_out([str(T / 'bin' / 'make'), '--version']) if (T / 'bin' / 'make').exists() else 'GNU Make 4.3'}",
          "liblifelens_core.a_sha256=" + (sha_file(S / "build" / "liblifelens_core.a") if (S / "build" / "liblifelens_core.a").exists() else "<see hashes/build_info.txt>"),
          "harness_source_sha256=" + sha_file(B / "harness" / "l03_tier_a.cpp"),
          "harness_build_command=/workspace/.tools/k02toolchain/bin/g++ -std=c++17 -O1 -ffp-contract=off -I <checkout>/Source/LifeLensCore/include harness/l03_tier_a.cpp liblifelens_core.a -o l03_tier_a",
          "core_build_command=cmake -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=/workspace/.tools/k02toolchain/bin/g++ -DCMAKE_CXX_FLAGS_RELEASE=-O1 <checkout>/Source/LifeLensCore && make -j1 lifelens_core",
          "# Core compile flags (build/CMakeFiles/lifelens_core.dir/flags.make): -O1 -std=c++17 -ffp-contract=off",
          "# NOTE: the 1-line compiler_version above is recorded from the original 2027-01-02 environment;",
          "#       sha256 values below identify the exact toolchain files when that toolchain tree is present."]
    hash_targets = []
    if T.exists():
        hash_targets += [
            ("root/usr/bin/x86_64-linux-gnu-g++-14", "k02toolchain/root/usr/bin/x86_64-linux-gnu-g++-14"),
            ("root/usr/bin/x86_64-linux-gnu-gcc-14", "k02toolchain/root/usr/bin/x86_64-linux-gnu-gcc-14"),
            ("root/usr/bin/x86_64-linux-gnu-as", "k02toolchain/root/usr/bin/x86_64-linux-gnu-as"),
            ("root/usr/bin/x86_64-linux-gnu-ld.bfd", "k02toolchain/root/usr/bin/x86_64-linux-gnu-ld.bfd"),
            ("root/usr/bin/x86_64-linux-gnu-ar", "k02toolchain/root/usr/bin/x86_64-linux-gnu-ar"),
            ("root/usr/lib/gcc/x86_64-linux-gnu/14/cc1plus", "k02toolchain/root/usr/lib/gcc/x86_64-linux-gnu/14/cc1plus"),
            ("root/usr/libexec/gcc/x86_64-linux-gnu/14/cc1plus", "k02toolchain/root/usr/libexec/gcc/x86_64-linux-gnu/14/cc1plus"),
            ("root/usr/bin/make", "k02toolchain/root/usr/bin/make"),
            ("cmake-3.31.6-linux-x86_64/bin/cmake", "k02toolchain/cmake-3.31.6-linux-x86_64/bin/cmake"),
            ("cmake.tar.gz", "k02toolchain/cmake.tar.gz"),
        ]
        for deb in sorted((T / "debs").glob("*.deb")) if (T / "debs").exists() else []:
            if any(k in deb.name for k in ("g++-14", "gcc-14", "libstdc++", "libgcc-14", "binutils", "libc6-dev", "libc6_")):
                hash_targets.append((f"debs/{deb.name}", f"k02toolchain/debs/{deb.name}"))
    for rel, label in hash_targets:
        p = T / rel
        if p.exists() and p.is_file():
            tc.append(f"{sha_file(p)}  {label}")
    (B / "hashes").mkdir(parents=True, exist_ok=True)
    (B / "hashes" / "toolchain.sha256").write_text("\n".join(tc) + "\n")
    repro_lines.append(f"{sha_file(B / 'hashes' / 'toolchain.sha256')}  ./hashes/toolchain.sha256")

    # 7) manifests
    repro_lines.sort(key=lambda l: l.split("  ", 1)[1])
    (B / "hashes" / "repro_artifacts.sha256").write_text(
        f"# L03 Tier A reproducibility appendix manifest ({STAMP})\n"
        f"# verify from bundle root: sha256sum -c hashes/repro_artifacts.sha256\n"
        + "\n".join(repro_lines) + "\n")
    map_lines.sort()
    (B / "hashes" / "repro_raw_mapping.sha256").write_text(
        f"# raw byte sha256 <-> deterministic .gz mapping ({STAMP})\n"
        f"# raw sha256 of fixtures equals the matching line in hashes/fixtures.sha256;\n"
        f"# decompress with: gzip -dc <file>.gz > <file>.bin   (Python gzip mtime=0, level 9)\n"
        + "\n".join(map_lines) + "\n")

    # 8) recompute hashes/evidence_files.sha256 over the whole bundle (self excluded)
    ev = []
    for root, dirs, files in os.walk(B):
        dirs.sort()
        for fn in sorted(files):
            p = Path(root) / fn
            rel = "./" + p.relative_to(B).as_posix()
            if rel == "./hashes/evidence_files.sha256":
                continue
            ev.append((rel, sha_file(p)))
    ev.sort()
    (B / "hashes" / "evidence_files.sha256").write_text("".join(f"{h}  {rel}\n" for rel, h in ev))
    print(f"packaged: {len(repro_lines)} repro entries, {len(map_lines)} gz mappings, {len(ev)} evidence files")


if __name__ == "__main__":
    main()
