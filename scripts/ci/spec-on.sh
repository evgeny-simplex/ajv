#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
base="$1"
label="$2"
spec_commit="$3"
spec="$4"
dir="$(dirname "$root")/$label"

git -C "$root" worktree add --detach "$dir" "$base"
cd "$dir"
npm install --no-audit --no-fund > /dev/null
npm run build > /dev/null
rm -rf node_modules/ajv
ln -s "$dir" node_modules/ajv
git -C "$root" show "$spec_commit:$spec" > "$dir/$spec"
echo "$spec of $spec_commit, run on $label $base:"
npx cross-env TS_NODE_PROJECT=spec/tsconfig.json mocha -r ts-node/register "$spec" -R json > "$root/$label.json" || true
node "$root/scripts/ci/master-report.js" "$root/$label.json" "$label"
