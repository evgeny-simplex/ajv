"use strict"

const path = require("path")
const fs = require("fs")
const os = require("os")
const {spawnSync} = require("child_process")
const workloads = require("./workloads")

const normalize = (code) => code.replace(/\b(props|items)\d+\b/g, "$1#")

const root = path.resolve(__dirname, "../..")
const builds = path.resolve(root, "../builds")
const suite = path.join(root, "spec/JSON-Schema-Test-Suite")
const remotes = path.join(suite, "remotes")

const optionSets = {
  default: {},
  allErrors: {allErrors: true},
  es5: {code: {es5: true}},
  inlineRefs: {inlineRefs: false},
}

const drafts = {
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
    return standaloneCode(ajv, ajv.compile(schema))
  } catch (e) {
    return `error: ${e.message}`
  }
}

const cases = [
  ...Object.entries(workloads.ajv).map(([name, {schema}]) => ({
    name: `workload ${name}`,
    entry: "dist/2020",
    schema,
  })),
  ...Object.entries(drafts).flatMap(([draft, entry]) =>
    schemasOf(draft).map(({name, schema}) => ({name, entry, schema}))
  ),
]

let shown = 0
for (const build of fs.readdirSync(builds).filter((b) => b !== "master")) {
  for (const [setName, opts] of Object.entries(optionSets)) {
    let identical = 0
    let errors = 0
    const different = []
    for (const c of cases) {
      const before = code("master", c.entry, c.schema, opts, false)
      const after = code(build, c.entry, c.schema, opts, false)
      if (before !== after) different.push(c)
      else if (before.startsWith("error: ")) errors++
      else identical++
    }
    console.log(
      `## ${build} against master, ${setName}: ${cases.length} schemas, ${identical} identical, ` +
        `${errors} failing to compile in both, ${different.length} different`
    )
    for (const c of different) {
      console.log(`- ${c.name}`)
      if (shown >= 40) continue
      shown++
      const before = path.join(os.tmpdir(), "before.js")
      const after = path.join(os.tmpdir(), "after.js")
      fs.writeFileSync(before, normalize(code("master", c.entry, c.schema, opts, true)))
      fs.writeFileSync(after, normalize(code(build, c.entry, c.schema, opts, true)))
      const diff = spawnSync("diff", ["-U1", before, after], {encoding: "utf8"}).stdout
      console.log(diff.split("\n").slice(2).map((line) => `    ${line}`).join("\n"))
    }
  }
}
