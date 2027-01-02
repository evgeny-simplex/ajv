"use strict"

const keys = (prefix, n) => Object.fromEntries(Array.from({length: n}, (_, i) => [`${prefix}${i}`, "v"]))
const without = (schema, keyword) => {
  const {[keyword]: _, ...rest} = schema
  return rest
}
const items = (n, even, odd) => Array.from({length: n}, (_, i) => (i % 2 ? odd(i) : even(i)))
const record = {
  type: "object",
  required: ["id", "name"],
  properties: {id: {type: "integer", minimum: 0}, name: {type: "string", minLength: 1}},
}
const counting = (limits, n, contains = {type: "string"}, item = (i) => `s${i}`) => ({
  schema: {type: "array", prefixItems: [true], contains, ...limits, unevaluatedItems: contains},
  cases: [
    [[1, ...Array.from({length: n}, (_, i) => item(i))], true],
    [[1, 2], false],
  ],
})
const countingRecords = (limits, n) => counting(limits, n, record, (i) => ({id: i, name: `n${i}`}))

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
const ifThenData = items(20, (i) => ({t: "a", a: i}), () => ({t: "b", b: "s"}))

const propertyBranches = [
  {type: "object", required: ["a"], properties: {a: {type: "number"}}},
  {type: "object", required: ["b"], properties: {b: {type: "string"}}},
]
const branchData = items(20, (i) => ({a: i}), () => ({b: "s"}))

const discriminatorItem = {
  type: "object",
  discriminator: {propertyName: "kind"},
  required: ["kind"],
  oneOf: [
    {properties: {kind: {const: "a"}, a: {type: "number"}}},
    {properties: {kind: {const: "b"}, b: {type: "string"}}},
  ],
}
const kindData = items(20, (i) => ({kind: "a", a: i}), () => ({kind: "b", b: "s"}))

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

