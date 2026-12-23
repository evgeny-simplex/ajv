"use strict"

const path = require("path")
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

function groups(pattern, cls) {
  const files = glob.sync(pattern, {cwd: root})
  return files.sort().flatMap((file) =>
    require(path.join(root, file))
      .map((group, i) => ({
        name: `${file} #${i}`,
        cls,
        schema: group.schema !== undefined ? group.schema : group.schemas && group.schemas[0],
        deps: group.schemas ? group.schemas.slice(1) : [],
      }))
      .filter((c) => c.schema !== undefined)
  )
}

const remotes = glob
  .sync(`${remotesDir}**/*.json`, {cwd: root})
  .sort()
  .map((file) => ({
    uri: `http://localhost:1234/${file.slice(remotesDir.length)}`,
    schema: require(path.join(root, file)),
  }))

const jtdTests = require(path.join(root, "spec/json-typedef-spec/tests/validation.json"))

const cases = [
  ...groups("spec/JSON-Schema-Test-Suite/tests/draft6/**/*.json", "Ajv"),
  ...groups("spec/JSON-Schema-Test-Suite/tests/draft7/**/*.json", "Ajv"),
  ...groups("spec/JSON-Schema-Test-Suite/tests/draft2019-09/**/*.json", "Ajv2019"),
  ...groups("spec/JSON-Schema-Test-Suite/tests/draft2020-12/**/*.json", "Ajv2020"),
  ...groups("spec/tests/**/*.json", "Ajv"),
  ...groups("spec/extras/**/*.json", "Ajv"),
  ...groups("spec/async/**/*.json", "Ajv"),
  {name: "draft-07 meta-schema", cls: "Ajv", meta: "http://json-schema.org/draft-07/schema"},
  {name: "2019-09 meta-schema", cls: "Ajv2019", meta: "https://json-schema.org/draft/2019-09/schema"},
  {name: "2020-12 meta-schema", cls: "Ajv2020", meta: "https://json-schema.org/draft/2020-12/schema"},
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
  {code: {es5: true, lines: true}},
  {code: {optimize: false}},
  {code: {esm: true}},
  {ownProperties: true},
  {passContext: true, $data: true, $comment: true},
  {useDefaults: true, coerceTypes: "array", removeAdditional: "all"},
  {messages: false, loopRequired: 1, loopEnum: 1, unicodeRegExp: false},
  {unevaluated: true, dynamicRef: true},
]

const base = {strict: false, logger: false, validateSchema: false, code: {source: true}}

function options(set) {
  return {...base, ...set, code: {...base.code, ...set.code}}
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
    const expected = generate(master, c, options(set))
    const actual = generate(head, c, options(set))
    total++
    if (/^(compile|standalone) error/.test(expected)) errors++
    if (actual === expected) identical++
    else if (differences.length < 10) {
      differences.push({case: c.name, optionSet: index, ...firstDifference(expected, actual)})
    }
  }
}

const withCommentEnd = cases.filter((c) => JSON.stringify(c.schema || {}).includes("*/")).length
console.log(`cases: ${cases.length} schemas x ${optionSets.length} option sets`)
console.log(`schemas with "*/": ${withCommentEnd}`)
console.log(`outputs of master with a compile or standalone error: ${errors}`)
console.log(`comparisons: ${total}`)
console.log(`identical: ${identical}`)
console.log(`different: ${total - identical}`)
for (const d of differences) console.log(JSON.stringify(d, null, 2))
if (identical !== total) process.exitCode = 1

const id = "https://example.com/*/x/*"
const idCase = {name: "$id with */", cls: "Ajv", schema: {$id: id, type: "number"}}
for (const [index, set] of optionSets.entries()) {
  const expected = generate(master, idCase, options(set))
  const actual = generate(head, idCase, options(set))
  const encoded = expected
    .split(`/*# sourceURL=${JSON.stringify(id)} */`)
    .join(`/*# sourceURL=${JSON.stringify(id).replace("*/", "*\\/")} */`)
  const result = actual === encoded ? "differs only in the sourceURL comment" : "differs elsewhere"
  console.log(`$id with "*/", option set ${index}: ${result}`)
  if (actual !== encoded) process.exitCode = 1
}
