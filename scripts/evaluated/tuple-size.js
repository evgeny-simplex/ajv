"use strict"

const path = require("path")
const workloads = require("./workloads")

const builds = path.resolve(__dirname, "../../../builds")
const names = process.argv.slice(2)

for (const n of [2, 5, 20]) {
  const {schema} = workloads.ajv[`tuple${n}Full`]
  const sizes = names.map((name) => {
    const Ajv2020 = require(path.join(builds, name, "dist/2020")).default
    const code = new Ajv2020({strict: false, logger: false}).compile(schema).toString()
    return `${name} ${code.length}`
  })
  console.log(`prefixItems of ${n}: ${sizes.join(", ")} characters of the validation function`)
}
