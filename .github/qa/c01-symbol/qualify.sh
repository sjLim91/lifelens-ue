#!/usr/bin/env bash
set -euo pipefail
q="$(cd "$(dirname "$0")" && pwd)"
[[ "$GITHUB_REF" = refs/heads/qa/c01-symbol-map-3b85ce0e ]]
[[ "$(git -C released rev-parse HEAD)" = 3b85ce0ef0f09f221541e8909a9a0429cf625d53 ]]
[[ "$(git -C published rev-parse HEAD)" = 7672ecd96455c263e2c99c5cb8131590c3ab2e81 ]]
w="$(realpath published/runtime/lifelens_core.wasm)"
echo "1445c262ad99e04776ae5020e0f55ab86022eee83547298307b851c28ba42e3c  $w" | sha256sum -c
source /etc/os-release
[[ "$ID" = ubuntu && "$VERSION_ID" = 26.04 && "$(uname -m)" = x86_64 ]]
pkgs=(emscripten=3.1.69+dfsg-4 binaryen=120-4build1 clang-19=1:19.1.7-20ubuntu4 lld-19=1:19.1.7-20ubuntu4)
sudo apt-get update
sudo apt-get install -y "${pkgs[@]}"
for p in "${pkgs[@]}"; do test "$(dpkg-query -W -f='${Version}' "${p%=*}")" = "${p#*=}"; done
emcc --version; wasm-opt --version; cmake --version
cd released
test -z "$(git status --porcelain --untracked-files=no)"
# Production build script and flags, with one sidecar-only linker option.
LDFLAGS=--emit-symbol-map python Tools/build_web_client.py
test -s build-web/web/lifelens_core.js.symbols
sha256sum build-web/web/lifelens_core.{wasm,js.symbols}
python3 "$q/compare.py" "$w" build-web/web/lifelens_core.wasm build-web/web/lifelens_core.js.symbols
