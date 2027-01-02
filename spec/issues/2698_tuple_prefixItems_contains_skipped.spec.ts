import type AjvCore from "../../dist/core"
import type {AnySchemaObject} from "../../dist/core"
import Ajv2020 from "../ajv2020"
import Ajv7 from "../ajv"
import getAjvInstances from "../ajv_instances"
import * as assert from "assert"

describe("contains is skipped when tuple items/prefixItems sees array shorter than tuple (issue #2698)", () => {
  it("should validate contains when array is shorter than prefixItems (draft2020)", () => {
    const ajv = new Ajv2020({strictTuples: false})
    const schema = {
      type: "array",
      prefixItems: [{type: "string"}],
      contains: {const: "admin"},
    }
    const validate = ajv.compile(schema)

    assert.strictEqual(validate([]), false)
    assert(validate.errors)
    assert.strictEqual(validate.errors[0].keyword, "contains")

    assert.strictEqual(validate(["admin"]), true)
    assert.strictEqual(validate([123]), false)
    assert(validate.errors)
    assert.strictEqual(validate.errors[0].keyword, "type")
  })

  it("should validate contains when array is shorter than tuple items (draft7)", () => {
    const ajv = new Ajv7({strictTuples: false})
    const schema = {
      type: "array",
      items: [true, {type: "number"}],
      contains: {const: "admin"},
    }
    const validate = ajv.compile(schema)

    assert.strictEqual(validate(["user"]), false)
    assert(validate.errors)
    assert.strictEqual(validate.errors[0].keyword, "contains")

    assert.strictEqual(validate(["user", 42, "admin"]), true)
    assert.strictEqual(validate(["user", "not-a-number"]), false)
    assert(validate.errors)
    assert.strictEqual(validate.errors[0].keyword, "type")
  })

  it("should apply keywords after tuples with absent and always valid items, in all modes", () => {
    const options = {allErrors: true, code: {es5: true}}
    const extra = {strictTuples: false}
    assertResults(getAjvInstances(Ajv2020, options, extra), [
      [
        {prefixItems: [true, {type: "number"}], contains: {const: "x"}},
        [
          [["x"], true],
          [["x", 1], true],
          [["x", "y"], false],
          [["y"], false],
          [[], false],
        ],
      ],
      [
        {prefixItems: [{type: "string"}, true, {type: "number"}], contains: {const: "x"}},
        [
          [["x", 1], true],
          [["x", 1, 2], true],
          [["x", 1, "a"], false],
          [[1], false],
        ],
      ],
      [
        {prefixItems: [{type: "string"}], contains: {const: "x"}, unevaluatedItems: false},
        [
          [["x"], true],
          [["x", 1], false],
          [[], false],
        ],
      ],
    ])
    assertResults(getAjvInstances(Ajv7, options, extra), [
      [
        {items: [true, {type: "number"}], contains: {const: "x"}},
        [
          [["x"], true],
          [["x", "y"], false],
          [[], false],
        ],
      ],
    ])
  })

  function assertResults(
    ajvs: AjvCore[],
    cases: [AnySchemaObject, [unknown[], boolean][]][]
  ): void {
    for (const ajv of ajvs) {
      for (const [schema, dataCases] of cases) {
        const validate = ajv.compile(schema)
        for (const [data, valid] of dataCases) {
          assert.strictEqual(validate(data), valid, JSON.stringify([schema, data]))
        }
      }
    }
  }
})
