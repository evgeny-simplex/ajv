"use strict"

const path = require("path")
const fs = require("fs")
const workloads = require(process.env.WORKLOADS_FILE || "./workloads")

const [buildDir, workloadName, outFile] = process.argv.slice(2)
const META = "https://json-schema.org/draft/2020-12/schema"
const dist = path.resolve(buildDir, "dist")
const Ajv2020 = require(path.join(dist, "2020")).default
const standaloneCode = require(path.join(dist, "standalone")).default
const options = {strict: false, logger: false}
const {schema, meta} = workloads.ajv[workloadName]

function compiled(opts) {
  if (meta === "2019") {
    const ajv = new (require(path.join(dist, "2019")).default)(opts)
    return {ajv, validate: ajv.getSchema("https://json-schema.org/draft/2019-09/schema")}
  }
  const ajv = new Ajv2020(opts)
  const validate = meta ? ajv.getSchema(META) : ajv.compile(schema)
  return {ajv, validate}
}

const measured = compiled(options)
const source = compiled({...options, code: {source: true}})
const sourceUrl = /\/\*# sourceURL=.*? \*\/;/g
const measuredFuncs = measured.ajv.scope.get().validate || []
const sourceFuncs = source.ajv.scope.get().validate || []
if (
  measuredFuncs.length !== sourceFuncs.length ||
  measuredFuncs.some(
    (f, i) => f.toString().trim() !== sourceFuncs[i].source.validateCode.replace(sourceUrl, "").trim()
  )
) {
  throw new Error("functions compiled with code.source differ from the measured functions")
}

const code = standaloneCode(source.ajv, source.validate)
const inModule = new Set()
function checkInModule(fn) {
  if (typeof fn != "function" || !fn.source || inModule.has(fn)) return
  inModule.add(fn)
  if (!code.includes(fn.source.validateCode)) {
    throw new Error(`${fn.source.validateName.str} is not in the standalone module`)
  }
  for (const prefix in fn.source.scopeValues) {
    for (const name of fn.source.scopeValues[prefix]) {
      const ref = name.value && name.value.ref
      if (prefix === "validate") checkInModule(ref)
      else if ((prefix === "root" || prefix === "wrapper") && ref) checkInModule(ref.validate)
    }
  }
}
checkInModule(source.validate)

const prefix = `require(${JSON.stringify(dist + "/")} + "`
const rewritten = code.split('require("ajv/dist/').join(prefix)
const runtime = (rewritten.match(/require\([^)]*\)/g) || []).map((r) => {
  if (!r.startsWith(prefix)) throw new Error(`unexpected ${r}`)
  return r.slice(prefix.length, -2)
})
fs.mkdirSync(path.dirname(outFile), {recursive: true})
fs.writeFileSync(outFile, rewritten)
process.stdout.write(
  JSON.stringify({functions: measuredFuncs.length, inModule: inModule.size, runtime: [...new Set(runtime)]})
)
