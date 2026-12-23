"use strict"

const path = require("path")
const fs = require("fs")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const configs = [
  ["master", "m", false],
  ["jason", "j", true],
  ...(fs.existsSync(path.join(builds, "p")) ? [["p", "p", true]] : []),
  ["head", "h", true],
]

const roots = {
  "$recursiveRef '#'": ["Ajv2019", {$recursiveAnchor: true, properties: {child: {$recursiveRef: "#"}}}],
  "$ref '#'": ["Ajv2020", {properties: {child: {$ref: "#"}}}],
  "$dynamicRef '#'": ["Ajv2020", {properties: {child: {$dynamicRef: "#"}}}],
  "$dynamicRef to its root $dynamicAnchor": [
    "Ajv2020",
    {$dynamicAnchor: "node", properties: {child: {$dynamicRef: "#node"}}},
  ],
}

const rootProbes = {}
for (const [name, [cls, properties]] of Object.entries(roots)) {
  const schema = {type: "object", ...properties}
  const expected = ": {child: {}} (expected true)"
  rootProbes[`anonymous root ${name}, addUsedSchema: false${expected}`] = (lib, opts) =>
    new lib[cls]({...opts, addUsedSchema: false}).compile(schema)({child: {}})
  rootProbes[`anonymous root ${name} compiled after another anonymous schema${expected}`] = (lib, opts) => {
    const ajv = new lib[cls](opts)
    ajv.addSchema(schema)
    ajv.compile({type: "string"})
    return ajv.getSchema("")({child: {}})
  }
  rootProbes[`root with $id, ${name}, addUsedSchema: false${expected}`] = (lib, opts) =>
    new lib[cls]({...opts, addUsedSchema: false}).compile({$id: "https://example.com/root", ...schema})({
      child: {},
    })
}

const asyncSchemas = {
  "async root with $dynamicAnchor, no dynamic reference": ["Ajv2020", {$async: true, $dynamicAnchor: "a"}],
  "async root with $recursiveAnchor, no dynamic reference": ["Ajv2019", {$async: true, $recursiveAnchor: true}],
  "unreferenced async subschema with $dynamicAnchor": [
    "Ajv2020",
    {$defs: {x: {$async: true, $dynamicAnchor: "a"}}, type: "string"},
  ],
  "pointer $dynamicRef to an async subschema": [
    "Ajv2020",
    {$async: true, $defs: {x: {$async: true, type: "string"}}, $dynamicRef: "#/$defs/x"},
  ],
  "async root with $recursiveRef '#'": [
    "Ajv2019",
    {$async: true, properties: {child: {$recursiveRef: "#"}}},
  ],
}

const asyncProbes = {}
for (const [name, [cls, schema]] of Object.entries(asyncSchemas)) {
  asyncProbes[`${name}: compiles`] = (lib, opts) => typeof new lib[cls](opts).compile(schema)
}

const inliningProbes = {}
for (const inlineRefs of [true, false, 1]) {
  inliningProbes[`macro $dynamicRef in a target of another resource, inlineRefs ${inlineRefs}: ["a", 5] (expected [true,false])`] =
    (lib, opts) => {
      const ajv = new lib.Ajv2020({...opts, inlineRefs})
      ajv.addKeyword({keyword: "itemRef", macro: () => ({$dynamicRef: "#item"})})
      ajv.addSchema({
        $id: "https://example.com/lib",
        $defs: {item: {$dynamicAnchor: "item", type: "string"}, check: {itemRef: true}},
      })
      const v = ajv.compile({
        $id: "https://example.com/main",
        $defs: {item: {$anchor: "item", type: "number"}},
        $ref: "lib#/$defs/check",
      })
      return [v("a"), v(5)]
    }
  inliningProbes[`macro $ref in a target of another resource, inlineRefs ${inlineRefs}: ["a", 5] (expected [true,false])`] =
    (lib, opts) => {
      const ajv = new lib.Ajv2020({...opts, inlineRefs})
      ajv.addKeyword({keyword: "itemRef", macro: () => ({$ref: "#item"})})
      ajv.addSchema({
        $id: "https://example.com/lib",
        $defs: {item: {$anchor: "item", type: "string"}, check: {itemRef: true}},
      })
      const v = ajv.compile({
        $id: "https://example.com/main",
        $defs: {item: {$anchor: "item", type: "number"}},
        $ref: "lib#/$defs/check",
      })
      return [v("a"), v(5)]
    }
  inliningProbes[`custom keyword in a target of another resource, inlineRefs ${inlineRefs}: keys of dynamicAnchors`] =
    (lib, opts) => {
      const seen = []
      const ajv = new lib.Ajv2020({...opts, inlineRefs})
      ajv.addKeyword({
        keyword: "probeScope",
        schemaType: "boolean",
        validate(_schema, _data, _parent, cxt) {
          seen.push(Object.keys(cxt.dynamicAnchors))
          return true
        },
      })
      ajv.addSchema({$id: "https://example.com/other", $dynamicAnchor: "m", $defs: {leaf: {probeScope: true}}})
      ajv.compile({$id: "https://example.com/main", $ref: "other#/$defs/leaf"})({})
      return seen
    }
}

