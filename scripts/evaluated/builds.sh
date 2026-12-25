#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
declare -A commits=(
  [master]=1ef0f441d2364735ba5649b6b1241ebc04eb0eab
  [base]=4e86b856bc792fabb1cd250dd3f63b88aac8e612
  [base2]=4e86b856bc792fabb1cd250dd3f63b88aac8e612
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
