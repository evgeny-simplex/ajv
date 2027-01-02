import type AjvCore from "../../dist/core"
import type AjvPack from "../../dist/standalone/instance"
import type {AnySchemaObject, CodeKeywordDefinition} from "../../dist/core"
import {Name} from "../../dist/compile/codegen"
import _Ajv2020 from "../ajv2020"
import getAjvInstances from "../ajv_instances"
import {withStandalone} from "../ajv_standalone"
import * as assert from "assert"

describe("items evaluated by contains", function () {
  let ajvs: (AjvCore | AjvPack)[]
  let keywordAjvs: (AjvCore | AjvPack)[]

  this.timeout(10000)

  before(() => {
    const options = {allErrors: true, inlineRefs: false, code: {es5: true}}
    const merged: CodeKeywordDefinition = {
      keyword: "merged",
      schemaType: "object",
      code(cxt) {
        const valid = cxt.gen.name("valid")
        const schCxt = cxt.subschema({keyword: "merged"}, valid)
        cxt.mergeEvaluated(schCxt, Name)
        cxt.ok(valid)
      },
    }
    ajvs = withStandalone(getAjvInstances(_Ajv2020, options))
    keywordAjvs = withStandalone(getAjvInstances(_Ajv2020, options, {keywords: [merged]}))
  })

  it("should count items matched by contains in a valid anyOf branch", () => {
    assertResults(
      {anyOf: [{contains: {type: "string"}}, {prefixItems: [true]}], unevaluatedItems: false},
      [
        [["a", "b"], true],
        [[1, "a"], true],
        [[1, "a", 2], false],
        [[1, 2], false],
      ]
    )
  })

  it("should apply unevaluatedItems to the items not matched by contains", () => {
    assertResults(
      {prefixItems: [true], contains: {type: "string"}, unevaluatedItems: {type: "boolean"}},
      [
        [[1, "a", true], true],
        [[1, "a", 2], false],
        [[1, 2], false],
      ]
    )
    assertResults({contains: {type: "string"}, unevaluatedItems: true}, [[[1, "a"], true]])
  })

  it("should check the items after the first match, also when it is in prefixItems", () => {
    assertResults(
      {prefixItems: [{type: "string"}], contains: {type: "string"}, unevaluatedItems: false},
      [
        [["a", "b"], true],
        [["a", 1], false],
        [["a", "b", 1], false],
      ]
    )
  })

  it("should apply minContains to the items recorded for unevaluatedItems", () => {
    assertResults(
      {contains: {type: "string"}, minContains: 2, unevaluatedItems: {type: "number"}},
      [
        [["a", 1, "b"], true],
        [["a", 1, "b", null], false],
        [["a", 1], false],
      ]
    )
  })

  it("should apply maxContains to the items recorded for unevaluatedItems", () => {
    assertResults(
      {contains: {type: "string"}, maxContains: 1, unevaluatedItems: {type: "number"}},
      [
        [["a", 1], true],
        [["a", "b"], false],
        [[1], false],
      ]
    )
  })

  it("should apply maxContains to the items recorded for unevaluatedItems beyond 31 items", () => {
    const strings = Array.from({length: 35}, (_, i) => `s${i}`)
    assertResults({contains: {type: "string"}, maxContains: 40, unevaluatedItems: false}, [
      [strings, true],
      [[...strings.slice(0, 33), 1, "s"], false],
    ])
  })

  it("should treat all items as evaluated by contains that every item matches", () => {
    assertResults({prefixItems: [{type: "number"}], contains: true, unevaluatedItems: false}, [
      [[1, "a"], true],
      [[], false],
    ])
  })

  it("should count items matched by contains only in the branch valid for each item", () => {
    assertResults(
      {
        items: {
          anyOf: [{contains: {type: "string"}}, {prefixItems: [true]}],
          unevaluatedItems: false,
        },
      },
      [
        [[["a"], [1]], true],
        [[["a"], [1, 2]], false],
        [[["a", "b"], [1]], true],
      ]
    )
  })

  it("should count items matched by contains in a subschema of a user-defined keyword", () => {
    assertResults(
      {merged: {contains: {type: "string"}}, unevaluatedItems: false},
      [
        [["a"], true],
        [[1, "a"], false],
      ],
      keywordAjvs
    )
  })

  function assertResults(
    schema: AnySchemaObject,
    cases: [unknown, boolean][],
    instances = ajvs
  ): void {
    for (const ajv of instances) {
      const validate = ajv.compile(schema)
      for (const [data, valid] of cases) {
        assert.strictEqual(validate(data), valid, JSON.stringify(data))
      }
    }
  }
})
