"use strict"

const path = require("path")
const workloads = require("./workloads")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const names = ["a1", "a2", "pr", "once"]
const libs = Object.fromEntries(names.map((b) => [b, require(path.join(builds, b, "dist", "jtd"))]))

const parser = (b, schema) => new libs[b]({code: {lines: true}}).compileParser(schema)

console.log("generated parser code compared with a1:")
for (const w in workloads) {
  const base = String(parser("a1", workloads[w].schema))
  const same = names.map((b) => `${b}: ${String(parser(b, workloads[w].schema)) === base ? "identical" : "different"}`)
  console.log(`  ${w}: ${same.join(", ")}`)
}

for (const b of ["a1", "pr", "once"]) {
  console.log(`\n${b}, parser for {values: {type: "string"}}:`)
  console.log(String(parser(b, {values: {type: "string"}})))
}

const cases = [
  [{values: {}}, '{"__proto__": {"injected": true}, "name": "Alice"}'],
  [{values: {}}, '{"name": "Alice", "__proto__": null}'],
  [{values: {type: "string"}}, '{"__proto__": "text", "name": "Alice"}'],
  [{properties: {name: {type: "string"}}, additionalProperties: true}, '{"name": "Alice", "__proto__": {"injected": true}}'],
  [{properties: {name: {type: "string"}}, additionalProperties: true}, '{"__proto__": 1, "name": "Alice"}'],
]

function describe(res, parse) {
  if (typeof res != "object" || res === null) {
    return JSON.stringify({result: res, message: parse && parse.message})
  }
  return JSON.stringify({
    prototypeIsObjectPrototype: Object.getPrototypeOf(res) === Object.prototype,
    ownKeys: Reflect.ownKeys(res),
    ownProto: Object.prototype.hasOwnProperty.call(res, "__proto__")
      ? Object.getOwnPropertyDescriptor(res, "__proto__").value
      : "(none)",
    injectedInResult: "injected" in res,
  })
}

console.log("\nparsed objects with a __proto__ key:")
for (const [schema, json] of cases) {
  console.log(`  ${JSON.stringify(schema)} ${json}`)
  console.log(`    JSON.parse ${describe(JSON.parse(json))}`)
  for (const b of names) {
    const parse = parser(b, schema)
    console.log(`    ${b.padEnd(10)} ${describe(parse(json), parse)}`)
  }
}
