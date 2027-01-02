import type {
  CodeKeywordDefinition,
  ErrorObject,
  KeywordErrorDefinition,
  AnySchema,
} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import type {ContainsItems} from "../../compile"
import {_, str, not, Name, Code} from "../../compile/codegen"
import {alwaysValidSchema, Type} from "../../compile/util"
import {resetErrorsCount} from "../../compile/errors"
import N from "../../compile/names"

export type UnevaluatedItemsError = ErrorObject<"unevaluatedItems", {limit: number}, AnySchema>

type CheckItem = (i: Name, matched: Name) => void

const error: KeywordErrorDefinition = {
  message: ({params: {len}}) => str`must NOT have more than ${len} items`,
  params: ({params: {len}}) => _`{limit: ${len}}`,
}

const def: CodeKeywordDefinition = {
  keyword: "unevaluatedItems",
  type: "array",
  schemaType: ["boolean", "object"],
  error,
  code(cxt: KeywordCxt) {
    const {gen, schema, data, it} = cxt
    const fused = it.containsItems?.find((c) => c.fused)
    if (it.items === true && !fused) return
    const len = gen.const("len", _`${data}.length`)
    let items: Name | number = it.items === true ? len : it.items || 0
    if (items instanceof Name) {
      items = gen.const("items", _`${items} === true ? ${len} : ${items} || 0`)
    }
    const contains = it.containsItems
    if (fused?.fused) {
      const others = (contains || []).filter((c) => c !== fused).map(matcher)
      fusedContains(fused, fused.fused, items, others)
    } else if (contains) {
      const matchers = contains.map(matcher)
      if (schema === false) failUnmatched(items, matchers)
      else if (!alwaysValidSchema(it, schema)) validateUnmatched(items, matchers)
    } else if (schema === false) {
      cxt.setParams({len: items})
      cxt.fail(_`${len} > ${items}`)
    } else if (typeof schema == "object" && !alwaysValidSchema(it, schema)) {
      const valid = gen.var("valid", _`${len} <= ${items}`)
      gen.if(not(valid), () => validateItems(valid, items))
      cxt.ok(valid)
    }
    it.items = true
    it.containsItems = undefined

    function validateItems(valid: Name, from: Name | number): void {
      gen.forRange("i", from, len, (i) => {
        cxt.subschema({keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num}, valid)
        if (!it.allErrors) gen.if(not(valid), () => gen.break())
      })
    }

    function failUnmatched(from: Name | number, matchers: ((i: Name) => void)[]): void {
      const unevaluated = gen.let("unevaluated")
      forUnmatched(from, matchers, (i) => gen.assign(unevaluated, i).break())
      cxt.setParams({len: unevaluated})
      cxt.fail(_`${unevaluated} !== undefined`)
    }

    function validateUnmatched(from: Name | number, matchers: ((i: Name) => void)[]): void {
      const valid = gen.var("valid", true)
      forUnmatched(from, matchers, (i) => {
        cxt.subschema({keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num}, valid)
        if (!it.allErrors) gen.if(not(valid), () => gen.break())
      })
      cxt.ok(valid)
    }

    function fusedContains(
      c: ContainsItems,
      {min, max}: {min: number; max?: number},
      from: Name | number,
      matchers: ((i: Name) => void)[]
    ): void {
      const count = gen.let("count", 0)
      const unevaluated = gen.let("unevaluated")
      const errsBefore = gen.const("_errs", N.errors)
      let action = (_i: Name): void => {}
      if (schema === false) {
        action = (i) => gen.if(_`${unevaluated} === undefined`, () => gen.assign(unevaluated, i))
      } else if (!alwaysValidSchema(it, schema)) {
        action = (i) =>
          cxt.subschema(
            {keyword: "unevaluatedItems", dataProp: i, dataPropType: Type.Num},
            gen.name("valid")
          )
      }
      const exceeded = max === undefined ? undefined : _`${count} > ${max}`
      gen.forRange("i", 0, len, (i) =>
        gen.block(() => {
          const matched = gen.name("matched")
          const errs = gen.const("_errs", N.errors)
          validateContains(c, i, matched)
          gen.if(matched, () => gen.code(_`${count}++`), () => resetErrorsCount(gen, errs))
          if (exceeded) gen.if(exceeded, () => gen.break())
          gen.if(_`!${matched} && ${i} >= ${from}`)
          for (const m of matchers) m(i)
          action(i)
        })
      )
      let cond = _`${count} >= ${min}`
      if (max !== undefined) cond = _`${cond} && ${count} <= ${max}`
      c.cxt.pass(cond)
      if (schema === false) {
        cxt.setParams({len: unevaluated})
        cxt.fail(_`${unevaluated} !== undefined`)
      } else {
        cxt.ok(_`${errsBefore} === ${N.errors}`)
      }
    }

    function forUnmatched(
      from: Name | number,
      matchers: ((i: Name) => void)[],
      body: (i: Name) => void
    ): void {
      gen.forRange("i", from, len, (i) =>
        gen.block(() => {
          for (const m of matchers) m(i)
          body(i)
        })
      )
    }

    function matcher(c: ContainsItems): (i: Name) => void {
      const check = c.first ? checkAfter(c, c.first) : checkItem(c)
      const guarded = c.applies === true ? check : checkIf(c.applies, check)
      return (i) => {
        const matched = gen.name("matched")
        const errs = gen.const("_errs", N.errors)
        guarded(i, matched)
        gen.if(not(matched))
        resetErrorsCount(gen, errs)
      }
    }

    function checkItem(c: ContainsItems): CheckItem {
      return (i, matched) => validateContains(c, i, matched)
    }

    function checkAfter(c: ContainsItems, first: Name): CheckItem {
      return (i, matched) => {
        gen.var(matched, _`${i} === ${first}`)
        gen.if(_`${i} > ${first}`, () => validateContains(c, i, matched))
      }
    }

    function checkIf(applies: Code, check: CheckItem): CheckItem {
      return (i, matched) => {
        gen.var(matched, false)
        gen.if(applies, () => check(i, matched))
      }
    }

    function validateContains({cxt: containsCxt}: ContainsItems, i: Name, matched: Name): void {
      containsCxt.subschema(
        {
          keyword: "contains",
          dataProp: i,
          dataPropType: Type.Num,
          compositeRule: true,
          createErrors: false,
          allErrors: false,
        },
        matched
      )
    }
  },
}

export default def
