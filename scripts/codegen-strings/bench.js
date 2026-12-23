"use strict"

const path = require("path")
const glob = require("glob")

const root = path.resolve(__dirname, "../..")
const builds = process.env.BUILDS || path.resolve(root, "../builds")
const rounds = +(process.argv[2] || 15)
const warmup = 3

function load(dir) {
  const dist = (name) => require(path.join(dir, "dist", name))
  return {Ajv: dist("ajv"), Ajv2020: dist("2020")}
}

function schemas(pattern) {
  return glob
    .sync(pattern, {cwd: root})
    .sort()
    .flatMap((file) => require(path.join(root, file)).map((group) => group.schema))
    .filter((schema) => schema !== undefined)
}

const suites = [
  {cls: "Ajv", schemas: [...schemas("spec/JSON-Schema-Test-Suite/tests/draft7/**/*.json"), ...schemas("spec/tests/**/*.json")]},
  {cls: "Ajv2020", schemas: schemas("spec/JSON-Schema-Test-Suite/tests/draft2020-12/**/*.json")},
]

const configs = [
  ["default", {}],
  ["code.source", {code: {source: true}}],
  ["allErrors, code.source", {allErrors: true, code: {source: true}}],
]

const libs = {m: load(path.join(builds, "m")), h: load(path.join(builds, "h"))}

function compilable(lib, cls, list, opts) {
  const ajv = new lib[cls](opts)
  return list.filter((schema) => {
    try {
      ajv.compile(schema)
      return true
    } catch (e) {
      return false
    }
  })
}

function pass(lib, workload, opts) {
  const instances = workload.map(({cls}) => new lib[cls](opts))
  if (global.gc) global.gc()
  const start = process.hrtime.bigint()
  workload.forEach(({schemas: list}, i) => {
    for (const schema of list) {
      try {
        instances[i].compile(schema)
      } catch (e) {
        continue
      }
    }
  })
  return Number(process.hrtime.bigint() - start) / 1e6
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

console.log(`rounds: ${rounds} after ${warmup} warm-up rounds, builds interleaved, order alternating`)
for (const [name, extra] of configs) {
  const opts = {strict: false, logger: false, ...extra}
  const workload = suites.map(({cls, schemas: list}) => ({cls, schemas: compilable(libs.m, cls, list, opts)}))
  const count = workload.reduce((n, w) => n + w.schemas.length, 0)
  const times = {m: [], h: []}
  for (let r = 0; r < warmup + rounds; r++) {
    const order = r % 2 ? ["h", "m"] : ["m", "h"]
    for (const b of order) {
      const t = pass(libs[b], workload, opts)
      if (r >= warmup) times[b].push(t)
    }
  }
  const ratios = times.h.map((t, i) => t / times.m[i])
  const fmt = (x) => x.toFixed(1)
  console.log(`\n${name}: ${count} schemas per pass`)
  console.log(`  master median ${fmt(median(times.m))} ms, min ${fmt(Math.min(...times.m))}, max ${fmt(Math.max(...times.m))}`)
  console.log(`  head   median ${fmt(median(times.h))} ms, min ${fmt(Math.min(...times.h))}, max ${fmt(Math.max(...times.h))}`)
  console.log(`  head/master: median of round ratios ${median(ratios).toFixed(3)}, min ${Math.min(...ratios).toFixed(3)}, max ${Math.max(...ratios).toFixed(3)}`)
}
