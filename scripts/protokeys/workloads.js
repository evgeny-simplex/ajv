"use strict"

const copy = (x) => JSON.parse(JSON.stringify(x))
const keys = (prefix, n) => Object.fromEntries(Array.from({length: n}, (_, i) => [`${prefix}${i}`, "v"]))

const strings = Array.from({length: 100}, (_, i) => `item${i}`)
const numbers = Array.from({length: 100}, (_, i) => i * 7)
const objects = Array.from({length: 20}, (_, i) => ({id: i, name: `n${i}`, tags: ["a", "b", `t${i}`]}))
const constant = {a: 1, b: "x", c: [1, 2, 3], d: {e: true, f: null, g: {h: "i"}}}

const patternData = {a: "s", b: 1, ...keys("x-", 8)}
const anyOfData = {b: 1, ...keys("y-", 8)}

exports.formatVariants = {
  plain: (f) => f,
  dict: (f) => `Object.assign(Object.create(null), ${f})`,
  protoAssign: (f) => `Object.assign(Object.create(Object.create(null)), ${f})`,
  assignSetProto: (f) => `Object.setPrototypeOf(Object.assign({}, ${f}), null)`,
  spreadSetProto: (f) => `Object.setPrototypeOf({...${f}}, null)`,
}

function formatWorkload(formats) {
  return {
    schema: {
      type: "object",
      properties: {str: {type: "string", format: {$data: "1/strFormat"}}, strFormat: {type: "string"}},
    },
    cases: [
      [{str: "f81d4fae-7dec-11d0-a765-00a0c91e6bf6", strFormat: "uuid"}, true],
      [{str: "x", strFormat: "uuid"}, false],
    ],
    standalone: true,
    formats,
  }
}

exports.ajv = {
  unevaluatedPatterns: {
    schema: {
      type: "object",
      properties: {a: {type: "string"}, b: {type: "number"}},
      patternProperties: {"^x-": {type: "string"}},
      unevaluatedProperties: false,
    },
    cases: [
      [patternData, true],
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
      [anyOfData, true],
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
  uniquePrimitives: {
    schema: {type: "array", uniqueItems: true},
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
  formatDataStandalone: formatWorkload(),
  uniqueObjects: {
    schema: {type: "array", uniqueItems: true},
    cases: [
      [objects, true],
      [[...objects, copy(objects[3])], false],
    ],
  },
  uniqueObjectsArrays: {
    schema: {type: "array", uniqueItems: true},
    cases: [
      [objects.flatMap((o) => [o, o.tags]), true],
      [[...objects, copy(objects[3].tags), copy(objects[3].tags)], false],
    ],
  },
  enumObjects: {
    schema: {enum: objects.slice(0, 10)},
    cases: [
      [copy(objects[9]), true],
      [copy(objects[10]), false],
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

const create = {
  literal: "{}",
  create: "Object.create(null)",
  shared: "Object.create(proto)",
  fast: "Object.create(protoFast)",
}

const trackerCode = (variant) => `
  var props = ${create[variant]};
  props.a = true;
  props.b = true;
  for (var key in data) if (key.charCodeAt(0) === 120) props[key] = true;
  for (var key1 in data) if (!props[key1]) return false;
  return true;`

const uniqueCode = (variant) =>
  variant === "map"
    ? `
  var indices = new Map();
  for (var i = data.length; i--; ) {
    var item = data[i];
    if (typeof indices.get(item) == "number") return false;
    indices.set(item, i);
  }
  return true;`
    : `
  var indices = ${create[variant]};
  for (var i = data.length; i--; ) {
    var item = data[i];
    if (typeof indices[item] == "number") return false;
    indices[item] = i;
  }
  return true;`

exports.micro = {
  tracker: {data: patternData, code: trackerCode},
  uniqueStrings: {data: strings, code: uniqueCode},
  uniqueNumbers: {data: numbers, code: uniqueCode},
}

exports.microFunction = (workload, variant) => {
  const proto = Object.create(null)
  const protoFast = Object.setPrototypeOf({}, null)
  const body = exports.micro[workload].code(variant)
  return new Function("proto", "protoFast", `return function (data) {${body}}`)(proto, protoFast)
}
