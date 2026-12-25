#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
declare -A commits=(
  [master]=87cb07254668a6e98d3c89325c28f395b244bef8
  [prototype-keys]=5f245d843fb81274c3bb8dc8cadc4e50bb4ced72
  [evaluated-tracking]="$(git -C "$root" rev-parse origin/ep/evaluated-tracking)"
)

for label in master prototype-keys evaluated-tracking; do
  dir="$(dirname "$root")/probe-$label"
  git -C "$root" worktree add --detach "$dir" "${commits[$label]}"
  ln -s "$root/node_modules" "$dir/node_modules"
  (cd "$dir" && npm run build > /dev/null)
  echo "# $label ${commits[$label]}"
  node "$root/scripts/evaluated/probe-own-record.js" "$dir" "$label"
done
