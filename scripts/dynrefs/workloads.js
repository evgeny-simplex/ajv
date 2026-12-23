"use strict"

const path = require("path")

const fixtures = path.join(__dirname, "../../spec/fixtures/full-dynamic-refs")
const fixture = (name) => require(path.join(fixtures, name))

const META = "https://json-schema.org/draft/2020-12/schema"

const object = {
  type: "object",
  properties: {
    id: {type: "integer", minimum: 1},
    name: {type: "string", minLength: 1, maxLength: 100},
    email: {type: "string", pattern: "^[^@\\s]+@[^@\\s]+$"},
    age: {type: "integer", minimum: 0, maximum: 150},
    tags: {type: "array", items: {type: "string"}, uniqueItems: true, maxItems: 10},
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
  },
  required: ["id", "name", "email"],
  additionalProperties: false,
}

const address = {street: "1 Main St", city: "Springfield", zip: "12345"}
const objectData = {
  id: 1,
  name: "Ada",
  email: "ada@example.com",
  age: 36,
  tags: ["a", "b", "c"],
  address,
}

const refs = {
  $defs: {
    id: {type: "integer", minimum: 1},
    name: {type: "string", minLength: 1, maxLength: 100},
    address: {
      type: "object",
      properties: {
        street: {$ref: "#/$defs/name"},
        city: {$ref: "#/$defs/name"},
        zip: {type: "string", pattern: "^[0-9]{5}$"},
      },
      required: ["street", "city"],
      additionalProperties: false,
    },
    person: {
      type: "object",
      properties: {
        id: {$ref: "#/$defs/id"},
        name: {$ref: "#/$defs/name"},
        address: {$ref: "#/$defs/address"},
        friends: {type: "array", items: {$ref: "#/$defs/person"}},
      },
      required: ["id", "name"],
      additionalProperties: false,
    },
  },
  $ref: "#/$defs/person",
}

const person = (id) => ({id, name: `p${id}`, address})

const tree = {
  $id: "https://example.com/tree",
  $dynamicAnchor: "node",
  type: "object",
  properties: {
    data: true,
    children: {type: "array", items: {$dynamicRef: "#node"}},
  },
  required: ["data"],
}

function makeTree(depth, branching) {
  if (depth === 0) return {data: 0}
  const children = Array.from({length: branching}, () => makeTree(depth - 1, branching))
  return {data: depth, children}
}

const openapiDocument = fixture("openapi-schema-current.json")
const openapiBase = fixture("openapi-schema-base-current.json")
const openapiDeps = [
  fixture("oas-vocabulary-current.json"),
  fixture("oas-dialect-current.json"),
  openapiDocument,
]

const errorResponse = {
  description: "Unexpected error",
  content: {"application/json": {schema: {$ref: "#/components/schemas/Error"}}},
}

const document = {
  openapi: "3.1.0",
  info: {
    title: "Pet store",
    version: "1.0.0",
    description: "Pets",
    contact: {name: "API team", url: "https://example.com", email: "api@example.com"},
    license: {name: "MIT", identifier: "MIT"},
  },
  servers: [{url: "https://api.example.com/v1", description: "production"}],
  tags: [{name: "pets", description: "Pet operations"}],
  paths: {
    "/pets": {
      get: {
        tags: ["pets"],
        summary: "List pets",
        operationId: "listPets",
        parameters: [
          {
            name: "limit",
            in: "query",
            required: false,
            schema: {type: "integer", format: "int32", minimum: 1, maximum: 100},
          },
        ],
        responses: {
          200: {
            description: "A list of pets",
            headers: {"x-next": {description: "Next page", schema: {type: "string"}}},
            content: {"application/json": {schema: {$ref: "#/components/schemas/Pets"}}},
          },
          default: errorResponse,
        },
      },
      post: {
        tags: ["pets"],
        summary: "Create a pet",
        operationId: "createPet",
        requestBody: {
          required: true,
          content: {"application/json": {schema: {$ref: "#/components/schemas/NewPet"}}},
        },
        responses: {
          201: {description: "Created"},
          default: {$ref: "#/components/responses/Error"},
        },
      },
    },
    "/pets/{petId}": {
      parameters: [{name: "petId", in: "path", required: true, schema: {type: "string"}}],
      get: {
        operationId: "showPetById",
        responses: {
          200: {
            description: "A pet",
            content: {"application/json": {schema: {$ref: "#/components/schemas/Pet"}}},
          },
          default: {$ref: "#/components/responses/Error"},
        },
      },
      delete: {
        operationId: "deletePet",
        security: [{apiKey: []}],
        responses: {204: {description: "Deleted"}},
      },
    },
  },
  components: {
    schemas: {
      Pet: {
        type: "object",
        required: ["id", "name"],
        properties: {
          id: {type: "integer", format: "int64"},
          name: {type: "string"},
          tag: {type: "string"},
          status: {enum: ["available", "pending", "sold"]},
        },
        additionalProperties: false,
        xml: {name: "pet"},
      },
      NewPet: {
        type: "object",
        required: ["name"],
        properties: {name: {type: "string", minLength: 1}, tag: {type: "string"}},
      },
      Pets: {type: "array", maxItems: 100, items: {$ref: "#/components/schemas/Pet"}},
      Error: {
        type: "object",
        required: ["code", "message"],
        properties: {code: {type: "integer", format: "int32"}, message: {type: "string"}},
      },
    },
    responses: {Error: errorResponse},
    securitySchemes: {
      apiKey: {type: "apiKey", name: "X-API-Key", in: "header"},
      bearer: {type: "http", scheme: "bearer", bearerFormat: "JWT"},
    },
  },
  security: [{bearer: []}],
}

