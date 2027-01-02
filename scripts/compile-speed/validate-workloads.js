"use strict"

const path = require("path")

const fixture = (name) => require(path.join(__dirname, "fixtures", name))
const range = (n, f) => Array.from({length: n}, (_, i) => f(i))

const META07 = "http://json-schema.org/draft-07/schema"
const META2020 = "https://json-schema.org/draft/2020-12/schema"

const addressSchemas = [
  {$id: "country", type: "string", minLength: 2},
  {
    $id: "address",
    type: "object",
    properties: {city: {type: "string"}, country: {$ref: "country"}},
  },
]
const invalidAddress = () => ({city: 1, country: "ES"})
const validAddress = () => ({city: "Barcelona", country: "ES"})

const itemSchemas = [
  {$id: "num", type: "number"},
  {$id: "item", type: "object", properties: {a: {type: "string"}, b: {$ref: "num"}}},
]
const names = {
  plain: (i) => `key${i}`,
  slash: (i) => `key/${i}`,
  tilde: (i) => `key~${i}`,
  both: (i) => `key~/${i}`,
}
const map = (n, name, value) => Object.fromEntries(range(n, (i) => [names[name](i), value(i)]))

function smallSchema() {
  return {
    $id: "https://example.com/small",
    type: "object",
    properties: {
      id: {type: "integer", minimum: 1},
      name: {type: "string", minLength: 1, maxLength: 100},
      tags: {type: "array", items: {type: "string"}, uniqueItems: true},
      status: {enum: ["active", "inactive"]},
    },
    required: ["id", "name"],
    additionalProperties: false,
  }
}

function largeSchema() {
  const definitions = {}
  for (let i = 0; i < 100; i++) {
    definitions[`Item${i}`] = {
      type: "object",
      required: ["id", "name"],
      properties: {
        id: {type: "integer", minimum: 1},
        name: {$ref: "#/definitions/Name"},
        tags: {type: "array", items: {type: "string"}, maxItems: 10, uniqueItems: true},
        status: {type: "string", enum: ["active", "inactive"]},
        parent: {$ref: `#/definitions/Item${Math.max(0, i - 1)}`},
        "a/b": {type: "string"},
      },
      additionalProperties: false,
    }
  }
  definitions.Name = {type: "string", minLength: 1, maxLength: 64}
  return {
    $id: "https://example.com/large",
    type: "object",
    properties: {items: {type: "array", items: {$ref: "#/definitions/Item99"}}},
    definitions,
  }
}

function failsKeyword(ajv) {
  ajv.addKeyword({
    keyword: "fails",
    validate: function fails() {
      fails.errors = [{keyword: "fails", message: "always fails", params: {}}]
      return false
    },
  })
}

const openapi = {
  cls: "2020",
  opts: {validateFormats: false, strict: false},
  schema: () => fixture("openapi-schema-current.json"),
  data: () => require("./openapi-document"),
  valid: true,
}

const workloads = {}

