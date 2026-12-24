"use strict"
const path = require("path")

const [masterDir, master2Dir, branchDir] = process.argv.slice(2)
const builds = [
  ["master", masterDir],
  ["master-2", master2Dir],
  ["branch", branchDir],
].map(([name, dir]) => ({name, Ajv: require(path.resolve(dir, "dist/jtd"))}))

const WARMUP = 3
const ROUNDS = 15
const COMPILE_ROUNDS = 101
const CALLS = 2000000

function schemasOf(file) {
  const tests = Object.values(require(path.resolve(branchDir, file)))
  return [...new Map(tests.map((t) => [JSON.stringify(t.schema), t.schema])).values()]
}

const compileSets = {
  "json-typedef-spec schemas": schemasOf("spec/json-typedef-spec/tests/validation.json"),
  "new empty-schema cases": schemasOf("spec/jtd_empty_schema_tests.json"),
}

const validateSets = {
  "changed: {elements: {}}": [{elements: {}}, [1, "a", null]],
  "changed: {properties: {a: {}, b: string}}": [
    {properties: {a: {}, b: {type: "string"}}},
    {a: 1, b: "x"},
  ],
  "changed: {properties: {a: {}}, additionalProperties}": [
    {properties: {a: {}}, additionalProperties: true},
    {a: 1, c: 2},
  ],
  "changed: {values: {}}": [{values: {}}, {a: 1, b: "x"}],
  "unchanged: {elements: string}": [{elements: {type: "string"}}, ["a", "b", "c"]],
  "unchanged: {values: string}": [{values: {type: "string"}}, {a: "x", b: "y"}],
  "unchanged: {properties: {foo}, optionalProperties: {bar}}": [
    {properties: {foo: {type: "string"}}, optionalProperties: {bar: {type: "string"}}},
    {foo: "a", bar: "b"},
  ],
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b)
  return s[s.length >> 1]
}

function compileMs({Ajv}, schemas) {
  const ajv = new Ajv()
  ajv.validateSchema({})
  const start = process.hrtime.bigint()
  for (const schema of schemas) ajv.compile(schema)
  return Number(process.hrtime.bigint() - start) / 1e6
}

function validateNs(validate, data) {
  let valid = 0
  const start = process.hrtime.bigint()
  for (let i = 0; i < CALLS; i++) if (validate(data)) valid++
  const ns = Number(process.hrtime.bigint() - start) / CALLS
  if (valid !== CALLS) throw new Error("data must be valid")
  return ns
}

function bench(label, unit, measure, rounds = ROUNDS) {
  const samples = builds.map(() => [])
  for (let r = 0; r < WARMUP + rounds; r++) {
    for (let k = 0; k < builds.length; k++) {
      const i = (r + k) % builds.length
      const x = measure(builds[i])
      if (r >= WARMUP) samples[i].push(x)
    }
  }
  const [m, m2, b] = samples.map(median)
  const pct = (x) => `${x >= m ? "+" : ""}${(((x - m) / m) * 100).toFixed(1)}%`
  const range = (s) => `${Math.min(...s).toFixed(2)}-${Math.max(...s).toFixed(2)}`
  console.log(
    `${label} | master ${m.toFixed(2)} ${unit} [${range(samples[0])}]` +
      ` | master-2 ${m2.toFixed(2)} (A/A ${pct(m2)}) [${range(samples[1])}]` +
      ` | branch ${b.toFixed(2)} (B/A ${pct(b)}) [${range(samples[2])}]`
  )
}

for (const label in compileSets) {
  const schemas = compileSets[label]
  bench(
    `compile ${schemas.length} ${label}`,
    "ms",
    (build) => compileMs(build, schemas),
    COMPILE_ROUNDS
  )
}

for (const label in validateSets) {
  const [schema, data] = validateSets[label]
  const validators = new Map(builds.map((build) => [build, new build.Ajv().compile(schema)]))
  bench(`validate ${label}`, "ns", (build) => validateNs(validators.get(build), data))
}
