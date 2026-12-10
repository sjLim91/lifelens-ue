#!/usr/bin/env bash
set -euo pipefail
q="$(cd "$(dirname "$0")" && pwd)"
[[ "$GITHUB_REF" = refs/heads/qa/c01-diagnostic-profile-3b85ce0e ]]
[[ "$(git rev-parse HEAD)" = 3b85ce0ef0f09f221541e8909a9a0429cf625d53 ]]
source /etc/os-release
[[ "$ID" = ubuntu && "$VERSION_ID" = 26.04 && "$(uname -m)" = x86_64 ]]
pkgs=(emscripten=3.1.69+dfsg-4 binaryen=120-4build1 clang-19=1:19.1.7-20ubuntu4 lld-19=1:19.1.7-20ubuntu4)
sudo apt-get update
sudo apt-get install -y emscripten
for p in "${pkgs[@]}"; do test "$(dpkg-query -W -f='${Version}' "${p%=*}")" = "${p#*=}"; done
emcc --version; wasm-opt --version; cmake --version
printf 'Runner image: %s %s\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}"
test "$PWD" = "$GITHUB_WORKSPACE"
test -z "$(git status --porcelain --untracked-files=no)"
[[ ! -e build-web && -z "${LDFLAGS:-}" ]]
node -p 'JSON.stringify(process.versions)'
LDFLAGS=--emit-symbol-map python Tools/build_web_client.py
d=build-web/web
printf '%s\n' \
'584ce66e6c01268592ddc7e5936e361141e15228df5120ba7954258b8aa1d046  build-web/web/lifelens_core.wasm' \
'58b4de9af87abc4b22377fdf2f6f7f9f0a21159911b6ebba9263a5c598e06e9f  build-web/web/lifelens_core.js.symbols' | sha256sum -c
work="$(mktemp -d "$RUNNER_TEMP/c01-diagnostic.XXXXXX")"
cp "$d"/lifelens_core.{wasm,js.symbols} "$work"
cp "$d/lifelens_core.js" "$work/core.mjs"
cp "$q/phase.mjs" "$work"
cd "$work"
node phase.mjs
sha256sum phase.json actual.cpuprofile
python3 "$q/compare.py"
