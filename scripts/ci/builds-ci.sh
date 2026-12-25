#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
declare -A commits=(
  [base]="$BASE_COMMIT"
  [base2]="$BASE_COMMIT"
  [head]="$(git -C "$root" rev-parse "$HEAD_COMMIT")"
)

mkdir -p "$builds"
for build in "${!commits[@]}"; do
  git -C "$root" worktree add --detach "$builds/$build" "${commits[$build]}"
  ln -s "$root/node_modules" "$builds/$build/node_modules"
  echo "building $build at ${commits[$build]}"
  (cd "$builds/$build" && npm run build > /dev/null)
done
