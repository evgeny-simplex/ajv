"use strict"

const FORMATS = 'require("ajv-formats/dist/formats").fullFormats'

exports.formatVariants = {
  plain: (f) => f,
  dict: (f) => `Object.assign(Object.create(null), ${f})`,
  spreadSetProto: (f) => `Object.setPrototypeOf({...${f}}, null)`,
}

function formatWorkload(formats, inProcess) {
  return {
    schema: {
      type: "object",
      properties: {str: {type: "string", format: {$data: "1/strFormat"}}, strFormat: {type: "string"}},
    },
    cases: [
      [{str: "f81d4fae-7dec-11d0-a765-00a0c91e6bf6", strFormat: "uuid"}, true],
      [{str: "x", strFormat: "uuid"}, false],
    ],
    standalone: !inProcess,
    inProcess,
    formats,
  }
}

exports.ajv = {
  formatDataInProcess: formatWorkload(undefined, true),
  ...Object.fromEntries(
    Object.entries(exports.formatVariants).map(([name, code]) => [
      `formatData_${name}`,
      formatWorkload(code(FORMATS)),
    ])
  ),
}
