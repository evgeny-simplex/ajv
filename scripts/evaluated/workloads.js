"use strict"

const keys = (prefix, n) => Object.fromEntries(Array.from({length: n}, (_, i) => [`${prefix}${i}`, "v"]))
const without = (schema, keyword) => {
  const {[keyword]: _, ...rest} = schema
  return rest
}

const anyOfRefs = {
  type: "object",
  anyOf: [{$ref: "#/$defs/a"}, {$ref: "#/$defs/b"}],
  unevaluatedProperties: false,
  $defs: {
    a: {
      type: "object",
      required: ["a"],
      properties: {a: {$ref: "#/$defs/s"}},
      patternProperties: {"^x-": true},
    },
    b: {
      type: "object",
      required: ["b"],
      properties: {b: {$ref: "#/$defs/s"}},
      patternProperties: {"^y-": true},
    },
    s: {type: "string"},
  },
}

const ifThenItem = {
  type: "object",
  if: {properties: {t: {const: "a"}}, required: ["t"]},
  then: {properties: {t: true, a: {type: "number"}}},
  else: {properties: {t: true, b: {type: "string"}}},
  unevaluatedProperties: false,
}
const ifThenData = Array.from({length: 20}, (_, i) => (i % 2 ? {t: "b", b: "s"} : {t: "a", a: i}))

const oneOfItem = {
  oneOf: [
    {type: "object", required: ["a"], properties: {a: {type: "number"}}},
    {type: "object", required: ["b"], properties: {b: {type: "string"}}},
  ],
}
const oneOfData = Array.from({length: 20}, (_, i) => (i % 2 ? {b: "s"} : {a: i}))

const metaData = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  properties: {
    a: {type: "string", minLength: 1},
    b: {anyOf: [{type: "number"}, {type: "null"}]},
    c: {type: "array", items: {$ref: "#/$defs/c"}},
  },
  dependencies: {a: ["b"], c: {properties: {d: {type: "string"}}}},
  dependentSchemas: {b: {required: ["a"]}},
  if: {properties: {a: {const: "x"}}},
  then: {required: ["c"]},
  $defs: {c: {type: "object", properties: {e: {enum: [1, 2, 3]}}}},
}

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
  anyOfRefs: {
    schema: anyOfRefs,
    cases: [
      [{b: "v", ...keys("y-", 4)}, true],
      [{b: "v", z: 1}, false],
    ],
  },
  anyOfRefsPlain: {
    schema: without(anyOfRefs, "unevaluatedProperties"),
    cases: [
      [{b: "v", ...keys("y-", 4)}, true],
      [{z: 1}, false],
    ],
  },
  ifThenItems: {
    schema: {type: "array", items: ifThenItem},
    cases: [
      [ifThenData, true],
      [[{t: "b", a: 1}], false],
    ],
  },
  ifThenItemsPlain: {
    schema: {type: "array", items: without(ifThenItem, "unevaluatedProperties")},
    cases: [
      [ifThenData, true],
      [[{t: "b", b: 1}], false],
    ],
  },
  oneOfItemsPlain: {
    schema: {type: "array", items: oneOfItem},
    cases: [
      [oneOfData, true],
      [[{c: 1}], false],
    ],
  },
  metaValidate: {
    meta: true,
    cases: [
      [metaData, true],
      [{...metaData, dependencies: {a: 1}}, false],
    ],
  },
}
