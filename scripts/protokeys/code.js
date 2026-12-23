"use strict"

const path = require("path")
const fs = require("fs")

const builds = path.resolve(__dirname, "../../../builds")
const names = Object.getOwnPropertyNames(Object.prototype)

const probes = [
  {
    title: "#2685 unevaluatedProperties after patternProperties, {a, [name]}",
    schema: {
      type: "object",
      properties: {a: {type: "string"}},
      patternProperties: {"^x-": true},
      unevaluatedProperties: false,
    },
    data: (name) => ({a: "1", [name]: "x"}),
  },
  {
    title: "#2696 uniqueItems with string items, [name, name]",
    schema: {type: "array", items: {type: "string"}, uniqueItems: true},
    data: (name) => [name, name],
  },
  {
    title: "#2624 uniqueItems, [{}, {[name]: ''}]",
    schema: {type: "array", uniqueItems: true},
    data: (name) => [{}, {[name]: ""}],
  },
  {
    title: "uniqueItems, [{[name]: {}}, {[name]: {}}]",
    schema: {type: "array", uniqueItems: true},
    data: (name) => [{[name]: {}}, {[name]: {}}],
  },
  {
    title: "const {[name]: {}}, data {[name]: {}}",
    schema: (name) => ({const: {[name]: {}}}),
    data: (name) => ({[name]: {}}),
  },
]

for (const build of fs.readdirSync(builds)) {
  const Ajv2020 = require(path.join(builds, build, "dist/2020"))
  console.log(`## ${build}`)
  for (const {title, schema, data} of probes) {
    const results = names.map((name) => {
      try {
        const ajv = new Ajv2020({strict: false, logger: false})
        return `${name}: ${ajv.validate(typeof schema == "function" ? schema(name) : schema, data(name))}`
      } catch (e) {
        return `${name}: ${e.constructor.name}`
      }
    })
    console.log(`${title}\n  ${results.join(", ")}`)
  }
  try {
    const validate = new Ajv2020({strict: false}).compile({
      type: "object",
      anyOf: [{required: ["a"], patternProperties: {"^x-": true}}, {}],
      patternProperties: {"^y-": true},
      unevaluatedProperties: false,
    })
    console.log(`patternProperties after anyOf with a failed first branch, {"y-1": 1}: ${validate({"y-1": 1})}`)
  } catch (e) {
    console.log(`patternProperties after anyOf with a failed first branch, {"y-1": 1}: ${e}`)
  }
  const ajv = new Ajv2020({strict: false, code: {lines: true}})
  const validate = ajv.compile({
    type: "object",
    anyOf: [{required: ["a"], patternProperties: {"^x-": true}}, {properties: {b: {}}}],
    unevaluatedProperties: false,
  })
  console.log(validate.toString())
  console.log(ajv.compile({type: "array", items: {type: "string"}, uniqueItems: true}).toString())
}
