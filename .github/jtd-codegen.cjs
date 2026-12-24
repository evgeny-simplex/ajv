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
    {properties: {a: {values: m}}},
    {values: {values: m}},
    {values: m, metadata: {union: [{values: {type: "string"}}]}},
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

const metaSchema = require(path.resolve(branchDir, "dist/refs/jtd-schema")).default

const corpus = new Map()
for (const s of [
  JSON.parse(JSON.stringify(metaSchema)),
  ...jsonCases("spec/json-typedef-spec/tests/validation.json"),
  ...jsonCases("spec/jtd_empty_schema_tests.json"),
  ...memberSchemas.flatMap(formsOf),
  ...noMembers.flatMap(withVariants),
]) {
  corpus.set(JSON.stringify(s), s)
}

const optionSets = [
  {},
  ...[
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
  ].map((opts) => ({...opts, validateSchema: false})),
]

function isEmpty(s) {
  return typeof s == "object" && s !== null && Object.keys(s).length === 0
}

function subschemasOf(s) {
  return [
    s.elements,
    s.values,
    ...Object.values(s.properties || {}),
    ...Object.values(s.optionalProperties || {}),
    ...Object.values(s.mapping || {}),
    ...Object.values(s.definitions || {}),
    ...((s.metadata && s.metadata.union) || []),
  ]
}

function validatorChanged(s) {
  if (typeof s != "object" || s === null) return false
  if (s.elements !== undefined && isEmpty(s.elements)) return true
  if (s.values !== undefined && isEmpty(s.values)) return true
  const required = Object.values(s.properties || {})
  const optional = Object.values(s.optionalProperties || {})
  if (s.properties !== undefined || s.optionalProperties !== undefined) {
    if (required.some(isEmpty)) return true
    if (s.additionalProperties === true && required.length === 0 && optional.every(isEmpty)) {
      return true
    }
  }
  return subschemasOf(s).some(validatorChanged)
}

function parserChanged(s) {
  if (typeof s != "object" || s === null) return false
  if (isEmpty(s.properties)) return true
  return subschemasOf(s).some(parserChanged)
}

function validatorCode({Ajv, standaloneCode}, schema, opts) {
  const ajv = new Ajv({...opts, code: {...opts.code, source: true}})
  return standaloneCode(ajv, ajv.compile(schema))
}

function parserCode({Ajv}, schema, opts) {
  return new Ajv(opts).compileParser(schema).toString()
}

function generate(code, build, schema, opts) {
  try {
    return code(build, schema, opts)
  } catch (e) {
    return `ERROR: ${e.message}`
  }
}

const kinds = {
  validator: [validatorCode, validatorChanged],
  parser: [parserCode, parserChanged],
}

const counts = {schemas: corpus.size, optionSets: optionSets.length}
const unexpected = []
const changed = []
const errorMessages = new Set()
const start = Date.now()
for (const kind in kinds) {
  const [code, isChanged] = kinds[kind]
  const c = (counts[kind] = {
    unchangedClass: {identical: 0, different: 0},
    changedClass: {identical: 0, different: 0},
    errors: 0,
  })
  let done = 0
  for (const [key, schema] of corpus) {
    if (done++ % 100 === 0) {
      console.log(`${kind} ${done - 1}/${corpus.size} ${Math.round((Date.now() - start) / 1000)}s`)
    }
    const expected = isChanged(schema)
    for (const opts of optionSets) {
      const master = generate(code, builds.master, schema, opts)
      const branch = generate(code, builds.branch, schema, opts)
      if (master.startsWith("ERROR") || branch.startsWith("ERROR")) {
        c.errors++
        errorMessages.add(`${kind} | ${key} | ${master.slice(0, 100)} | ${branch.slice(0, 100)}`)
      }
      const result = master === branch ? "identical" : "different"
      c[expected ? "changedClass" : "unchangedClass"][result]++
      if (!expected && result === "different") {
        unexpected.push({kind, schema: key, opts, master, branch})
      }
      if (expected && result === "different" && Object.keys(opts).length === 0) {
        changed.push({kind, schema: key, master, branch})
      }
    }
  }
}

fs.mkdirSync(outDir, {recursive: true})
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({counts, unexpected}, null, 2))
fs.writeFileSync(
  path.join(outDir, "changed.txt"),
  changed
    .map((c) => `### ${c.kind} ${c.schema}\n--- master\n${c.master}\n+++ branch\n${c.branch}\n`)
    .join("\n")
)
console.log(JSON.stringify(counts, null, 2))
for (const m of errorMessages) console.log("ERROR", m)
for (const u of unexpected.slice(0, 5)) {
  console.log("UNEXPECTED", u.kind, u.schema, JSON.stringify(u.opts))
}
process.exit(unexpected.length === 0 ? 0 : 1)
