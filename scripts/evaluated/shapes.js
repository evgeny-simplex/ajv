"use strict"

const path = require("path")
const fs = require("fs")
const os = require("os")
const {spawnSync} = require("child_process")
const workloads = require("./workloads")

const builds = path.resolve(__dirname, "../../../builds")
const [before, after, ...names] = process.argv.slice(2)
const optionSets = {default: {}, allErrors: {allErrors: true}}

function code(build, {schema, meta, options}, opts) {
  try {
    const Ajv2020 = require(path.join(builds, build, "dist/2020")).default
    const standaloneCode = require(path.join(builds, build, "dist/standalone")).default
    const ajv = new Ajv2020({...options, ...opts, logger: false, code: {source: true, lines: true}})
    const validate = meta ? ajv.getSchema("https://json-schema.org/draft/2020-12/schema") : ajv.compile(schema)
    return standaloneCode(ajv, validate)
  } catch (e) {
    return `error: ${e.message}\n`
  }
}

for (const name of names.length ? names : Object.keys(workloads.ajv)) {
  const w = workloads.ajv[name]
  for (const [setName, opts] of Object.entries(optionSets)) {
    const a = path.join(os.tmpdir(), "before.js")
    const b = path.join(os.tmpdir(), "after.js")
    fs.writeFileSync(a, code(before, w, opts))
    fs.writeFileSync(b, code(after, w, opts))
    const diff = spawnSync("diff", ["-U3", a, b], {encoding: "utf8"}).stdout
    console.log(`## ${name}, ${setName}: ${before} -> ${after}`)
    if (!w.meta) console.log(JSON.stringify(w.schema))
    console.log(diff ? diff.split("\n").slice(2).join("\n") : "identical")
  }
}
