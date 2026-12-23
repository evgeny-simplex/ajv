"use strict"

const {formatVariants} = require("./workloads")
const {fullFormats} = require("ajv-formats/dist/formats")

console.log(`fullFormats: ${Object.keys(fullFormats).length} keys`)
for (const [name, code] of Object.entries(formatVariants)) {
  const f = new Function("require", `return ${code('require("ajv-formats/dist/formats").fullFormats')}`)(
    require
  )
  const fast = new Function("f", "return %HasFastProperties(f)")(f)
  console.log(`${name}: prototype ${Object.getPrototypeOf(f) === null ? "null" : "set"}, fast properties ${fast}, toString ${typeof f.toString}`)
}
