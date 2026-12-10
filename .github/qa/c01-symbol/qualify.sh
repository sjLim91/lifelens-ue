#!/usr/bin/env bash
set -euo pipefail
q="$(cd "$(dirname "$0")" && pwd)"
[[ "$GITHUB_REF" = refs/heads/qa/c01-symbol-map-3b85ce0e ]]
[[ "$(git rev-parse HEAD)" = 3b85ce0ef0f09f221541e8909a9a0429cf625d53 ]]
[[ "$(git -C published rev-parse HEAD)" = 7672ecd96455c263e2c99c5cb8131590c3ab2e81 ]]
w="$(realpath published/runtime/lifelens_core.wasm)"
echo "1445c262ad99e04776ae5020e0f55ab86022eee83547298307b851c28ba42e3c  $w" | sha256sum -c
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
# Same clean Release invocation and source checkout root as production.
python Tools/build_web_client.py
obj=build-web/web/lifelens_core
printf 'Normal control: '
sha256sum "$obj.wasm"
if ! cmp -s "$obj.wasm" "$w"; then
    echo 'NO_ATTRIBUTION: exact normal no-map control differs; no symbol relink performed'
    exit 1
fi
echo NORMAL_CONTROL_BYTE_IDENTICAL
# Reuse the original CMake link command and all previously compiled objects.
link=build-web/CMakeFiles/lifelens_web_core.dir/link.txt
test "$(wc -l < "$link")" = 1
cp "$obj.wasm" "$RUNNER_TEMP/c01-normal.wasm"
find build-web/CMakeFiles -name '*.o' -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > "$RUNNER_TEMP/c01-objects"
sha256sum build-web/liblifelens_core.a >> "$RUNNER_TEMP/c01-objects"
python3 "$q/relink.py" "$link"
sha256sum -c "$RUNNER_TEMP/c01-objects" >/dev/null
test -s "$obj.js.symbols"
sha256sum "$obj.wasm" "$obj.js.symbols"
python3 "$q/compare.py" "$RUNNER_TEMP/c01-normal.wasm" "$obj.wasm" "$obj.js.symbols"
