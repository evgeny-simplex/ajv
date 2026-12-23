"use strict"

const keys = (prefix, n) => Object.fromEntries(Array.from({length: n}, (_, i) => [`${prefix}${i}`, "v"]))

exports.ajv = {
  staticPatterns: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, b: {type: "number"}},
      patternProperties: {"^x-": {type: "string"}},
      unevaluatedProperties: false,
    },
    cases: [
      [{a: "s", b: 1, ...keys("x-", 8)}, true],
      [{a: "s", z: 1}, false],
    ],
  },
  anyOfStatic: {
    schema: {
      type: "object",
      anyOf: [
        {required: ["a"], properties: {a: {type: "string"}, x0: {type: "string"}}},
        {required: ["b"], properties: {b: {type: "number"}, y0: {type: "string"}}},
      ],
      unevaluatedProperties: false,
    },
    cases: [
      [{b: 1, y0: "v"}, true],
      [{b: 1, z: 1}, false],
    ],
  },
  anyOfPatterns: {
    schema: {
      type: "object",
      anyOf: [
        {
          required: ["a"],
          properties: {a: {type: "string"}},
          patternProperties: {"^x-": {type: "string"}},
        },
        {
          required: ["b"],
          properties: {b: {type: "number"}},
          patternProperties: {"^y-": {type: "string"}},
        },
      ],
      unevaluatedProperties: false,
    },
    cases: [
      [{b: 1, ...keys("y-", 8)}, true],
      [{b: 1, z: 1}, false],
    ],
  },
  patternsAfterAnyOf: {
    schema: {
      type: "object",
      anyOf: [
        {required: ["a"], properties: {a: {type: "string"}}},
        {required: ["b"], properties: {b: {type: "number"}}},
      ],
      patternProperties: {"^x-": {type: "string"}},
      unevaluatedProperties: false,
    },
    cases: [
      [{b: 1, ...keys("x-", 8)}, true],
      [{b: 1, z: 1}, false],
    ],
  },
  itemsAfterAnyOf: {
    schema: {
      type: "array",
      anyOf: [
        {prefixItems: [{type: "number"}, {type: "number"}]},
        {prefixItems: [{type: "string"}]},
      ],
      unevaluatedItems: false,
    },
    cases: [
      [[1, 2], true],
      [[1, 2, 3], false],
    ],
  },
}
