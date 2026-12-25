"use strict"
const fs = require("fs")
const path = require("path")
const cases = require("./jtd-focus-cases.cjs")

const [buildDir, index, outFile] = process.argv.slice(2)
const dist = path.resolve(buildDir, "dist")
const Ajv = require(path.join(dist, "jtd"))
const standaloneCode = require(path.join(dist, "standalone"))

const ajv = new Ajv({code: {source: true}})
const code = standaloneCode(ajv, ajv.compile(cases[Number(index)].schema))
fs.mkdirSync(path.dirname(outFile), {recursive: true})
fs.writeFileSync(
  outFile,
  code.split('require("ajv/dist/').join(`require(${JSON.stringify(dist + "/")} + "`)
)
