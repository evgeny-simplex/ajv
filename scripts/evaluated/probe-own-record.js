"use strict"

const path = require("path")
const fs = require("fs")

const [dir, label] = process.argv.slice(2)
const dist = path.resolve(dir, "dist")
const Ajv2020 = require(path.join(dist, "2020")).default
const standaloneCode = require(path.join(dist, "standalone")).default

const s = {type: "string"}
const a = {required: ["a"], properties: {a: {$ref: "#/$defs/s"}}}
const cases = {
  "record undefined at run time": {
    schema: {
      type: "object",
      $ref: "#/$defs/c",
      patternProperties: {"^x-": true},
      $defs: {c: {type: "object", anyOf: [a, {required: ["b"]}]}, s},
    },
    data: {b: 1, "x-1": 1},
  },
  "record true at run time": {
    schema: {
      type: "object",
      $ref: "#/$defs/c",
      patternProperties: {"^x-": true},
      $defs: {c: {type: "object", anyOf: [{...a, additionalProperties: true}, {required: ["b"]}]}, s},
    },
    data: {a: "s", "x-1": 1},
  },
}

const modes = {
  default: (schema) => new Ajv2020({logger: false}).compile(schema),
  "code.es5": (schema) => new Ajv2020({logger: false, code: {es5: true}}).compile(schema),
  standalone: (schema, name) => {
    const ajv = new Ajv2020({logger: false, code: {source: true}})
    const code = standaloneCode(ajv, ajv.compile(schema)).split('require("ajv/dist/').join(`require(${JSON.stringify(dist + "/")} + "`)
    const file = path.join(dir, `probe-${name.replace(/ /g, "-")}.js`)
    fs.writeFileSync(file, code)
    return require(file)
  },
}

for (const [name, {schema, data}] of Object.entries(cases)) {
  console.log(`## ${label}: ${name}`)
  console.log(`schema: ${JSON.stringify(schema)}`)
  console.log(`data: ${JSON.stringify(data)}`)
  for (const [mode, compile] of Object.entries(modes)) {
    let result
    try {
      result = String(compile(schema, name)(data))
    } catch (e) {
      result = `${e.constructor.name}: ${e.message}`
    }
    console.log(`${mode}: ${result}`)
  }
  const source = new Ajv2020({logger: false}).compile(schema).toString()
  const lines = source.split(/(?<=[;{}])/).filter((l) => /evaluated\.props|props\d+\[key\d+\]|props\d+ !== true/.test(l))
  console.log(`caller code: ${lines.map((l) => l.trim()).join(" ")}`)
}
