"use strict"

const path = require("path")
const fs = require("fs")
const {performance} = require("perf_hooks")

const [buildDir, workloadName, kind, variant] = process.argv.slice(2)

if (!process.env.FUNCTION_CACHE) {
  let n = 0
  globalThis.Function = new Proxy(Function, {
    construct(target, args) {
      if (args[0] === "self" || args[0] === "scope") {
        args = [...args]
        args[args.length - 1] += `\n//${++n}`
      }
      return Reflect.construct(target, args)
    },
  })
}

const {workloads, validation} = require("./workloads")
const variants = {
  noopt: (opts) => ({...opts, code: {...opts.code, optimize: false}}),
  novalidate: (opts) => ({...opts, validateSchema: false}),
}
const workload = {...workloads[workloadName]}
if (variant) workload.opts = variants[variant](workload.opts)
const Ajv = fs.existsSync(path.resolve(buildDir, "dist"))
  ? require(path.resolve(buildDir, "dist", workload.cls))
  : require(path.resolve(buildDir, "node_modules", "ajv"))
const schemas = workload.schemas ? workload.schemas() : undefined
const now = () => performance.now()

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function compileOnce() {
  const start = now()
  const ajv = new Ajv(workload.opts)
  if (workload.meta) {
    ajv.getSchema(workload.meta)
    const t = now()
    const result = workload.run(ajv, schemas)
    return {ms: now() - t, result}
  }
  const result = workload.run(ajv, schemas)
  return {ms: now() - start, result}
}

function correct(result) {
  return typeof result == "function" || (typeof result == "number" && result > 0)
}

function warm() {
  const start = now()
  let ok = true
  let count = 0
  while (count < 5 || now() - start < 600) {
    ok = correct(compileOnce().result) && ok
    count++
  }
  const samples = []
  const sampling = now()
  while (samples.length < 300 && (samples.length < 15 || now() - sampling < 800)) {
    const {ms, result} = compileOnce()
    ok = correct(result) && ok
    samples.push(ms)
  }
  return {value: median(samples), unit: "ms", correct: ok, samples: samples.length}
}

function cold() {
  const start = now()
  const ajv = new Ajv(workload.opts)
  const result = workload.run(ajv, schemas)
  return {value: now() - start, unit: "ms", correct: correct(result)}
}

function validate(collect) {
  const ajv = new Ajv(workload.opts)
  const v = workload.run(ajv, schemas)
  const {data} = validation[workloadName]
  const ok = v(data) === true
  if (!ok) throw new Error(`invalid data: ${JSON.stringify(v.errors).slice(0, 400)}`)
  if (collect) {
    globalThis.gc()
    globalThis.gc()
  }
  let sink = 0
  const warmed = now() + 300
  while (now() < warmed) if (v(data)) sink++
  let batch = 1
  for (;;) {
    const start = now()
    for (let i = 0; i < batch; i++) if (v(data)) sink++
    if (now() - start >= 10) break
    batch *= 2
  }
  const samples = []
  for (let s = 0; s < 7; s++) {
    let count = 0
    let elapsed = 0
    const start = now()
    while (elapsed < 100) {
      for (let i = 0; i < batch; i++) if (v(data)) sink++
      count += batch
      elapsed = now() - start
    }
    samples.push((count / elapsed) * 1000)
  }
  return {value: median(samples), unit: "ops/s", correct: ok && sink > 0}
}

let result
try {
  result = kind === "warm" ? warm() : kind === "cold" ? cold() : validate(kind === "validategc")
} catch (e) {
  result = {error: String(e && e.stack).slice(0, 500)}
}
process.stdout.write(JSON.stringify(result))
