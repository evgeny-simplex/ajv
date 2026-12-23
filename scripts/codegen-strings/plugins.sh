#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
builds="$(dirname "$root")/builds"

git clone --depth 1 https://github.com/ajv-validator/ajv-errors.git "$builds/ajv-errors"
cd "$builds/ajv-errors"
echo "ajv-errors at $(git rev-parse HEAD)"
npm install > /dev/null
for build in m h; do
  rm -rf node_modules/ajv/dist
  cp -r "$builds/$build/dist" node_modules/ajv/dist
  echo "ajv-errors tests with build $build"
  npx jest "spec/*.ts"
done
