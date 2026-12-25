"use strict"

const path = require("path")
const fs = require("fs")
const os = require("os")
const {spawnSync} = require("child_process")

const builds = path.resolve(__dirname, "../../../builds")
const [before, after] = process.argv.slice(2)

const shapes = {
  "properties, patternProperties, unevaluatedProperties": {
    type: "object",
    properties: {a: {type: "string"}, b: {type: "number"}},
    patternProperties: {"^x-": {type: "string"}},
    unevaluatedProperties: false,
  },
  "anyOf with patternProperties branches": {
    type: "object",
    anyOf: [
      {required: ["a"], properties: {a: {type: "string"}}, patternProperties: {"^x-": {type: "string"}}},
      {required: ["b"], properties: {b: {type: "number"}}, patternProperties: {"^y-": {type: "string"}}},
    ],
    unevaluatedProperties: false,
  },
  "$dynamicRef with unevaluatedProperties": {
    $id: "https://example.com/bench-dynamic-ref",
    $dynamicAnchor: "meta",
    type: "object",
    properties: {a: {type: "string"}, child: {$dynamicRef: "#meta", unevaluatedProperties: false}},
  },
  "$ref to the root with patternProperties": {
    type: "object",
    properties: {c: {$ref: "#/$defs/c"}},
    $defs: {c: {type: "object", $ref: "#", patternProperties: {"^x-": true}, unevaluatedProperties: false}},
  },
  "uniqueItems with string items": {type: "array", items: {type: "string"}, uniqueItems: true},
  "$ref to the root with properties": {
    type: "object",
    properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
    $defs: {c: {type: "object", $ref: "#", properties: {b: {type: "number"}}, unevaluatedProperties: false}},
  },
  "patternProperties after $ref to a compiled schema with anyOf": {
    type: "object",
    $ref: "#/$defs/c",
    patternProperties: {"^x-": true},
    unevaluatedProperties: false,
    $defs: {
      c: {
        type: "object",
        anyOf: [{required: ["a"], properties: {a: {$ref: "#/$defs/s"}}}, {required: ["b"], properties: {b: true}}],
      },
      s: {type: "string"},
    },
  },
  "$ref to the root with unevaluatedProperties (record line)": {
    type: "object",
    properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
    $defs: {c: {type: "object", $ref: "#", unevaluatedProperties: false}},
  },
  "anyOf with fixed properties": {
    type: "object",
    anyOf: [
      {required: ["a"], properties: {a: {type: "string"}, x0: {type: "string"}}},
      {required: ["b"], properties: {b: {type: "number"}, y0: {type: "string"}}},
    ],
    unevaluatedProperties: false,
  },
  "patternProperties after anyOf": {
    type: "object",
    anyOf: [
      {required: ["a"], properties: {a: {type: "string"}}},
      {required: ["b"], properties: {b: {type: "number"}}},
    ],
    patternProperties: {"^x-": {type: "string"}},
    unevaluatedProperties: false,
  },
  "unevaluatedItems after anyOf": {
    type: "array",
    anyOf: [{prefixItems: [{type: "number"}, {type: "number"}]}, {prefixItems: [{type: "string"}]}],
    unevaluatedItems: false,
  },
  "if/then/else in items": {
    type: "array",
    items: {
      type: "object",
      if: {properties: {t: {const: "a"}}, required: ["t"]},
      then: {properties: {t: true, a: {type: "number"}}},
      else: {properties: {t: true, b: {type: "string"}}},
      unevaluatedProperties: false,
    },
  },
  "oneOf in items": {
    type: "array",
    items: {
      oneOf: [
        {type: "object", required: ["a"], properties: {a: {type: "number"}}},
        {type: "object", required: ["b"], properties: {b: {type: "string"}}},
      ],
    },
  },
  "dependentSchemas in items": {
    type: "array",
    items: {
      type: "object",
      dependentSchemas: {d: {properties: {d: true, a: true}}},
      unevaluatedProperties: false,
    },
  },
  "discriminator in items": {
    type: "array",
    items: {
      type: "object",
      allOf: [
        {
          type: "object",
          discriminator: {propertyName: "kind"},
          required: ["kind"],
          oneOf: [
            {properties: {kind: {const: "a"}, a: true}},
            {properties: {kind: {const: "b"}, b: true}},
          ],
        },
      ],
      unevaluatedProperties: false,
    },
  },
}

function code(build, schema) {
  try {
    const Ajv2020 = require(path.join(builds, build, "dist/2020")).default
    const standaloneCode = require(path.join(builds, build, "dist/standalone")).default
    const ajv = new Ajv2020({discriminator: true, logger: false, code: {source: true, lines: true}})
    return standaloneCode(ajv, ajv.compile(schema))
  } catch (e) {
    return `error: ${e.message}\n`
  }
}

for (const [name, schema] of Object.entries(shapes)) {
  const a = path.join(os.tmpdir(), "before.js")
  const b = path.join(os.tmpdir(), "after.js")
  fs.writeFileSync(a, code(before, schema))
  fs.writeFileSync(b, code(after, schema))
  const diff = spawnSync("diff", ["-U3", a, b], {encoding: "utf8"}).stdout
  console.log(`## ${name}: ${before} -> ${after}`)
  console.log(JSON.stringify(schema))
  console.log(diff ? diff.split("\n").slice(2).join("\n") : "identical")
}
