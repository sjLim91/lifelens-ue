#!/usr/bin/env bash
# Validation runner only. This script never writes a Git checkout or publishes a save.
set -euo pipefail
umask 077
readonly base=e06f573cb96dead3933f35f837320498b9898cfd
readonly core_tree=a981b57d4bd638666dfd00bb1e6b8b9a380f1475
readonly pages_sha=d10bf008bf4da73caff749f5f76521e04496abbe
readonly fixture_blob=2201d2f441e8d4f6d44e94d1c7e616f51e7662f4
readonly stock="$GITHUB_WORKSPACE/c04_paid_core"
readonly pages="$GITHUB_WORKSPACE/c04_paid_pages"
readonly plan="$GITHUB_WORKSPACE/c04_paid_plan"
readonly probe_plan="$plan/.github/c04-paid-fixture-1550"
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_REF_TYPE" = branch
test "$GITHUB_REF" = refs/heads/dot/c04-1550-paid-browser-validation-candidate-1564-combined
test "$GITHUB_REPOSITORY" = sjLim91/lifelens-ue
test "$(id -u)" -gt 0
case "$C04_PAID_TMP" in
  "$RUNNER_TEMP"/lifelens-c04-paid.[A-Za-z0-9]*) ;;
  *) echo 'Unexpected isolated directory' >&2; exit 1 ;;
esac
test "$(dirname "$C04_PAID_TMP")" = "$RUNNER_TEMP"
test ! -L "$C04_PAID_TMP"
test -d "$C04_PAID_TMP/report" && test ! -L "$C04_PAID_TMP/report"
readonly report="$C04_PAID_TMP/report"

test "$(git -C "$plan" rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git -C "$plan" rev-parse HEAD^)" = b3a597ecd8ad6bdc491d91425ed4fb7f5ace1d93
test "$(git -C "$plan" rev-parse HEAD~2)" = "$base"
test "$(git -C "$plan" rev-list --parents -n 1 HEAD | wc -w)" -eq 2
test "$(git -C "$plan" rev-parse HEAD:Source/LifeLensCore)" = "$core_tree"
test "$(git -C "$stock" rev-parse HEAD)" = "$base"
test "$(git -C "$stock" rev-parse HEAD:Source/LifeLensCore)" = "$core_tree"
test "$(git -C "$pages" rev-parse HEAD)" = "$pages_sha"
python3 - "$plan" "$base" <<'PY'
import subprocess,sys
root,base=sys.argv[1:]
found=set(subprocess.check_output(["git","-C",root,"diff","--name-only","-z",base,"HEAD"]).split(b"\0"))-{b""}
needed={b".github/workflows/core-tests.yml",b".github/c04-paid-fixture-1550/generator.patch",
        b".github/c04-paid-fixture-1550/run-proof.sh",b".github/c04-paid-fixture-1550/verify-paid-wasm.mjs",b".github/c04-paid-fixture-1550/run-browser.sh",
        b".github/c04-paid-fixture-1550/launch-paid-ui.mjs",b".github/c04-paid-fixture-1550/probe-paid-ui.mjs",
        b".github/c04-paid-fixture-1550/prepare-candidate-web.sh"}
if found != needed: raise SystemExit("unexpected files in isolated validation commit")
PY
git -C "$plan" diff --exit-code HEAD^ HEAD -- .github/c04-paid-fixture-1550/generator.patch .github/c04-paid-fixture-1550/verify-paid-wasm.mjs
test "$(git -C "$stock" hash-object Source/LifeLensCore/tests/test_settlement_facility_effects.cpp)" = "$fixture_blob"
(
  cd "$probe_plan"
  sha256sum --strict -c - <<'SHA'
d426bd9763fbca5b18dc8c03876fe0cac2b0405b134e290fba855d0edccc4824  generator.patch
561d4d9f6a3af0da409960fc39b0926ea9f8fd2b6a6d24109c32d8f03f9bf48d  verify-paid-wasm.mjs
SHA
)
test "$(tr -d '\r\n' < "$pages/runtime/RUNTIME_COMMIT.txt")" = "$base"
(cd "$pages/runtime" && sha256sum --strict -c SHA256SUMS.txt)

