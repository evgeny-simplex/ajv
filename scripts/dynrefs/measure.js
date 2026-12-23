"use strict"

const path = require("path")
const workloads = require("./workloads")

const [buildDir, workloadName, kind, mode] = process.argv.slice(2)
const Ajv2020 = require(path.resolve(buildDir, "dist/2020"))
const workload = workloads[workloadName]
const options = {strict: false, validateFormats: false, logger: false}
if (mode === "on") options.fullDynamicRefs = true

const now = () => Number(process.hrtime.bigint()) / 1e6

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function target(ajv) {
  for (const schema of workload.schemas || []) ajv.addSchema(schema)
  return workload.meta ? ajv.getSchema(workloads.META) : ajv.compile(workload.schema)
}

function validation() {
  const validate = target(new Ajv2020(options))
  const correct = workload.cases.every(({data, valid}) => validate(data) === valid)
  const {data} = workload.cases[0]
  let sink = 0
  const warmed = now() + 300
  while (now() < warmed) if (validate(data)) sink++
  let batch = 1
  for (;;) {
    const start = now()
    for (let i = 0; i < batch; i++) if (validate(data)) sink++
    if (now() - start >= 10) break
    batch *= 2
  }
  const samples = []
  for (let s = 0; s < 7; s++) {
    let count = 0
    let elapsed = 0
    const start = now()
    while (elapsed < 100) {
      for (let i = 0; i < batch; i++) if (validate(data)) sink++
      count += batch
      elapsed = now() - start
    }
    samples.push((count / elapsed) * 1000)
  }
  return {value: median(samples), unit: "ops/s", correct, sink}
}

function compilation(validateSchema) {
  const samples = []
  const start = now()
  while (samples.length < 10 || (samples.length < 200 && now() - start < 1500)) {
    const ajv = new Ajv2020({...options, validateSchema})
    ajv.getSchema(workloads.META)
    const t = now()
    target(ajv)
    samples.push(now() - t)
  }
  return {value: median(samples.slice(3)), unit: "ms", cold: samples[0]}
}

function metaCompilation() {
  const samples = []
  const start = now()
  while (samples.length < 10 || (samples.length < 200 && now() - start < 1500)) {
    const t = now()
    new Ajv2020(options).getSchema(workloads.META)
    samples.push(now() - t)
  }
  return {value: median(samples.slice(3)), unit: "ms", cold: samples[0]}
}

function measure() {
  switch (kind) {
    case "validate":
      return validation()
    case "compile":
      return compilation(true)
    case "compileNoValidate":
      return compilation(false)
    case "metaCompile":
      return metaCompilation()
    default:
      throw new Error(`unknown kind ${kind}`)
  }
}

let result
try {
  result = measure()
} catch (e) {
  result = {error: String(e && e.message).slice(0, 300)}
}
process.stdout.write(JSON.stringify(result))
