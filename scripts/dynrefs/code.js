"use strict"

const path = require("path")
const workloads = require("./workloads")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")

for (const name of ["itemResource", "tree3"]) {
  for (const [build, dir] of [
    ["jason", "j"],
    ["head", "h"],
  ]) {
    const Ajv2020 = require(path.join(builds, dir, "dist/2020"))
    const ajv = new Ajv2020({fullDynamicRefs: true, code: {source: true, lines: true}})
    const validate = ajv.compile(workloads[name].schema)
    console.log(`----- ${name}, ${build}, option on -----`)
    console.log(validate.source.validateCode)
  }
}
