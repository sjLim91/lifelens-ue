#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$GITHUB_REPOSITORY" == sjLim91/lifelens-ue && "$GITHUB_REF" == refs/heads/validation/d17-1572-product-browser && "$(id -u)" != 0 ]]
q=$(realpath "$(dirname "$0")"); root=$(pwd); out="$root/evidence"; mkdir -p "$out"
test "$(git -C pages rev-parse HEAD)" = 3890c998fad6cb708f3c8eab2ff9ac991fa972a3
test "$(git -C pages rev-parse HEAD:index.html)" = 111c401300135e50a3bf3bf4c5f13f7c3ad80a8a
test "$(cat pages/runtime/RUNTIME_COMMIT.txt)" = 16cee69fa15d1eeeeb73e67c001a90659d934374
stage=build
server=
trap 'rc=$?; if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; fi; echo "stage=$stage exit=$rc" >"$out/status.txt"' EXIT
unset GITHUB_TOKEN GH_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_RUNTIME_URL ACTIONS_RESULTS_URL
for arm in stock candidate;do
 sha=4133cf67db71cc913f172357420b62619dbdbc4f; tree=b628da24fbe82b0184c7e2ce4080b2f1045c32aa; root_tree=39c2c70089de1b6e2b344ae3a4b9b6ddda7628a6
 if [[ "$arm" == candidate ]];then sha=bd7f8099e28ece9e6d7ad41abb29aeb3c00d2188;tree=6700966e7d35c4fae7afab753c18f3b9b6cf6df5;root_tree=38766566db44b67ff3374e37b85bbbb5f7d7bb7a;fi
 test "$(git -C "$arm" rev-parse HEAD)" = "$sha"; test "$(git -C "$arm" rev-parse HEAD^{tree})" = "$root_tree"; test "$(git -C "$arm" rev-parse HEAD:Source/LifeLensCore)" = af21c8ccd66761e03d6add5326983c1a4a4e6d25; test "$(git -C "$arm" rev-parse HEAD:web)" = "$tree"
 test -z "$(git -C "$arm" status --porcelain)"; test "$(git -C "$arm" rev-parse HEAD:web/package-lock.json)" = d8558ced896547ca6e77ce67ba192af647483289
 read -r VITE_LIFELENS_RUNTIME_FLOOR _ <"$arm/Tools/lifelens_web_reader.lock"; export VITE_LIFELENS_RUNTIME_FLOOR
 test "$VITE_LIFELENS_RUNTIME_FLOOR" = 4543e71b3aad26444b0b3567ebfe2b60e49ee177
 dest="$arm/web/public"; cp -a pages/runtime "$dest/runtime"; cp -a pages/runtime-compat "$dest/runtime-compat"
 (cd "$dest/runtime-compat/$VITE_LIFELENS_RUNTIME_FLOOR" && sha256sum --strict -c SHA256SUMS.txt)
 (cd "$arm/web" && bash scripts/install-ci-dependencies.sh && npm run typecheck && npm run build) >"$out/$arm-build.log" 2>&1
 git -C "$arm" diff --exit-code HEAD -- web/src
 (cd "$arm/web/dist" && find . -type f -print0 | sort -z | xargs -0 sha256sum) >"$out/$arm-build.sha256"
 echo "$arm $sha web/$tree" >>"$out/source.txt"
done
stage=seed
node "$q/seed-input.mjs" "$root/pages/runtime" "$q/actual-m480.base64" "$out" > "$out/fixture.log"
stage=pin_builds
python3 "$q/pin-normal-build.py" stock candidate bd7f8099e28ece9e6d7ad41abb29aeb3c00d2188 > "$out/build-pins.json"
stage=normal_browser_dependencies
python3 -m venv "$RUNNER_TEMP/d17-browser-venv"
py="$RUNNER_TEMP/d17-browser-venv/bin/python"
"$py" -m pip install playwright==1.62.0 pyee==13.0.1 greenlet==3.5.5 typing_extensions==4.16.0 > "$out/playwright-install.log" 2>&1
if ! fc-match -s :lang=ko | grep -qi 'Noto Sans CJK KR'; then
 sudo apt-get update > "$out/font.log" 2>&1
 sudo apt-get install -y fonts-noto-cjk >> "$out/font.log" 2>&1
fi
fc-match :lang=ko > "$out/korean-font.txt"
stage=production_headers
node "$q/serve.mjs" "$root/stock/web/dist" "$root/candidate/web/dist" "$root/pages" "$out" >"$out/server.log" 2>&1 &
server=$!; for _ in $(seq 1 40); do kill -0 "$server";if [[ "$(grep -c '^READY' "$out/server.log" || true)" = 2 ]];then break;fi;sleep 1;done
test "$(grep -c '^READY' "$out/server.log")" = 2
stage=normal_browser
timeout --kill-after=10 360 "$py" "$q/browser.py" "$(command -v google-chrome)" http://127.0.0.1:4194/lifelens-ue http://127.0.0.1:4195/lifelens-ue "$out/compound-m487.wasm.bin" "$out/plan-before.llsave" "$out/build-pins.json" "$out/browser" bd7f8099e28ece9e6d7ad41abb29aeb3c00d2188 > "$out/browser.log" 2>&1
stage=separate_normal_gate_completed