const tree = (extra) => ({a: "x", ...extra(1), child: {a: "y", ...extra(2), child: {a: "z", ...extra(3)}}})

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
  refBeforeAnyOf: {
    schema: {
      type: "object",
      $ref: "#/$defs/parent",
      anyOf: [
        {required: ["a"], properties: {a: {type: "string"}}},
        {required: ["b"], properties: {b: {type: "number"}}},
      ],
      unevaluatedProperties: false,
      $defs: {parent: {properties: {p: {type: "string"}}}},
    },
    cases: [
      [{p: "x", a: "s"}, true],
      [{p: "x", a: "s", z: 1}, false],
    ],
  },
  dependentSchemasStatic: {
    schema: {
      type: "object",
      properties: {p: {type: "number"}, a: true},
      dependentSchemas: {a: {properties: {aa: true}}, p: {properties: {pp: true}}},
      unevaluatedProperties: false,
    },
    cases: [
      [{a: 1, aa: 1, p: 1, pp: 1}, true],
      [{a: 1, p: 1, z: 1}, false],
    ],
  },
  ifThenAfterAllOf: {
    schema: {
      type: "object",
      allOf: [{properties: {p: {type: "string"}}}],
      if: {required: ["k"]},
      then: {properties: {k: {type: "number"}}},
      else: {properties: {e: {type: "number"}}},
      unevaluatedProperties: false,
    },
    cases: [
      [{p: "x", k: 1}, true],
      [{p: "x", z: 1}, false],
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
    schema: {type: "array", items: {oneOf: propertyBranches}},
    cases: [
      [branchData, true],
      [[{c: 1}], false],
    ],
  },
  anyOfItemsPlain: {
    schema: {type: "array", items: {anyOf: propertyBranches}},
    cases: [
      [branchData, true],
      [[{c: 1}], false],
    ],
  },
  dependentSchemasItemsPlain: {
    schema: {
      type: "array",
      items: {type: "object", dependentSchemas: {d: {properties: {d: true, a: {type: "number"}}}}},
    },
    cases: [
      [items(20, (i) => ({d: 1, a: i}), () => ({b: 1})), true],
      [[{d: 1, a: "x"}], false],
    ],
  },
  discriminatorItemsPlain: {
    options: {discriminator: true},
    schema: {type: "array", items: discriminatorItem},
    cases: [
      [kindData, true],
      [[{kind: "a", a: "x"}], false],
    ],
  },
  anyOfRootPlain: {
    schema: {type: "object", anyOf: propertyBranches},
    cases: [
      [{b: "s"}, true],
      [{c: 1}, false],
    ],
  },
  ifThenRootPlain: {
    schema: without(ifThenItem, "unevaluatedProperties"),
    cases: [
      [{t: "b", b: "s"}, true],
      [{t: "b", b: 1}, false],
    ],
  },
  metaValidate: {
    meta: true,
    cases: [
      [metaData, true],
      [{...metaData, dependencies: {a: 1}}, false],
    ],
  },
  refRecursive: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
      $defs: {c: {type: "object", $ref: "#", unevaluatedProperties: false}},
    },
    cases: [
      [tree(() => ({})), true],
      [{child: {z: 1}}, false],
    ],
  },
  refDynamic: {
    schema: {
      $id: "https://example.com/bench-dynamic-ref",
      $dynamicAnchor: "meta",
      type: "object",
      properties: {a: {type: "string"}, child: {$dynamicRef: "#meta", unevaluatedProperties: false}},
    },
    cases: [
      [tree(() => ({})), true],
      [{child: {z: 1}}, false],
    ],
  },
  refDynamicProps: {
    schema: {
      $id: "https://example.com/bench-dynamic-ref-props",
      $dynamicAnchor: "meta",
      type: "object",
      properties: {
        a: {type: "string"},
        child: {$dynamicRef: "#meta", properties: {b: {type: "number"}}, unevaluatedProperties: false},
      },
    },
    cases: [
      [tree((i) => (i > 1 ? {b: i} : {})), true],
      [{child: {z: 1}}, false],
    ],
  },
  refRecursiveProps: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
      $defs: {
        c: {type: "object", $ref: "#", properties: {b: {type: "number"}}, unevaluatedProperties: false},
      },
    },
    cases: [
      [tree((i) => (i > 1 ? {b: i} : {})), true],
      [{child: {z: 1}}, false],
    ],
  },
  refRecursivePatterns: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
      $defs: {
        c: {type: "object", $ref: "#", patternProperties: {"^x-": true}, unevaluatedProperties: false},
      },
    },
    cases: [
      [tree((i) => (i > 1 ? {[`x-${i}`]: i} : {})), true],
      [{child: {z: 1}}, false],
    ],
  },
  refRecursiveExposed: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
      $defs: {
        c: {type: "object", allOf: [{$ref: "#/$defs/d"}], unevaluatedProperties: false},
        d: {$ref: "#", properties: {b: {type: "number"}}},
      },
    },
    cases: [
      [tree((i) => (i > 1 ? {b: i} : {})), true],
      [{child: {z: 1}}, false],
    ],
  },
  containsPlain: {
    schema: {type: "array", contains: {type: "string"}},
    cases: [
      [[1, "a", ...Array.from({length: 18}, (_, i) => i)], true],
      [[1, 2], false],
    ],
  },
  containsItemsPlain: {
    schema: {type: "array", items: {type: "array", contains: {const: "x"}}},
    cases: [
      [Array.from({length: 20}, () => [1, "x", 2]), true],
      [[[1]], false],
    ],
  },
  containsUnevaluated: {
    schema: {type: "array", prefixItems: [true], contains: {type: "string"}, unevaluatedItems: false},
    cases: [
      [[1, "a", "b", "c"], true],
      [[1], false],
    ],
  },
  containsAllOfUnevaluated: {
    schema: {
      type: "array",
      allOf: [{contains: {multipleOf: 2}}, {contains: {multipleOf: 3}}],
      unevaluatedItems: {multipleOf: 5},
    },
    cases: [
      [[2, 3, 4, 5, 6], true],
      [[1], false],
    ],
  },
  containsOnlyUnevaluated: {
    schema: {type: "array", contains: {type: "string"}, unevaluatedItems: {type: "number"}},
    cases: [
      [[1, "a", 2, "b"], true],
      [[1, null], false],
    ],
  },
  containsLongUnevaluated: {
    schema: {
      type: "array",
      prefixItems: [true],
      contains: {type: "string"},
      unevaluatedItems: {type: "string"},
    },
    cases: [
      [[1, ...Array.from({length: 20}, (_, i) => `s${i}`)], true],
      [[1, 2], false],
    ],
  },
  containsLong100Unevaluated: {
    schema: {
      type: "array",
      prefixItems: [true],
      contains: {type: "string"},
      unevaluatedItems: {type: "string"},
    },
    cases: [
      [[1, ...Array.from({length: 100}, (_, i) => `s${i}`)], true],
      [[1, 2], false],
    ],
  },
  containsLong1000Unevaluated: {
    schema: {
      type: "array",
      prefixItems: [true],
      contains: {type: "string"},
      unevaluatedItems: {type: "string"},
    },
    cases: [
      [[1, ...Array.from({length: 1000}, (_, i) => `s${i}`)], true],
      [[1, 2], false],
    ],
  },
  containsMin2x5: counting({minContains: 2}, 5),
  containsMin2x20: counting({minContains: 2}, 20),
  containsMin2x100: counting({minContains: 2}, 100),
  containsMaxx5: counting({maxContains: 10}, 5),
  containsMaxx20: counting({maxContains: 25}, 20),
  containsMaxx100: counting({maxContains: 105}, 100),
  containsMin2Recordsx20: countingRecords({minContains: 2}, 20),
  containsMin2Recordsx100: countingRecords({minContains: 2}, 100),
  containsMaxRecordsx20: countingRecords({maxContains: 25}, 20),
  containsMaxRecordsx100: countingRecords({maxContains: 105}, 100),
  loneIf: {
    schema: {type: "object", if: {properties: {a: {type: "string"}}, required: ["a"]}},
    cases: [
      [{a: "x", b: 1}, true],
      [1, false],
    ],
  },
  loneIfItems: {
    schema: {type: "array", items: {if: {prefixItems: [{const: "a"}]}}},
    cases: [
      [[["a"], ["b"]], true],
      [1, false],
    ],
  },
  containsAnyOfUnevaluated: {
    schema: {
      type: "array",
      anyOf: [{contains: {type: "string"}}, {prefixItems: [true]}],
      unevaluatedItems: false,
    },
    cases: [
      [[1, "a", "b", "c"], true],
      [[1, 2], false],
    ],
  },
  refPatterns: {
    schema: {
      type: "object",
      $ref: "#/$defs/c",
      patternProperties: {"^x-": true},
      unevaluatedProperties: false,
      $defs: {
        c: {
          type: "object",
          anyOf: [
            {required: ["a"], properties: {a: {$ref: "#/$defs/s"}}},
            {required: ["b"], properties: {b: true}},
          ],
        },
        s: {type: "string"},
      },
    },
    cases: [
      [{a: "s", ...keys("x-", 8)}, true],
      [{a: "s", z: 1}, false],
    ],
  },
}
