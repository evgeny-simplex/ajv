"use strict"

module.exports = [
  {
    name: '{properties: {a: {}, b: {type: "string"}}}',
    schema: {properties: {a: {}, b: {type: "string"}}},
    data: {a: 1, b: "x"},
  },
  {
    name: "{properties: {a: {}}, additionalProperties: true}",
    schema: {properties: {a: {}}, additionalProperties: true},
    data: {a: 1, c: 2},
  },
  {
    name: "{elements: {}}",
    schema: {elements: {}},
    data: [1, "a", null],
  },
  {
    name: "{values: {}}",
    schema: {values: {}},
    data: {a: 1, b: "x"},
  },
  {
    name: "{properties: {a: {}}, optionalProperties: {c: {}}}",
    schema: {properties: {a: {}}, optionalProperties: {c: {}}},
    data: {a: 1, c: 2},
  },
  {
    name: 'control {properties: {b: {type: "string"}}}',
    schema: {properties: {b: {type: "string"}}},
    data: {b: "x"},
  },
]
