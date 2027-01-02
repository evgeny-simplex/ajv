"use strict"

const path = require("path")
const fs = require("fs")

const root = path.resolve(__dirname, "../..")
const builds = process.env.BUILDS || path.resolve(root, "../builds")
const [shardIndex, shardCount] = (process.env.SHARD || "0/1").split("/").map(Number)
const suiteDir = path.join(root, "spec/JSON-Schema-Test-Suite")

let current
globalThis.Function = new Proxy(Function, {
  construct(target, args) {
    if (current && (args[0] === "self" || args[0] === "scope")) current.push(["function", ...args])
    return Reflect.construct(target, args)
  },
})

const json = (x) => {
  try {
    return JSON.stringify(x)
  } catch (e) {
    return `unserializable: ${e.message}`
  }
}
const logEntry = (level) => (...args) =>
  current && current.push(["log", level, ...args.map((a) => (typeof a == "string" ? a : json(a)))])
const logger = {log: logEntry("log"), warn: logEntry("warn"), error: logEntry("error")}

const uriTrace = new Set()

function traceUri(dir) {
  const uri = require(path.join(dir, "node_modules", "fast-uri"))
  for (const op of ["parse", "resolve", "serialize"]) {
    const f = uri[op]
    uri[op] = (...args) => {
      uriTrace.add(json([op, ...args]))
      return f(...args)
    }
  }
}

function load(dir, trace) {
  if (trace) traceUri(dir)
  const dist = (name) => require(path.join(dir, "dist", name))
  const escapeFile = path.join(dir, "dist", "runtime", "escapeKey.js")
  return {
    ajv: dist("ajv"),
    2019: dist("2019"),
    2020: dist("2020"),
    jtd: dist("jtd"),
    standalone: dist("standalone"),
    draft6: dist("refs/json-schema-draft-06.json"),
    escapeKey: fs.existsSync(escapeFile) ? require(escapeFile).default : undefined,
  }
}

function files(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, {withFileTypes: true}).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...files(p))
    else if (entry.name.endsWith(".json")) out.push(p)
  }
  return out
}

function suite(draft, cls, extra = {}) {
  return files(path.join(suiteDir, "tests", draft)).flatMap((file) =>
    require(file).map((group, i) => ({
      name: `${path.relative(suiteDir, file)} #${i}`,
      cls,
      schema: group.schema,
      data: group.tests.map((t) => t.data),
      ...extra,
    }))
  )
}

const remotesDir = path.join(suiteDir, "remotes")
const remotes = files(remotesDir).map((file) => ({
  uri: `http://localhost:1234/${path.relative(remotesDir, file)}`,
  schema: require(file),
}))

const fixture = (name) => require(path.join(__dirname, "fixtures", name))
const openapiDocument = fixture("openapi-schema-current.json")
const {workloads} = require("./workloads")
const validateWorkloads = require("./validate-workloads").workloads
const jtdTests = require(path.join(root, "spec/json-typedef-spec/tests/validation.json"))
const jtdInvalid = require(path.join(root, "spec/json-typedef-spec/tests/invalid_schemas.json"))

const formatNames = [
  "date-time", "date", "time", "duration", "email", "idn-email", "hostname", "idn-hostname",
  "ipv4", "ipv6", "uri", "uri-reference", "iri", "iri-reference", "uri-template", "json-pointer",
  "relative-json-pointer", "regex", "uuid",
]
const formats = {}
formatNames.forEach((f, i) => {
  formats[f] = i % 3 === 0 ? /^\S*$/ : i % 3 === 1 ? (s) => typeof s == "string" && s.length < 1000 : true
})
formats.int32 = {type: "number", validate: (n) => Number.isInteger(n)}