const probes = {
  ...rootProbes,
  ...asyncProbes,
  ...inliningProbes,
  "custom keyword in a $ref target of another resource with a dynamic anchor: keys of dynamicAnchors"(
    lib,
    opts
  ) {
    const seen = []
    const ajv = new lib.Ajv2020(opts)
    ajv.addKeyword({
      keyword: "probeScope",
      schemaType: "boolean",
      validate(_schema, _data, _parent, cxt) {
        seen.push(Object.keys(cxt.dynamicAnchors))
        return true
      },
    })
    ajv.addSchema({
      $id: "https://example.com/other",
      $dynamicAnchor: "m",
      $defs: {leaf: {probeScope: true}},
    })
    ajv.compile({$id: "https://example.com/main", $ref: "other#/$defs/leaf"})({})
    return seen
  },
  "$ref to an $anchor of the root schema: [[1]] (expected true)"(lib, opts) {
    const ajv = new lib.Ajv2020(opts)
    return ajv.compile({
      $anchor: "root",
      type: "array",
      items: {anyOf: [{type: "integer"}, {$ref: "#root"}]},
    })([[1]])
  },
  "duplicate $dynamicAnchor at the root and in $defs of one resource"(lib, opts) {
    const ajv = new lib.Ajv2020(opts)
    return ajv.compile({$dynamicAnchor: "a", $defs: {x: {$dynamicAnchor: "a", type: "string"}}})(1)
  },
  "duplicate $anchor at the root and in $defs of one resource"(lib, opts) {
    const ajv = new lib.Ajv2020(opts)
    return ajv.compile({$anchor: "a", $defs: {x: {$anchor: "a", type: "string"}}})(1)
  },
  "non-root $recursiveAnchor: {x: {y: 1, z: 2}} (2019-09 section 8.2.4.2.2 text: false)"(lib, opts) {
    const ajv = new lib.Ajv2019(opts)
    ajv.addSchema({
      $id: "https://example.com/b",
      $recursiveAnchor: true,
      anyOf: [{type: "integer"}, {type: "object", additionalProperties: {$recursiveRef: "#"}}],
    })
    const validate = ajv.compile({
      $id: "https://example.com/a",
      $defs: {s: {$recursiveAnchor: true, $ref: "b"}},
      $ref: "#/$defs/s",
      maxProperties: 1,
    })
    return validate({x: {y: 1, z: 2}})
  },
}

for (const [name, probe] of Object.entries(probes)) {
  console.log(name)
  for (const [build, dir, fullDynamicRefs] of configs) {
    const dist = (file) => require(path.join(builds, dir, "dist", file))
    const lib = {Ajv2019: dist("2019"), Ajv2020: dist("2020")}
    let result
    try {
      result = JSON.stringify(probe(lib, {strict: false, logger: false, fullDynamicRefs}))
    } catch (e) {
      result = `error: ${e.message}`
    }
    console.log(`  ${build} ${fullDynamicRefs ? "on" : "off"}: ${result}`)
  }
}