cd "$C04_PAID_TMP"
{
  printf 'validation_head=%s\ncore_sha=%s\ncore_tree=%s\npages_sha=%s\nmaintained_test_blob=%s\n' "$GITHUB_SHA" "$base" "$core_tree" "$pages_sha" "$fixture_blob"
  node --version
  g++ --version
  cmake --version
  getconf GNU_LIBC_VERSION
  sha256sum "$probe_plan/generator.patch" "$probe_plan/verify-paid-wasm.mjs"
} > "$report/provenance.txt"

{
  cp "$stock/Source/LifeLensCore/tests/test_settlement_facility_effects.cpp" probe.cpp
  git apply --check "$probe_plan/generator.patch"
  git apply "$probe_plan/generator.patch"
  printf '%s  probe.cpp\n' a3ccc029d935468c5c730f3b13f2c88c00f8d9cc06c72406b68380ca5abddae6 | sha256sum --strict -c -
  cmake -S "$stock/Source/LifeLensCore" -B build -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_CXX_COMPILER=g++ -DCMAKE_EXPORT_COMPILE_COMMANDS=ON
  python3 - "$PWD/build/compile_commands.json" <<'PY'
import json,sys
rows=[row for row in json.load(open(sys.argv[1],encoding="utf-8")) if "CMakeFiles/lifelens_core.dir/" in row["command"]]
if not rows or any("-ffp-contract=off" not in row["command"] for row in rows):
    raise SystemExit("official Core compiler flag -ffp-contract=off is missing")
print(f"Official Core flags checked for {len(rows)} translation units")
PY
  cmake --build build --target lifelens_core -j2
  test -s build/liblifelens_core.a
  g++ -std=c++17 -O1 -g0 -UNDEBUG -ffp-contract=off \
    -I"$stock/Source/LifeLensCore/include" probe.cpp build/liblifelens_core.a -o c04-equivalent-probe
} > "$report/build.log" 2>&1

LIFELENS_C04_FIXTURE="$PWD/equivalent-paid-arm.bin" ./c04-equivalent-probe > "$report/native-verification.log" 2>&1
test -s equivalent-paid-arm.bin
test "$(stat -c '%s' equivalent-paid-arm.bin)" -le 1048576
node "$probe_plan/verify-paid-wasm.mjs" "$PWD/equivalent-paid-arm.bin" "$report/native-verification.log" "$pages/runtime" \
  > "$report/wasm-verification.json"
python3 - "$report" <<'PY'
import hashlib,json,os,pathlib,re,sys
p=pathlib.Path(sys.argv[1])
verified=json.loads((p/"wasm-verification.json").read_text(encoding="utf-8"))
raw=verified["raw"]; canonical=verified["canonical"]; native=verified["native"]
if verified.get("status")!="PASS_EQUIVALENT_GENERATOR_IF_EXECUTED" or not verified.get("reloadBytesAndDTOEqual") or not verified.get("rawInputUnchanged") or verified.get("browser") is not False:
    raise SystemExit("missing independent equivalent-arm roundtrip proof")
if verified.get("core")!="e06f573cb96dead3933f35f837320498b9898cfd" or verified.get("pages")!="d10bf008bf4da73caff749f5f76521e04496abbe":
    raise SystemExit("wrong release proof")
if [native[k] for k in ("seed","minute","facility","grade","step","capacity","woodBefore","woodAfter","next","nextUnits")]!=["820042",480,"1",1,2,5,2,0,"Fiber",1]:
    raise SystemExit("paid stage not proven")
for row in (raw,canonical):
    if not re.fullmatch("[0-9a-f]{64}",row["sha256"]) or [row[k] for k in ("seed","minute","outer","civ")]!=["820042",480,8,9]:
        raise SystemExit("missing exact synthetic snapshot digest")
if hashlib.sha256(pathlib.Path("equivalent-paid-arm.bin").read_bytes()).hexdigest()!=raw["sha256"]:
    raise SystemExit("raw fixture changed after WASM verification")
status={"outcome":"PASS","browser":"NOT_RUN","arm":"isolated-equivalent-paid-synthetic","raw_sha256":raw["sha256"],
        "canonical_sha256":canonical["sha256"],"legacy_raw_equal":verified["previousRawByteEqual"]}
(p/"status.json").write_text(json.dumps(status,sort_keys=True)+"\n",encoding="utf-8")
with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as out:
    out.write(f"raw_sha256={raw['sha256']}\ncanonical_sha256={canonical['sha256']}\npaid_fixture_valid=true\n")
PY
