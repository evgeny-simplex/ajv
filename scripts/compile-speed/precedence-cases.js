"use strict"

const path = require("path")

const dir = path.resolve(process.argv[2])
const Ajv = require(path.join(dir, "dist/ajv")).default
const {_, nil, and, not, CodeGen, ValueScope, Name} = require(path.join(dir, "dist/compile/codegen"))

const keywords = [
  {
    keyword: "notMultipleOf",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      cxt.pass(gen.const("ok", _`${data} % ${schema} !== 0`, true))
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
      cxt.pass(_`${data} === -${gen.const("n", -schema, true)}`)
    },
  },
  {
    keyword: "sameNumber",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      cxt.pass(_`${data} === ${gen.const("n", schema, true)}.valueOf()`)
    },
  },
  {
    keyword: "rejectAB",
    type: "string",
    schemaType: "boolean",
    code(cxt) {
      const {gen, data} = cxt
      cxt.pass(not(gen.const("bad", _`/a,b/.test(${data}) || ${data} === "x"`, true)))
    },
  },
  {
    keyword: "atLeast",
    type: "number",
    schemaType: "number",
    code(cxt) {
      const {gen, data, schema} = cxt
      const args = gen.const("args", _`${data}, ${schema}`, true)
      cxt.pass(_`Math.max(${args}) === ${data}`)
    },
  },
  {
    keyword: "noArgs",
    schemaType: "boolean",
    code(cxt) {
      const {gen} = cxt
      cxt.pass(_`Math.max(${gen.const("none", nil, true)}) === -Infinity`)
    },
  },
]

const cases = [
  ["1 negation", {type: "number", notMultipleOf: 3}, [[3, false], [4, true]]],
  ["2 || inside &&", {type: "number", outsideExcept: -5}, [[-5, false], [20, true], [5, false]]],
  [
    "3 expression data of a subschema",
    {type: "object", firstOf: {const: 5}},
    [[{a: 5, b: 7}, true], [{a: 0, b: 5}, true], [{a: 0, b: 7}, false]],
  ],
  ["4 negative number after -", {type: "number", negated: 1}, [[1, true], [2, false]]],
  ["5 number before .valueOf()", {type: "number", sameNumber: 5}, [[5, true], [6, false]]],
  ["6 ! over an expression with commas", {type: "string", rejectAB: true}, [["a,b", false], ["x", false], ["y", true]]],
  ["7 comma list as arguments", {type: "number", atLeast: 5}, [[7, true], [5, true], [3, false]]],
  ["8 empty constant as arguments", {noArgs: true}, [[1, true]]],
]

console.log(`build: ${dir}`)
for (const optimize of [1, false]) {
  for (const [name, schema, data] of cases) {
    const sources = []
    const processCode = (code) => (sources.push(code), code)
    const ajv = new Ajv({code: {optimize, process: processCode}, logger: false})
    for (const k of keywords) ajv.addKeyword(k)
    let validate
    try {
      validate = ajv.compile(schema)
    } catch (e) {
      console.log(`optimize ${optimize} | ${name} | compile error: ${e.message}`)
      continue
    }
    const results = data.map(([d, expected]) => {
      const valid = validate(d)
      return `${JSON.stringify(d)} -> ${valid}${valid === expected ? "" : ` WRONG, expected ${expected}`}`
    })
    const code = sources[sources.length - 1].replace(/^[^]*?return function validate\d+\(data, \{[^)]*\}=\{\}\)\{/, "")
    console.log(`optimize ${optimize} | ${name} | ${results.join("; ")}`)
    console.log(`  code: ${code.slice(0, 700)}`)
  }
}

const getGen = () => new CodeGen(new ValueScope({scope: {}}), {})
const valid = new Name("valid")
const data = new Name("data")
const schemaName = new Name("schema")
const codegenCases = [
  [
    "2823 test 3: ! over compound expressions with commas",
    (gen) => {
      const rx = gen.const("rx", _`/a,b/.test(${data}) || ${valid}`, true)
      const call = gen.const("call", _`f(${data}, ${schemaName})`, true)
      gen.if(not(rx), _`log()`).if(not(call), _`log()`)
    },
    "if(!(/a,b/.test(data) || valid)){log();}if(!(f(data, schema))){log();}",
  ],
  [
    "nil constants",
    (gen) => gen.code(_`f(${gen.const("x", nil, true)})`),
    "f();",
  ],
  [
    "comma lists and -1 in delimited slots",
    (gen) => {
      gen.code(_`f(${gen.const("args", _`${data}, ${schemaName}`, true)})`)
      gen.code(_`f(1, ${gen.const("args", _`${data}, ${schemaName}`, true)})`)
      gen.code(_`f(${gen.const("n", -1, true)})`)
    },
    "f(data, schema);f(1, data, schema);f(-1);",
  ],
]
for (const [name, build, expected] of codegenCases) {
  const gen = getGen()
  build(gen)
  gen.optimize()
  const out = gen.toString()
  console.log(`codegen | ${name} | ${out === expected ? "as expected" : `WRONG: ${out}`}`)
}
