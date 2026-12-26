"use strict"

const path = require("path")
const fs = require("fs")
const os = require("os")
const {spawnSync} = require("child_process")

const root = path.resolve(__dirname, "../..")
const builds = path.resolve(root, "../builds")
const suite = path.join(root, "spec/JSON-Schema-Test-Suite")

const optionSets = {
  default: {},
  allErrors: {allErrors: true},
  es5: {code: {es5: true}},
  coerceTypes: {coerceTypes: true},
  coerceArray: {coerceTypes: "array"},
  coerceArrayAllErrors: {coerceTypes: "array", allErrors: true},
  coerceArrayEs5: {coerceTypes: "array", code: {es5: true}},
}

const drafts = {draft7: "dist/ajv", "draft2019-09": "dist/2019", "draft2020-12": "dist/2020"}

function schemasOf(draft) {
  const dir = path.join(suite, "tests", draft)
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .flatMap((file) =>
      JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).map((group, i) => ({
        name: `${draft}/${file} #${i} ${group.description}`,
        schema: group.schema,
      }))
    )
}

const shapes = {
  "nullable string": {type: "string", nullable: true},
  "nullable number, integer, boolean, object": {
    type: "object",
    properties: {
      b: {type: "number", nullable: true},
      c: {type: "integer", nullable: true},
      d: {type: "boolean", nullable: true},
      e: {type: "object", nullable: true},
    },
  },
  "string or number": {type: ["string", "number"]},
  "integer, boolean or null": {type: ["integer", "boolean", "null"]},
  "object or string": {type: ["object", "string"]},
  "array or object": {type: ["array", "object"]},
  "single type": {type: "object", properties: {a: {type: "string"}, b: {type: "number"}}},
  "uniqueItems of strings or numbers": {type: "array", items: {type: ["string", "number"]}, uniqueItems: true},
}

const cases = [
  ...Object.entries(shapes).map(([name, schema]) => ({name: `shape: ${name}`, entry: "dist/ajv", schema})),
  ...Object.entries(drafts).flatMap(([draft, entry]) =>
    schemasOf(draft).map(({name, schema}) => ({name, entry, schema}))
  ),
]

function code(build, entry, schema, opts, lines) {
  try {
    const Ajv = require(path.join(builds, build, entry)).default
    const standaloneCode = require(path.join(builds, build, "dist/standalone")).default
    const ajv = new Ajv({...opts, strict: false, logger: false, code: {...opts.code, source: true, lines}})
    return standaloneCode(ajv, ajv.compile(schema))
  } catch (e) {
    return `error: ${e.message}`
  }
}

for (const [setName, opts] of Object.entries(optionSets)) {
  let same = 0
  let errors = 0
  const different = []
  for (const c of cases) {
    const before = code("base", c.entry, c.schema, opts, false)
    const after = code("head", c.entry, c.schema, opts, false)
    if (before.startsWith("error: ") && after === before) errors++
    else if (before === after) same++
    else different.push(c)
  }
  console.log(
    `## head against base, ${setName}: ${cases.length} schemas, ${same} identical, ` +
      `${errors} failing to compile in both, ${different.length} different`
  )
  for (const c of different) console.log(`- ${c.name}`)
  for (const c of different.slice(0, 3)) {
    const before = path.join(os.tmpdir(), "before.js")
    const after = path.join(os.tmpdir(), "after.js")
    fs.writeFileSync(before, code("base", c.entry, c.schema, opts, true))
    fs.writeFileSync(after, code("head", c.entry, c.schema, opts, true))
    console.log(`### ${c.name}`)
    console.log(spawnSync("diff", ["-U2", before, after], {encoding: "utf8"}).stdout)
  }
}
