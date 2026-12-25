"use strict"

const path = require("path")
const fs = require("fs")
const os = require("os")
const {spawnSync} = require("child_process")
const workloads = require("./workloads")

const builds = path.resolve(__dirname, "../../../builds")

function code(build, name) {
  const dist = path.join(builds, build, "dist")
  const Ajv2020 = require(path.join(dist, "2020")).default
  const standaloneCode = require(path.join(dist, "standalone")).default
  const ajv = new Ajv2020({strict: false, logger: false, code: {source: true, lines: true}})
  return standaloneCode(ajv, ajv.compile(workloads.ajv[name].schema))
}

for (const name of process.argv.slice(2)) {
  const before = code("base", name)
  const after = code("head", name)
  const a = path.join(os.tmpdir(), "before.js")
  const b = path.join(os.tmpdir(), "after.js")
  fs.writeFileSync(a, before)
  fs.writeFileSync(b, after)
  const diff = spawnSync("diff", ["-U3", a, b], {encoding: "utf8"}).stdout
  console.log(`## ${name}: ${JSON.stringify(workloads.ajv[name].schema)}`)
  console.log(`### head`)
  console.log(after)
  console.log(`### master to head`)
  console.log(diff ? diff.split("\n").slice(2).join("\n") : "identical")
}
