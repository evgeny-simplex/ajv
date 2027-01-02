"use strict"

const errorResponse = {
  description: "Unexpected error",
  content: {"application/json": {schema: {$ref: "#/components/schemas/Error"}}},
}

module.exports = {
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
