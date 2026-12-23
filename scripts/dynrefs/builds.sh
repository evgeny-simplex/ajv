#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
declare -A commits=(
  [m]=f177fe323420ccb23e1a79445fd470cbf80aee7c
  [j]=b7b11aaba5b1ef7dcd120ac426951c372f139472
  [k]=b7b11aaba5b1ef7dcd120ac426951c372f139472
  [h]="$(git -C "$root" rev-parse HEAD)"
)

mkdir -p "$builds"
for spec in ${EXTRA_BUILDS:-}; do
  commits[${spec%%=*}]="${spec#*=}"
done

for build in "${!commits[@]}"; do
  git -C "$root" worktree add --detach "$builds/$build" "${commits[$build]}"
  ln -s "$root/node_modules" "$builds/$build/node_modules"
  echo "building $build at ${commits[$build]}"
  (cd "$builds/$build" && npm run build > /dev/null)
done
