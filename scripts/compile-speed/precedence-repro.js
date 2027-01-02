"use strict"

const path = require("path")

const dir = path.resolve(process.argv[2])
const Ajv = require(path.join(dir, "dist/ajv")).default
const {_, and} = require(path.join(dir, "dist/compile/codegen"))

const keywords = [
  {
    keyword: "notMultipleOf",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      const ok = gen.const("ok", _`${data} % ${schema} !== 0`, true)
      cxt.pass(ok)
    },
  },
  {
    keyword: "outsideExcept",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      const out = gen.const("out", _`${data} < 0 || ${data} > 10`, true)
      cxt.pass(and(out, _`${data} !== ${schema}`))
    },
  },
  {
    keyword: "firstOf",
    type: "object",
    schemaType: "object",
    code(cxt) {
      const {gen, data} = cxt
      const valid = gen.name("valid")
      cxt.subschema({keyword: "firstOf", data: _`${data}.a || ${data}.b`}, valid)
      cxt.pass(valid)
    },
  },
  {
    keyword: "negated",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      const n = gen.const("n", -schema, true)
      cxt.pass(_`${data} === -${n}`)
    },
  },
  {
    keyword: "sameNumber",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      const n = gen.const("n", schema, true)
      cxt.pass(_`${data} === ${n}.valueOf()`)
    },
  },
]

const cases = [
  {schema: {type: "number", notMultipleOf: 3}, data: [[3, false], [4, true]]},
  {schema: {type: "number", outsideExcept: -5}, data: [[-5, false], [20, true], [5, false]]},
  {
    schema: {type: "object", firstOf: {const: 5}},
    data: [[{a: 5, b: 7}, true], [{a: 0, b: 5}, true], [{a: 0, b: 7}, false]],
  },
  {schema: {type: "number", negated: 1}, data: [[1, true], [2, false]]},
  {schema: {type: "number", sameNumber: 5}, data: [[5, true], [6, false]]},
]

console.log(`build: ${dir}`)
for (const optimize of [1, false]) {
  for (const c of cases) {
    const sources = []
    const process = (code) => (sources.push(code), code)
    const ajv = new Ajv({code: {optimize, lines: true, process}, logger: false})
    for (const k of keywords) ajv.addKeyword(k)
    let validate
    try {
      validate = ajv.compile(c.schema)
    } catch (e) {
      console.log(`optimize ${optimize} | ${JSON.stringify(c.schema)} | compile error: ${e.message}`)
      console.log(sources[sources.length - 1])
      continue
    }
    const results = c.data.map(([d, expected]) => {
      const valid = validate(d)
      return `${JSON.stringify(d)} -> ${valid}${valid === expected ? "" : ` WRONG, expected ${expected}`}`
    })
    console.log(`optimize ${optimize} | ${JSON.stringify(c.schema)} | ${results.join("; ")}`)
    console.log(sources[sources.length - 1])
  }
}
