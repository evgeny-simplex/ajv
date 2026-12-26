#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
declare -A commits=(
  [master]=776dd85807fffa0c82da6a7f4f824cd080f9d37c
  [master2]=776dd85807fffa0c82da6a7f4f824cd080f9d37c
  [head]="$(git -C "$root" rev-parse origin/ep/data-format-own-check)"
)

mkdir -p "$builds"
for build in "${!commits[@]}"; do
  git -C "$root" worktree add --detach "$builds/$build" "${commits[$build]}"
  ln -s "$root/node_modules" "$builds/$build/node_modules"
  echo "building $build at ${commits[$build]}"
  (cd "$builds/$build" && npm run build > /dev/null)
done