for (const n of [1, 10, 100, 1000, 10000]) {
  workloads[`items $ref, allErrors, ${n} invalid`] = {
    pr: [2813],
    cls: "ajv",
    opts: {allErrors: true},
    setup: (ajv) => ajv.addSchema(addressSchemas),
    schema: () => ({type: "array", items: {$ref: "address"}}),
    data: () => range(n, invalidAddress),
    valid: false,
  }
}
for (const n of [10, 1000]) {
  workloads[`contains $ref, no match in ${n}`] = {
    pr: [2813],
    cls: "ajv",
    opts: {},
    setup: (ajv) => ajv.addSchema(addressSchemas),
    schema: () => ({type: "array", contains: {$ref: "address"}}),
    data: () => range(n, invalidAddress),
    valid: false,
  }
}
for (const [label, opts] of [
  ["default", {}],
  ["allErrors", {allErrors: true}],
]) {
  workloads[`items $ref, ${label}, 1000 valid`] = {
    pr: [2813],
    cls: "ajv",
    opts,
    setup: (ajv) => ajv.addSchema(addressSchemas),
    schema: () => ({type: "array", items: {$ref: "address"}}),
    data: () => range(1000, validAddress),
    valid: true,
  }
}
for (const [label, opts] of [
  ["default", {}],
  ["allErrors", {allErrors: true}],
]) {
  workloads[`user keyword, ${label}, 1 invalid`] = {
    pr: [2813],
    inProcess: true,
    cls: "ajv",
    opts,
    setup: failsKeyword,
    schema: () => ({type: "array", items: {fails: true}}),
    data: () => range(1, (i) => i),
    valid: false,
  }
  workloads[`items $ref, ${label}, first of 2 invalid`] = {
    pr: [2813],
    cls: "ajv",
    opts,
    setup: (ajv) => ajv.addSchema(addressSchemas),
    schema: () => ({type: "array", items: {$ref: "address"}}),
    data: () => [invalidAddress(0), validAddress(1)],
    valid: false,
  }
}
const uniqueLengths = {
  number: [2, 5, 10, 15, 20, 21, 25, 30, 50, 100],
  string: [2, 3, 4, 5, 6, 8, 10, 20, 100],
  "parsed string": [2, 3, 4, 5, 6, 8, 10, 20, 100],
}
for (const [kind, lengths] of Object.entries(uniqueLengths)) {
  const type = kind === "number" ? "number" : "string"
  for (const n of lengths) {
    const items = () => range(n, (i) => (type === "number" ? i : `s${i}`))
    workloads[`uniqueItems, ${n} ${kind}s`] = {
      pr: [9001],
      cls: "ajv",
      opts: {},
      schema: () => ({type: "array", items: {type}, uniqueItems: true}),
      data: kind === "parsed string" ? () => JSON.parse(JSON.stringify(items())) : items,
      valid: true,
    }
  }
}
workloads["user keyword with errors, allErrors, 100 items"] = {
  pr: [2813],
  inProcess: true,
  cls: "ajv",
  opts: {allErrors: true},
  setup: failsKeyword,
  schema: () => ({type: "array", items: {fails: true}}),
  data: () => range(100, (i) => i),
  valid: false,
}
workloads["2020-12 meta-schema, OpenAPI schema"] = {
  pr: [2813],
  cls: "2020",
  opts: {validateFormats: false},
  meta: META2020,
  data: () => fixture("openapi-schema-current.json"),
  valid: true,
}
workloads["OpenAPI 3.1 document, compiled in process"] = {...openapi, inProcess: true, pr: [2813, 2815]}
workloads["refs07 document, 20 items"] = {
  pr: [2813, 2815],
  cls: "ajv",
  opts: {validateFormats: false},
  schema: () => require("./workloads").refs07(),
  data: () => require("./workloads").validation.refs07.data,
  valid: true,
}

for (const keyword of ["additionalProperties", "patternProperties"]) {
  for (const n of [10, 50]) {
    for (const name of Object.keys(names)) {
      workloads[`${keyword} $ref, ${n} keys, ${name}`] = {
        pr: [2815],
        cls: "ajv",
        opts: {},
        setup: (ajv) => ajv.addSchema(itemSchemas),
        schema: () =>
          keyword === "additionalProperties"
            ? {type: "object", additionalProperties: {$ref: "item"}}
            : {type: "object", patternProperties: {"^": {$ref: "item"}}},
        data: () => map(n, name, (i) => ({a: "x", b: i})),
        valid: true,
      }
    }
  }
}
workloads["draft-07 meta-schema, small schema"] = {
  pr: [2815],
  cls: "ajv",
  opts: {},
  meta: META07,
  data: smallSchema,
  valid: true,
}
workloads["draft-07 meta-schema, large schema"] = {
  pr: [2815],
  cls: "ajv",
  opts: {},
  meta: META07,
  data: largeSchema,
  valid: true,
}
workloads["allErrors, 50 invalid properties, no $ref"] = {
  pr: [2815],
  cls: "ajv",
  opts: {allErrors: true},
  schema: () => ({type: "object", additionalProperties: {type: "number"}}),
  data: () => map(50, "plain", () => "x"),
  valid: false,
}
workloads["additionalProperties inlined, 50 keys"] = {
  pr: [2815],
  cls: "ajv",
  opts: {},
  schema: () => ({
    type: "object",
    additionalProperties: {type: "object", properties: {a: {type: "string"}, b: {type: "number"}}},
  }),
  data: () => map(50, "plain", (i) => ({a: "x", b: i})),
  valid: true,
}

module.exports = {workloads, META07, META2020}
