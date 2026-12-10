#!/usr/bin/env bash
set -euo pipefail
q="$(cd "$(dirname "$0")" && pwd)"
[[ "$GITHUB_REF" = refs/heads/qa/c01-sleep-wasm-27fc51d3 ]]
[[ "$PWD" = "$GITHUB_WORKSPACE" && ! -e build-web && -z "${LDFLAGS:-}" ]]
[[ "$(git rev-parse HEAD)" = 8c0f051c132519b49eeb5fffeba1d020d4f83cee ]]
[[ "$(git rev-parse HEAD:Source/LifeLensCore/include/lifelens/SettlementProgression.h)" = 2745fb1e274b2d68d94936560d5464eb74644667 ]]
[[ "$(git rev-parse HEAD:Source/LifeLensCore/tests/test_settlement_facility_effects.cpp)" = 0154941ae36102a42d76ae9be69a6b991b9b0c8e ]]
[[ "$(git rev-parse HEAD:Tools/build_web_client.py)" = 7a23bdb00310586b606474e8e85736158c9903d5 ]]
[[ "$(git -C published rev-parse HEAD)" = 479969b78472ee7e396271efd2c447c1101d3518 ]]
[[ "$(git -C published rev-parse HEAD:runtime/lifelens_core.js)" = fb0954eb00575ffa7a63f574eac3495aeecee626 ]]
echo '1445c262ad99e04776ae5020e0f55ab86022eee83547298307b851c28ba42e3c  published/runtime/lifelens_core.wasm' | sha256sum -c
source /etc/os-release
[[ "$ID" = ubuntu && "$VERSION_ID" = 26.04 && "$(uname -m)" = x86_64 ]]
pkgs=(emscripten=3.1.69+dfsg-4 binaryen=120-4build1 clang-19=1:19.1.7-20ubuntu4 lld-19=1:19.1.7-20ubuntu4)
sudo apt-get update
sudo apt-get install -y emscripten
for p in "${pkgs[@]}"; do test "$(dpkg-query -W -f='${Version}' "${p%=*}")" = "${p#*=}"; done
printf 'Runner image: %s %s\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}"
emcc --version; wasm-opt --version; cmake --version; node -p 'JSON.stringify(process.versions)'
# Normal production command, only candidate is built. No debug/map options.
python Tools/build_web_client.py
work="$(mktemp -d "$RUNNER_TEMP/c01-sleep-pairs.XXXXXX")"
mkdir "$work/base" "$work/candidate"
for arm in base candidate; do
 if [[ "$arm" = base ]]; then src=published/runtime; else src=build-web/web; fi
 test ! -e "$src/lifelens_core.js.symbols"
 sha256sum "$src/lifelens_core.js" "$src/lifelens_core.wasm"
 cp "$src/lifelens_core.js" "$work/$arm/core.mjs"
 cp "$src/lifelens_core.wasm" "$work/$arm/"
 cp "$q/replay.mjs" "$work/$arm/"
done
cd "$work"
for i in 1 2 3 4 5; do
 if ((i%2)); then arms=(base candidate); else arms=(candidate base); fi
 for arm in "${arms[@]}"; do
     (cd "$arm"; node replay.mjs) > "$i-$arm.json"
     printf 'pair=%s arm=%s ' "$i" "$arm"; cat "$i-$arm.json"
 done
done
python3 "$q/report.py"
