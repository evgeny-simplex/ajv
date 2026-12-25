"use strict"

const copy = (x) => JSON.parse(JSON.stringify(x))
const keys = (prefix, n) => Object.fromEntries(Array.from({length: n}, (_, i) => [`${prefix}${i}`, "v"]))

const strings = Array.from({length: 100}, (_, i) => `item${i}`)
const numbers = Array.from({length: 100}, (_, i) => i * 7)
const constant = {a: 1, b: "x", c: [1, 2, 3], d: {e: true, f: null, g: {h: "i"}}}

exports.ajv = {
  unevaluatedPatterns: {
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
  unevaluatedAnyOf: {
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
  uniqueStrings: {
    schema: {type: "array", items: {type: "string"}, uniqueItems: true},
    cases: [
      [strings, true],
      [["a", "b", "a"], false],
    ],
  },
  uniqueStrings5: {
    schema: {type: "array", items: {type: "string"}, uniqueItems: true},
    cases: [
      [strings.slice(0, 5), true],
      [["a", "b", "a"], false],
    ],
  },
  uniqueNumbers: {
    schema: {type: "array", items: {type: "integer"}, uniqueItems: true},
    cases: [
      [numbers, true],
      [[1, 2, 1], false],
    ],
  },
  uniqueStringsNumbers: {
    schema: {type: "array", items: {type: ["string", "number"]}, uniqueItems: true},
    cases: [
      [[...strings.slice(0, 50), ...numbers.slice(0, 50)], true],
      [["a", 1, "a"], false],
    ],
  },
  refRecursive: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
      $defs: {c: {type: "object", $ref: "#", unevaluatedProperties: false}},
    },
    cases: [
      [{a: "x", child: {a: "y", child: {a: "z", child: {a: "w"}}}}, true],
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
      [{a: "x", child: {a: "y", child: {a: "z", child: {a: "w"}}}}, true],
      [{child: {z: 1}}, false],
    ],
  },
  refDynamicProps: {
    schema: {
      type: "object",
      $ref: "#/$defs/base",
      properties: {b: true},
      unevaluatedProperties: false,
      $defs: {
        base: {
          type: "object",
          properties: {a: {$ref: "#/$defs/s"}},
          patternProperties: {"^x-": true},
        },
        s: {type: "string"},
      },
    },
    cases: [
      [{a: "x", b: 1, "x-1": 1, "x-2": 2}, true],
      [{a: "x", z: 1}, false],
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
      [{a: "x", child: {a: "y", b: 1, child: {a: "z", b: 2, child: {a: "w", b: 3}}}}, true],
      [{child: {z: 1}}, false],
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
  constObject: {
    schema: {const: constant},
    cases: [
      [copy(constant), true],
      [{...copy(constant), a: 2}, false],
    ],
  },
}

const benchSchemas = Object.fromEntries(Object.entries(exports.ajv).map(([name, {schema}]) => [name, schema]))

exports.ajv.metaSchema = {
  meta: true,
  cases: [
    [{$id: "https://example.com/bench-meta", $defs: benchSchemas}, true],
    [{type: 1}, false],
  ],
}

exports.ajv.metaSchema2019 = {
  meta: "2019",
  cases: exports.ajv.metaSchema.cases,
}

exports.ajv.refRecursivePatterns = {
  schema: {
    type: "object",
    properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
    $defs: {
      c: {type: "object", $ref: "#", patternProperties: {"^x-": true}, unevaluatedProperties: false},
    },
  },
  cases: [
    [{a: "x", child: {a: "y", "x-1": 1, child: {a: "z", "x-2": 2, child: {a: "w", "x-3": 3}}}}, true],
    [{child: {z: 1}}, false],
  ],
}

exports.ajv.refRecursiveExposed = {
  schema: {
    type: "object",
    properties: {a: {type: "string"}, child: {$ref: "#/$defs/c"}},
    $defs: {
      c: {type: "object", allOf: [{$ref: "#/$defs/d"}], unevaluatedProperties: false},
      d: {$ref: "#", properties: {b: {type: "number"}}},
    },
  },
  cases: [
    [{a: "x", child: {a: "y", b: 1, child: {a: "z", b: 2, child: {a: "w", b: 3}}}}, true],
    [{child: {z: 1}}, false],
  ],
}
