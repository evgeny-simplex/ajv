"use strict"

const path = require("path")
const fs = require("fs")

const root = path.resolve(__dirname, "../..")
const fixture = (name) => require(path.join(__dirname, "fixtures", name))

const formats = {
  "uri-reference": /^\S*$/,
  uri: /^[a-z][a-z0-9+.-]*:\S*$/i,
  email: /^[^@\s]+@[^@\s]+$/,
  "media-range": /^\S+\/\S+$/,
  "date-time": /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(z|[+-]\d\d:\d\d)$/i,
}

const META07 = "http://json-schema.org/draft-07/schema"
const META2020 = "https://json-schema.org/draft/2020-12/schema"

function smallObject(i) {
  const props = {
    id: {type: "integer", minimum: 1},
    name: {type: "string", minLength: 1, maxLength: 100},
    email: {type: "string", format: "email"},
    created: {type: "string", format: "date-time"},
    tags: {type: "array", items: {type: "string"}, uniqueItems: true, maxItems: 10},
    status: {type: "string", enum: ["active", "inactive", "deleted"]},
    score: {type: "number", minimum: 0, maximum: 100, multipleOf: 0.5},
    address: {
      type: "object",
      properties: {
        street: {type: "string"},
        city: {type: "string"},
        zip: {type: "string", pattern: "^[0-9]{5}$"},
      },
      required: ["street", "city"],
      additionalProperties: false,
    },
    flags: {type: "object", additionalProperties: {type: "boolean"}},
    parentId: {type: ["integer", "null"]},
  }
  const names = Object.keys(props)
  const count = 3 + (i % 8)
  const properties = {}
  for (let k = 0; k < count; k++) {
    const name = names[(i + k) % names.length]
    properties[`${name}${i}`] = props[name]
  }
  const schema = {
    $id: `https://example.com/small/${i}`,
    type: "object",
    properties,
    required: Object.keys(properties).slice(0, 1 + (i % 3)),
  }
  if (i % 2 === 0) schema.additionalProperties = false
  return schema
}

function refs07() {
  const definitions = {}
  for (let i = 0; i < 100; i++) {
    definitions[`Item${i}`] = {
      type: "object",
      required: ["id", "name"],
      properties: {
        id: {type: "integer", minimum: 1},
        name: {$ref: "#/definitions/Name"},
        tags: {type: "array", items: {type: "string"}, maxItems: 10, uniqueItems: true},
        status: {type: "string", enum: ["active", "inactive"]},
        parent: {$ref: `#/definitions/Item${Math.max(0, i - 1)}`},
        owner: {$ref: "#/definitions/Person"},
      },
      additionalProperties: false,
    }
  }
  definitions.Name = {type: "string", minLength: 1, maxLength: 64}
  definitions.Person = {
    type: "object",
    properties: {
      name: {$ref: "#/definitions/Name"},
      email: {type: "string", format: "email"},
      friends: {type: "array", items: {$ref: "#/definitions/Person"}},
    },
    required: ["name"],
  }
  return {
    $id: "https://example.com/refs07",
    type: "object",
    properties: {
      items: {type: "array", items: {$ref: "#/definitions/Item99"}},
      people: {type: "array", items: {$ref: "#/definitions/Person"}},
    },
    definitions,
  }
}

function jtdSchema() {
  const definitions = {}
  for (let i = 0; i < 30; i++) {
    definitions[`item${i}`] = {
      properties: {
        id: {type: "uint32"},
        name: {type: "string"},
        created: {type: "timestamp"},
        tags: {elements: {type: "string"}},
        status: {enum: ["active", "inactive"]},
      },
      optionalProperties: {
        parent: {ref: `item${Math.max(0, i - 1)}`},
        attrs: {values: {type: "float64"}},
        score: {type: "float32", nullable: true},
      },
    }
  }
  definitions.shape = {
    discriminator: "kind",
    mapping: {
      circle: {properties: {r: {type: "float64"}}},
      square: {properties: {side: {type: "float64"}}, optionalProperties: {label: {type: "string"}}},
    },
  }
  return {
    definitions,
    properties: {
      items: {elements: {ref: "item29"}},
      shapes: {elements: {ref: "shape"}},
    },
  }
}

function discriminatorSchema() {
  return {
    type: "object",
    discriminator: {propertyName: "kind"},
    required: ["kind"],
    oneOf: Array.from({length: 50}, (_, i) => ({
      properties: {kind: {const: `k${i}`}, [`p${i}`]: {type: "string"}},
      required: [`p${i}`],
    })),
  }
}

function withDefaults(schema) {
  for (const [i, key] of Object.keys(schema.properties).entries()) {
    schema.properties[key] = {
      ...schema.properties[key],
      default: {value: i, list: [1, 2, 3], nested: {name: key}},
    }
  }
  return schema
}

