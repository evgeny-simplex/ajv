"use strict"

const path = require("path")

const builds = path.resolve(__dirname, "../../../builds")

const cases = [
  {
    name: "issue 2818 example",
    opts: {},
    refs: [
      {
        $id: "pkg",
        type: "object",
        properties: {
          version: {type: "string"},
          dependencies: {type: "object", additionalProperties: {$ref: "#"}},
        },
      },
    ],
    schema: {type: "object", additionalProperties: {$ref: "pkg"}},
  },
  {
    name: "additionalProperties with removeAdditional failing",
    opts: {removeAdditional: "failing"},
    refs: [],
    schema: {type: "object", additionalProperties: {type: "number"}},
  },
  {
    name: "propertyNames and patternProperties",
    opts: {allErrors: true},
    refs: [],
    schema: {type: "object", propertyNames: {maxLength: 3}, patternProperties: {"^a": {type: "number"}}},
  },
]

for (const c of cases) {
  for (const build of process.argv.slice(2)) {
    const Ajv = require(path.join(builds, build, "dist/ajv")).default
    const standalone = require(path.join(builds, build, "dist/standalone")).default
    const ajv = new Ajv({...c.opts, code: {source: true, lines: true}})
    for (const r of c.refs) ajv.addSchema(r)
    const v = ajv.compile(c.schema)
    console.log(`=== ${c.name}, ${build}, options ${JSON.stringify(c.opts)}`)
    console.log(standalone(ajv, v))
  }
}
