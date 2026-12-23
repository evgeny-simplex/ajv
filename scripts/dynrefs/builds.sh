#!/usr/bin/env bash
set -euo pipefail

master=f177fe323420ccb23e1a79445fd470cbf80aee7c
jason=b7b11aaba5b1ef7dcd120ac426951c372f139472
root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"

mkdir -p "$builds"
git -C "$root" worktree add --detach "$builds/master" "$master"
git -C "$root" worktree add --detach "$builds/jason" "$jason"
ln -s "$root/node_modules" "$builds/master/node_modules"
ln -s "$root/node_modules" "$builds/jason/node_modules"
ln -s "$root" "$builds/head"
for build in master jason head; do
  echo "building $build"
  (cd "$builds/$build" && npm run build > /dev/null)
done