function suite07() {
  const dir = path.join(root, "spec/JSON-Schema-Test-Suite/tests/draft7")
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .flatMap((f) => require(path.join(dir, f)).map((group) => group.schema))
}

const openapiDocument = fixture("openapi-schema-current.json")
const openapiBase = fixture("openapi-schema-base-current.json")
const openapiDeps = [
  fixture("oas-vocabulary-current.json"),
  fixture("oas-dialect-current.json"),
  openapiDocument,
]

const base = {logger: false}

module.exports = {
  META07,
  META2020,
  refs07,
  workloads: {
    openapi: {
      cls: "2020",
      opts: {...base, formats, allowMatchingProperties: true},
      meta: META2020,
      run: (ajv) => ajv.compile(openapiDocument),
    },
    openapiBase: {
      cls: "2020",
      opts: {...base, formats, allowMatchingProperties: true},
      meta: META2020,
      run: (ajv) => {
        for (const sch of openapiDeps) ajv.addSchema(sch)
        return ajv.compile(openapiBase)
      },
    },
    refs07: {
      cls: "ajv",
      opts: {...base, formats},
      meta: META07,
      run: (ajv) => ajv.compile(refs07()),
    },
    small07: {
      cls: "ajv",
      opts: {...base, formats},
      meta: META07,
      run: (ajv) => {
        let v
        for (let i = 0; i < 100; i++) v = ajv.compile(smallObject(i))
        return v
      },
    },
    suite07: {
      cls: "ajv",
      opts: {...base, strict: false, formats},
      meta: META07,
      schemas: suite07,
      run: (ajv, schemas) => {
        let compiled = 0
        for (const sch of schemas) {
          try {
            ajv.compile(sch)
            compiled++
          } catch (e) {
            continue
          }
        }
        return compiled
      },
    },
    meta07: {
      cls: "ajv",
      opts: {...base},
      run: (ajv) => ajv.getSchema(META07),
    },
    meta2020: {
      cls: "2020",
      opts: {...base},
      run: (ajv) => ajv.getSchema(META2020),
    },
    metaJTD: {
      cls: "jtd",
      opts: {...base},
      run: (ajv) => ajv.getSchema("JTD-meta-schema"),
    },
    jtd: {
      cls: "jtd",
      opts: {...base},
      meta: "JTD-meta-schema",
      run: (ajv) => {
        const schema = jtdSchema()
        ajv.compileSerializer(schema)
        ajv.compileParser(schema)
        return ajv.compile(schema)
      },
    },
    disc: {
      cls: "ajv",
      opts: {...base, discriminator: true},
      meta: META07,
      run: (ajv) => ajv.compile(discriminatorSchema()),
    },
    openapiSource: {
      cls: "2020",
      opts: {...base, formats, allowMatchingProperties: true, code: {source: true}},
      meta: META2020,
      run: (ajv) => ajv.compile(openapiDocument),
    },
    refs07Source: {
      cls: "ajv",
      opts: {...base, formats, code: {source: true}},
      meta: META07,
      run: (ajv) => ajv.compile(refs07()),
    },
    defaults07: {
      cls: "ajv",
      opts: {...base, formats, useDefaults: true},
      meta: META07,
      run: (ajv) => {
        let v
        for (let i = 0; i < 100; i++) v = ajv.compile(withDefaults(smallObject(i)))
        return v
      },
    },
    registry: {
      cls: "ajv",
      opts: {...base, formats},
      meta: META07,
      run: (ajv) => {
        const id = (i) => `https://example.com/registry/${i}`
        for (let i = 0; i < 100; i++) {
          ajv.addSchema({$id: id(i), type: "object", properties: {a: {type: "integer"}}})
        }
        const v = ajv.compile({anyOf: Array.from({length: 100}, (_, i) => ({$ref: id(i)}))})
        for (let i = 0; i < 100; i++) ajv.getSchema(id(i))
        return v
      },
    },
    props500: {
      cls: "ajv",
      opts: {...base},
      meta: META07,
      run: (ajv) =>
        ajv.compile({
          type: "object",
          properties: Object.fromEntries(Array.from({length: 500}, (_, i) => [`p${i}`, {type: "string"}])),
        }),
    },
  },
  validation: {
    openapi: {
      data: require("./openapi-document"),
    },
    refs07: {
      data: {
        items: Array.from({length: 20}, (_, i) => ({
          id: i + 1,
          name: `item ${i}`,
          tags: ["a", "b"],
          status: "active",
          owner: {name: "owner", email: "owner@example.com", friends: [{name: "friend"}]},
        })),
        people: [{name: "person", friends: [{name: "friend", email: "friend@example.com"}]}],
      },
    },
  },
}
