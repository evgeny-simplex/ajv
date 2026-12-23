#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
base=e504feba51ce49228bc5ff6ac3e6eed8441a3b30
tests=origin/ep/prototype-keys-equality
master="$(dirname "$root")/master"
specs="$(git -C "$root" diff --name-only --diff-filter=A "$base" "$tests" -- 'spec/*.spec.ts')"

git -C "$root" worktree add --detach "$master" "$base"
cd "$master"
npm install --no-audit --no-fund > /dev/null
npm run build > /dev/null
rm -rf node_modules/ajv
ln -s "$master" node_modules/ajv
for spec in $specs; do git -C "$root" show "$tests:$spec" > "$master/$spec"; done
echo "new tests of $(git -C "$root" rev-parse "$tests"), run on master $base:"
echo "$specs"
npx cross-env TS_NODE_PROJECT=spec/tsconfig.json mocha -r ts-node/register $specs -R json > "$root/master.json" || true
node "$root/scripts/protokeys/master-report.js" "$root/master.json"
