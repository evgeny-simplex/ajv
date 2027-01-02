#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"
mkdir -p "$builds"

runtime_deps() {
  local name="$1"
  local deps="$builds/deps-$name"
  mkdir -p "$deps"
  node -e '
    const p = require(process.argv[1])
    console.log(JSON.stringify({name: "deps", private: true, dependencies: p.dependencies}))
  ' "$builds/$name/package.json" > "$deps/package.json"
  (cd "$deps" && npm install --ignore-scripts --no-package-lock --no-audit --no-fund > /dev/null)
  mv "$deps/node_modules" "$builds/$name/node_modules"
  for dep in $(node -p 'Object.keys(require(process.argv[1]).dependencies).join(" ")' "$builds/$name/package.json"); do
    echo "$name: $dep $(node -p 'require(process.argv[1]).version' "$builds/$name/node_modules/$dep/package.json")"
  done
}

build() {
  local name="$1" commit="$2"
  git -C "$root" worktree add --detach "$builds/$name" "$commit"
  ln -s "$root/node_modules" "$builds/$name/node_modules"
  echo "building $name at $(git -C "$builds/$name" rev-parse HEAD)"
  (cd "$builds/$name" && npm run build > /dev/null)
  rm "$builds/$name/node_modules"
  runtime_deps "$name"
}

for spec in "$@"; do
  name="${spec%%=*}"
  commit="${spec#*=}"
  if [ -d "$builds/$commit" ]; then
    cp -a "$builds/$commit" "$builds/$name"
  else
    build "$name" "$commit"
  fi
done
