import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject} from "../../dist/core"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

describe("evaluated properties and items of branches", function () {
  let ajvs: (AjvCore | AjvPack)[]

  this.timeout(10000)

  before(() => {
    ajvs = withStandalone(getAjvInstances(_Ajv2020, {allErrors: true, code: {es5: true}}))
  })

  describe("patternProperties after branches", () => {
    it("should record properties when the anyOf branch with properties fails", () => {
      assertResults(
        {
          type: "object",
          anyOf: [{properties: {a: true}, required: ["a"]}, {minProperties: 1}],
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties when the oneOf branch with properties fails", () => {
      assertResults(
        {
          type: "object",
          oneOf: [{properties: {a: true}, required: ["a"]}, {required: ["x-1"]}],
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties when then is not applied", () => {
      assertResults(
        {
          type: "object",
          if: {required: ["a"]},
          then: {properties: {a: true}},
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{a: 1, "x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties when the schema dependency is not applied", () => {
      assertResults(
        {
          type: "object",
          dependencies: {a: {properties: {b: true}}},
          patternProperties: {"^x-": true},
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, true],
          [{"x-1": 1, c: 1}, false],
        ]
      )
    })

    it("should record properties after the anyOf branch that evaluated all properties", () => {
      assertResults(
        {
          type: "object",
          anyOf: [{additionalProperties: {type: "number"}}, {required: ["b"]}],
          patternProperties: {"^y-": true},
          unevaluatedProperties: false,
        },
        [
          [{"y-1": 1}, true],
          [{b: 1, "y-1": "s"}, false],
        ]
      )
    })
  })

  describe("unevaluatedProperties after branches", () => {
    it("should report properties evaluated by the failed anyOf branch", () => {
      assertResults(
        {
          anyOf: [
            {patternProperties: {"^x-": true}, dependentRequired: {"x-1": ["z"]}},
            {properties: {z: true}},
          ],
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1}, false],
          [{"x-1": 1, z: 1}, true],
        ]
      )
    })

    it("should report properties evaluated by the failed oneOf branch", () => {
      assertResults(
        {
          oneOf: [
            {
              properties: {z: true},
              patternProperties: {"^x-": true},
              dependentRequired: {"x-1": ["z"]},
            },
            {properties: {y: true}, required: ["y"]},
          ],
          unevaluatedProperties: false,
        },
        [
          [{"x-1": 1, y: 1}, false],
          [{"x-1": 1, z: 1}, true],
        ]
      )
    })
  })

  describe("unevaluatedItems after branches", () => {
    it("should accept all items after the anyOf branch that evaluated all items", () => {
      assertResults(
        {
          anyOf: [{items: {type: "string"}}, {prefixItems: [true]}],
          unevaluatedItems: false,
        },
        [
          [["a", "b"], true],
          [[1], true],
          [[1, 2], false],
        ]
      )
      assertResults(
        {
          anyOf: [{items: {type: "string"}}, true],
          unevaluatedItems: {type: "number"},
        },
        [
          [["a", "b"], true],
          [[1, 2], true],
          [["a", 1], false],
        ]
      )
    })

    it("should report all items when then is not applied", () => {
      assertResults(
        {
          if: {minItems: 2},
          then: {items: true},
          unevaluatedItems: false,
        },
        [
          [[1], false],
          [[1, 2], true],
        ]
      )
    })

    it("should report items evaluated by the failed anyOf branch", () => {
      assertResults(
        {
          anyOf: [{anyOf: [{prefixItems: [true, true, true]}], minItems: 3}, true],
          unevaluatedItems: false,
        },
        [
          [[1], false],
          [[1, 2, 3], true],
          [[1, 2, 3, 4], false],
        ]
      )
    })
  })

  function assertResults(schema: AnySchemaObject, cases: [unknown, boolean][]): void {
    for (const ajv of ajvs) {
      const validate = ajv.compile(schema)
      for (const [data, valid] of cases) {
        assert.strictEqual(validate(data), valid, JSON.stringify(data))
      }
    }
  }
})
