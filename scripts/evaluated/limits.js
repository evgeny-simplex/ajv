"use strict"

const path = require("path")

const cases = [
  {
    name: "lone if in a referenced function, read by the caller's unevaluatedProperties",
    opts: {strict: false, inlineRefs: false},
    schema: {
      $ref: "#/$defs/a",
      unevaluatedProperties: false,
      $defs: {a: {if: {properties: {b: true}}}},
    },
    data: {b: 1},
    valid: true,
  },
  {
    name: "the same with the reference inlined",
    opts: {strict: false},
    schema: {
      $ref: "#/$defs/a",
      unevaluatedProperties: false,
      $defs: {a: {if: {properties: {b: true}}}},
    },
    data: {b: 1},
    valid: true,
  },
  {
    name: "contains in a referenced function, read by the caller's unevaluatedItems",
    opts: {strict: false, inlineRefs: false},
    schema: {
      $ref: "#/$defs/c",
      unevaluatedItems: false,
      $defs: {c: {contains: {type: "string"}}},
    },
    data: [1, "a"],
    valid: false,
  },
  {
    name: "the same with the reference inlined",
    opts: {strict: false},
    schema: {
      $ref: "#/$defs/c",
      unevaluatedItems: false,
      $defs: {c: {contains: {type: "string"}}},
    },
    data: [1, "a"],
    valid: false,
  },
]

for (const build of process.argv.slice(2)) {
  const Ajv2020 = require(path.resolve(__dirname, "../../../builds", build, "dist/2020")).default
  console.log(`### ${build}`)
  for (const {name, opts, schema, data, valid} of cases) {
    let result
    try {
      result = new Ajv2020(opts).compile(schema)(data)
    } catch (e) {
      result = `${e.name}: ${e.message}`
    }
    console.log(`${result === valid ? "ok" : "WRONG"} ${name}: ${result}, expected ${valid}`)
  }
}
