"use strict"

const path = require("path")
const fs = require("fs")
const zlib = require("zlib")
const {minify} = require("terser")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const modules = [
  "core.js",
  "compile/index.js",
  "compile/resolve.js",
  "compile/dynamic.js",
  "compile/validate/index.js",
  "vocabularies/code.js",
  "vocabularies/core/ref.js",
  "vocabularies/dynamic/dynamicAnchor.js",
  "vocabularies/dynamic/dynamicRef.js",
]
const inDraft07 = new Set(modules.slice(0, 7))

async function size(build, file) {
  const source = path.join(builds, build, "dist", file)
  if (!fs.existsSync(source)) return {min: 0, gzip: 0}
  const {code} = await minify(fs.readFileSync(source, "utf8"), {compress: true, mangle: true})
  return {min: code.length, gzip: zlib.gzipSync(code, {level: 9}).length}
}

async function main() {
  const lines = [
    "| module | in ajv7 and ajvJTD bundles | master min | head min | min delta | gzip delta |",
    "|---|---|---|---|---|---|",
  ]
  const total = {min: 0, gzip: 0}
  for (const file of modules) {
    const m = await size("m", file)
    const h = await size("h", file)
    const min = h.min - m.min
    const gzip = h.gzip - m.gzip
    if (inDraft07.has(file)) {
      total.min += min
      total.gzip += gzip
    }
    const shared = inDraft07.has(file) ? "yes" : "no"
    lines.push(`| ${file} | ${shared} | ${m.min} | ${h.min} | ${min} | ${gzip} |`)
  }
  lines.push(`| sum of modules in ajv7 and ajvJTD | | | | ${total.min} | ${total.gzip} |`)
  console.log(lines.join("\n"))
}

main()
