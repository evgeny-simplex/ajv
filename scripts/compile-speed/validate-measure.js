"use strict"

const path = require("path")
const {performance} = require("perf_hooks")
const {workloads} = require("./validate-workloads")

const [buildDir, name] = process.argv.slice(2)
const w = workloads[name]
const now = () => performance.now()

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function load() {
  if (!w.inProcess) return require(path.join(buildDir, "standalone", `${encodeURIComponent(name)}.js`))
  const Ajv = require(path.join(buildDir, "dist", w.cls)).default
  const ajv = new Ajv({...w.opts, logger: false})
  if (w.setup) w.setup(ajv)
  return ajv.compile(w.schema())
}

function run() {
  const validate = load()
  const data = w.data()
  const valid = validate(data)
  if (valid !== w.valid) throw new Error(`expected ${w.valid}, got ${valid}: ${JSON.stringify(validate.errors).slice(0, 300)}`)
  const errors = validate.errors ? validate.errors.length : 0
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
    samples.push((elapsed * 1000) / count)
  }
  return {us: median(samples), errors, sink}
}

let result
try {
  result = run()
} catch (e) {
  result = {error: String(e && e.stack).slice(0, 500)}
}
process.stdout.write(JSON.stringify(result))
