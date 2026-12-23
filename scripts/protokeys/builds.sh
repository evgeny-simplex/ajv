#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
declare -A commits=(
  [master]=e504feba51ce49228bc5ff6ac3e6eed8441a3b30
  [head]="$(git -C "$root" rev-parse HEAD)"
  [equality]="$(git -C "$root" rev-parse origin/ep/prototype-keys-equality)"
  [create]="$(git -C "$root" rev-parse origin/ep/prototype-keys-exp)"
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
