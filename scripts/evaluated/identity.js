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
const [baseBuild, ...compared] = process.argv.slice(2)
const shown = Number(process.env.SHOWN || 10)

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

function code(build, c, opts, lines) {
  try {
    const Ajv = require(path.join(builds, build, c.entry)).default
    const standaloneCode = require(path.join(builds, build, "dist/standalone")).default
    const codeOpts = {...opts.code, source: true, lines}
    const ajv = new Ajv({...c.options, ...opts, strict: false, logger: false, code: codeOpts})
    for (const [id, remote] of remoteSchemas) {
      try {
        ajv.addSchema(remote, id)
      } catch (e) {}
    }
    const validate = c.schema === "meta" ? ajv.getSchema(ajv.defaultMeta()) : ajv.compile(c.schema)
    return standaloneCode(ajv, validate)
  } catch (e) {
    return `error: ${e.message}`
  }
}

const cases = [
  ...Object.entries(workloads.ajv).map(([name, {schema, meta, options}]) => ({
    name: `workload ${name}`,
    entry: meta === "2019" ? "dist/2019" : "dist/2020",
    schema: meta ? "meta" : schema,
    options,
  })),
  ...Object.entries(drafts).flatMap(([draft, entry]) =>
    schemasOf(draft).map(({name, schema}) => ({name, entry, schema}))
  ),
]

function diffLines(c, build, opts) {
  const before = path.join(os.tmpdir(), "before.js")
  const after = path.join(os.tmpdir(), "after.js")
  fs.writeFileSync(before, normalize(code(baseBuild, c, opts, true)))
  fs.writeFileSync(after, normalize(code(build, c, opts, true)))
  return spawnSync("diff", ["-U1", before, after], {encoding: "utf8"}).stdout.split("\n").slice(2)
}

const baseCode = new Map()

for (const build of compared) {
  for (const [setName, opts] of Object.entries(optionSets)) {
    let identical = 0
    let renumbered = 0
    let errors = 0
    const different = []
    for (const c of cases) {
      const key = `${setName} ${c.name}`
      if (!baseCode.has(key)) baseCode.set(key, code(baseBuild, c, opts, false))
      const before = baseCode.get(key)
      const after = code(build, c, opts, false)
      if (before === after) {
        if (before.startsWith("error: ")) errors++
        else identical++
      } else if (normalize(before) === normalize(after)) {
        renumbered++
      } else {
        different.push(c)
      }
    }
    console.log(
      `## ${build} against ${baseBuild}, ${setName}: ${cases.length} schemas, ${identical} identical, ` +
        `${renumbered} identical apart from variable numbers, ${errors} failing to compile in both, ` +
        `${different.length} different`
    )
    const changedLines = new Map()
    different.forEach((c, i) => {
      const lines = diffLines(c, build, opts)
      console.log(`- ${c.name}`)
      if (i < shown) console.log(lines.map((line) => `    ${line}`).join("\n"))
      const changed = new Set(lines.filter((line) => /^[-+]/.test(line)))
      for (const line of changed) changedLines.set(line, (changedLines.get(line) || 0) + 1)
    })
    if (different.length === 0) continue
    console.log(`### changed lines of ${build}, ${setName}, normalized: schemas containing each`)
    const sorted = [...changedLines].sort((a, b) => b[1] - a[1])
    for (const [line, count] of sorted) console.log(`${String(count).padStart(5)} ${line}`)
  }
}
