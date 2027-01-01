"use strict"

const path = require("path")

const build = path.resolve(__dirname, "../../../builds", process.argv[2])
const Ajv2020 = require(path.join(build, "dist/2020")).default

const schemas = [
  {prefixItems: [{type: "number"}], contains: true, unevaluatedItems: false},
  {anyOf: [{contains: {type: "string"}}, {prefixItems: [true]}], unevaluatedItems: false},
]

for (const schema of schemas) {
  for (const opts of [{}, {allErrors: true}]) {
    const validate = new Ajv2020({...opts, code: {lines: true}}).compile(schema)
    console.log(`### ${JSON.stringify(schema)} ${JSON.stringify(opts)}`)
    console.log(`[] valid: ${validate([])}`)
    console.log(validate.toString())
  }
}
