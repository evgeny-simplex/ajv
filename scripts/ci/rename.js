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
  inlineRefs: {inlineRefs: false},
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
    const ajv = new Ajv({...opts, strict: false, logger: false, code: codeOpts})
    for (const [id, remote] of remoteSchemas) {
      try {
        ajv.addSchema(remote, id)
      } catch (e) {}
    }
    const validate = schema === "meta" ? ajv.getSchema(ajv.defaultMeta()) : ajv.compile(schema)
    return standaloneCode(ajv, validate)
  } catch (e) {
    return `error: ${e.message}`
  }
}

const cases = [
  ...Object.entries(workloads.ajv).map(([name, {schema, meta}]) => ({
    name: `schema ${name}`,
    entry: "dist/2020",
    schema: meta ? "meta" : schema,
  })),
  {name: "draft-2019-09 meta-schema", entry: "dist/2019", schema: "meta"},
  ...Object.entries(drafts).flatMap(([draft, entry]) =>
    schemasOf(draft).map(({name, schema}) => ({name, entry, schema}))
  ),
]

const renamed = (text) => text.replace(/\bemptyObj(\d+)\b/g, "obj$1")

for (const [setName, opts] of Object.entries(optionSets)) {
  let same = 0
  let renamedOnly = 0
  let errors = 0
  const different = []
  for (const c of cases) {
    const before = code("base", c.entry, c.schema, opts, false)
    const after = code("head", c.entry, c.schema, opts, false)
    if (before.startsWith("error: ") && after === before) errors++
    else if (before === after) same++
    else if (before === renamed(after) && /\bemptyObj\d+\b/.test(after) && !/\bobj\d+\b/.test(after)) {
      renamedOnly++
    } else different.push(c)
  }
  console.log(
    `## head against base, ${setName}: ${cases.length} schemas, ${same} identical, ` +
      `${renamedOnly} identical after replacing emptyObj<N> with obj<N>, ${errors} failing to compile in both, ` +
      `${different.length} different`
  )
  for (const c of different.slice(0, 10)) {
    const before = path.join(os.tmpdir(), "before.js")
    const after = path.join(os.tmpdir(), "after.js")
    fs.writeFileSync(before, code("base", c.entry, c.schema, opts, true))
    fs.writeFileSync(after, renamed(code("head", c.entry, c.schema, opts, true)))
    console.log(`- ${c.name}`)
    console.log(spawnSync("diff", ["-U1", before, after], {encoding: "utf8"}).stdout)
  }
}
if (cases.length === 0) process.exit(1)
