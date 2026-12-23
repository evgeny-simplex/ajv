"use strict"

const range = (n) => Array.from({length: n}, (_, i) => i)
const object = (n, value) => Object.fromEntries(range(n).map((i) => [`key${i}`, value(i)]))

module.exports = {
  "values, 10 strings": {
    schema: {values: {type: "string"}},
    data: object(10, (i) => `value ${i}`),
  },
  "values, 100 strings": {
    schema: {values: {type: "string"}},
    data: object(100, (i) => `value ${i}`),
  },
  "values, 10 small objects": {
    schema: {values: {properties: {name: {type: "string"}, size: {type: "float64"}}}},
    data: object(10, (i) => ({name: `name ${i}`, size: i})),
  },
  "properties, additionalProperties, 10 extra keys": {
    schema: {properties: {name: {type: "string"}, size: {type: "float64"}}, additionalProperties: true},
    data: {name: "name", size: 1, ...object(10, (i) => `value ${i}`)},
  },
  "properties only (control)": {
    schema: {properties: {name: {type: "string"}, size: {type: "float64"}, tag: {type: "string"}}},
    data: {name: "name", size: 1, tag: "tag"},
  },
}
