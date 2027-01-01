#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
mkdir -p "$builds"
for spec in $BUILDS; do
  name="${spec%%=*}"
  commit="$(git -C "$root" rev-parse "${spec#*=}")"
  git -C "$root" worktree add --detach "$builds/$name" "$commit"
  ln -s "$root/node_modules" "$builds/$name/node_modules"
  echo "building $name at $commit"
  (cd "$builds/$name" && npm run build > /dev/null)
done
