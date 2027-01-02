"use strict"

const path = require("path")
const fs = require("fs")
const {workloads} = require("./validate-workloads")

const buildDir = path.resolve(process.argv[2])
const pr = process.argv[3]
const dist = (name) => require(path.join(buildDir, "dist", name)).default
const standaloneCode = dist("standalone")
const outDir = path.join(buildDir, "standalone")
fs.mkdirSync(outDir, {recursive: true})
const ajvLink = path.join(buildDir, "node_modules", "ajv")
if (!fs.existsSync(ajvLink)) fs.symlinkSync(buildDir, ajvLink, "dir")

let count = 0
for (const [name, w] of Object.entries(workloads)) {
  if (!w.pr.includes(Number(pr))) continue
  const Ajv = dist(w.cls)
  const ajv = new Ajv({...w.opts, logger: false, code: {source: true}})
  if (w.setup) w.setup(ajv)
  const validate = w.meta ? ajv.getSchema(w.meta) : ajv.compile(w.schema())
  const file = path.join(outDir, `${encodeURIComponent(name)}.js`)
  let standaloneValid
  try {
    fs.writeFileSync(file, standaloneCode(ajv, validate))
    standaloneValid = require(file)(w.data())
  } catch (e) {
    standaloneValid = `throws ${e.message}`
  }
  const compiledValid = validate(w.data())
  if (compiledValid !== w.valid || standaloneValid !== w.valid) {
    console.log(`${name}: expected ${w.valid}, compiled ${compiledValid}, standalone ${standaloneValid}`)
  }
  if (!w.inProcess) count++
}
console.log(`${buildDir}: ${count} standalone modules`)
