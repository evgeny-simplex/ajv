#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
declare -A commits=(
  [base]=96484bbac8d98b822fe2a65fdcf79f8ac34d6380
  [base2]=96484bbac8d98b822fe2a65fdcf79f8ac34d6380
  [head]="$(git -C "$root" rev-parse origin/ep/evaluated-tracking)"
)

for spec in ${EXTRA_BUILDS:-}; do
  commits[${spec%%=*}]="${spec#*=}"
done

mkdir -p "$builds"
for build in "${!commits[@]}"; do
  git -C "$root" worktree add --detach "$builds/$build" "${commits[$build]}"
  ln -s "$root/node_modules" "$builds/$build/node_modules"
  echo "building $build at ${commits[$build]}"
  (cd "$builds/$build" && npm run build > /dev/null)
done
