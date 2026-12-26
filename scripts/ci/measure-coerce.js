"use strict"

const path = require("path")

const [buildDir, name] = process.argv.slice(2)
const now = () => Number(process.hrtime.bigint()) / 1e6

const nullable = {
  type: "object",
  properties: {
    a: {type: "string", nullable: true},
    b: {type: "number", nullable: true},
    c: {type: "integer", nullable: true},
    d: {type: "boolean", nullable: true},
  },
}

const workloads = {
  nullableScalars: {
    opts: {coerceTypes: "array"},
    schema: nullable,
    data: () => ({a: "x", b: 1.5, c: 2, d: true}),
  },
  nullableCoerced: {
    opts: {coerceTypes: "array"},
    schema: nullable,
    data: () => ({a: 1, b: "1.5", c: "2", d: "true"}),
  },
  unionScalars: {
    opts: {coerceTypes: "array", allowUnionTypes: true},
    schema: {
      type: "object",
      properties: {a: {type: ["string", "number"]}, b: {type: ["integer", "null"]}},
    },
    data: () => ({a: "x", b: 1}),
  },
  singleTypeUnwrap: {
    opts: {coerceTypes: "array"},
    schema: {type: "object", properties: {a: {type: "string"}, b: {type: "number"}}},
    data: () => ({a: ["x"], b: [1]}),
  },
  coerceTypesTrue: {
    opts: {coerceTypes: true},
    schema: nullable,
    data: () => ({a: 1, b: "1.5", c: "2", d: "true"}),
  },
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function speed(fn) {
  let sink = 0
  const warmed = now() + 300
  while (now() < warmed) if (fn()) sink++
  let batch = 1
  for (;;) {
    const start = now()
    for (let i = 0; i < batch; i++) if (fn()) sink++
    if (now() - start >= 10) break
    batch *= 2
  }
  const samples = []
  for (let s = 0; s < 7; s++) {
    let count = 0
    let elapsed = 0
    const start = now()
    while (elapsed < 100) {
      for (let i = 0; i < batch; i++) if (fn()) sink++
      count += batch
      elapsed = now() - start
    }
    samples.push((count / elapsed) * 1000)
  }
  return {value: median(samples), unit: "ops/s", sink}
}

let result
try {
  const Ajv = require(path.resolve(buildDir, "dist/ajv")).default
  const w = workloads[name]
  const validate = new Ajv({...w.opts, logger: false}).compile(w.schema)
  const correct = validate(w.data()) === true
  result = {...speed(() => validate(w.data())), correct}
} catch (e) {
  result = {error: String(e && e.message).slice(0, 300)}
}
process.stdout.write(JSON.stringify(result))
