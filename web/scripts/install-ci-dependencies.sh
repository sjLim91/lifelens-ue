#!/usr/bin/env bash
# Linux x64/glibc GitHub Actions; run from web/ with the pinned Node setup.
set -euo pipefail
# Use the reviewed graph and reify its optional native packages for this
# runner without inheriting a previous npm cache.
cache_dir=$(mktemp -d "$RUNNER_TEMP/lifelens-web-npm.XXXXXX")
npm ci --ignore-scripts --no-audit --no-fund --include=optional --cache "$cache_dir"

node <<'NODE'
const assert = require('node:assert/strict');
const rollupPath = require.resolve('rollup/package.json');
const rollup = require(rollupPath);
const platformRequire = require('node:module').createRequire(rollupPath);
const platform = '@rollup/rollup-linux-x64-gnu';
const expected = rollup.optionalDependencies[platform];
assert.equal(expected, rollup.version, 'Rollup must declare the matching Linux GNU package');
assert.equal(platformRequire(platform + '/package.json').version, expected,
  'Installed Rollup native package must match the Rollup JS version');
platformRequire(platform);
require('rollup');
console.log('Rollup native package verified:', platform, expected);
NODE