const cases = [
  ...suite("draft6", "ajv", {draft6: true}),
  ...suite("draft7", "ajv"),
  ...suite("draft2019-09", "2019"),
  ...suite("draft2020-12", "2020"),
  {name: "draft-06 meta-schema", cls: "ajv", draft6: true, meta: "http://json-schema.org/draft-06/schema"},
  {name: "draft-07 meta-schema", cls: "ajv", meta: "http://json-schema.org/draft-07/schema"},
  {name: "2019-09 meta-schema", cls: "2019", meta: "https://json-schema.org/draft/2019-09/schema"},
  {name: "2020-12 meta-schema", cls: "2020", meta: "https://json-schema.org/draft/2020-12/schema"},
  {name: "JTD meta-schema", cls: "jtd", meta: "JTD-meta-schema"},
  {name: "OpenAPI document", cls: "2020", schema: openapiDocument, data: [require("./openapi-document")]},
  ...["openapiBase", "refs07", "small07", "disc", "defaults07", "registry"].map((name) => ({name: `workload ${name}`, cls: workloads[name].cls, run: workloads[name].run})),
  ...Object.keys(jtdTests).map((name) => ({
    name: `JTD ${name}`,
    cls: "jtd",
    schema: jtdTests[name].schema,
    data: [jtdTests[name].instance],
  })),
  ...Object.keys(jtdInvalid).map((name) => ({name: `JTD invalid ${name}`, cls: "jtd", schema: jtdInvalid[name]})),
  {name: "workload jtd", cls: "jtd", jtdRun: true},
  ...Object.entries(validateWorkloads)
    .filter(([name]) => !/\b1000\b|\b10000\b/.test(name))
    .map(([name, w]) => ({
      name: `validation workload ${name}`,
      cls: w.cls,
      run: (ajv) => {
        if (w.setup) w.setup(ajv)
        return w.meta ? ajv.getSchema(w.meta) : ajv.compile(w.schema())
      },
      data: [w.data()],
    })),
]

const optionSets = [
  {},
  {strict: false},
  {strict: false, allErrors: true},
  {strict: false, allErrors: true, verbose: true},
  {strict: false, inlineRefs: false},
  {strict: false, inlineRefs: 1},
  {strict: false, inlineRefs: 100},
  {strict: false, code: {es5: true, lines: true}},
  {strict: false, code: {optimize: false}},
  {strict: false, code: {optimize: 2}},
  {strict: false, ownProperties: true},
  {strict: false, $data: true},
  {strict: false, useDefaults: true, coerceTypes: "array", removeAdditional: "all"},
  {strict: false, unicodeRegExp: false, messages: false, loopRequired: 1, loopEnum: 1},
  {strict: "log"},
  {strict: true, strictTypes: true, strictTuples: true, strictRequired: true},
  {strict: false, code: {source: true}},
  {strict: false, allErrors: true, code: {source: true, es5: true, lines: true}},
  {strict: false, passContext: true, $comment: true, jsPropertySyntax: true},
  {strict: false, validateSchema: false, allErrors: true, inlineRefs: false, code: {optimize: false}},
  {strict: false, useDefaults: "empty", coerceTypes: true, removeAdditional: "failing"},
  {strict: false, discriminator: true, allowUnionTypes: true, allowMatchingProperties: true},
  {strict: false, unevaluated: true, dynamicRef: true, next: true},
  {strict: false, code: {lines: true, process: (code) => code}},
  {strict: false, allErrors: true, $data: true, verbose: true, code: {optimize: 3}},
  {formats, strict: true},
  {formats, strict: false, allErrors: true, code: {source: true}},
]

const jtdOptionSets = [
  {},
  {allErrors: true},
  {allErrors: true, verbose: true},
  {inlineRefs: false},
  {code: {es5: true, lines: true}},
  {code: {optimize: false}},
  {code: {optimize: 2}},
  {ownProperties: true},
  {removeAdditional: true},
  {timestamp: "date"},
  {timestamp: "string", parseDate: true, allowDate: true},
  {specialNumbers: "null", int32range: false},
  {messages: false},
  {code: {source: true}},
  {allErrors: true, code: {source: true, es5: true}},
]

function options(set) {
  const noMeta = process.env.NO_SCHEMA_VALIDATION ? {validateSchema: false} : {}
  return {...set, ...noMeta, logger, code: {...set.code}}
}

const clone = (d) => (d === undefined ? d : JSON.parse(JSON.stringify(d)))

function runData(rec, v, data) {
  for (const [i, d] of (data || []).entries()) {
    try {
      const valid = v(clone(d))
      if (valid && typeof valid.then == "function") {
        valid.catch(() => {})
        rec.push(["data", i, "promise"])
      } else {
        rec.push(["data", i, valid, json(v.errors)])
      }
    } catch (e) {
      rec.push(["data", i, "throws", e.message])
    }
  }
}

function standaloneCode(rec, lib, ajv, v) {
  if (!ajv.opts.code.source) return
  try {
    rec.push(["standalone", lib.standalone(ajv, v)])
  } catch (e) {
    rec.push(["standalone error", e.message])
  }
}

