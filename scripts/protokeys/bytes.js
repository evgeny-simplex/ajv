"use strict"

const path = require("path")
const fs = require("fs")
const os = require("os")
const {spawnSync} = require("child_process")
const workloads = require("./workloads")

const root = path.resolve(__dirname, "../..")
const builds = path.resolve(root, "../builds")
const suite = path.join(root, "spec/JSON-Schema-Test-Suite")
const remotes = path.join(suite, "remotes")
const normalize = (code) => code.replace(/\b([A-Za-z_$]+)\d+\b/g, "$1#")

const optionSets = {
  default: {},
  allErrors: {allErrors: true},
  es5: {code: {es5: true}},
  ownProperties: {ownProperties: true},
}

const extraSchemas = {
  uniqueIntegers: {type: "array", items: {type: "integer"}, uniqueItems: true},
  uniqueBooleans: {type: "array", items: {type: "boolean"}, uniqueItems: true},
  uniqueIntegersNull: {type: "array", items: {type: ["integer", "null"]}, uniqueItems: true},
  uniqueNumbersBooleans: {type: "array", items: {type: ["number", "boolean"]}, uniqueItems: true},
  uniqueData: {
    type: "object",
    properties: {list: {type: "array", items: {type: "number"}, uniqueItems: {$data: "1/unique"}}},
  },
  unevaluatedStatic: {
    type: "object",
    properties: {a: {type: "string"}},
    unevaluatedProperties: false,
  },
  objectKeywords: {
    type: "object",
    properties: {a: {type: "string"}, b: {enum: [{x: 1}, "y"]}},
    patternProperties: {"^x-": {type: "number"}},
    required: ["a"],
    additionalProperties: false,
  },
}

const draft07Schemas = {
  patternProperties: {type: "object", patternProperties: {"^x-": {type: "number"}}},
  uniqueStrings: {type: "array", items: {type: "string"}, uniqueItems: true},
}

const drafts = {
  draft7: "dist/ajv",
  "draft2019-09": "dist/2019",
  "draft2020-12": "dist/2020",
}

function remoteFiles(dir, prefix = "") {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const rel = `${prefix}${entry.name}`
    if (entry.isDirectory()) return remoteFiles(path.join(dir, entry.name), `${rel}/`)
    return entry.name.endsWith(".json") ? [rel] : []
  })
}

const remoteSchemas = remoteFiles(remotes).map((rel) => [
  `http://localhost:1234/${rel}`,
  JSON.parse(fs.readFileSync(path.join(remotes, rel), "utf8")),
])

function schemasOf(draft) {
  const dir = path.join(suite, "tests", draft)
  const files = [
    ...fs.readdirSync(dir).filter((f) => f.endsWith(".json")),
    ...fs
      .readdirSync(path.join(dir, "optional"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => `optional/${f}`),
  ]
  return files.flatMap((file) =>
    JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).map((group, i) => ({
      name: `${draft}/${file} #${i} ${group.description}`,
      schema: group.schema,
    }))
  )
}

function code(build, entry, schema, opts, lines) {
  try {
    const Ajv = require(path.join(builds, build, entry)).default
    const standaloneCode = require(path.join(builds, build, "dist/standalone")).default
    const codeOpts = {...opts.code, source: true, lines}
    const ajv = new Ajv({...opts, strict: false, $data: true, logger: false, code: codeOpts})
    for (const [id, remote] of remoteSchemas) {
      try {
        ajv.addSchema(remote, id)
      } catch (e) {}
    }
    return standaloneCode(ajv, ajv.compile(schema))
  } catch (e) {
    return `error: ${e.message}`
  }
}

const cases = [
  ...Object.entries({
    ...Object.fromEntries(Object.entries(workloads.ajv).map(([name, {schema}]) => [name, schema])),
    ...extraSchemas,
  }).map(([name, schema]) => ({name: `schema ${name}`, entry: "dist/2020", schema})),
  ...Object.entries(draft07Schemas).map(([name, schema]) => ({
    name: `draft-07 schema ${name}`,
    entry: "dist/ajv",
    schema,
  })),
  ...Object.entries(drafts).flatMap(([draft, entry]) =>
    schemasOf(draft).map(({name, schema}) => ({name, entry, schema}))
  ),
]

function diffLines(c, build, opts) {
  const before = path.join(os.tmpdir(), "before.js")
  const after = path.join(os.tmpdir(), "after.js")
  fs.writeFileSync(before, normalize(code("master", c.entry, c.schema, opts, true)))
  fs.writeFileSync(after, normalize(code(build, c.entry, c.schema, opts, true)))
  return spawnSync("diff", ["-U1", before, after], {encoding: "utf8"}).stdout.split("\n").slice(2)
}

const masterCode = new Map()

const measuredOnly = ["master", "equality1", "fused"]

for (const build of fs.readdirSync(builds).filter((b) => !measuredOnly.includes(b))) {
  for (const [setName, opts] of Object.entries(optionSets)) {
    let identical = 0
    let errors = 0
    const different = []
    for (const c of cases) {
      const key = `${setName} ${c.name}`
      if (!masterCode.has(key)) masterCode.set(key, code("master", c.entry, c.schema, opts, false))
      const before = masterCode.get(key)
      const after = code(build, c.entry, c.schema, opts, false)
      if (before !== after) different.push(c)
      else if (before.startsWith("error: ")) errors++
      else identical++
    }
    console.log(
      `## ${build} against master, ${setName}: ${cases.length} schemas, ${identical} identical, ` +
        `${errors} failing to compile in both, ${different.length} different`
    )
    const changedLines = new Map()
    let recordChanged = 0
    let onlyRecordChanged = 0
    different.forEach((c, i) => {
      const lines = diffLines(c, build, opts)
      console.log(`- ${c.name}`)
      if (i < 10) console.log(lines.map((line) => `    ${line}`).join("\n"))
      const changed = new Set(lines.filter((line) => /^[-+]/.test(line)))
      for (const line of changed) changedLines.set(line, (changedLines.get(line) || 0) + 1)
      const records = [...changed].filter((line) => /^[-+]validate#\.evaluated = /.test(line))
      if (records.length > 0) recordChanged++
      if (records.length > 0 && records.length === changed.size) onlyRecordChanged++
    })
    if (different.length === 0) continue
    console.log(
      `### ${build}, ${setName}: record line changed in ${recordChanged} schemas, ` +
        `only the record line in ${onlyRecordChanged}`
    )
    console.log(`### changed lines of ${build}, ${setName}, normalized: schemas containing each`)
    const sorted = [...changedLines].sort((a, b) => b[1] - a[1])
    for (const [line, count] of sorted) console.log(`${String(count).padStart(5)} ${line}`)
  }
}
