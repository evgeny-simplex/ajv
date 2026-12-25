#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
base="$1"
label="$2"
tests=origin/ep/prototype-free-tables
dir="$(dirname "$root")/$label"
specs="$(git -C "$root" diff --name-only --diff-filter=A 87cb07254668a6e98d3c89325c28f395b244bef8 "$tests" -- 'spec/*.spec.ts')"

git -C "$root" worktree add --detach "$dir" "$base"
cd "$dir"
npm install --no-audit --no-fund > /dev/null
npm run build > /dev/null
rm -rf node_modules/ajv
ln -s "$dir" node_modules/ajv
for spec in $specs; do git -C "$root" show "$tests:$spec" > "$dir/$spec"; done
echo "new tests of $(git -C "$root" rev-parse "$tests"), run on $label $base:"
echo "$specs"
npx cross-env TS_NODE_PROJECT=spec/tsconfig.json mocha -r ts-node/register $specs -R json > "$root/$label.json" || true
node "$root/scripts/ci/master-report.js" "$root/$label.json" "$label"