function jtdExtras(rec, ajv, schema, data) {
  for (const kind of ["compileSerializer", "compileParser"]) {
    let f
    try {
      f = ajv[kind](schema)
    } catch (e) {
      rec.push([kind, "throws", e.message])
      continue
    }
    for (const [i, d] of (data || []).entries()) {
      try {
        if (kind === "compileSerializer") rec.push(["serialize", i, f(clone(d))])
        else rec.push(["parse", i, json(f(JSON.stringify(d))), f.message, f.position])
      } catch (e) {
        rec.push([kind, i, "throws", e.message])
      }
    }
  }
}

function generate(lib, c, set) {
  const rec = []
  current = rec
  let ajv
  try {
    ajv = new lib[c.cls](options(set))
    if (c.draft6) {
      ajv.addMetaSchema(lib.draft6)
      ajv.opts.defaultMeta = "http://json-schema.org/draft-06/schema#"
    }
    if (c.schema !== undefined && JSON.stringify(c.schema).includes("localhost:1234")) {
      for (const r of remotes) {
        try {
          ajv.addSchema(r.schema, r.uri)
        } catch (e) {
          rec.push(["remote", r.uri, e.message])
        }
      }
    }
    let v
    if (c.meta) v = ajv.getSchema(c.meta)
    else if (c.run) v = c.run(ajv)
    else if (c.jtdRun) v = workloads.jtd.run(ajv)
    else v = ajv.compile(c.schema)
    rec.push(["evaluated", json(v && v.evaluated)])
    standaloneCode(rec, lib, ajv, v)
    runData(rec, v, c.data)
    if (c.cls === "jtd" && c.schema !== undefined) jtdExtras(rec, ajv, c.schema, c.data)
  } catch (e) {
    rec.push(["throws", e && e.constructor && e.constructor.name, e && e.message])
  }
  current = undefined
  const funcs = (ajv && ajv.scope && ajv.scope._scope && ajv.scope._scope.func) || []
  rec.push(["escapeIndex", lib.escapeKey ? funcs.indexOf(lib.escapeKey) : -1])
  return rec
}

function firstDifference(a, b) {
  const sa = json(a)
  const sb = json(b)
  let i = 0
  while (i < sa.length && sa[i] === sb[i]) i++
  return {at: i, base: sa.slice(Math.max(0, i - 120), i + 120), head: sb.slice(Math.max(0, i - 120), i + 120)}
}

const baseDir = path.join(builds, process.env.BASE || "base")
const headDir = path.join(builds, process.env.HEAD || "head")
const base = load(baseDir, Boolean(process.env.URI_TRACE))
const head = load(headDir)

const isCode = (e) => e[0] === "function" || e[0] === "standalone"
const isResult = (e) => !isCode(e) && e[0] !== "escapeIndex"
const escapeIndexOf = (rec) => rec.find((e) => e[0] === "escapeIndex")[1]

function escapeNames(code, lib, index) {
  const names = []
  if (index >= 0) {
    for (const m of code.matchAll(new RegExp(`(?:const|var) (func\\d+) = scope\\.func\\[${index}\\];`, "g"))) {
      names.push(m[1])
    }
  }
  if (lib.escapeKey) {
    const decl = ` = ${lib.escapeKey.code};`
    for (let i = code.indexOf(decl); i !== -1; i = code.indexOf(decl, i + 1)) {
      const m = /(func\d+)$/.exec(code.slice(0, i))
      if (m) names.push(m[1])
    }
  }
  return names
}

const isCalled = (code, name) => code.split(`${name}(`).length > 1

function unusedEscapes(rec, lib) {
  const index = escapeIndexOf(rec)
  let unused = 0
  for (const e of rec.filter(isCode)) {
    const code = e[e.length - 1]
    for (const name of escapeNames(code, lib, index)) if (!isCalled(code, name)) unused++
  }
  return unused
}

function removeUnused(code, lib, index) {
  for (const name of escapeNames(code, lib, index)) {
    if (isCalled(code, name)) continue
    for (const kind of ["const", "var"]) {
      for (const value of [`scope.func[${index}]`, lib.escapeKey.code]) {
        const decl = `${kind} ${name} = ${value};`
        code = code.replace(`${decl}\n`, "").replace(decl, "")
      }
    }
  }
  return code
}

