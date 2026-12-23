"use strict"

const path = require("path")
const fs = require("fs")
const zlib = require("zlib")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const names = {master: "m", jason: "j", "jason (control)": "k", head: "h"}
const bundles = ["ajv7", "ajv2019", "ajv2020", "ajvJTD"]

function sizes(build, bundle) {
  const file = (ext) => path.join(builds, names[build], "bundle", `${bundle}${ext}`)
  const min = fs.readFileSync(file(".min.js"))
  return {
    raw: fs.statSync(file(".bundle.js")).size,
    min: min.length,
    gzip: zlib.gzipSync(min, {level: 9}).length,
  }
}

const delta = (a, b) => `${a - b >= 0 ? "+" : ""}${a - b} (${(((a - b) / b) * 100).toFixed(2)}%)`

const lines = [
  "| bundle | build | raw | minified | gzip | gzip vs master |",
  "|---|---|---|---|---|---|",
]
for (const bundle of bundles) {
  const master = sizes("master", bundle)
  for (const build of Object.keys(names)) {
    const s = sizes(build, bundle)
    const vsMaster = build === "master" ? "" : delta(s.gzip, master.gzip)
    lines.push(`| ${bundle} | ${build} | ${s.raw} | ${s.min} | ${s.gzip} | ${vsMaster} |`)
  }
}
console.log(lines.join("\n"))
