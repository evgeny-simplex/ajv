#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
git -C "$root" fetch --no-tags https://github.com/ajv-validator/ajv.git refs/heads/ep/better-parse
declare -A commits=(
  [a1]=e504feba51ce49228bc5ff6ac3e6eed8441a3b30
  [a2]=e504feba51ce49228bc5ff6ac3e6eed8441a3b30
  [pr]=324d93aa5e03f3b8f45e9ac414549c6de0c1a881
  [once]=18b1a1fecbdd6c6c8b4415e8191d6acc5366ca3e
)

mkdir -p "$builds"
for build in "${!commits[@]}"; do
  git -C "$root" worktree add --detach "$builds/$build" "${commits[$build]}"
  ln -s "$root/node_modules" "$builds/$build/node_modules"
  echo "building $build at ${commits[$build]}"
  (cd "$builds/$build" && npm run build > /dev/null)
done
