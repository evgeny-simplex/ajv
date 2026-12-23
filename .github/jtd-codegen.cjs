"use strict"
const fs = require("fs")
const path = require("path")

const [masterDir, branchDir, outDir] = process.argv.slice(2)

function load(dir) {
  return {
    Ajv: require(path.resolve(dir, "dist/jtd")),
    standaloneCode: require(path.resolve(dir, "dist/standalone")),
  }
}

const builds = {master: load(masterDir), branch: load(branchDir)}

const memberSchemas = [
  {},
  {type: "string"},
  {type: "uint8", nullable: true},
  {enum: ["a", "b"]},
  {elements: {type: "boolean"}},
  {values: {type: "float64"}},
  {properties: {x: {type: "string"}}},
  {nullable: true},
  {metadata: {}},
]

function formsOf(m) {
  const nine = {}
  for (let i = 0; i < 9; i++) nine[`p${i}`] = i === 0 ? m : {type: "string"}
  const forms = [
    {elements: m},
    {values: m},
    {elements: {elements: m}},
    {values: {elements: m}},
    {properties: {a: m}},
    {properties: {a: m, b: {type: "string"}}},
    {optionalProperties: {a: m}},
    {properties: {b: {type: "string"}}, optionalProperties: {a: m}},
    {properties: nine},
    {optionalProperties: nine},
    {properties: {a: {properties: {c: m}}}},
    {elements: {properties: {a: m}}},
    {definitions: {d: m}, ref: "d"},
    {definitions: {d: m}, properties: {a: {ref: "d"}}},
    {discriminator: "t", mapping: {x: {properties: {a: m}}, y: {optionalProperties: {a: m}}}},
    {discriminator: "t", mapping: {x: {properties: {a: m}, additionalProperties: true}}},
  ]
  return forms.flatMap(withVariants)
}

function withVariants(s) {
  const variants = [s, {...s, nullable: true}]
  if (s.properties || s.optionalProperties) {
    for (const additionalProperties of [true, false]) {
      variants.push({...s, additionalProperties}, {...s, additionalProperties, nullable: true})
    }
  }
  return variants
}

const noMembers = [{properties: {}}, {optionalProperties: {}}, {properties: {}, optionalProperties: {}}]

function jsonCases(file) {
  return Object.values(require(path.resolve(branchDir, file))).map((t) => t.schema)
}

const corpus = new Map()
for (const s of [
  ...jsonCases("spec/json-typedef-spec/tests/validation.json"),
  ...jsonCases("spec/jtd_empty_schema_tests.json"),
  ...memberSchemas.flatMap(formsOf),
  ...noMembers.flatMap(withVariants),
]) {
  corpus.set(JSON.stringify(s), s)
}

const optionSets = [
  {},
  {allErrors: true},
  {inlineRefs: false},
  {code: {optimize: false}},
  {code: {es5: true}},
  {code: {lines: true}},
  {allErrors: true, inlineRefs: false, code: {es5: true, lines: true, optimize: false}},
  {removeAdditional: true},
  {ownProperties: true},
  {timestamp: "date"},
]

function isEmpty(s) {
  return typeof s == "object" && s !== null && Object.keys(s).length === 0
}

function inChangedClass(s) {
  if (typeof s != "object" || s === null) return false
  if (s.elements !== undefined && isEmpty(s.elements)) return true
  const required = Object.values(s.properties || {})
  const optional = Object.values(s.optionalProperties || {})
  if (s.properties !== undefined || s.optionalProperties !== undefined) {
    if (required.some(isEmpty)) return true
    if (s.additionalProperties === true && required.length === 0 && optional.every(isEmpty)) {
      return true
    }
  }
  const subschemas = [
    s.elements,
    s.values,
    ...required,
    ...optional,
    ...Object.values(s.mapping || {}),
    ...Object.values(s.definitions || {}),
  ]
  return subschemas.some(inChangedClass)
}

function generate({Ajv, standaloneCode}, schema, opts) {
  try {
    const ajv = new Ajv({...opts, code: {...opts.code, source: true}})
    return standaloneCode(ajv, ajv.compile(schema))
  } catch (e) {
    return `ERROR: ${e.message}`
  }
}

const counts = {
  schemas: corpus.size,
  optionSets: optionSets.length,
  unchangedClass: {identical: 0, different: 0},
  changedClass: {identical: 0, different: 0},
  errors: 0,
}
const unexpected = []
const changed = []
const errorMessages = new Set()
for (const [key, schema] of corpus) {
  const expected = inChangedClass(schema)
  for (const opts of optionSets) {
    const master = generate(builds.master, schema, opts)
    const branch = generate(builds.branch, schema, opts)
    if (master.startsWith("ERROR") || branch.startsWith("ERROR")) {
      counts.errors++
      errorMessages.add(`${key} | ${master.slice(0, 120)} | ${branch.slice(0, 120)}`)
    }
    const result = master === branch ? "identical" : "different"
    counts[expected ? "changedClass" : "unchangedClass"][result]++
    if (!expected && result === "different") unexpected.push({schema: key, opts, master, branch})
    if (expected && result === "different" && Object.keys(opts).length === 0) {
      changed.push({schema: key, master, branch})
    }
  }
}

fs.mkdirSync(outDir, {recursive: true})
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({counts, unexpected}, null, 2))
fs.writeFileSync(
  path.join(outDir, "changed.txt"),
  changed.map((c) => `### ${c.schema}\n--- master\n${c.master}\n+++ branch\n${c.branch}\n`).join("\n")
)
console.log(JSON.stringify(counts, null, 2))
for (const m of errorMessages) console.log("ERROR", m)
for (const u of unexpected.slice(0, 5)) console.log("UNEXPECTED", u.schema, JSON.stringify(u.opts))
process.exit(unexpected.length === 0 ? 0 : 1)
