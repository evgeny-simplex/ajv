"use strict"

const path = require("path")
const workloads = require(process.env.WORKLOADS_FILE || "./workloads")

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

function measure() {
  if (kind === "standalone") {
    const validate = require(path.resolve(buildDir, "standalone", `${workloadName}.js`))
    const builds = path.dirname(path.resolve(buildDir))
    const foreign = Object.keys(require.cache).filter(
      (f) => f.includes("/node_modules/ajv/") || (f.startsWith(builds) && !f.startsWith(path.resolve(buildDir) + "/"))
    )
    if (foreign.length > 0) throw new Error(`loaded outside the build: ${foreign[0]}`)
    const {cases} = workloads.ajv[workloadName]
    const correct = cases.every(([data, valid]) => validate(data) === valid)
    return {...speed(validate, cases[0][0]), correct}
  }
  const Ajv2020 = require(path.resolve(buildDir, "dist/2020")).default
  if (kind === "meta") {
    return {...time(() => new Ajv2020(options), (ajv) => ajv.getSchema(META)), correct: true}
  }
  const {schema, cases, meta} = workloads.ajv[workloadName]
  const Ajv2019 = require(path.resolve(buildDir, "dist/2019")).default
  const validate =
    meta === "2019"
      ? new Ajv2019(options).getSchema("https://json-schema.org/draft/2019-09/schema")
      : meta
      ? new Ajv2020(options).getSchema(META)
      : new Ajv2020(options).compile(schema)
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