const largeDocument = JSON.parse(JSON.stringify(document))
for (let i = 0; i < 100; i++) {
  largeDocument.components.schemas[`Item${i}`] = {
    type: "object",
    required: ["id", "name"],
    properties: {
      id: {type: "integer", format: "int64", minimum: 1},
      name: {type: "string", minLength: 1, maxLength: 64},
      tags: {type: "array", items: {type: "string"}, maxItems: 10, uniqueItems: true},
      status: {type: "string", enum: ["active", "inactive"]},
      parent: {$ref: `#/components/schemas/Item${Math.max(0, i - 1)}`},
    },
    additionalProperties: false,
  }
}

const withoutInfo = {...document, info: undefined}
const badSchemaType = JSON.parse(JSON.stringify(document))
badSchemaType.components.schemas.Pet.type = 123

const generic = {
  $id: "https://example.com/generic",
  $defs: {
    binding: {$dynamicAnchor: "item", type: "string"},
    template: {
      $id: "template",
      type: "array",
      items: {$dynamicRef: "#item"},
      $defs: {fallback: {$dynamicAnchor: "item", not: {}}},
    },
  },
  $ref: "template",
}

const itemResource = {
  type: "array",
  items: {$id: "item", $dynamicAnchor: "item", type: "integer"},
}

module.exports = {
  META,
  object: {
    schema: object,
    cases: [
      {data: objectData, valid: true},
      {data: {...objectData, age: -1}, valid: false},
    ],
  },
  refs: {
    schema: refs,
    cases: [
      {data: {...person(1), friends: [person(2), person(3), person(4)]}, valid: true},
      {data: {...person(1), friends: [{id: 0, name: "x"}]}, valid: false},
    ],
  },
  tree3: {
    schema: tree,
    cases: [
      {data: makeTree(1, 2), valid: true},
      {data: {data: 1, children: [{children: []}]}, valid: false},
    ],
  },
  tree364: {
    schema: tree,
    cases: [
      {data: makeTree(5, 3), valid: true},
      {data: {data: 1, children: [makeTree(3, 3), {children: []}]}, valid: false},
    ],
  },
  openapi: {
    schema: openapiDocument,
    cases: [
      {data: document, valid: true},
      {data: withoutInfo, valid: false},
      {data: badSchemaType, valid: true},
    ],
  },
  schemaBase: {
    schemas: openapiDeps,
    schema: openapiBase,
    cases: [
      {data: document, valid: true},
      {data: withoutInfo, valid: false},
      {data: badSchemaType, valid: false},
    ],
  },
  openapiLarge: {
    schema: openapiDocument,
    cases: [
      {data: largeDocument, valid: true},
      {data: withoutInfo, valid: false},
    ],
  },
  schemaBaseLarge: {
    schemas: openapiDeps,
    schema: openapiBase,
    cases: [
      {data: largeDocument, valid: true},
      {data: badSchemaType, valid: false},
    ],
  },
  generic: {
    schema: generic,
    cases: [
      {data: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"], valid: true},
      {data: ["a", 42], valid: false},
    ],
  },
  itemResource: {
    schema: itemResource,
    cases: [
      {data: Array.from({length: 200000}, (_, i) => i), valid: true},
      {data: [1, "x"], valid: false},
    ],
  },
  meta: {
    meta: true,
    cases: [
      {data: openapiDocument, valid: true},
      {data: {type: 123}, valid: false},
    ],
  },
}
