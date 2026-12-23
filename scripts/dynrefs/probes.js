"use strict"

const path = require("path")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const configs = [
  ["master", "m", false],
  ["jason", "j", true],
  ["head", "h", true],
]

const recursiveRoot = {
  $recursiveAnchor: true,
  type: "object",
  properties: {child: {$recursiveRef: "#"}},
}

const probes = {
  "anonymous root $recursiveRef '#', addUsedSchema: false: {child: {}} (expected true)"(lib, opts) {
    const ajv = new lib.Ajv2019({...opts, addUsedSchema: false})
    return ajv.compile(recursiveRoot)({child: {}})
  },
  "anonymous root $recursiveRef '#' compiled after another anonymous schema: {child: {}} (expected true)"(
    lib,
    opts
  ) {
    const ajv = new lib.Ajv2019(opts)
    ajv.addSchema(recursiveRoot)
    ajv.compile({type: "string"})
    return ajv.getSchema("")({child: {}})
  },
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
