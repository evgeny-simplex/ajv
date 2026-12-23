#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"

for build in m j k h; do
  (cd "$builds/$build" && npm run bundle > /dev/null)
done
node "$root/scripts/dynrefs/bundles.js"
node "$root/scripts/dynrefs/modules.js"