function sortDecls(code, lib) {
  if (lib.escapeKey) code = code.split(lib.escapeKey.code).join("ESCAPE_FN")
  const decls = []
  code = code.replace(/(const|var) func\d+ = (scope\.func\[\d+\]|ESCAPE_FN|require\("[^"]+"\)\.default);\n?/g, (d) => {
    decls.push(d.trim())
    return ""
  })
  return code + "\n" + decls.sort().join("\n")
}

const renumber = (code) => code.replace(/\bfunc\d+\b/g, "func#").replace(/scope\.func\[\d+\]/g, "scope.func[#]")

function normalize(code, lib, index, level) {
  code = removeUnused(code, lib, index)
  if (level >= 1) code = sortDecls(code, lib)
  if (level >= 2) code = sortDecls(renumber(code), lib)
  return code
}

const levelCounts = [0, 0, 0]

const start = Date.now()
let total = 0
let identical = 0
let functions = 0
let bytes = 0
let explained = 0
let unexplained = 0
let resultDifferences = 0
let baseUnused = 0
let headUnused = 0
const differences = []
const unusedCases = {}
const unusedExamples = []
for (const c of cases) {
  const sets = c.cls === "jtd" ? jtdOptionSets : optionSets
  for (const [index, set] of sets.entries()) {
    if (index % shardCount !== shardIndex) continue
    const expected = generate(base, c, set)
    const actual = generate(head, c, set)
    total++
    for (const e of expected.filter(isCode)) {
      functions++
      bytes += e[e.length - 1].length
    }
    const label = `${c.name}, option set ${index}`
    const bu = unusedEscapes(expected, base)
    const hu = unusedEscapes(actual, head)
    baseUnused += bu
    headUnused += hu
    if (bu > 0) {
      const category = `${c.name.replace(/ #\d+$/, "")}, option set ${index}`
      unusedCases[category] = (unusedCases[category] || 0) + 1
      if (unusedExamples.length < 8) unusedExamples.push({case: label, options: json(set), schema: json(c.schema).slice(0, 300)})
    }
    if (json(expected) === json(actual)) {
      identical++
      continue
    }
    if (json(expected.filter(isResult)) !== json(actual.filter(isResult))) {
      resultDifferences++
      if (differences.length < 10) differences.push({kind: "result", case: label, ...firstDifference(expected.filter(isResult), actual.filter(isResult))})
      continue
    }
    let level = 0
    let normBase, normHead
    for (; level < 3; level++) {
      normBase = expected.filter(isCode).map((e) => normalize(e[e.length - 1], base, escapeIndexOf(expected), level))
      normHead = actual.filter(isCode).map((e) => normalize(e[e.length - 1], head, escapeIndexOf(actual), level))
      if (json(normBase) === json(normHead)) break
    }
    if (level === 3) {
      unexplained++
      if (differences.length < 10) differences.push({kind: "code", case: label, ...firstDifference(normBase, normHead)})
      continue
    }
    levelCounts[level]++
    explained++
  }
}

console.log(`shard ${shardIndex}/${shardCount}: ${cases.length} cases, ${optionSets.length} option sets (JTD: ${jtdOptionSets.length})`)
console.log(`comparisons: ${total}, identical: ${identical}, different: ${total - identical}`)
console.log(`different results, errors or exceptions: ${resultDifferences}`)
console.log(`code identical after removing unused escape declarations and renumbering helpers: ${explained}; other code differences: ${unexplained}`)
console.log(`  of them identical after removing unused escape declarations: ${levelCounts[0]}; after also sorting helper declarations: ${levelCounts[1]}; after also renumbering helpers: ${levelCounts[2]}`)
console.log(`escape helpers declared and not called: ${process.env.BASE || "base"} ${baseUnused}, ${process.env.HEAD || "head"} ${headUnused}`)
console.log(`generated functions and standalone modules compared: ${functions}, ${(bytes / 1e6).toFixed(1)} MB`)
console.log(`time: ${((Date.now() - start) / 1000).toFixed(1)} s`)
for (const [category, n] of Object.entries(unusedCases).sort((a, b) => b[1] - a[1])) console.log(`  unused in ${process.env.BASE || "base"}: ${n} ${category}`)
for (const u of unusedExamples) console.log(`  example: ${JSON.stringify(u)}`)
for (const d of differences) console.log(JSON.stringify(d, null, 2))
if (process.env.URI_TRACE) fs.writeFileSync(process.env.URI_TRACE, json([...uriTrace]))
if (resultDifferences + unexplained + headUnused > 0) process.exitCode = 1
