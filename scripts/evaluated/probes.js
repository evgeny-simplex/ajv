"use strict"

const path = require("path")

const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."))
const Ajv2020 = require(path.join(root, "dist/2020")).default
const AjvPack = require(path.join(root, "dist/standalone/instance")).default

const optionSets = {
  default: {},
  es5: {code: {es5: true}},
  allErrors: {allErrors: true},
  standalone: {code: {source: true}},
}

const probes = [
  {
    name: "anyOf branch with properties fails, patternProperties follows",
    schema: {
      type: "object",
      anyOf: [{properties: {a: true}, required: ["a"]}, {required: ["b"]}],
      patternProperties: {"^x-": true},
    },
    steps: [[{b: 1, "x-1": 1}, true]],
  },
  {
    name: "anyOf branch with patternProperties fails, patternProperties follows",
    schema: {
      type: "object",
      anyOf: [{required: ["a"], patternProperties: {"^x-": true}}, {}],
      patternProperties: {"^y-": true},
      unevaluatedProperties: false,
    },
    steps: [[{"y-1": 1}, true]],
  },
  {
    name: "anyOf branch with additionalProperties passes, patternProperties follows",
    schema: {
      type: "object",
      anyOf: [{additionalProperties: {type: "number"}}, {required: ["b"]}],
      patternProperties: {"^y-": true},
    },
    steps: [[{"y-1": 1}, true]],
  },
  {
    name: "properties of a failed anyOf branch with a failing keyword after patternProperties",
    schema: {
      anyOf: [{patternProperties: {"^x-": true}, dependentRequired: {"x-1": ["z"]}}, true],
      unevaluatedProperties: false,
    },
    steps: [[{"x-1": 1}, false]],
  },
  {
    name: "properties of a failed anyOf branch with patternProperties",
    schema: {
      anyOf: [{required: ["a"], patternProperties: {"^x-": true}}, true],
      unevaluatedProperties: false,
    },
    steps: [[{"x-1": 1}, false]],
  },
  {
    name: "properties of $ref before anyOf when the second branch passes",
    schema: {
      type: "object",
      $ref: "#/$defs/parent",
      anyOf: [
        {required: ["a"], properties: {a: true}},
        {required: ["b"], properties: {b: true}},
      ],
      unevaluatedProperties: false,
      $defs: {parent: {properties: {p: true}}},
    },
    steps: [[{p: 1, b: 1}, true]],
  },
  {
    name: "properties before dependentSchemas when the first dependency is absent",
    schema: {
      type: "object",
      properties: {p: true},
      dependentSchemas: {a: {properties: {aa: true}}, p: {properties: {pp: true}}},
      unevaluatedProperties: false,
    },
    steps: [[{p: 1, pp: 1}, true]],
  },
  {
    name: "items of a passing anyOf branch with items",
    schema: {
      anyOf: [{items: {type: "string"}}, {prefixItems: [true]}],
      unevaluatedItems: false,
    },
    steps: [[["a", "b"], true]],
  },
  {
    name: "items of then when if fails",
    schema: {
      if: {type: "number"},
      then: {items: {type: "number"}},
      unevaluatedItems: false,
    },
    steps: [[[1], false]],
  },
  {
    name: "properties of a failed if",
    schema: {
      if: {patternProperties: {"^a": {type: "string"}}},
      else: {properties: {b: true}},
      unevaluatedProperties: false,
    },
    steps: [[{abcd: 1}, false]],
  },
  {
    name: "unevaluatedProperties after $dynamicRef, before and after patternProperties with $dynamicRef",
    schema: {
      $id: "https://example.com/probe-dynamic-ref",
      $dynamicAnchor: "meta",
      type: "object",
      properties: {
        a: true,
        c1: {$dynamicRef: "#meta", patternProperties: {"^y-": true}},
        c2: {$dynamicRef: "#meta", unevaluatedProperties: false},
      },
    },
    steps: [
      [{c2: {"y-1": 1}}, false],
      [{c1: {"y-1": 1}}, true],
      [{c2: {"y-1": 1}}, false],
    ],
  },
  {
    name: "unevaluatedProperties after $ref to the root, before and after properties with $ref",
    schema: {
      $id: "https://example.com/probe-root-ref",
      type: "object",
      properties: {
        a: {$ref: "#", properties: {extra: true}},
        b: {$ref: "#", unevaluatedProperties: false},
      },
    },
    steps: [
      [{b: {extra: 1}}, false],
      [{a: {}}, true],
      [{b: {extra: 1}}, false],
    ],
  },
  {
    name: "const after $dynamicRef",
    schema: {
      $id: "https://example.com/probe-dynamic-ref-const",
      $dynamicAnchor: "meta",
      properties: {c: {$dynamicRef: "#meta", const: 1}},
    },
    steps: [[{c: 2}, false]],
  },
]

let failures = 0
for (const probe of probes) {
  console.log(`\n${probe.name}`)
  for (const [setName, opts] of Object.entries(optionSets)) {
    const results = probe.steps.map(([data, expected]) => {
      try {
        const validate = getValidate(probe.schema, opts)
        const valid = validate(data)
        if (valid === expected) return "ok"
        failures++
        return `returned ${valid}, expected ${expected}`
      } catch (e) {
        failures++
        return `threw ${e.constructor.name}: ${e.message}`
      }
    })
    console.log(`  ${setName}: ${results.join("; ")}`)
  }
}
console.log(`\n${failures} unexpected results`)

function getValidate(schema, opts) {
  const key = JSON.stringify(opts)
  const cache = (getValidate.cache = getValidate.cache || new Map())
  const entry = cache.get(schema) || new Map()
  cache.set(schema, entry)
  if (!entry.has(key)) {
    const ajv = new Ajv2020({...opts, logger: false})
    entry.set(key, opts.code?.source ? new AjvPack(ajv).compile(schema) : ajv.compile(schema))
  }
  return entry.get(key)
}
