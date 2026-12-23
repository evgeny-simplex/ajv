"use strict"

const path = require("path")
const fs = require("fs")
const glob = require("glob")

const root = path.resolve(__dirname, "../..")
const builds = process.env.BUILDS || path.resolve(root, "../builds")
const remotesDir = "spec/JSON-Schema-Test-Suite/remotes/"

function load(dir) {
  const dist = (name) => require(path.join(dir, "dist", name))
  return {
    Ajv: dist("ajv"),
    Ajv2019: dist("2019"),
    Ajv2020: dist("2020"),
    AjvJTD: dist("jtd"),
    standalone: dist("standalone"),
  }
}

function suite(draft, cls) {
  const files = glob.sync(`spec/JSON-Schema-Test-Suite/tests/${draft}/**/*.json`, {cwd: root})
  return files.sort().flatMap((file) =>
    require(path.join(root, file)).map((group, i) => ({
      name: `${file} #${i}`,
      cls,
      schema: group.schema,
    }))
  )
}

const remotes = glob
  .sync(`${remotesDir}**/*.json`, {cwd: root})
  .sort()
  .map((file) => ({
    uri: `http://localhost:1234/${file.slice(remotesDir.length)}`,
    schema: require(path.join(root, file)),
  }))

const fixture = (name) => require(path.join(root, "spec/fixtures/full-dynamic-refs", name))
const openapiDocument = fixture("openapi-schema-current.json")
const jtdTests = require(path.join(root, "spec/json-typedef-spec/tests/validation.json"))

const cases = [
  ...suite("draft7", "Ajv"),
  ...suite("draft2019-09", "Ajv2019"),
  ...suite("draft2020-12", "Ajv2020"),
  {name: "draft-07 meta-schema", cls: "Ajv", meta: "http://json-schema.org/draft-07/schema"},
  {name: "2019-09 meta-schema", cls: "Ajv2019", meta: "https://json-schema.org/draft/2019-09/schema"},
  {name: "2020-12 meta-schema", cls: "Ajv2020", meta: "https://json-schema.org/draft/2020-12/schema"},
  {name: "OpenAPI document", cls: "Ajv2020", schema: openapiDocument},
  {
    name: "OpenAPI schema-base",
    cls: "Ajv2020",
    deps: [
      fixture("oas-vocabulary-current.json"),
      fixture("oas-dialect-current.json"),
      openapiDocument,
    ],
    schema: fixture("openapi-schema-base-current.json"),
  },
  ...Object.keys(jtdTests).map((name) => ({
    name: `JTD ${name}`,
    cls: "AjvJTD",
    schema: jtdTests[name].schema,
  })),
]

const optionSets = [
  {},
  {allErrors: true},
  {allErrors: true, verbose: true, inlineRefs: false},
  {inlineRefs: 1},
  {inlineRefs: 100},
  {code: {es5: true, lines: true}},
  {code: {optimize: false}},
  {code: {optimize: 2}},
  {ownProperties: true},
  {passContext: true, $data: true, $comment: true},
  {useDefaults: true, coerceTypes: "array", removeAdditional: "all"},
  {messages: false, loopRequired: 1, loopEnum: 1, unicodeRegExp: false},
]

const base = {strict: false, logger: false, validateSchema: false, code: {source: true}}
const settings = [
  ["omitted", {}],
  ["false", {fullDynamicRefs: false}],
]

function options(set, extra) {
  return {...base, ...set, ...extra, code: {...base.code, ...set.code}}
}

function generate(lib, c, opts) {
  let ajv
  let validate
  try {
    ajv = new lib[c.cls](opts)
    for (const schema of c.deps || []) ajv.addSchema(schema)
    if (c.schema !== undefined && JSON.stringify(c.schema).includes("localhost:1234")) {
      for (const remote of remotes) {
        try {
          ajv.addSchema(remote.schema, remote.uri)
        } catch (e) {
          continue
        }
      }
    }
    validate = c.meta ? ajv.getSchema(c.meta) : ajv.compile(c.schema)
  } catch (e) {
    return `compile error: ${e.message}`
  }
  try {
    return lib.standalone(ajv, validate)
  } catch (e) {
    const code = validate && validate.source && validate.source.validateCode
    return `standalone error: ${e.message}\n${code}`
  }
}

function firstDifference(a, b) {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return {at: i, master: a.slice(Math.max(0, i - 80), i + 80), head: b.slice(Math.max(0, i - 80), i + 80)}
}

const master = load(path.join(builds, "m"))
const head = load(path.join(builds, "h"))
let total = 0
let identical = 0
let errors = 0
const differences = []
for (const c of cases) {
  for (const [index, set] of optionSets.entries()) {
    const expected = generate(master, c, options(set, {}))
    if (/^(compile|standalone) error/.test(expected)) errors++
    for (const [setting, extra] of settings) {
      const actual = generate(head, c, options(set, extra))
      total++
      if (actual === expected) identical++
      else if (differences.length < 10) {
        differences.push({case: c.name, optionSet: index, setting, ...firstDifference(expected, actual)})
      }
    }
  }
}

console.log(`cases: ${cases.length} schemas x ${optionSets.length} option sets`)
console.log(`master outputs with a compile or standalone error: ${errors}`)
console.log(`comparisons (option omitted and false): ${total}`)
console.log(`identical: ${identical}`)
console.log(`different: ${total - identical}`)
for (const d of differences) console.log(JSON.stringify(d, null, 2))
if (identical !== total) process.exitCode = 1

const previousDir = path.join(builds, "p")
if (fs.existsSync(previousDir)) {
  const previous = load(previousDir)
  const workloads = require("./workloads")
  const onCases = [
    ...cases,
    ...Object.entries(workloads)
      .filter(([, w]) => w && w.schema !== undefined)
      .map(([name, w]) => ({name: `workload ${name}`, cls: "Ajv2020", deps: w.schemas, schema: w.schema})),
  ]
  let onTotal = 0
  const changed = []
  for (const c of onCases) {
    for (const [index, set] of optionSets.entries()) {
      const opts = options(set, {fullDynamicRefs: true})
      onTotal++
      if (generate(previous, c, opts) !== generate(head, c, opts)) changed.push(`${c.name}, option set ${index}`)
    }
  }
  console.log(`option on, build p against head: ${onTotal - changed.length} of ${onTotal} identical`)
  for (const name of changed) console.log(`  different: ${name}`)
}
