"use strict"

const path = require("path")
const workloads = require("./workloads")

const [buildDir, workloadName, kind] = process.argv.slice(2)
const META = "https://json-schema.org/draft/2020-12/schema"
const options = {strict: false, logger: false}
const now = () => Number(process.hrtime.bigint()) / 1e6

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function speed(fn, data) {
  let sink = 0
  const warmed = now() + 300
  while (now() < warmed) if (fn(data)) sink++
  let batch = 1
  for (;;) {
    const start = now()
    for (let i = 0; i < batch; i++) if (fn(data)) sink++
    if (now() - start >= 10) break
    batch *= 2
  }
  const samples = []
  for (let s = 0; s < 7; s++) {
    let count = 0
    let elapsed = 0
    const start = now()
    while (elapsed < 100) {
      for (let i = 0; i < batch; i++) if (fn(data)) sink++
      count += batch
      elapsed = now() - start
    }
    samples.push((count / elapsed) * 1000)
  }
  return {value: median(samples), unit: "ops/s", sink}
}

function time(prepare, run) {
  const samples = []
  const start = now()
  while (samples.length < 20 || (samples.length < 300 && now() - start < 1500)) {
    const input = prepare()
    const t = now()
    run(input)
    samples.push(now() - t)
  }
  return {value: median(samples.slice(3)), unit: "ms"}
}

function compileStandalone(Ajv2020, schema, formatsCode) {
  const {_Code} = require(path.resolve(buildDir, "dist/compile/codegen/code"))
  const standaloneCode = require(path.resolve(buildDir, "dist/standalone")).default
  const {fullFormats} = require("ajv-formats/dist/formats")
  const formats = new _Code(formatsCode || 'require("ajv-formats/dist/formats").fullFormats')
  const ajv = new Ajv2020({...options, $data: true, code: {source: true, formats}})
  for (const name in fullFormats) ajv.addFormat(name, fullFormats[name])
  const code = standaloneCode(ajv, ajv.compile(schema))
  const module = {exports: {}}
  new Function("require", "module", "exports", code)(require, module, module.exports)
  return module.exports
}

function measure() {
  const Ajv2020 = require(path.resolve(buildDir, "dist/2020"))
  if (kind === "meta") {
    return {...time(() => new Ajv2020(options), (ajv) => ajv.getSchema(META)), correct: true}
  }
  const {schema, cases, standalone, inProcess, formats} = workloads.ajv[workloadName]
  let validate
  if (standalone) {
    validate = compileStandalone(Ajv2020, schema, formats)
  } else if (inProcess) {
    const {fullFormats} = require("ajv-formats/dist/formats")
    const ajv = new Ajv2020({...options, $data: true})
    for (const name in fullFormats) ajv.addFormat(name, fullFormats[name])
    validate = ajv.compile(schema)
  } else {
    validate = new Ajv2020(options).compile(schema)
  }
  const correct = cases.every(([data, valid]) => validate(data) === valid)
  if (kind === "compile") {
    const prepare = () => {
      const ajv = new Ajv2020(options)
      ajv.getSchema(META)
      return ajv
    }
    return {...time(prepare, (ajv) => ajv.compile(schema)), correct}
  }
  return {...speed(validate, cases[0][0]), correct}
}

let result
try {
  result = measure()
} catch (e) {
  result = {error: String(e && e.message).slice(0, 300)}
}
process.stdout.write(JSON.stringify(result))
