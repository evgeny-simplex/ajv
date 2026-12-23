"use strict"
const path = require("path")

const probes = {
  "values {} with metadata union, data {}": (Ajv) =>
    new Ajv().compile({values: {}, metadata: {union: [{type: "string"}]}})({}),
  "values string with metadata union, data {}": (Ajv) =>
    new Ajv().compile({values: {type: "string"}, metadata: {union: [{type: "string"}]}})({}),
  "elements {} with metadata union, data []": (Ajv) =>
    new Ajv().compile({elements: {}, metadata: {union: [{type: "string"}]}})([]),
  "properties {} additionalProperties with metadata union, data {}": (Ajv) =>
    new Ajv().compile({
      properties: {},
      additionalProperties: true,
      metadata: {union: [{type: "string"}]},
    })({}),
  "compileParser properties {}": (Ajv) => typeof new Ajv().compileParser({properties: {}}),
  "compileParser properties {} additionalProperties": (Ajv) =>
    typeof new Ajv().compileParser({properties: {}, additionalProperties: true}),
  "compileSerializer properties {}": (Ajv) => new Ajv().compileSerializer({properties: {}})({}),
}

for (const dir of process.argv.slice(2)) {
  const Ajv = require(path.resolve(dir, "dist/jtd"))
  for (const name in probes) {
    let result
    try {
      result = JSON.stringify(probes[name](Ajv))
    } catch (e) {
      result = `throws ${e.message}`
    }
    console.log(`${dir} | ${name} | ${result}`)
  }
}
