"use strict"

const path = require("path")
const workloads = require("./workloads")

const [target, workloadName] = process.argv.slice(2)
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
  return {value: median(samples), sink}
}

function measure() {
  if (target.startsWith("micro:")) {
    const fn = workloads.microFunction(workloadName, target.slice(6))
    const {data} = workloads.micro[workloadName]
    return {...speed(fn, data), correct: fn(data) === true}
  }
  const Ajv2020 = require(path.resolve(target, "dist/2020"))
  const {schema, cases} = workloads.ajv[workloadName]
  const validate = new Ajv2020({strict: false, logger: false}).compile(schema)
  const correct = cases.every(([data, valid]) => validate(data) === valid)
  return {...speed(validate, cases[0][0]), correct}
}

let result
try {
  result = measure()
} catch (e) {
  result = {error: String(e && e.message).slice(0, 300)}
}
process.stdout.write(JSON.stringify(result))
