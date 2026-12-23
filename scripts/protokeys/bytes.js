"use strict"

const path = require("path")
const fs = require("fs")
const workloads = require("./workloads")

const builds = path.resolve(__dirname, "../../../builds")

const schemas = {
  ...Object.fromEntries(Object.entries(workloads.ajv).map(([name, {schema}]) => [name, schema])),
  uniqueIntegers: {type: "array", items: {type: "integer"}, uniqueItems: true},
  uniqueBooleans: {type: "array", items: {type: "boolean"}, uniqueItems: true},
  uniqueIntegersNull: {type: "array", items: {type: ["integer", "null"]}, uniqueItems: true},
  uniqueNumbersBooleans: {type: "array", items: {type: ["number", "boolean"]}, uniqueItems: true},
  uniqueData: {
    type: "object",
    properties: {list: {type: "array", items: {type: "number"}, uniqueItems: {$data: "1/unique"}}},
  },
  unevaluatedStatic: {
    type: "object",
    properties: {a: {type: "string"}},
    unevaluatedProperties: false,
  },
  objectKeywords: {
    type: "object",
    properties: {a: {type: "string"}, b: {enum: [{x: 1}, "y"]}},
    patternProperties: {"^x-": {type: "number"}},
    required: ["a"],
    additionalProperties: false,
  },
}

function code(build, schema, lines) {
  const Ajv2020 = require(path.join(builds, build, "dist/2020"))
  const standaloneCode = require(path.join(builds, build, "dist/standalone")).default
  const ajv = new Ajv2020({strict: false, $data: true, code: {source: true, lines}})
  return standaloneCode(ajv, ajv.compile(schema))
}

for (const build of fs.readdirSync(builds).filter((b) => b !== "master")) {
  console.log(`## ${build} against master`)
  for (const [name, schema] of Object.entries(schemas)) {
    const same = code(build, schema, false) === code("master", schema, false)
    console.log(`${name}: ${same ? "identical" : "different"}`)
    if (same) continue
    const before = code("master", schema, true).split("\n")
    const after = code(build, schema, true).split("\n")
    for (const line of before) if (!after.includes(line)) console.log(`  - ${line}`)
    for (const line of after) if (!before.includes(line)) console.log(`  + ${line}`)
  }
}
