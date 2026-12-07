#!/usr/bin/env bash
set -euo pipefail
root=${1:?workspace required}
public_dir=${2:?Pages public directory required}
repo=${3:?repository required}
tag=${4:?existing runtime release required}
lock="$root/Tools/lifelens_web_reader.lock"
read -r commit pages < "$lock"
read -r js _ < <(sed -n 2p "$lock")
read -r wasm _ < <(sed -n 3p "$lock")
[[ "$commit" =~ ^[0-9a-f]{40}$ && "$pages" =~ ^[0-9a-f]{40}$ ]]
[[ "$js" =~ ^[0-9a-f]{64}$ && "$wasm" =~ ^[0-9a-f]{64}$ ]]
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
asset="lifelens-restore-floor-$commit.json"
# Listing errors must stop deployment; only an explicitly missing asset is
# eligible for the initial upload. Never clobber a previously pinned pair.
listed=$(gh release view "$tag" --repo "$repo" --json assets --jq '.assets[].name')
if grep -Fxq "$asset" <<< "$listed"; then
  gh release download "$tag" --repo "$repo" --pattern "$asset" --dir "$temp"
else
  git -C "$root" fetch --no-tags --depth=1 origin "$pages"
  mkdir "$temp/source"
  for file in RUNTIME_COMMIT.txt lifelens_core.js lifelens_core.wasm; do
    git -C "$root" show "$pages:runtime/$file" > "$temp/source/$file"
  done
  node "$root/Tools/package_web_runtime_compat.mjs" pack "$temp/source" "$temp/$asset" "$commit" "$js" "$wasm"
  gh release upload "$tag" "$temp/$asset" --repo "$repo"
fi
node "$root/Tools/package_web_runtime_compat.mjs" stage "$temp/$asset" "$public_dir" "$commit" "$js" "$wasm"
printf 'VITE_LIFELENS_RUNTIME_FLOOR=%s\n' "$commit" >> "${GITHUB_ENV:?GitHub environment file required}"
