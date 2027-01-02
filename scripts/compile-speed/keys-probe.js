"use strict"

const path = require("path")
const fs = require("fs")
const {specialNames, datasets} = require("./micro-variants")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const names = process.argv.slice(2)

const keys = [
  ...specialNames,
  ...new Set(Object.values(datasets).flatMap((d) => d().slice(0, 100))),
  "a-long-property-name-for-benchmark-00001",
]
const item = {$id: "item", type: "object", properties: {a: {type: "string"}, b: {$ref: "num"}}}
const num = {$id: "num", type: "number"}
const schemas = {
  "additionalProperties $ref": {type: "object", additionalProperties: {$ref: "item"}},
  "patternProperties $ref": {type: "object", patternProperties: {"^": {$ref: "item"}}},
  "additionalProperties inlined": {type: "object", additionalProperties: {type: "object", properties: {a: {type: "string"}}}},
  "nested maps": {type: "object", additionalProperties: {type: "object", additionalProperties: {$ref: "num"}}},
}
const jtdSchemas = {
  "JTD additional properties": {optionalProperties: {zzz: {type: "string"}}},
  "JTD values": {values: {properties: {a: {type: "string"}}}},
}
const data = {
  "JTD additional properties": Object.fromEntries(keys.map((k) => [k, 1])),
  "JTD values": Object.fromEntries(keys.map((k) => [k, {a: 1}])),
  "additionalProperties $ref": Object.fromEntries(keys.map((k) => [k, {a: 1}])),
  "patternProperties $ref": Object.fromEntries(keys.map((k) => [k, {a: 1}])),
  "additionalProperties inlined": Object.fromEntries(keys.map((k) => [k, {a: 1}])),
  "nested maps": Object.fromEntries(
    keys.slice(0, 40).map((k) => [k, Object.fromEntries(keys.slice(0, 40).map((k2) => [k2, "x"]))])
  ),
}

function paths(build, standalone) {
  const dir = path.join(builds, build)
  const Ajv = require(path.join(dir, "dist", "ajv")).default
  const AjvJTD = require(path.join(dir, "dist", "jtd")).default
  const standaloneCode = require(path.join(dir, "dist", "standalone")).default
  const out = {}
  const all = [...Object.entries(schemas), ...Object.entries(jtdSchemas).map(([n, s]) => [n, s, true])]
  for (const [name, schema, jtd] of all) {
    const ajv = jtd
      ? new AjvJTD({allErrors: true, code: {source: standalone}})
      : new Ajv({allErrors: true, code: {source: standalone}, schemas: [item, num]})
    let validate = ajv.compile(schema)
    if (standalone) {
      const file = path.join(dir, "keys-probe", `${encodeURIComponent(name)}.js`)
      fs.mkdirSync(path.dirname(file), {recursive: true})
      fs.writeFileSync(file, standaloneCode(ajv, validate))
      validate = require(file)
    }
    validate(data[name])
    out[name] = validate.errors.map((e) => e.instancePath)
  }
  return out
}

for (const standalone of [false, true]) {
  const results = names.map((b) => JSON.stringify(paths(b, standalone)))
  const mode = standalone ? "standalone" : "compiled"
  const count = JSON.parse(results[0])
  const total = Object.values(count).reduce((n, a) => n + a.length, 0)
  for (const [i, b] of names.entries()) {
    console.log(`${mode} ${b}: ${results[i] === results[0] ? "same as" : "DIFFERENT from"} ${names[0]}, ${total} instancePath values`)
  }
}
console.log(`keys: ${keys.length}, including ${JSON.stringify(specialNames)}`)
const counts = JSON.parse(JSON.stringify(paths(names[0], false)))
for (const [n, a] of Object.entries(counts)) console.log(`  ${n}: ${a.length} instancePath values, e.g. ${JSON.stringify(a.slice(0, 16))}`)
