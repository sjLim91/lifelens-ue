#!/usr/bin/env bash
set -euo pipefail
umask 077
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_REF" = refs/heads/dot/c04-1550-paid-browser-validation-candidate-1564-combined
test "$GITHUB_REPOSITORY" = sjLim91/lifelens-ue
test "$(id -u)" -gt 0
case "$C04_PAID_TMP" in "$RUNNER_TEMP"/lifelens-c04-paid.[A-Za-z0-9]*) ;; *) exit 1 ;; esac
test "$(dirname "$C04_PAID_TMP")" = "$RUNNER_TEMP"
test ! -L "$C04_PAID_TMP"
readonly work="$GITHUB_WORKSPACE/c04_paid_plan/.github/c04-paid-fixture-1550"
readonly pages="$GITHUB_WORKSPACE/c04_paid_pages"
readonly out="$C04_PAID_TMP/report/browser"
mkdir -p "$out"
test "$(git -C "$pages" rev-parse HEAD)" = d10bf008bf4da73caff749f5f76521e04496abbe
# This is still a no-browser operation. Any missing/drifted native input stops here.
node "$work/probe-paid-ui.mjs" --verified-input "$C04_PAID_TMP" > "$out/reviewed-input.json"
grep -qx 'VERSION_ID="26.04"' /etc/os-release
# Fail closed before browser startup if candidate or origin assets drift.
bash "$work/prepare-candidate-web.sh" > "$out/candidate-build.log" 2>&1
readonly candidate_dist="$C04_PAID_TMP/candidate-dist"
test -f "$candidate_dist/index.html" && test -f "$out/candidate-build.json"
browser="$(command -v google-chrome)"
test -x "$browser"
font_root="$(mktemp -d "$RUNNER_TEMP/p15-font.XXXXXXXX")"
server=''
cleanup(){
  if test -n "$server"; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
  fi
  test "$(dirname "$font_root")" = "$RUNNER_TEMP"
  test ! -L "$font_root"
  rm -rf -- "$font_root"
}
trap cleanup EXIT
version='1:20240730+repack1-1build1'
(
  cd "$font_root"
  apt-get download "fonts-noto-cjk=$version"
  set -- ./*.deb
  test "$#" -eq 1
  test "$(dpkg-deb -f "$1" Package)" = fonts-noto-cjk
  test "$(dpkg-deb -f "$1" Version)" = "$version"
  printf '%s  %s\n' be378a571b8f49b4b9146f7d13b31990950d35ee3e0bf1999f554c3ed5670dc0 "$1" | sha256sum --strict -c -
  dpkg-deb -x "$1" unpacked
) > "$out/font-source.log" 2>&1
export P15_ISOLATED_FONT_ROOT="$font_root"
export XDG_DATA_HOME="$font_root/unpacked/usr/share"
export XDG_CACHE_HOME="$font_root/cache"
mkdir -p "$XDG_CACHE_HOME"
test -d "$XDG_DATA_HOME/fonts"
fc-cache -f "$XDG_DATA_HOME/fonts"
fc-list -f '%{family}\n' | grep -F 'Noto Sans CJK KR' > "$out/font-inventory.log"
python3 -m http.server --bind 127.0.0.1 --directory "$candidate_dist" 4192 > "$out/loopback.log" 2>&1 &
server="$!"
for n in {1..15}; do
  kill -0 "$server"
  if curl --noproxy '*' --fail --silent --max-time 2 http://127.0.0.1:4192/ > /dev/null; then break; fi
  sleep 1
done
curl --noproxy '*' --fail --silent --max-time 2 http://127.0.0.1:4192/ > /dev/null
timeout --kill-after=10s 125s node "$work/launch-paid-ui.mjs" 'http://127.0.0.1:4192/?view=2.5d' "$browser" "$out"
